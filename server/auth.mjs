import crypto from 'node:crypto';
import { getDb } from './db.mjs';
import { isPlaceholderValue, isConfiguredAdminEmail } from './env.mjs';

const SESSION_COOKIE_NAME = 'technoedu_token';
// In HTTPS/production the __Host- prefix pins the cookie to this exact host,
// Path=/ and Secure, preventing sibling-subdomain cookie injection.
const SECURE_SESSION_COOKIE_NAME = '__Host-technoedu_token';

export function hashPassword(password, existingSalt = null) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return { hash: `pbkdf2_100k$${derived}`, salt };
}

export function verifyPassword(password, storedHash, salt) {
  if (!password || !storedHash || !salt) return false;

  let expectedHex = storedHash;
  let iterations = 10000;

  if (storedHash.startsWith('pbkdf2_100k$')) {
    expectedHex = storedHash.slice('pbkdf2_100k$'.length);
    iterations = 100000;
  }

  const derivedHex = crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha512').toString('hex');
  const a = Buffer.from(derivedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getTokenPepper() {
  const secret = (process.env.AUTH_SESSION_SECRET || '').trim();
  return !secret || isPlaceholderValue(secret) ? null : secret;
}

export function hashToken(rawToken) {
  const value = String(rawToken);
  const pepper = getTokenPepper();
  // Keyed hash so a leaked sessions/OTP table cannot be cracked offline
  // (especially 6-digit verification codes) without the server secret.
  return pepper
    ? crypto.createHmac('sha256', pepper).update(value).digest('hex')
    : crypto.createHash('sha256').update(value).digest('hex');
}

export function createSession(userId, ttlDays = 30) {
  const db = getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const id = 'sess_' + crypto.randomUUID();
  const now = new Date();
  const safeDays = Math.max(1, Math.min(365, Number(ttlDays) || 30));
  const expiresAt = new Date(now.getTime() + safeDays * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO sessions (id, token, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, hashToken(token), userId, expiresAt, now.toISOString());

  return { token, expiresAt, maxAgeSeconds: safeDays * 24 * 60 * 60 };
}

function findSessionByToken(db, token) {
  const now = new Date().toISOString();
  const hashed = hashToken(token);
  let session = db.prepare(`
    SELECT id, user_id, expires_at, created_at, token FROM sessions
    WHERE token = ? AND expires_at > ?
  `).get(hashed, now);
  if (!session) {
    // Legacy rows stored the raw token; accept once and migrate to the hash.
    session = db.prepare(`
      SELECT id, user_id, expires_at, created_at, token FROM sessions
      WHERE token = ? AND expires_at > ?
    `).get(token, now);
    if (session) {
      db.prepare('UPDATE sessions SET token = ? WHERE id = ?').run(hashed, session.id);
    }
  }
  return session || null;
}

export function refreshSession(token, ttlDays = null) {
  if (!token) return null;
  const db = getDb();
  const now = new Date();
  const session = findSessionByToken(db, token);

  if (!session) return null;

  // Without an explicit TTL, preserve the session's original lifetime
  // class (a 1-day "remember me off" session must not become 30 days),
  // capped at 30 days from refresh.
  const originalDays = session.created_at
    ? (new Date(session.expires_at).getTime() - new Date(session.created_at).getTime()) / (24 * 60 * 60 * 1000)
    : 30;
  const safeDays = Math.max(1, Math.min(30, Number(ttlDays) || originalDays || 30));
  // Absolute lifetime cap: no session lives beyond 90 days from creation.
  const absoluteCap = session.created_at
    ? new Date(session.created_at).getTime() + 90 * 24 * 60 * 60 * 1000
    : Infinity;
  // Rotate the opaque token on every refresh so a leaked/old token stops
  // working immediately after the legitimate client refreshes.
  const nextToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Math.min(now.getTime() + safeDays * 24 * 60 * 60 * 1000, absoluteCap)).toISOString();
  db.prepare('UPDATE sessions SET token = ?, expires_at = ? WHERE id = ?').run(hashToken(nextToken), expiresAt, session.id);

  return { token: nextToken, expiresAt, maxAgeSeconds: safeDays * 24 * 60 * 60 };
}

export function deleteSession(token) {
  if (!token) return;
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE token = ? OR token = ?').run(hashToken(token), token);
}

export function deleteAllUserSessions(userId) {
  if (!userId) return;
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function cleanupExpiredAuthData(db = getDb()) {
  const now = new Date().toISOString();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('DELETE FROM email_verifications WHERE expires_at <= ?').run(now);
  db.prepare('DELETE FROM password_resets WHERE expires_at <= ? OR used_at IS NOT NULL').run(now);
}

function isSecureRequest(req) {
  if (process.env.NODE_ENV === 'production') return true;
  const proto = req?.headers?.['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req?.socket?.encrypted);
}

function cookieNameFor(req) {
  return isSecureRequest(req) ? SECURE_SESSION_COOKIE_NAME : SESSION_COOKIE_NAME;
}

export function setSessionCookie(res, token, maxAgeSeconds, req) {
  const parts = [
    `${cookieNameFor(req)}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res, req) {
  const secure = isSecureRequest(req);
  const clearOne = (name) => {
    const parts = [
      `${name}=`,
      'HttpOnly',
      'Path=/',
      'SameSite=Lax',
      'Max-Age=0',
    ];
    if (secure) parts.push('Secure');
    return parts.join('; ');
  };
  // Always clear both the legacy name and the __Host- name so old cookies
  // from before the hardening deploy are removed too.
  res.setHeader(
    'Set-Cookie',
    secure
      ? [clearOne(SESSION_COOKIE_NAME), clearOne(SECURE_SESSION_COOKIE_NAME)]
      : clearOne(SESSION_COOKIE_NAME)
  );
}

export function extractToken(req) {
  const authHeader = req.headers['authorization'] || req.headers['x-auth-token'] || '';
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t && t !== 'cookie-session') return t;
  } else if (typeof authHeader === 'string' && authHeader.trim() && authHeader.trim() !== 'cookie-session') {
    return authHeader.trim();
  }

  const cookieHeader = req.headers['cookie'] || '';
  const match = cookieHeader.match(/(?:^|;\s*)(?:__Host-)?technoedu_token=([a-zA-Z0-9]+)/);
  if (match) {
    return match[1];
  }
  return null;
}

export function getUserFromToken(token) {
  if (!token) return null;
  const db = getDb();

  const session = findSessionByToken(db, token);

  if (!session) return null;

  const user = db.prepare(`
    SELECT id, full_name, email, date_of_birth, age, education_level,
           current_class_or_semester, institution, country, preferred_language,
           role, avatar_url, is_verified, created_at, updated_at
    FROM users
    WHERE id = ?
  `).get(session.user_id);

  if (!user) return null;

  // Automatically grant admin role to verified accounts listed in ADMIN_EMAILS.
  if (user.is_verified && user.role !== 'admin' && isConfiguredAdminEmail(user.email)) {
    db.prepare("UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?")
      .run(new Date().toISOString(), user.id);
    user.role = 'admin';
  }

  const learningProfile = db.prepare(`
    SELECT * FROM user_learning_profiles WHERE user_id = ?
  `).get(user.id);

  const enrollments = db.prepare(`
    SELECT uce.*, c.name as course_name, c.slug as course_slug, c.category as course_category, c.icon as course_icon
    FROM user_course_enrollments uce
    JOIN courses c ON uce.course_id = c.id
    WHERE uce.user_id = ?
    ORDER BY uce.is_primary DESC, uce.enrolled_at ASC
  `).all(user.id);

  return {
    id: user.id,
    fullName: user.full_name,
    full_name: user.full_name,
    email: user.email,
    dateOfBirth: user.date_of_birth,
    age: user.age,
    educationLevel: user.education_level,
    currentClassOrSemester: user.current_class_or_semester,
    institution: user.institution,
    country: user.country,
    preferredLanguage: user.preferred_language,
    role: user.role,
    avatarUrl: user.avatar_url || null,
    isVerified: Boolean(user.is_verified),
    is_verified: user.is_verified,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
    learningProfile: learningProfile
      ? {
          id: learningProfile.id,
          userId: learningProfile.user_id,
          primaryCourseId: learningProfile.primary_course_id,
          activeCourseId: learningProfile.active_course_id,
          primary_course_id: learningProfile.primary_course_id,
          active_course_id: learningProfile.active_course_id,
          preparationLevel: learningProfile.preparation_level,
          targetYear: learningProfile.target_year,
          dailyStudyAvailability: learningProfile.daily_study_availability,
          learningPreferences: JSON.parse(learningProfile.learning_preferences || '[]'),
          selectedSubjects: JSON.parse(learningProfile.selected_subjects || '[]'),
          preferredLanguage: learningProfile.preferred_language,
          onboardingCompleted: Boolean(learningProfile.onboarding_completed),
          createdAt: learningProfile.created_at,
          updatedAt: learningProfile.updated_at,
        }
      : null,
    enrollments: enrollments.map((e) => ({
      id: e.id,
      userId: e.user_id,
      courseId: e.course_id,
      course_id: e.course_id,
      courseName: e.course_name,
      courseSlug: e.course_slug,
      courseCategory: e.course_category,
      courseIcon: e.course_icon,
      enrollmentType: e.enrollment_type,
      isPrimary: Boolean(e.is_primary),
      selectedSubjects: JSON.parse(e.selected_subjects || '[]'),
      status: e.status,
      enrolledAt: e.enrolled_at,
    })),
  };
}

export function requireAuth(req, res) {
  const token = extractToken(req);
  if (!token) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Authentication required. Please sign in.' }));
    return null;
  }

  const user = getUserFromToken(token);
  if (!user) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Session expired or invalid. Please sign in again.', code: 'SESSION_EXPIRED' }));
    return null;
  }

  if (!user.isVerified) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Please verify your email address before continuing.', code: 'EMAIL_NOT_VERIFIED', email: user.email }));
    return null;
  }

  return user;
}

export function requireAdmin(req, res) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (user.role !== 'admin') {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Admin privileges required.' }));
    return null;
  }
  return user;
}

import crypto from 'node:crypto';
import { deleteAllUserSessions } from './auth.mjs';
import { getLocalPosts, addOrUpdatePost, removePost } from '../scripts/blogSyncServer.mjs';

const ALLOWED_RESOURCE_TYPES = new Set(['pdf', 'notes', 'pyq', 'mock', 'roadmap', 'video', 'article']);
const ALLOWED_ROLES = new Set(['student', 'admin']);
const ALLOWED_BLOG_AUDIENCES = new Set(['students', 'subjects', 'mentors', 'professionals']);
const ALLOWED_BLOG_STATUSES = new Set(['approved', 'queued_for_checking', 'in_review']);
const ALLOWED_BLOG_DIFFICULTIES = new Set(['Beginner', 'Intermediate', 'Advanced']);

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function isSafeHttpOrRelativeUrl(url) {
  if (!url) return true;
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function safeJsonParse(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeTableCount(db, table) {
  try {
    const row = db.prepare(`SELECT COUNT(*) as cnt FROM ${table}`).get();
    return Number(row?.cnt || 0);
  } catch {
    return 0;
  }
}

function buildBlogPayload(body, existing = null) {
  const title = String(body.title ?? existing?.title ?? '').trim();
  if (!title) {
    return { error: 'Blog title is required.' };
  }

  const slug = slugify(body.slug || existing?.slug || title) || `post-${Date.now()}`;
  const excerpt = String(body.excerpt ?? existing?.excerpt ?? '').trim();
  const category = String(body.category ?? existing?.category ?? 'General').trim();
  const subject = String(body.subject ?? existing?.subject ?? category).trim();
  const audience = ALLOWED_BLOG_AUDIENCES.has(body.audience)
    ? body.audience
    : existing?.audience && ALLOWED_BLOG_AUDIENCES.has(existing.audience)
      ? existing.audience
      : 'students';
  const difficulty = ALLOWED_BLOG_DIFFICULTIES.has(body.difficulty)
    ? body.difficulty
    : existing?.difficulty && ALLOWED_BLOG_DIFFICULTIES.has(existing.difficulty)
      ? existing.difficulty
      : 'Intermediate';
  const status = ALLOWED_BLOG_STATUSES.has(body.status)
    ? body.status
    : existing?.status && ALLOWED_BLOG_STATUSES.has(existing.status)
      ? existing.status
      : 'approved';

  const image = String(body.image ?? existing?.image ?? '').trim();
  if (image && !isSafeHttpOrRelativeUrl(image)) {
    return { error: 'Cover image must be a valid http(s) or relative URL.' };
  }

  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
    : typeof body.tags === 'string'
      ? body.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12)
      : existing?.tags || [];

  const readingTime = String(body.readingTime ?? existing?.readingTime ?? '5 min read').trim();
  const date = String(
    body.date ??
      existing?.date ??
      new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  ).trim();
  const featured = typeof body.featured === 'boolean' ? body.featured : Boolean(existing?.featured);

  const authorName = String(body.author?.name ?? body.authorName ?? existing?.author?.name ?? 'TechnoEdu Editorial').trim();
  const authorRole = String(body.author?.role ?? body.authorRole ?? existing?.author?.role ?? 'Editorial Team').trim();
  const authorBio = String(body.author?.bio ?? body.authorBio ?? existing?.author?.bio ?? 'Contributor to TechnoEdu Knowledge Hub.').trim();
  const authorAvatar = String(
    body.author?.avatar ??
      body.authorAvatar ??
      existing?.author?.avatar ??
      `https://ui-avatars.com/api/?name=${encodeURIComponent(authorName)}&background=e11d48&color=fff&bold=true`
  ).trim();
  if (authorAvatar && !isSafeHttpOrRelativeUrl(authorAvatar)) {
    return { error: 'Author avatar must be a valid http(s) or relative URL.' };
  }

  const rawSections = Array.isArray(body.contentSections)
    ? body.contentSections
    : existing?.contentSections || [];

  const contentSections = rawSections.map((section, idx) => {
    const bodyParagraphs = Array.isArray(section.body)
      ? section.body.map((p) => String(p)).filter((p) => p.trim().length > 0)
      : typeof section.body === 'string'
        ? section.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
        : [];
    const bulletPoints = Array.isArray(section.bulletPoints)
      ? section.bulletPoints.map((b) => String(b).trim()).filter(Boolean)
      : typeof section.bulletPoints === 'string'
        ? section.bulletPoints.split('\n').map((b) => b.trim()).filter(Boolean)
        : undefined;

    const clean = {
      id: String(section.id || `section-${idx + 1}`),
      ...(section.heading ? { heading: String(section.heading).trim() } : {}),
      body: bodyParagraphs,
      ...(bulletPoints && bulletPoints.length > 0 ? { bulletPoints } : {}),
      ...(section.keyTakeaway && String(section.keyTakeaway).trim()
        ? { keyTakeaway: String(section.keyTakeaway).trim() }
        : {}),
      ...(section.quote && section.quote.text && String(section.quote.text).trim()
        ? {
            quote: {
              text: String(section.quote.text).trim(),
              citation: String(section.quote.citation || '').trim(),
            },
          }
        : {}),
      ...(section.codeSnippet && section.codeSnippet.code && String(section.codeSnippet.code).trim()
        ? {
            codeSnippet: {
              language: String(section.codeSnippet.language || 'text').trim(),
              code: String(section.codeSnippet.code),
            },
          }
        : {}),
    };
    return clean;
  });

  const tableOfContents = contentSections
    .filter((s) => s.heading)
    .map((s) => ({ id: s.id, text: s.heading, level: 2 }));

  const post = {
    ...(existing || {}),
    id: existing?.id || `post-${Date.now()}`,
    slug,
    title,
    excerpt,
    category,
    subject,
    audience,
    author: {
      ...(existing?.author || {}),
      id: existing?.author?.id || slugify(authorName) || 'author',
      name: authorName,
      role: authorRole,
      contributorType: body.author?.contributorType || existing?.author?.contributorType || 'mentor',
      avatar: authorAvatar,
      bio: authorBio,
      expertise: Array.isArray(existing?.author?.expertise) && existing.author.expertise.length > 0
        ? existing.author.expertise
        : [category],
    },
    authorRole,
    authorAvatar,
    date,
    readingTime,
    image,
    tags,
    featured,
    difficulty,
    status,
    reviewNotes: body.reviewNotes !== undefined ? String(body.reviewNotes).trim() : existing?.reviewNotes,
    submittedAt: existing?.submittedAt || new Date().toISOString(),
    tableOfContents,
    contentSections,
  };

  return { post };
}

export async function handleAdminRoutes({ req, res, pathname, urlObj, db, sendJson, parseJsonBody, requireAdmin }) {
  if (!pathname.startsWith('/api/admin')) {
    return false;
  }

  const adminUser = requireAdmin(req, res);
  if (!adminUser) return true;

  const now = () => new Date().toISOString();

  // ── 1. Overview & Analytics ──────────────────────────────────────────────
  if (pathname === '/api/admin/overview' && req.method === 'GET') {
    const totalUsers = normalizeTableCount(db, 'users');
    const verifiedUsers = Number(db.prepare('SELECT COUNT(*) as cnt FROM users WHERE is_verified = 1').get()?.cnt || 0);
    const adminCount = Number(db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get()?.cnt || 0);
    const activeSessions = Number(db.prepare('SELECT COUNT(*) as cnt FROM sessions WHERE expires_at > ?').get(now())?.cnt || 0);
    const totalCourses = normalizeTableCount(db, 'courses');
    const activeCourses = Number(db.prepare('SELECT COUNT(*) as cnt FROM courses WHERE is_active = 1').get()?.cnt || 0);
    const totalSubjects = normalizeTableCount(db, 'course_subjects');
    const totalTopics = normalizeTableCount(db, 'course_topics');
    const totalResources = normalizeTableCount(db, 'learning_resources');
    const totalEnrollments = normalizeTableCount(db, 'user_course_enrollments');
    const completedResources = Number(db.prepare("SELECT COUNT(*) as cnt FROM user_learning_progress WHERE status = 'completed'").get()?.cnt || 0);
    const mockAttempts = normalizeTableCount(db, 'user_mock_attempts');
    const ragMockResults = normalizeTableCount(db, 'rag_mock_results');
    const avgMockAccuracyRow = db.prepare('SELECT AVG(accuracy_percent) as avg_acc FROM user_mock_attempts').get();
    const videosTotal = normalizeTableCount(db, 'youtube_videos');
    const videosCompleted = Number(db.prepare('SELECT COUNT(*) as cnt FROM user_video_progress WHERE completed = 1').get()?.cnt || 0);
    const ragChunks = normalizeTableCount(db, 'rag_chunks');

    const posts = getLocalPosts();
    const blogStats = {
      total: posts.length,
      approved: posts.filter((p) => !p.status || p.status === 'approved').length,
      inReview: posts.filter((p) => p.status === 'in_review').length,
      queued: posts.filter((p) => p.status === 'queued_for_checking').length,
      featured: posts.filter((p) => p.featured).length,
    };

    const courseBreakdown = db.prepare(`
      SELECT
        c.id,
        c.name,
        c.slug,
        c.category,
        c.is_active,
        COUNT(DISTINCT uce.user_id) as enrolled_count,
        COUNT(DISTINCT cs.id) as subject_count,
        COUNT(DISTINCT lr.id) as resource_count
      FROM courses c
      LEFT JOIN user_course_enrollments uce ON uce.course_id = c.id
      LEFT JOIN course_subjects cs ON cs.course_id = c.id
      LEFT JOIN learning_resources lr ON lr.course_id = c.id
      GROUP BY c.id
      ORDER BY enrolled_count DESC, c.name ASC
    `).all();

    const recentUsers = db.prepare(`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.role,
        u.avatar_url,
        u.is_verified,
        u.created_at,
        ulp.active_course_id,
        ulp.onboarding_completed,
        c.name as active_course_name
      FROM users u
      LEFT JOIN user_learning_profiles ulp ON ulp.user_id = u.id
      LEFT JOIN courses c ON c.id = ulp.active_course_id
      ORDER BY u.created_at DESC
      LIMIT 6
    `).all().map((u) => ({
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      role: u.role,
      avatarUrl: u.avatar_url || null,
      isVerified: Boolean(u.is_verified),
      onboardingCompleted: Boolean(u.onboarding_completed),
      activeCourseId: u.active_course_id || null,
      activeCourseName: u.active_course_name || null,
      createdAt: u.created_at,
    }));

    const recentMocks = db.prepare(`
      SELECT
        m.id,
        m.user_id,
        u.full_name as user_name,
        m.course_id,
        c.name as course_name,
        m.mock_title,
        m.score,
        m.total_marks,
        m.accuracy_percent,
        m.attempted_at
      FROM user_mock_attempts m
      JOIN users u ON u.id = m.user_id
      LEFT JOIN courses c ON c.id = m.course_id
      ORDER BY m.attempted_at DESC
      LIMIT 8
    `).all();

    sendJson(res, 200, {
      stats: {
        totalUsers,
        verifiedUsers,
        adminCount,
        activeSessions,
        totalCourses,
        activeCourses,
        totalSubjects,
        totalTopics,
        totalResources,
        totalEnrollments,
        completedResources,
        totalMockAttempts: mockAttempts + ragMockResults,
        avgMockAccuracy: avgMockAccuracyRow?.avg_acc !== null && avgMockAccuracyRow?.avg_acc !== undefined
          ? Number(avgMockAccuracyRow.avg_acc.toFixed(1))
          : null,
        videosTotal,
        videosCompleted,
        ragChunks,
      },
      blogs: blogStats,
      courseBreakdown,
      recentUsers,
      recentMocks,
    });
    return true;
  }

  // ── 2. Students / Users Management ───────────────────────────────────────
  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const roleFilter = (urlObj.searchParams.get('role') || '').trim();
    const courseFilter = (urlObj.searchParams.get('courseId') || '').trim();
    const verifiedFilter = (urlObj.searchParams.get('verified') || '').trim();
    const limit = Math.max(1, Math.min(200, Number(urlObj.searchParams.get('limit')) || 100));
    const offset = Math.max(0, Number(urlObj.searchParams.get('offset')) || 0);

    const conditions = [];
    const params = [];

    if (q) {
      conditions.push('(LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(COALESCE(u.institution, \'\')) LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (roleFilter && ALLOWED_ROLES.has(roleFilter)) {
      conditions.push('u.role = ?');
      params.push(roleFilter);
    }
    if (verifiedFilter === 'true') {
      conditions.push('u.is_verified = 1');
    } else if (verifiedFilter === 'false') {
      conditions.push('u.is_verified = 0');
    }
    if (courseFilter) {
      conditions.push('EXISTS (SELECT 1 FROM user_course_enrollments e WHERE e.user_id = u.id AND e.course_id = ?)');
      params.push(courseFilter);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = Number(db.prepare(`SELECT COUNT(*) as cnt FROM users u ${where}`).get(...params)?.cnt || 0);

    const rows = db.prepare(`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.role,
        u.avatar_url,
        u.education_level,
        u.current_class_or_semester,
        u.institution,
        u.country,
        u.preferred_language,
        u.is_verified,
        u.created_at,
        u.updated_at,
        ulp.primary_course_id,
        ulp.active_course_id,
        ulp.preparation_level,
        ulp.target_year,
        ulp.onboarding_completed,
        c.name as active_course_name,
        (SELECT COUNT(*) FROM user_course_enrollments e WHERE e.user_id = u.id) as enrollments_count,
        (SELECT COUNT(*) FROM user_learning_progress p WHERE p.user_id = u.id AND p.status = 'completed') as resources_completed,
        (SELECT COUNT(*) FROM user_learning_progress p WHERE p.user_id = u.id AND p.status = 'in_progress') as resources_in_progress,
        (SELECT COUNT(*) FROM user_mock_attempts m WHERE m.user_id = u.id) as mock_attempts,
        (SELECT AVG(m.accuracy_percent) FROM user_mock_attempts m WHERE m.user_id = u.id) as avg_accuracy,
        (SELECT COUNT(*) FROM rag_mock_results r WHERE r.user_id = u.id) as ai_mock_attempts,
        (SELECT COUNT(*) FROM user_video_progress v WHERE v.user_id = u.id AND v.completed = 1) as videos_completed,
        (SELECT COUNT(*) FROM user_study_planner_tasks t WHERE t.user_id = u.id AND t.is_completed = 1) as tasks_completed,
        (SELECT COUNT(*) FROM user_study_planner_tasks t WHERE t.user_id = u.id) as tasks_total,
        (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) as active_sessions
      FROM users u
      LEFT JOIN user_learning_profiles ulp ON ulp.user_id = u.id
      LEFT JOIN courses c ON c.id = ulp.active_course_id
      ${where}
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `).all(now(), ...params, limit, offset);

    sendJson(res, 200, {
      total,
      limit,
      offset,
      users: rows.map((u) => ({
        id: u.id,
        fullName: u.full_name,
        email: u.email,
        role: u.role,
        avatarUrl: u.avatar_url || null,
        educationLevel: u.education_level || null,
        currentClassOrSemester: u.current_class_or_semester || null,
        institution: u.institution || null,
        country: u.country || 'India',
        preferredLanguage: u.preferred_language || 'English',
        isVerified: Boolean(u.is_verified),
        createdAt: u.created_at,
        updatedAt: u.updated_at,
        primaryCourseId: u.primary_course_id || null,
        activeCourseId: u.active_course_id || null,
        activeCourseName: u.active_course_name || null,
        preparationLevel: u.preparation_level || null,
        targetYear: u.target_year || null,
        onboardingCompleted: Boolean(u.onboarding_completed),
        enrollmentsCount: Number(u.enrollments_count || 0),
        resourcesCompleted: Number(u.resources_completed || 0),
        resourcesInProgress: Number(u.resources_in_progress || 0),
        mockAttempts: Number(u.mock_attempts || 0) + Number(u.ai_mock_attempts || 0),
        avgAccuracy: u.avg_accuracy !== null && u.avg_accuracy !== undefined ? Number(u.avg_accuracy.toFixed(1)) : null,
        videosCompleted: Number(u.videos_completed || 0),
        tasksCompleted: Number(u.tasks_completed || 0),
        tasksTotal: Number(u.tasks_total || 0),
        activeSessions: Number(u.active_sessions || 0),
      })),
    });
    return true;
  }

  const userEnrollDeleteMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/enroll\/([^/]+)$/);
  if (userEnrollDeleteMatch && req.method === 'DELETE') {
    const userId = decodeURIComponent(userEnrollDeleteMatch[1]);
    const courseId = decodeURIComponent(userEnrollDeleteMatch[2]);
    db.prepare('DELETE FROM user_course_enrollments WHERE user_id = ? AND course_id = ?').run(userId, courseId);
    sendJson(res, 200, { success: true });
    return true;
  }

  const userActionMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/(enroll|revoke-sessions)$/);
  if (userActionMatch && req.method === 'POST') {
    const userId = decodeURIComponent(userActionMatch[1]);
    const action = userActionMatch[2];
    const targetUser = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
    if (!targetUser) {
      sendJson(res, 404, { error: 'User not found.' });
      return true;
    }

    if (action === 'revoke-sessions') {
      deleteAllUserSessions(userId);
      sendJson(res, 200, { success: true, message: 'All active sessions revoked.' });
      return true;
    }

    if (action === 'enroll') {
      const body = await parseJsonBody(req);
      const courseId = String(body.courseId || '').trim();
      const setAsPrimary = Boolean(body.setAsPrimary);
      const course = db.prepare('SELECT id, name FROM courses WHERE id = ?').get(courseId);
      if (!course) {
        sendJson(res, 404, { error: 'Course not found.' });
        return true;
      }

      const existing = db.prepare('SELECT id FROM user_course_enrollments WHERE user_id = ? AND course_id = ?').get(userId, courseId);
      const ts = now();
      if (setAsPrimary) {
        db.prepare("UPDATE user_course_enrollments SET is_primary = 0, enrollment_type = 'secondary' WHERE user_id = ?").run(userId);
      }
      if (existing) {
        db.prepare("UPDATE user_course_enrollments SET status = 'active', is_primary = ?, enrollment_type = ? WHERE id = ?")
          .run(setAsPrimary ? 1 : 0, setAsPrimary ? 'primary' : 'secondary', existing.id);
      } else {
        db.prepare(`
          INSERT INTO user_course_enrollments (id, user_id, course_id, enrollment_type, is_primary, selected_subjects, status, enrolled_at)
          VALUES (?, ?, ?, ?, ?, '[]', 'active', ?)
        `).run('uce_' + crypto.randomUUID(), userId, courseId, setAsPrimary ? 'primary' : 'secondary', setAsPrimary ? 1 : 0, ts);
      }

      const profile = db.prepare('SELECT id FROM user_learning_profiles WHERE user_id = ?').get(userId);
      if (!profile) {
        db.prepare(`
          INSERT INTO user_learning_profiles (id, user_id, primary_course_id, active_course_id, onboarding_completed, created_at, updated_at)
          VALUES (?, ?, ?, ?, 1, ?, ?)
        `).run('ulp_' + crypto.randomUUID(), userId, courseId, courseId, ts, ts);
      } else if (setAsPrimary) {
        db.prepare('UPDATE user_learning_profiles SET primary_course_id = ?, active_course_id = ?, updated_at = ? WHERE user_id = ?')
          .run(courseId, courseId, ts, userId);
      }

      sendJson(res, 200, { success: true, courseId, courseName: course.name });
      return true;
    }
  }

  const userDetailMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (userDetailMatch) {
    const userId = decodeURIComponent(userDetailMatch[1]);

    if (req.method === 'GET') {
      const u = db.prepare(`
        SELECT id, full_name, email, date_of_birth, age, education_level,
               current_class_or_semester, institution, country, preferred_language,
               role, avatar_url, is_verified, created_at, updated_at
        FROM users WHERE id = ?
      `).get(userId);
      if (!u) {
        sendJson(res, 404, { error: 'Student not found.' });
        return true;
      }

      const learningProfile = db.prepare('SELECT * FROM user_learning_profiles WHERE user_id = ?').get(userId);
      const enrollments = db.prepare(`
        SELECT uce.*, c.name as course_name, c.slug as course_slug, c.category as course_category
        FROM user_course_enrollments uce
        JOIN courses c ON c.id = uce.course_id
        WHERE uce.user_id = ?
        ORDER BY uce.is_primary DESC, uce.enrolled_at ASC
      `).all(userId);

      const resourceProgress = db.prepare(`
        SELECT p.*, lr.title as resource_title, lr.resource_type, c.name as course_name
        FROM user_learning_progress p
        LEFT JOIN learning_resources lr ON lr.id = p.resource_id
        LEFT JOIN courses c ON c.id = p.course_id
        WHERE p.user_id = ?
        ORDER BY COALESCE(p.last_accessed_at, p.completed_at) DESC
        LIMIT 50
      `).all(userId);

      const mockAttempts = db.prepare(`
        SELECT m.*, c.name as course_name
        FROM user_mock_attempts m
        LEFT JOIN courses c ON c.id = m.course_id
        WHERE m.user_id = ?
        ORDER BY m.attempted_at DESC
        LIMIT 30
      `).all(userId);

      const aiMockResults = db.prepare(`
        SELECT r.id, r.test_id, r.course_id, r.score, r.total_questions, r.correct_count, r.time_spent, r.submitted_at,
               t.title as test_title, c.name as course_name
        FROM rag_mock_results r
        LEFT JOIN rag_mock_tests t ON t.id = r.test_id
        LEFT JOIN courses c ON c.id = r.course_id
        WHERE r.user_id = ?
        ORDER BY r.submitted_at DESC
        LIMIT 30
      `).all(userId);

      const plannerTasks = db.prepare(`
        SELECT t.*, c.name as course_name
        FROM user_study_planner_tasks t
        LEFT JOIN courses c ON c.id = t.course_id
        WHERE t.user_id = ?
        ORDER BY t.scheduled_date DESC, t.created_at DESC
        LIMIT 30
      `).all(userId);

      const videoProgress = db.prepare(`
        SELECT v.*, y.title as video_title, y.channel_title, y.duration_seconds
        FROM user_video_progress v
        LEFT JOIN youtube_videos y ON y.id = v.video_id
        WHERE v.user_id = ?
        ORDER BY COALESCE(v.last_watched_at, v.created_at) DESC
        LIMIT 30
      `).all(userId);

      const roadmapProgress = db.prepare(`
        SELECT * FROM user_roadmap_progress
        WHERE user_id = ?
        ORDER BY COALESCE(last_accessed_at, completed_at) DESC
        LIMIT 50
      `).all(userId);

      const activeSessions = Number(
        db.prepare('SELECT COUNT(*) as cnt FROM sessions WHERE user_id = ? AND expires_at > ?').get(userId, now())?.cnt || 0
      );

      sendJson(res, 200, {
        user: {
          id: u.id,
          fullName: u.full_name,
          email: u.email,
          dateOfBirth: u.date_of_birth || null,
          age: u.age || null,
          educationLevel: u.education_level || null,
          currentClassOrSemester: u.current_class_or_semester || null,
          institution: u.institution || null,
          country: u.country || 'India',
          preferredLanguage: u.preferred_language || 'English',
          role: u.role,
          avatarUrl: u.avatar_url || null,
          isVerified: Boolean(u.is_verified),
          createdAt: u.created_at,
          updatedAt: u.updated_at,
          activeSessions,
        },
        learningProfile: learningProfile
          ? {
              primaryCourseId: learningProfile.primary_course_id,
              activeCourseId: learningProfile.active_course_id,
              preparationLevel: learningProfile.preparation_level,
              targetYear: learningProfile.target_year,
              dailyStudyAvailability: learningProfile.daily_study_availability,
              selectedSubjects: safeJsonParse(learningProfile.selected_subjects, []),
              onboardingCompleted: Boolean(learningProfile.onboarding_completed),
            }
          : null,
        enrollments: enrollments.map((e) => ({
          id: e.id,
          courseId: e.course_id,
          courseName: e.course_name,
          courseSlug: e.course_slug,
          courseCategory: e.course_category,
          enrollmentType: e.enrollment_type,
          isPrimary: Boolean(e.is_primary),
          status: e.status,
          enrolledAt: e.enrolled_at,
        })),
        resourceProgress,
        mockAttempts,
        aiMockResults,
        plannerTasks,
        videoProgress,
        roadmapProgress,
      });
      return true;
    }

    if (req.method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      if (!existing) {
        sendJson(res, 404, { error: 'Student not found.' });
        return true;
      }

      const body = await parseJsonBody(req);
      const nextRole = body.role !== undefined ? String(body.role).trim() : existing.role;
      if (!ALLOWED_ROLES.has(nextRole)) {
        sendJson(res, 400, { error: 'Role must be "student" or "admin".' });
        return true;
      }
      if (userId === adminUser.id && nextRole !== 'admin') {
        sendJson(res, 400, { error: 'You cannot remove your own admin role.' });
        return true;
      }

      const nextFullName = body.fullName !== undefined ? String(body.fullName).trim() : existing.full_name;
      if (!nextFullName || nextFullName.length < 2) {
        sendJson(res, 400, { error: 'Full name must be at least 2 characters.' });
        return true;
      }

      const nextVerified = body.isVerified !== undefined ? (body.isVerified ? 1 : 0) : existing.is_verified;
      const nextEducation = body.educationLevel !== undefined ? String(body.educationLevel || '').trim() || null : existing.education_level;
      const nextClass = body.currentClassOrSemester !== undefined ? String(body.currentClassOrSemester || '').trim() || null : existing.current_class_or_semester;
      const nextInstitution = body.institution !== undefined ? String(body.institution || '').trim() || null : existing.institution;
      const nextCountry = body.country !== undefined ? String(body.country || '').trim() || 'India' : existing.country;
      const nextLanguage = body.preferredLanguage !== undefined ? String(body.preferredLanguage || '').trim() || 'English' : existing.preferred_language;

      db.prepare(`
        UPDATE users
        SET full_name = ?, role = ?, is_verified = ?, education_level = ?,
            current_class_or_semester = ?, institution = ?, country = ?,
            preferred_language = ?, updated_at = ?
        WHERE id = ?
      `).run(nextFullName, nextRole, nextVerified, nextEducation, nextClass, nextInstitution, nextCountry, nextLanguage, now(), userId);

      sendJson(res, 200, { success: true, message: 'Student updated.' });
      return true;
    }

    if (req.method === 'DELETE') {
      if (userId === adminUser.id) {
        sendJson(res, 400, { error: 'You cannot delete your own admin account.' });
        return true;
      }
      const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
      if (!existing) {
        sendJson(res, 404, { error: 'Student not found.' });
        return true;
      }
      db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      sendJson(res, 200, { success: true, message: 'Student deleted.' });
      return true;
    }
  }

  // ── 3. Courses CRUD & Structure ──────────────────────────────────────────
  if (pathname === '/api/admin/courses' && req.method === 'GET') {
    const courses = db.prepare(`
      SELECT
        c.*,
        COUNT(DISTINCT cs.id) as subject_count,
        COUNT(DISTINCT ct.id) as topic_count,
        COUNT(DISTINCT lr.id) as resource_count,
        COUNT(DISTINCT uce.user_id) as enrolled_count
      FROM courses c
      LEFT JOIN course_subjects cs ON cs.course_id = c.id
      LEFT JOIN course_topics ct ON ct.course_id = c.id
      LEFT JOIN learning_resources lr ON lr.course_id = c.id
      LEFT JOIN user_course_enrollments uce ON uce.course_id = c.id
      GROUP BY c.id
      ORDER BY c.is_active DESC, c.name ASC
    `).all();
    sendJson(res, 200, { courses });
    return true;
  }

  if (pathname === '/api/admin/courses' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const name = String(body.name || '').trim();
    const rawSlug = String(body.slug || name).trim();
    const slug = slugify(rawSlug);
    const category = String(body.category || '').trim();

    if (!name || !slug || !category) {
      sendJson(res, 400, { error: 'Name, slug, and category are required.' });
      return true;
    }

    const bannerImage = body.bannerImage ? String(body.bannerImage).trim() : null;
    if (bannerImage && !isSafeHttpOrRelativeUrl(bannerImage)) {
      sendJson(res, 400, { error: 'Banner image must be a valid http(s) or relative URL.' });
      return true;
    }

    const existing = db.prepare('SELECT id FROM courses WHERE id = ? OR slug = ?').get(slug, slug);
    if (existing) {
      sendJson(res, 409, { error: 'A course with this slug already exists.' });
      return true;
    }

    db.prepare(`
      INSERT INTO courses (id, name, slug, description, category, icon, banner_image, difficulty_level, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      slug,
      name,
      slug,
      String(body.description || '').trim(),
      category,
      String(body.icon || 'BookOpen').trim(),
      bannerImage,
      String(body.difficultyLevel || 'All Levels').trim(),
      body.isActive === false ? 0 : 1,
      now()
    );

    sendJson(res, 201, { success: true, id: slug, message: 'Course created.' });
    return true;
  }

  const courseStructureMatch = pathname.match(/^\/api\/admin\/courses\/([^/]+)\/structure$/);
  if (courseStructureMatch && req.method === 'GET') {
    const courseId = decodeURIComponent(courseStructureMatch[1]);
    const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
    if (!course) {
      sendJson(res, 404, { error: 'Course not found.' });
      return true;
    }
    const subjects = db.prepare('SELECT * FROM course_subjects WHERE course_id = ? ORDER BY display_order ASC, name ASC').all(courseId);
    const topics = db.prepare('SELECT * FROM course_topics WHERE course_id = ? ORDER BY display_order ASC, name ASC').all(courseId);
    const resources = db.prepare('SELECT * FROM learning_resources WHERE course_id = ? ORDER BY updated_at DESC').all(courseId);
    sendJson(res, 200, { course, subjects, topics, resources });
    return true;
  }

  const courseDetailMatch = pathname.match(/^\/api\/admin\/courses\/([^/]+)$/);
  if (courseDetailMatch) {
    const courseId = decodeURIComponent(courseDetailMatch[1]);
    if (req.method === 'PUT' || req.method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
      if (!existing) {
        sendJson(res, 404, { error: 'Course not found.' });
        return true;
      }
      const body = await parseJsonBody(req);
      const name = body.name !== undefined ? String(body.name).trim() : existing.name;
      const slug = body.slug !== undefined ? slugify(body.slug) : existing.slug;
      const category = body.category !== undefined ? String(body.category).trim() : existing.category;
      const description = body.description !== undefined ? String(body.description).trim() : existing.description;
      const icon = body.icon !== undefined ? String(body.icon).trim() : existing.icon;
      const difficultyLevel = body.difficultyLevel !== undefined ? String(body.difficultyLevel).trim() : existing.difficulty_level;
      const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active;
      const bannerImage = body.bannerImage !== undefined ? (String(body.bannerImage || '').trim() || null) : existing.banner_image;

      if (!name || !slug || !category) {
        sendJson(res, 400, { error: 'Name, slug, and category are required.' });
        return true;
      }
      if (bannerImage && !isSafeHttpOrRelativeUrl(bannerImage)) {
        sendJson(res, 400, { error: 'Banner image must be a valid http(s) or relative URL.' });
        return true;
      }

      db.prepare(`
        UPDATE courses
        SET name = ?, slug = ?, description = ?, category = ?, icon = ?, banner_image = ?, difficulty_level = ?, is_active = ?
        WHERE id = ?
      `).run(name, slug, description, category, icon, bannerImage, difficultyLevel, isActive, courseId);

      sendJson(res, 200, { success: true, message: 'Course updated.' });
      return true;
    }

    if (req.method === 'DELETE') {
      const existing = db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId);
      if (!existing) {
        sendJson(res, 404, { error: 'Course not found.' });
        return true;
      }
      const profileRef = Number(
        db.prepare('SELECT COUNT(*) as cnt FROM user_learning_profiles WHERE primary_course_id = ? OR active_course_id = ?').get(courseId, courseId)?.cnt || 0
      );
      if (profileRef > 0) {
        sendJson(res, 409, {
          error: `Cannot delete this course because ${profileRef} student profile(s) currently reference it. Deactivate it instead.`,
        });
        return true;
      }
      db.prepare('DELETE FROM courses WHERE id = ?').run(courseId);
      sendJson(res, 200, { success: true, message: 'Course deleted.' });
      return true;
    }
  }

  // ── 4. Subjects CRUD ─────────────────────────────────────────────────────
  if (pathname === '/api/admin/subjects' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const courseId = String(body.courseId || '').trim();
    const name = String(body.name || '').trim();
    const slug = slugify(body.slug || name);
    if (!courseId || !name || !slug) {
      sendJson(res, 400, { error: 'Course, name, and slug are required.' });
      return true;
    }
    const id = `sub_${slugify(courseId)}_${slug}_${crypto.randomUUID().slice(0, 6)}`;
    db.prepare(`
      INSERT INTO course_subjects (id, course_id, name, slug, description, display_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, courseId, name, slug, String(body.description || '').trim(), Number(body.displayOrder) || 0);
    sendJson(res, 201, { success: true, id });
    return true;
  }

  const subjectMatch = pathname.match(/^\/api\/admin\/subjects\/([^/]+)$/);
  if (subjectMatch) {
    const subjectId = decodeURIComponent(subjectMatch[1]);
    if (req.method === 'PUT' || req.method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM course_subjects WHERE id = ?').get(subjectId);
      if (!existing) {
        sendJson(res, 404, { error: 'Subject not found.' });
        return true;
      }
      const body = await parseJsonBody(req);
      const name = body.name !== undefined ? String(body.name).trim() : existing.name;
      const slug = body.slug !== undefined ? slugify(body.slug) : existing.slug;
      const description = body.description !== undefined ? String(body.description).trim() : existing.description;
      const displayOrder = body.displayOrder !== undefined ? Number(body.displayOrder) || 0 : existing.display_order;
      if (!name || !slug) {
        sendJson(res, 400, { error: 'Name and slug are required.' });
        return true;
      }
      db.prepare('UPDATE course_subjects SET name = ?, slug = ?, description = ?, display_order = ? WHERE id = ?')
        .run(name, slug, description, displayOrder, subjectId);
      sendJson(res, 200, { success: true });
      return true;
    }
    if (req.method === 'DELETE') {
      db.prepare('DELETE FROM course_subjects WHERE id = ?').run(subjectId);
      sendJson(res, 200, { success: true });
      return true;
    }
  }

  // ── 5. Topics CRUD ───────────────────────────────────────────────────────
  if (pathname === '/api/admin/topics' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const courseId = String(body.courseId || '').trim();
    const subjectId = String(body.subjectId || '').trim();
    const name = String(body.name || '').trim();
    const slug = slugify(body.slug || name);
    if (!courseId || !subjectId || !name || !slug) {
      sendJson(res, 400, { error: 'Course, subject, name, and slug are required.' });
      return true;
    }
    const id = `top_${slug}_${crypto.randomUUID().slice(0, 6)}`;
    db.prepare(`
      INSERT INTO course_topics (id, subject_id, course_id, name, slug, description, display_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, subjectId, courseId, name, slug, String(body.description || '').trim(), Number(body.displayOrder) || 0);
    sendJson(res, 201, { success: true, id });
    return true;
  }

  const topicMatch = pathname.match(/^\/api\/admin\/topics\/([^/]+)$/);
  if (topicMatch) {
    const topicId = decodeURIComponent(topicMatch[1]);
    if (req.method === 'PUT' || req.method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM course_topics WHERE id = ?').get(topicId);
      if (!existing) {
        sendJson(res, 404, { error: 'Topic not found.' });
        return true;
      }
      const body = await parseJsonBody(req);
      const name = body.name !== undefined ? String(body.name).trim() : existing.name;
      const slug = body.slug !== undefined ? slugify(body.slug) : existing.slug;
      const description = body.description !== undefined ? String(body.description).trim() : existing.description;
      const displayOrder = body.displayOrder !== undefined ? Number(body.displayOrder) || 0 : existing.display_order;
      if (!name || !slug) {
        sendJson(res, 400, { error: 'Name and slug are required.' });
        return true;
      }
      db.prepare('UPDATE course_topics SET name = ?, slug = ?, description = ?, display_order = ? WHERE id = ?')
        .run(name, slug, description, displayOrder, topicId);
      sendJson(res, 200, { success: true });
      return true;
    }
    if (req.method === 'DELETE') {
      db.prepare('DELETE FROM course_topics WHERE id = ?').run(topicId);
      sendJson(res, 200, { success: true });
      return true;
    }
  }

  // ── 6. Learning Resources CRUD ───────────────────────────────────────────
  if (pathname === '/api/admin/resources' && req.method === 'GET') {
    const courseId = (urlObj.searchParams.get('courseId') || '').trim();
    const subjectId = (urlObj.searchParams.get('subjectId') || '').trim();
    const typeFilter = (urlObj.searchParams.get('type') || '').trim();
    const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();

    const conditions = [];
    const params = [];
    if (courseId) { conditions.push('lr.course_id = ?'); params.push(courseId); }
    if (subjectId) { conditions.push('lr.subject_id = ?'); params.push(subjectId); }
    if (typeFilter && ALLOWED_RESOURCE_TYPES.has(typeFilter)) { conditions.push('lr.resource_type = ?'); params.push(typeFilter); }
    if (q) {
      conditions.push('(LOWER(lr.title) LIKE ? OR LOWER(COALESCE(lr.description, \'\')) LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const resources = db.prepare(`
      SELECT lr.*, c.name as course_name, cs.name as subject_name, ct.name as topic_name
      FROM learning_resources lr
      LEFT JOIN courses c ON c.id = lr.course_id
      LEFT JOIN course_subjects cs ON cs.id = lr.subject_id
      LEFT JOIN course_topics ct ON ct.id = lr.topic_id
      ${where}
      ORDER BY lr.updated_at DESC
      LIMIT 300
    `).all(...params);
    sendJson(res, 200, { resources });
    return true;
  }

  if (pathname === '/api/admin/resources' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const {
      courseId,
      subjectId,
      topicId,
      title,
      description,
      resourceType,
      content,
      fileUrl,
      videoUrl,
      difficulty,
      visibility = 'course_only',
    } = body;

    if (!courseId) {
      sendJson(res, 400, { error: 'A valid courseId association is strictly required.' });
      return true;
    }
    if (!title || !resourceType || !ALLOWED_RESOURCE_TYPES.has(resourceType)) {
      sendJson(res, 400, { error: 'Title and a valid resourceType are required.' });
      return true;
    }
    if ((fileUrl && !isSafeHttpOrRelativeUrl(fileUrl)) || (videoUrl && !isSafeHttpOrRelativeUrl(videoUrl))) {
      sendJson(res, 400, { error: 'File and video URLs must be valid http(s) or relative links.' });
      return true;
    }

    const validVisibility = visibility === 'all_courses' ? 'all_courses' : 'course_only';
    const id = 'res_' + crypto.randomUUID();
    const ts = now();

    db.prepare(`
      INSERT INTO learning_resources (
        id, course_id, subject_id, topic_id, title, description, resource_type,
        content, file_url, video_url, difficulty, visibility, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(courseId).trim(),
      subjectId ? String(subjectId).trim() : null,
      topicId ? String(topicId).trim() : null,
      String(title).trim(),
      String(description || '').trim(),
      resourceType,
      String(content || '').trim(),
      fileUrl ? String(fileUrl).trim() : null,
      videoUrl ? String(videoUrl).trim() : null,
      String(difficulty || 'Intermediate').trim(),
      validVisibility,
      ts,
      ts
    );

    sendJson(res, 201, { success: true, id, message: 'Resource created.' });
    return true;
  }

  const resourceMatch = pathname.match(/^\/api\/admin\/resources\/([^/]+)$/);
  if (resourceMatch) {
    const resourceId = decodeURIComponent(resourceMatch[1]);
    if (req.method === 'PUT' || req.method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM learning_resources WHERE id = ?').get(resourceId);
      if (!existing) {
        sendJson(res, 404, { error: 'Resource not found.' });
        return true;
      }
      const body = await parseJsonBody(req);
      const resourceType = body.resourceType ?? existing.resource_type;
      if (!ALLOWED_RESOURCE_TYPES.has(resourceType)) {
        sendJson(res, 400, { error: 'Invalid resourceType.' });
        return true;
      }
      const title = body.title !== undefined ? String(body.title).trim() : existing.title;
      if (!title) {
        sendJson(res, 400, { error: 'Title is required.' });
        return true;
      }
      const fileUrl = body.fileUrl !== undefined ? (String(body.fileUrl || '').trim() || null) : existing.file_url;
      const videoUrl = body.videoUrl !== undefined ? (String(body.videoUrl || '').trim() || null) : existing.video_url;
      if ((fileUrl && !isSafeHttpOrRelativeUrl(fileUrl)) || (videoUrl && !isSafeHttpOrRelativeUrl(videoUrl))) {
        sendJson(res, 400, { error: 'File and video URLs must be valid http(s) or relative links.' });
        return true;
      }
      const visibility = body.visibility !== undefined
        ? (body.visibility === 'all_courses' ? 'all_courses' : 'course_only')
        : existing.visibility;

      db.prepare(`
        UPDATE learning_resources
        SET course_id = ?, subject_id = ?, topic_id = ?, title = ?, description = ?,
            resource_type = ?, content = ?, file_url = ?, video_url = ?,
            difficulty = ?, visibility = ?, updated_at = ?
        WHERE id = ?
      `).run(
        body.courseId !== undefined ? String(body.courseId).trim() : existing.course_id,
        body.subjectId !== undefined ? (String(body.subjectId || '').trim() || null) : existing.subject_id,
        body.topicId !== undefined ? (String(body.topicId || '').trim() || null) : existing.topic_id,
        title,
        body.description !== undefined ? String(body.description).trim() : existing.description,
        resourceType,
        body.content !== undefined ? String(body.content).trim() : existing.content,
        fileUrl,
        videoUrl,
        body.difficulty !== undefined ? String(body.difficulty).trim() : existing.difficulty,
        visibility,
        now(),
        resourceId
      );

      sendJson(res, 200, { success: true, message: 'Resource updated.' });
      return true;
    }

    if (req.method === 'DELETE') {
      db.prepare('DELETE FROM learning_resources WHERE id = ?').run(resourceId);
      sendJson(res, 200, { success: true, message: 'Resource deleted.' });
      return true;
    }
  }

  // ── 7. Blogs CRUD & Moderation ───────────────────────────────────────────
  if (pathname === '/api/admin/blogs' && req.method === 'GET') {
    const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const status = (urlObj.searchParams.get('status') || '').trim();
    const audience = (urlObj.searchParams.get('audience') || '').trim();

    let posts = getLocalPosts();
    if (q) {
      posts = posts.filter((p) =>
        [p.title, p.excerpt, p.category, p.subject, p.author?.name, (p.tags || []).join(' ')]
          .some((field) => String(field || '').toLowerCase().includes(q))
      );
    }
    if (status && ALLOWED_BLOG_STATUSES.has(status)) {
      posts = posts.filter((p) => (p.status || 'approved') === status);
    }
    if (audience && ALLOWED_BLOG_AUDIENCES.has(audience)) {
      posts = posts.filter((p) => p.audience === audience);
    }

    sendJson(res, 200, { total: posts.length, posts });
    return true;
  }

  if (pathname === '/api/admin/blogs' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const { post, error } = buildBlogPayload(body);
    if (error) {
      sendJson(res, 400, { error });
      return true;
    }
    const { post: saved, posts } = await addOrUpdatePost(post, { preserveStatus: true });
    sendJson(res, 201, { success: true, post: saved, total: posts.length });
    return true;
  }

  const blogMatch = pathname.match(/^\/api\/admin\/blogs\/([^/]+)$/);
  if (blogMatch) {
    const blogId = decodeURIComponent(blogMatch[1]);
    if (req.method === 'PUT' || req.method === 'PATCH') {
      const existing = getLocalPosts().find((p) => p.id === blogId);
      if (!existing) {
        sendJson(res, 404, { error: 'Blog post not found.' });
        return true;
      }
      const body = await parseJsonBody(req);
      const { post, error } = buildBlogPayload(body, existing);
      if (error) {
        sendJson(res, 400, { error });
        return true;
      }
      const { post: saved } = await addOrUpdatePost(post, { preserveStatus: true });
      sendJson(res, 200, { success: true, post: saved });
      return true;
    }
    if (req.method === 'DELETE') {
      const updated = await removePost(blogId);
      sendJson(res, 200, { success: true, id: blogId, total: updated.length });
      return true;
    }
  }

  // ── 8. Platform Progress & Analytics ─────────────────────────────────────
  if (pathname === '/api/admin/progress' && req.method === 'GET') {
    const courseFilter = (urlObj.searchParams.get('courseId') || '').trim();
    const courseWhere = courseFilter ? 'WHERE c.id = ?' : '';
    const courseParams = courseFilter ? [courseFilter] : [];

    const courseMetrics = db.prepare(`
      SELECT
        c.id,
        c.name,
        c.slug,
        COUNT(DISTINCT uce.user_id) as enrolled_students,
        COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.id END) as resources_completed,
        COUNT(DISTINCT m.id) as mock_attempts,
        AVG(m.accuracy_percent) as avg_accuracy,
        COUNT(DISTINCT r.id) as ai_mock_attempts,
        COUNT(DISTINCT CASE WHEN t.is_completed = 1 THEN t.id END) as tasks_completed,
        COUNT(DISTINCT t.id) as tasks_total
      FROM courses c
      LEFT JOIN user_course_enrollments uce ON uce.course_id = c.id
      LEFT JOIN user_learning_progress p ON p.course_id = c.id
      LEFT JOIN user_mock_attempts m ON m.course_id = c.id
      LEFT JOIN rag_mock_results r ON r.course_id = c.id
      LEFT JOIN user_study_planner_tasks t ON t.course_id = c.id
      ${courseWhere}
      GROUP BY c.id
      ORDER BY enrolled_students DESC, c.name ASC
    `).all(...courseParams).map((row) => ({
      ...row,
      avg_accuracy: row.avg_accuracy !== null && row.avg_accuracy !== undefined ? Number(row.avg_accuracy.toFixed(1)) : null,
    }));

    const leaderboard = db.prepare(`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.avatar_url,
        c.name as active_course_name,
        COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.id END) as resources_completed,
        COUNT(DISTINCT CASE WHEN v.completed = 1 THEN v.id END) as videos_completed,
        COUNT(DISTINCT m.id) as mock_attempts,
        AVG(m.accuracy_percent) as avg_accuracy,
        COUNT(DISTINCT CASE WHEN t.is_completed = 1 THEN t.id END) as tasks_completed
      FROM users u
      LEFT JOIN user_learning_profiles ulp ON ulp.user_id = u.id
      LEFT JOIN courses c ON c.id = ulp.active_course_id
      LEFT JOIN user_learning_progress p ON p.user_id = u.id
      LEFT JOIN user_video_progress v ON v.user_id = u.id
      LEFT JOIN user_mock_attempts m ON m.user_id = u.id
      LEFT JOIN user_study_planner_tasks t ON t.user_id = u.id
      ${courseFilter ? 'WHERE ulp.active_course_id = ?' : ''}
      GROUP BY u.id
      ORDER BY (resources_completed + videos_completed + mock_attempts * 2 + tasks_completed) DESC, u.created_at DESC
      LIMIT 25
    `).all(...courseParams).map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      avatarUrl: row.avatar_url || null,
      activeCourseName: row.active_course_name || null,
      resourcesCompleted: Number(row.resources_completed || 0),
      videosCompleted: Number(row.videos_completed || 0),
      mockAttempts: Number(row.mock_attempts || 0),
      avgAccuracy: row.avg_accuracy !== null && row.avg_accuracy !== undefined ? Number(row.avg_accuracy.toFixed(1)) : null,
      tasksCompleted: Number(row.tasks_completed || 0),
    }));

    const recentAiMocks = db.prepare(`
      SELECT r.id, r.test_id, r.user_id, u.full_name as user_name, c.name as course_name,
             t.title as test_title, r.score, r.total_questions, r.correct_count, r.time_spent, r.submitted_at
      FROM rag_mock_results r
      JOIN users u ON u.id = r.user_id
      LEFT JOIN courses c ON c.id = r.course_id
      LEFT JOIN rag_mock_tests t ON t.id = r.test_id
      ${courseFilter ? 'WHERE r.course_id = ?' : ''}
      ORDER BY r.submitted_at DESC
      LIMIT 20
    `).all(...courseParams);

    const recentMocks = db.prepare(`
      SELECT m.id, m.user_id, u.full_name as user_name, c.name as course_name,
             m.mock_title, m.score, m.total_marks, m.accuracy_percent, m.attempted_at
      FROM user_mock_attempts m
      JOIN users u ON u.id = m.user_id
      LEFT JOIN courses c ON c.id = m.course_id
      ${courseFilter ? 'WHERE m.course_id = ?' : ''}
      ORDER BY m.attempted_at DESC
      LIMIT 20
    `).all(...courseParams);

    sendJson(res, 200, { courseMetrics, leaderboard, recentMocks, recentAiMocks });
    return true;
  }

  // ── 9. Lecture Videos Catalog CRUD ───────────────────────────────────────
  if (pathname === '/api/admin/videos' && req.method === 'GET') {
    const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const examId = (urlObj.searchParams.get('examId') || '').trim();
    const conditions = [];
    const params = [];
    if (q) {
      conditions.push('(LOWER(title) LIKE ? OR LOWER(COALESCE(channel_title, \'\')) LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (examId) {
      conditions.push('exam_ids LIKE ?');
      params.push(`%"${examId}"%`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const videos = db.prepare(`
      SELECT v.*,
        (SELECT COUNT(*) FROM user_video_progress p WHERE p.video_id = v.id AND p.completed = 1) as completions
      FROM youtube_videos v
      ${where}
      ORDER BY v.quality_score DESC, v.created_at DESC
      LIMIT 100
    `).all(...params).map((v) => ({
      ...v,
      exam_ids: safeJsonParse(v.exam_ids, []),
      subject_ids: safeJsonParse(v.subject_ids, []),
      topic_tags: safeJsonParse(v.topic_tags, []),
      roadmap_node_ids: safeJsonParse(v.roadmap_node_ids, []),
    }));
    sendJson(res, 200, { videos });
    return true;
  }

  const videoMatch = pathname.match(/^\/api\/admin\/videos\/([^/]+)$/);
  if (videoMatch) {
    const videoId = decodeURIComponent(videoMatch[1]);
    if (req.method === 'DELETE') {
      db.prepare('DELETE FROM youtube_videos WHERE id = ?').run(videoId);
      sendJson(res, 200, { success: true });
      return true;
    }
    if (req.method === 'PATCH' || req.method === 'PUT') {
      const existing = db.prepare('SELECT * FROM youtube_videos WHERE id = ?').get(videoId);
      if (!existing) {
        sendJson(res, 404, { error: 'Video not found.' });
        return true;
      }
      const body = await parseJsonBody(req);
      const title = body.title !== undefined ? String(body.title).trim() : existing.title;
      const qualityScore = body.qualityScore !== undefined ? Math.max(0, Math.min(1, Number(body.qualityScore))) : existing.quality_score;
      const isLecture = body.isLecture !== undefined ? (body.isLecture ? 1 : 0) : existing.is_lecture;
      db.prepare('UPDATE youtube_videos SET title = ?, quality_score = ?, is_lecture = ?, updated_at = ? WHERE id = ?')
        .run(title, qualityScore, isLecture, now(), videoId);
      sendJson(res, 200, { success: true });
      return true;
    }
  }

  sendJson(res, 404, { error: `Admin endpoint not found: ${pathname}` });
  return true;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate the database and disable optional external services before the
// server modules load. No real credentials are used anywhere in this file.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'technoedu-auth-'));
process.env.TECHNOEDU_DB_PATH = path.join(tmpDir, 'auth-test.db');
process.env.TECHNOEDU_SUPPRESS_ENV_WARNINGS = '1';
process.env.NODE_ENV = 'test';
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.VITE_GOOGLE_CLIENT_ID;
delete process.env.EMAIL_PROVIDER_API_KEY;
delete process.env.EMAIL_FROM;

const { createApiRequestHandler } = await import('../../server/apiMiddleware.mjs');
const { getDb } = await import('../../server/db.mjs');

const handler = createApiRequestHandler();
let ipCounter = 0;

async function call(method, url, { body, headers = {}, ip } = {}) {
  const req = {
    method,
    url,
    headers: {
      host: 'localhost:3000',
      'x-forwarded-for': ip || `10.0.0.${++ipCounter}`,
      ...headers,
    },
    body,
    socket: {},
  };
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    end(chunk) {
      if (chunk) this.body += String(chunk);
    },
  };
  await handler(req, res, () => {
    res.statusCode = 404;
  });
  let json = null;
  try {
    json = JSON.parse(res.body);
  } catch {
    // leave null for empty bodies
  }
  return { status: res.statusCode, headers: res.headers, json };
}

const EMAIL = 'student@example.com';
const PASSWORD = 'correct-horse-8';
let sessionToken = null;

test('signup rejects short passwords and creates a verified local account', async () => {
  const weak = await call('POST', '/api/auth/signup', {
    body: { name: 'Test Student', email: EMAIL, password: 'short' },
  });
  assert.equal(weak.status, 400);

  const ok = await call('POST', '/api/auth/signup', {
    body: { name: 'Test Student', email: EMAIL, password: PASSWORD },
  });
  assert.equal(ok.status, 201);
  assert.ok(ok.json.token, 'signup returns a session token');
  assert.equal(ok.json.user.email, EMAIL);
  sessionToken = ok.json.token;

  // Only the hash of the session token is stored at rest.
  const row = getDb().prepare('SELECT token FROM sessions LIMIT 1').get();
  assert.notEqual(row.token, sessionToken);
  assert.equal(
    row.token,
    crypto.createHash('sha256').update(sessionToken).digest('hex')
  );
});

test('verify-email on an already-verified account never mints a session', async () => {
  const res = await call('POST', '/api/auth/verify-email', {
    body: { email: EMAIL, code: '000000' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.alreadyVerified, true);
  assert.equal(res.json.token, undefined, 'no token may be issued without proof of ownership');
  assert.equal(res.headers['set-cookie'], undefined);
});

test('login, /me and protected routes enforce authentication', async () => {
  const wrong = await call('POST', '/api/auth/login', {
    body: { email: EMAIL, password: 'wrong-password' },
  });
  assert.equal(wrong.status, 401);

  const ok = await call('POST', '/api/auth/login', {
    body: { email: EMAIL, password: PASSWORD },
  });
  assert.equal(ok.status, 200);
  sessionToken = ok.json.token;

  const me = await call('GET', '/api/auth/me', {
    headers: { authorization: `Bearer ${sessionToken}` },
  });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.email, EMAIL);

  const anon = await call('GET', '/api/auth/me');
  assert.equal(anon.status, 401);

  // The frontend cookie-session sentinel is not a credential.
  const sentinel = await call('GET', '/api/auth/me', {
    headers: { authorization: 'Bearer cookie-session' },
  });
  assert.equal(sentinel.status, 401);

  const courses = await call('GET', '/api/courses');
  assert.equal(courses.status, 401);
});

test('google sign-in is unavailable (503) when no client id is configured', async () => {
  const res = await call('POST', '/api/auth/google', { body: {} });
  assert.equal(res.status, 503);
});

test('CORS reflects only trusted origins', async () => {
  const evil = await call('GET', '/api/auth/config', {
    headers: { origin: 'https://evil.example.com' },
  });
  assert.equal(evil.headers['access-control-allow-origin'], undefined);

  const local = await call('GET', '/api/auth/config', {
    headers: { origin: 'http://localhost:5173' },
  });
  assert.equal(local.headers['access-control-allow-origin'], 'http://localhost:5173');
  assert.equal(local.headers['access-control-allow-credentials'], 'true');
});

test('malformed and oversized JSON bodies get 400/413, not 500', async () => {
  const bad = await call('POST', '/api/auth/login', { body: '{not json' });
  assert.equal(bad.status, 400);

  const big = await call('POST', '/api/auth/login', {
    body: JSON.stringify({ email: EMAIL, password: 'x'.repeat(1024 * 1024) }),
  });
  assert.equal(big.status, 413);
});

test('forgot-password is enumeration-safe and reset rejects bad tokens', async () => {
  const unknown = await call('POST', '/api/auth/forgot-password', {
    body: { email: 'nobody@example.com' },
  });
  assert.equal(unknown.status, 200);

  const badReset = await call('POST', '/api/auth/reset-password', {
    body: { token: 'deadbeef'.repeat(8), password: 'new-password-8' },
  });
  assert.equal(badReset.status, 400);
});

test('logout invalidates the session', async () => {
  const out = await call('POST', '/api/auth/logout', {
    headers: { authorization: `Bearer ${sessionToken}` },
  });
  assert.equal(out.status, 200);

  const me = await call('GET', '/api/auth/me', {
    headers: { authorization: `Bearer ${sessionToken}` },
  });
  assert.equal(me.status, 401);
});

test('login attempts are rate limited per IP', async () => {
  const ip = '10.9.9.9';
  let lastStatus = 0;
  for (let i = 0; i < 16; i++) {
    const res = await call('POST', '/api/auth/login', {
      body: { email: EMAIL, password: 'wrong-password' },
      ip,
    });
    lastStatus = res.status;
  }
  assert.equal(lastStatus, 429);
});

test('blog deletion is admin-only for signed-in students', async () => {
  const login = await call('POST', '/api/auth/login', {
    body: { email: EMAIL, password: PASSWORD },
  });
  assert.equal(login.status, 200);
  const del = await call('DELETE', '/api/blogs?id=some-post', {
    headers: { authorization: `Bearer ${login.json.token}` },
  });
  assert.equal(del.status, 403);
});

test('refresh preserves a short remember-me-off session lifetime', async () => {
  const login = await call('POST', '/api/auth/login', {
    body: { email: EMAIL, password: PASSWORD, rememberMe: false },
  });
  assert.equal(login.status, 200);
  const refreshed = await call('POST', '/api/auth/refresh', {
    headers: { authorization: `Bearer ${login.json.token}` },
  });
  assert.equal(refreshed.status, 200);
  const days = (new Date(refreshed.json.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
  assert.ok(days <= 1.1, `expected ~1 day, got ${days}`);
});

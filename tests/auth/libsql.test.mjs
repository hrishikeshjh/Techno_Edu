import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Exercise the hosted-libSQL code path (getDbAsync -> @libsql/client) against
// a local file: database. This is the same client and query layer used with
// Turso in production; only the transport differs. No real credentials.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'technoedu-libsql-'));
process.env.TURSO_DATABASE_URL = `file:${path.join(tmpDir, 'libsql-test.db')}`;
process.env.TURSO_AUTH_TOKEN = 'local-test-token';
process.env.TECHNOEDU_SUPPRESS_ENV_WARNINGS = '1';
process.env.NODE_ENV = 'test';
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.VITE_GOOGLE_CLIENT_ID;
delete process.env.EMAIL_PROVIDER_API_KEY;
delete process.env.EMAIL_FROM;

const { createApiRequestHandler } = await import('../../server/apiMiddleware.mjs');
const { isRemoteDbConfigured } = await import('../../server/db.mjs');

const handler = createApiRequestHandler();
let ipCounter = 0;

async function call(method, url, { body, headers = {} } = {}) {
  const req = {
    method,
    url,
    headers: {
      host: 'localhost:3000',
      'x-forwarded-for': `10.1.0.${++ipCounter}`,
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

const EMAIL = 'libsql@example.com';
const PASSWORD = 'correct-horse-8';

test('libSQL path: schema+seed initialise, signup/login/me/courses work', async () => {
  assert.equal(isRemoteDbConfigured(), true);

  const anon = await call('GET', '/api/auth/me');
  assert.equal(anon.status, 401);

  const signup = await call('POST', '/api/auth/signup', {
    body: { name: 'Libsql User', email: EMAIL, password: PASSWORD },
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.json.token);
  assert.equal(signup.json.user.email, EMAIL);

  const login = await call('POST', '/api/auth/login', {
    body: { email: EMAIL, password: PASSWORD },
  });
  assert.equal(login.status, 200);

  const me = await call('GET', '/api/auth/me', {
    headers: { authorization: `Bearer ${login.json.token}` },
  });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.email, EMAIL);

  // Seed data must have been created in the hosted database too.
  const courses = await call('GET', '/api/courses', {
    headers: { authorization: `Bearer ${login.json.token}` },
  });
  assert.equal(courses.status, 200);
  assert.ok(courses.json.courses.length >= 8, 'seed courses exist');

  // The takeover regression must hold on the libSQL path as well.
  const verify = await call('POST', '/api/auth/verify-email', {
    body: { email: EMAIL, code: '000000' },
  });
  assert.equal(verify.status, 200);
  assert.equal(verify.json.alreadyVerified, true);
  assert.equal(verify.json.token, undefined);
});

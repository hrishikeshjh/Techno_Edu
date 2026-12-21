import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'technoedu-admin-'));
const blogsFile = path.join(tmpDir, 'posts.json');
fs.writeFileSync(blogsFile, '[]', 'utf-8');

process.env.TECHNOEDU_DB_PATH = path.join(tmpDir, 'admin-test.db');
process.env.TECHNOEDU_BLOGS_PATH = blogsFile;
process.env.TECHNOEDU_SUPPRESS_ENV_WARNINGS = '1';
process.env.TECHNOEDU_SKIP_ENV_FILES = '1';
process.env.NODE_ENV = 'test';
process.env.ADMIN_EMAILS = 'admin@example.com';
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.VITE_GOOGLE_CLIENT_ID;
delete process.env.EMAIL_PROVIDER_API_KEY;
delete process.env.EMAIL_FROM;
delete process.env.CLOUDFLARE_ACCOUNT_ID;
delete process.env.R2_ACCESS_KEY_ID;
delete process.env.R2_SECRET_ACCESS_KEY;

const { createApiRequestHandler } = await import('../../server/apiMiddleware.mjs');
const handler = createApiRequestHandler();
let ipCounter = 0;

async function call(method, url, { body, token } = {}) {
  const headers = {
    host: 'localhost:3000',
    'x-forwarded-for': `10.1.0.${++ipCounter}`,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
  const req = { method, url, headers, body, socket: {} };
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(chunk) { if (chunk) this.body += String(chunk); },
  };
  await handler(req, res, () => { res.statusCode = 404; });
  let json = null;
  try { json = JSON.parse(res.body); } catch {}
  return { status: res.statusCode, json };
}

let adminToken = '';
let adminId = '';
let studentToken = '';
let studentId = '';

test('admin routes reject anonymous (401) and student (403) callers', async () => {
  const anon = await call('GET', '/api/admin/overview');
  assert.equal(anon.status, 401);

  const studentSignup = await call('POST', '/api/auth/signup', {
    body: { name: 'Regular Student', email: 'student@example.com', password: 'password-123' },
  });
  assert.equal(studentSignup.status, 201);
  studentToken = studentSignup.json.token;
  studentId = studentSignup.json.user.id;
  assert.equal(studentSignup.json.user.role, 'student');

  const forbidden = await call('GET', '/api/admin/overview', { token: studentToken });
  assert.equal(forbidden.status, 403);
});

test('ADMIN_EMAILS grants admin access and overview returns metrics', async () => {
  const adminSignup = await call('POST', '/api/auth/signup', {
    body: { name: 'Site Admin', email: 'admin@example.com', password: 'password-123' },
  });
  assert.equal(adminSignup.status, 201);
  adminToken = adminSignup.json.token;
  adminId = adminSignup.json.user.id;
  assert.equal(adminSignup.json.user.role, 'admin');

  const ov = await call('GET', '/api/admin/overview', { token: adminToken });
  assert.equal(ov.status, 200);
  assert.equal(ov.json.stats.totalUsers, 2);
  assert.ok(ov.json.stats.totalCourses >= 1);
  assert.equal(ov.json.blogs.total, 0);
});

test('admin can inspect, edit, enroll, and view progress for students with self-guards', async () => {
  const list = await call('GET', '/api/admin/users?q=regular', { token: adminToken });
  assert.equal(list.status, 200);
  assert.equal(list.json.users.length, 1);

  const enroll = await call('POST', `/api/admin/users/${studentId}/enroll`, {
    token: adminToken,
    body: { courseId: 'ugc-net', setAsPrimary: true },
  });
  assert.equal(enroll.status, 200);

  const patch = await call('PATCH', `/api/admin/users/${studentId}`, {
    token: adminToken,
    body: { institution: 'IIT Delhi', educationLevel: 'Postgraduate' },
  });
  assert.equal(patch.status, 200);

  const detail = await call('GET', `/api/admin/users/${studentId}`, { token: adminToken });
  assert.equal(detail.status, 200);
  assert.equal(detail.json.user.institution, 'IIT Delhi');
  assert.equal(detail.json.enrollments.length, 1);
  assert.equal(detail.json.enrollments[0].courseId, 'ugc-net');

  // Cannot demote or delete self
  const selfDemote = await call('PATCH', `/api/admin/users/${adminId}`, {
    token: adminToken,
    body: { role: 'student' },
  });
  assert.equal(selfDemote.status, 400);

  const selfDelete = await call('DELETE', `/api/admin/users/${adminId}`, { token: adminToken });
  assert.equal(selfDelete.status, 400);

  const revoke = await call('POST', `/api/admin/users/${studentId}/revoke-sessions`, { token: adminToken });
  assert.equal(revoke.status, 200);
  const meAfter = await call('GET', '/api/auth/me', { token: studentToken });
  assert.equal(meAfter.status, 401);
});

test('admin can CRUD courses, subjects, topics, and resources', async () => {
  const course = await call('POST', '/api/admin/courses', {
    token: adminToken,
    body: { name: 'Data Science', slug: 'data-science', category: 'Academic learning', description: 'DS track' },
  });
  assert.equal(course.status, 201);
  const courseId = course.json.id;

  const updCourse = await call('PUT', `/api/admin/courses/${courseId}`, {
    token: adminToken,
    body: { name: 'Data Science & ML', isActive: true },
  });
  assert.equal(updCourse.status, 200);

  const subject = await call('POST', '/api/admin/subjects', {
    token: adminToken,
    body: { courseId, name: 'Statistics', slug: 'statistics' },
  });
  assert.equal(subject.status, 201);

  const topic = await call('POST', '/api/admin/topics', {
    token: adminToken,
    body: { courseId, subjectId: subject.json.id, name: 'Probability', slug: 'probability' },
  });
  assert.equal(topic.status, 201);

  const resource = await call('POST', '/api/admin/resources', {
    token: adminToken,
    body: {
      courseId,
      subjectId: subject.json.id,
      topicId: topic.json.id,
      title: 'Probability Notes',
      resourceType: 'notes',
      fileUrl: 'https://example.com/prob.pdf',
    },
  });
  assert.equal(resource.status, 201);

  const badResource = await call('POST', '/api/admin/resources', {
    token: adminToken,
    body: { courseId, title: 'Bad', resourceType: 'notes', fileUrl: 'javascript:alert(1)' },
  });
  assert.equal(badResource.status, 400);

  const structure = await call('GET', `/api/admin/courses/${courseId}/structure`, { token: adminToken });
  assert.equal(structure.status, 200);
  assert.equal(structure.json.subjects.length, 1);
  assert.equal(structure.json.topics.length, 1);
  assert.equal(structure.json.resources.length, 1);

  const delRes = await call('DELETE', `/api/admin/resources/${resource.json.id}`, { token: adminToken });
  assert.equal(delRes.status, 200);
  const delCourse = await call('DELETE', `/api/admin/courses/${courseId}`, { token: adminToken });
  assert.equal(delCourse.status, 200);
});

test('admin can create, moderate, feature, edit, and delete blog posts', async () => {
  const created = await call('POST', '/api/admin/blogs', {
    token: adminToken,
    body: {
      title: 'Mastering Spaced Repetition',
      excerpt: 'How to retain more in less time.',
      category: 'Study Strategies',
      audience: 'students',
      status: 'in_review',
      featured: false,
      tags: 'memory, strategy',
      contentSections: [
        { heading: 'Why it works', body: 'Spacing strengthens recall.\n\nUse active testing.' },
      ],
    },
  });
  assert.equal(created.status, 201);
  const postId = created.json.post.id;
  assert.equal(created.json.post.status, 'in_review');

  const updated = await call('PUT', `/api/admin/blogs/${postId}`, {
    token: adminToken,
    body: { status: 'approved', featured: true, title: 'Mastering Spaced Repetition 2026' },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.post.status, 'approved');
  assert.equal(updated.json.post.featured, true);

  const filtered = await call('GET', '/api/admin/blogs?status=approved&q=2026', { token: adminToken });
  assert.equal(filtered.status, 200);
  assert.equal(filtered.json.total, 1);

  const deleted = await call('DELETE', `/api/admin/blogs/${postId}`, { token: adminToken });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.json.total, 0);
});

test('progress endpoint returns course metrics and student leaderboard', async () => {
  const res = await call('GET', '/api/admin/progress', { token: adminToken });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.json.courseMetrics));
  assert.ok(Array.isArray(res.json.leaderboard));
  assert.equal(res.json.leaderboard.length, 2);
});

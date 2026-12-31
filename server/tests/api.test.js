import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { initDb } from '../src/db/database.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let db;

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function loginAs(email) {
  const { status, data } = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: email, password: 'Password123!' }),
  });
  assert.equal(status, 200);
  return data.token;
}

describe('Digital Campus Notice & Event Aggregator API', () => {
  before(async () => {
    db = await initDb({ forceSqlite: true, sqlitePath: ':memory:', silent: true });
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
    if (db) await db.close();
  });

  it('validates student IDs and rejects duplicates after normalization', async () => {
    let attempt = 0;
    const register = university_id => api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        university_id, full_name: 'Registration Test', password: 'Password123!',
        email: 'registration' + (++attempt) + '@astu.edu.et', department_id: 4,
      }),
    });
    for (const id of [['UGR/99993/16'], 123, null, 'UGR/1234/16', 'UGR/12345/14', 'STF/12345/16']) {
      assert.equal((await register(id)).status, 400);
    }
    for (const id of ['UGR/99991/15', ' ugr/99992/16 ']) {
      const { status, data } = await register(id);
      assert.equal(status, 201);
      assert.equal(data.user.university_id, id.trim().toUpperCase());
      assert.ok(data.token);
    }
    assert.equal((await register('uGr/99992/16')).status, 409);
  });

  it('persists browser sessions without renewing expiry and revokes them on logout', async () => {
    const login = async () => {
      const response = await fetch(baseUrl + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-ASTU-Session': 'cookie' },
        body: JSON.stringify({ identifier: 'student@astu.edu.et', password: 'Password123!' }),
      });
      const data = await response.json();
      assert.equal(response.status, 200);
      assert.equal(data.token, undefined);
      const cookie = response.headers.get('set-cookie');
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /SameSite=Lax/);
      assert.match(cookie, /Expires=/);
      return { headers: { Cookie: cookie.split(';')[0], 'X-ASTU-Session': 'cookie' }, data };
    };
    const first = await login();
    const second = await login();
    const me = await api('/api/auth/me', { headers: first.headers });
    assert.equal(me.data.user.id, first.data.user.id);
    assert.equal(me.data.expiresAt, first.data.expiresAt);
    const logout = await fetch(baseUrl + '/api/auth/logout', { method: 'POST', headers: first.headers });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie'), /1970/);
    assert.equal((await api('/api/auth/me', { headers: first.headers })).status, 401);
    assert.equal((await api('/api/auth/me', { headers: second.headers })).status, 200);
    await db.run('UPDATE browser_sessions SET expires_at = 0 WHERE user_id = ?', [second.data.user.id]);
    assert.equal((await api('/api/auth/me', { headers: second.headers })).status, 401);
  });

  it('public feed only returns published verified announcements', async () => {
    const { status, data } = await api('/api/announcements');
    assert.equal(status, 200);
    assert.ok(data.announcements.length >= 4);
    for (const a of data.announcements) {
      assert.equal(a.status, 'published');
    }
  });

  it('lists the requested colleges and their departments with the CSE program parent', async () => {
    const { status, data } = await api('/api/departments');
    assert.equal(status, 200);

    const expected = {
      CoANS: ['Applied Biology', 'Applied Chemistry', 'Applied Geology', 'Applied Mathematics', 'Applied Physics', 'Pharmacy', 'Industrial Chemistry'],
      CoCEA: ['Architecture', 'Civil Engineering', 'Construction Technology and Management', 'Urban Planning and Design', 'Geomatics Engineering', 'Water Resources Engineering'],
      CoEEC: ['Computer Science and Engineering (CSE)', 'Electronics and Communication Engineering (ECE)', 'Electrical Power and Control Engineering (EPCE)', 'Software Engineering Program'],
      CoMCME: ['Chemical Engineering', 'Materials Science and Engineering', 'Mechanical Design and Manufacturing Engineering'],
    };

    for (const [collegeCode, departmentNames] of Object.entries(expected)) {
      const collegeDepartments = data.departments.filter((department) => department.college_code === collegeCode);
      assert.deepEqual(new Set(collegeDepartments.map((department) => department.name)), new Set(departmentNames));
    }

    const softwareEngineering = data.departments.find((department) => department.code === 'SE');
    assert.equal(softwareEngineering.parent_department_code, 'CSE');
    assert.equal(softwareEngineering.college_code, 'CoEEC');

    const adminToken = await loginAs('admin@astu.edu.et');
    const coans = data.departments.find((department) => department.college_code === 'CoANS');
    const created = await api('/api/departments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Applied Statistics Test',
        code: 'AST-TEST',
        college_id: coans.college_id,
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.department.college_code, 'CoANS');

    const invalidCollege = await api('/api/departments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ name: 'Invalid College Test', code: 'BAD-TEST', college_id: -1 }),
    });
    assert.equal(invalidCollege.status, 400);
  });

  it('prevents students from creating or approving announcements (RBAC)', async () => {
    const studentToken = await loginAs('student@astu.edu.et');
    const publisherToken = await loginAs('publisher@astu.edu.et');

    const createRes = await api('/api/announcements', {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        title: 'Unauthorized Notice',
        description: 'Should be blocked',
        category_id: 1,
        department_id: 1,
      }),
    });
    assert.equal(createRes.status, 403);

    const reviewRes = await api('/api/announcements/5/review', {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ decision: 'approve' }),
    });
    assert.equal(reviewRes.status, 403);

    const publisherReviewRes = await api('/api/announcements/5/review', {
      method: 'POST',
      headers: { Authorization: `Bearer ${publisherToken}` },
      body: JSON.stringify({ decision: 'approve' }),
    });
    assert.equal(publisherReviewRes.status, 403);
  });

  it('provisions publisher and admin demo accounts with distinct roles', async () => {
    const publisher = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'publisher@astu.edu.et', password: 'Password123!' }),
    });
    const admin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'reviewer@astu.edu.et', password: 'Password123!' }),
    });
    assert.equal(publisher.data.user.role, 'publisher');
    assert.equal(admin.data.user.role, 'admin');
  });

  it('rejects legacy roles when creating or updating accounts', async () => {
    const adminToken = await loginAs('admin@astu.edu.et');
    const createRes = await api('/api/users', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        university_id: 'STF/9999/16',
        full_name: 'Legacy Role User',
        email: 'legacy-role@astu.edu.et',
        password: 'Password123!',
        role: 'reviewer',
      }),
    });
    assert.equal(createRes.status, 400);

    const updateRes = await api('/api/users/1', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ role: 'reviewer' }),
    });
    assert.equal(updateRes.status, 400);
  });

  it('requires admin reasons, notifies the author and hides moderated notices', async () => {
    const headersFor = async email => ({ Authorization: `Bearer ${await loginAs(email)}` });
    const admin = await headersFor('admin@astu.edu.et');
    const author = await headersFor('publisher@astu.edu.et');
    const peer = await headersFor('osa.pub@astu.edu.et');
    const student = await headersFor('student@astu.edu.et');
    const post = (path, headers, body) => api(path, { method: 'POST', headers, body: JSON.stringify(body) });
    const inbox = async headers => (await api('/api/notifications', { headers })).data.notifications;

    for (const [route, status] of [['withdraw', 'withdrawn'], ['review', 'rejected']]) {
      const created = await post('/api/announcements', author, {
        title: `Test ${status}`, description: 'Moderation test', category_id: 5,
        department_id: 2, audience_type: 'campus', is_important: true,
      });
      assert.equal(created.status, 201);
      const { id } = created.data.announcement;
      const path = `/api/announcements/${id}`;
      const endpoint = `${path}/${route}`;
      const matches = n => n.announcement_id === id;
      assert.ok((await inbox(student)).some(matches));
      const decision = route === 'review' ? 'reject' : 'withdraw';
      for (const reason of [undefined, '   ', {}]) {
        assert.equal((await post(endpoint, admin, { decision, reason })).status, 400);
      }
      const body = { decision, reason: '  Incorrect date  ' };
      assert.equal((await post(endpoint, peer, body)).status, 403);
      const result = await post(endpoint, admin, body);
      assert.equal(result.status, 200);
      assert.equal(result.data.announcement.status, status);
      assert.equal((await post(endpoint, admin, body)).status, 409);
      for (const headers of [admin, author]) {
        const detail = await api(path, { headers });
        assert.equal(detail.data.announcement.review_note, 'Incorrect date');
      }
      for (const headers of [{}, student, peer]) {
        assert.equal((await api(path, { headers })).status, 403);
        const feed = await api(`/api/announcements?status=${status}`, { headers });
        assert.ok(!feed.data.announcements.some(a => a.id === id));
      }
      assert.ok(!(await inbox(student)).some(matches));
      assert.ok(!(await inbox(peer)).some(matches));
      const updates = (await inbox(author)).filter(matches);
      assert.equal(updates.length, 1);
      assert.match(updates[0].message, /Incorrect date/);
      assert.ok(updates[0].title.toLowerCase().includes(status));
      if (status === 'rejected') {
        const edit = await api(path, { method: 'PATCH', headers: author, body: JSON.stringify({ title: 'Correction' }) });
        assert.equal(edit.data.announcement.status, 'rejected');
        assert.equal((await api(path)).status, 403);
      }
    }
  });

  it('allows publisher to publish directly without admin approval, edit, and trigger notifications', async () => {
    const publisherToken = await loginAs('publisher@astu.edu.et');
    const studentToken = await loginAs('student@astu.edu.et');

    // A publisher creates an important announcement and it publishes immediately without admin approval.
    const submitRes = await api('/api/announcements', {
      method: 'POST',
      headers: { Authorization: `Bearer ${publisherToken}` },
      body: JSON.stringify({
        title: 'Campus Wi-Fi Maintenance Window',
        description: 'Campus network upgrade will occur this Saturday from 08:00 to 12:00.',
        category_id: 5,
        department_id: 2,
        audience_type: 'department',
        audience_department_id: 2,
        is_important: true,
      }),
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.data.announcement.status, 'published');
    assert.ok(submitRes.data.announcement.publication_date);
    const newId = submitRes.data.announcement.id;

    // Student can see it immediately and received a notification right away
    const visibleRes = await api(`/api/announcements/${newId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(visibleRes.status, 200);
    assert.equal(visibleRes.data.announcement.status, 'published');

    const notifRes = await api('/api/notifications', {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.notifications.some((n) => n.announcement_id === newId));

    // Publisher can edit their published announcement directly and keep it published
    const editRes = await api(`/api/announcements/${newId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${publisherToken}` },
      body: JSON.stringify({
        title: 'Campus Wi-Fi Maintenance Window (Updated)',
      }),
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.data.announcement.title, 'Campus Wi-Fi Maintenance Window (Updated)');
    assert.equal(editRes.data.announcement.status, 'published');
  });

  it('limits department and college notices and notifications to their target students', async () => {
    const publisherToken = await loginAs('publisher@astu.edu.et');
    const adminToken = await loginAs('admin@astu.edu.et');
    const studentToken = await loginAs('student@astu.edu.et');
    const departments = (await api('/api/departments')).data.departments;
    const appliedBiology = departments.find((department) => department.code === 'ABIO');
    const coansCollegeId = appliedBiology.college_id;

    const missingAudience = await api('/api/announcements', {
      method: 'POST',
      headers: { Authorization: `Bearer ${publisherToken}` },
      body: JSON.stringify({
        title: 'Audience required',
        description: 'This request must be rejected.',
        category_id: 5,
        department_id: 2,
      }),
    });
    assert.equal(missingAudience.status, 400);

    const otherStudent = await api('/api/users', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        university_id: 'UGR/AUDIENCE/01',
        full_name: 'College Audience Student',
        email: 'college-audience@astu.edu.et',
        password: 'Password123!',
        role: 'student',
        department_id: appliedBiology.id,
      }),
    });
    assert.equal(otherStudent.status, 201);
    const otherStudentToken = await loginAs('college-audience@astu.edu.et');

    const publish = async (title, audience) => {
      const response = await api('/api/announcements', {
        method: 'POST',
        headers: { Authorization: `Bearer ${publisherToken}` },
        body: JSON.stringify({
          title,
          description: `${title} details`,
          category_id: 5,
          department_id: 2,
          is_important: true,
          ...audience,
        }),
      });
      assert.equal(response.status, 201);
      return response.data.announcement;
    };

    const departmentNotice = await publish('CSE target notice', {
      audience_type: 'department',
      audience_department_id: 2,
    });
    const collegeNotice = await publish('CoANS target notice', {
      audience_type: 'college',
      audience_college_id: coansCollegeId,
    });
    const campusNotice = await publish('Campus target notice', { audience_type: 'campus' });
    const departmentNoticeId = departmentNotice.id;
    const collegeNoticeId = collegeNotice.id;
    const campusNoticeId = campusNotice.id;
    assert.equal(departmentNotice.audience_department_name, 'Computer Science and Engineering (CSE)');
    assert.equal(collegeNotice.audience_college_name, appliedBiology.college_name);

    const studentFeed = (await api('/api/announcements', {
      headers: { Authorization: `Bearer ${studentToken}` },
    })).data.announcements;
    const otherStudentFeed = (await api('/api/announcements', {
      headers: { Authorization: `Bearer ${otherStudentToken}` },
    })).data.announcements;
    const ids = (notices) => new Set(notices.map((notice) => notice.id));

    assert.ok(ids(studentFeed).has(departmentNoticeId));
    assert.ok(ids(studentFeed).has(campusNoticeId));
    assert.ok(!ids(studentFeed).has(collegeNoticeId));
    assert.ok(ids(otherStudentFeed).has(collegeNoticeId));
    assert.ok(ids(otherStudentFeed).has(campusNoticeId));
    assert.ok(!ids(otherStudentFeed).has(departmentNoticeId));

    const studentChat = await api('/api/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ question: 'Latest notices', language: 'en', fromPrompt: true }),
    });
    const otherStudentChat = await api('/api/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherStudentToken}` },
      body: JSON.stringify({ question: 'Latest notices', language: 'en', fromPrompt: true }),
    });
    assert.equal(studentChat.status, 201);
    assert.equal(otherStudentChat.status, 201);
    assert.ok(!new Set(studentChat.data.reply.notices.map((notice) => notice.id)).has(collegeNoticeId));
    assert.ok(!new Set(otherStudentChat.data.reply.notices.map((notice) => notice.id)).has(departmentNoticeId));

    const hiddenNotice = await api(`/api/announcements/${departmentNoticeId}`, {
      headers: { Authorization: `Bearer ${otherStudentToken}` },
    });
    assert.equal(hiddenNotice.status, 404);
    assert.equal((await api(`/api/engagement/${departmentNoticeId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })).status, 200);
    assert.equal((await api(`/api/engagement/${departmentNoticeId}`, {
      headers: { Authorization: `Bearer ${otherStudentToken}` },
    })).status, 404);

    const studentNotifications = (await api('/api/notifications', {
      headers: { Authorization: `Bearer ${studentToken}` },
    })).data.notifications;
    const otherStudentNotifications = (await api('/api/notifications', {
      headers: { Authorization: `Bearer ${otherStudentToken}` },
    })).data.notifications;
    assert.ok(studentNotifications.some((notice) => notice.announcement_id === departmentNoticeId));
    assert.ok(studentNotifications.some((notice) => notice.announcement_id === campusNoticeId));
    assert.ok(!studentNotifications.some((notice) => notice.announcement_id === collegeNoticeId));
    assert.ok(otherStudentNotifications.some((notice) => notice.announcement_id === collegeNoticeId));
    assert.ok(otherStudentNotifications.some((notice) => notice.announcement_id === campusNoticeId));
    assert.ok(!otherStudentNotifications.some((notice) => notice.announcement_id === departmentNoticeId));
  });

  it('supports keyword search and department/category filtering', async () => {
    const res = await api('/api/announcements?q=Scholarship&categoryId=3');
    assert.equal(res.status, 200);
    assert.ok(res.data.announcements.length >= 1);
    assert.ok(res.data.announcements.every((a) => a.category_id === 3));
  });

  it('allows admin to view activity logs and stats', async () => {
    const adminToken = await loginAs('admin@astu.edu.et');
    const res = await api('/api/activity', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.data.logs));
    assert.ok(res.data.stats.announcements.published >= 4);
  });

  it('restores Publisher demo roles when upgrading the previous two-role SQLite schema', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astu-role-migration-'));
    const sqlitePath = path.join(tempDir, 'legacy.sqlite');
    const legacy = new DatabaseSync(sqlitePath);
    legacy.exec(`
      CREATE TABLE departments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        code TEXT NOT NULL UNIQUE,
        description TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO departments (name, code) VALUES ('Registrar', 'REG');
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        color TEXT DEFAULT '#2563eb',
        created_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO categories (name, slug) VALUES ('General', 'general');
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        university_id TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('student', 'admin')) DEFAULT 'student',
        department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );
    `);
    const addUser = legacy.prepare(
      'INSERT INTO users (university_id, full_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)'
    );
    addUser.run('STF/1042/14', 'Publisher Demo', 'publisher@astu.edu.et', 'hash', 'admin');
    addUser.run('STF/1102/15', 'Office Publisher Demo', 'osa.pub@astu.edu.et', 'hash', 'admin');
    addUser.run('ADM/0001/10', 'Admin Demo', 'admin@astu.edu.et', 'hash', 'admin');
    legacy.close();

    let migratedDb;
    try {
      migratedDb = await initDb({ forceSqlite: true, sqlitePath, silent: true });
      assert.equal((await migratedDb.get('SELECT role FROM users WHERE email = ?', ['publisher@astu.edu.et'])).role, 'publisher');
      assert.equal((await migratedDb.get('SELECT role FROM users WHERE email = ?', ['osa.pub@astu.edu.et'])).role, 'publisher');
      assert.equal((await migratedDb.get('SELECT role FROM users WHERE email = ?', ['admin@astu.edu.et'])).role, 'admin');
    } finally {
      if (migratedDb) await migratedDb.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

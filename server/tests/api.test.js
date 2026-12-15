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

  it('supports publisher submit -> admin approve -> publish -> notification workflow', async () => {
    const publisherToken = await loginAs('publisher@astu.edu.et');
    const adminToken = await loginAs('admin@astu.edu.et');
    const studentToken = await loginAs('student@astu.edu.et');

    // A publisher submits a new important announcement.
    const submitRes = await api('/api/announcements', {
      method: 'POST',
      headers: { Authorization: `Bearer ${publisherToken}` },
      body: JSON.stringify({
        title: 'Campus Wi-Fi Maintenance Window',
        description: 'Campus network upgrade will occur this Saturday from 08:00 to 12:00.',
        category_id: 5,
        department_id: 2,
        is_important: true,
      }),
    });
    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.data.announcement.status, 'pending');
    const newId = submitRes.data.announcement.id;

    // Verify student cannot see pending announcement
    const hiddenRes = await api(`/api/announcements/${newId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(hiddenRes.status, 403);

    // Only an administrator verifies and approves it.
    const approveRes = await api(`/api/announcements/${newId}/review`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: 'approve', review_note: 'Verified with ICT center.' }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.announcement.status, 'published');
    assert.ok(approveRes.data.announcement.publication_date);

    // Student can now see it and received a notification
    const visibleRes = await api(`/api/announcements/${newId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(visibleRes.status, 200);

    const notifRes = await api('/api/notifications', {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.notifications.some((n) => n.announcement_id === newId));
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

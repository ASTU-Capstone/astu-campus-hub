import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initDb } from '../src/db/database.js';
import { createApp } from '../src/app.js';

const folder = mkdtempSync(join(tmpdir(), 'astu-chat-'));
const settings = { forceSqlite: true, sqlitePath: join(folder, 'history.sqlite'), silent: true };
let server, db, base, student, admin;
const guest = { 'X-Chat-Guest': 'a'.repeat(64) };

async function request(headers, method = 'GET', body, path = '/chat', status = method === 'POST' ? 201 : 200) {
  const response = await fetch(base + path, {
    method, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal(response.status, status);
  return response.json();
}

async function login(name) {
  const data = await request({}, 'POST', { identifier: name + '@astu.edu.et', password: 'Password123!' }, '/auth/login', 200);
  return { Authorization: 'Bearer ' + data.token };
}

before(async () => {
  db = await initDb(settings);
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
  student = await login('student');
  admin = await login('admin');
});

after(async () => {
  await new Promise((done) => server.close(done));
  await db.close();
  rmSync(folder, { recursive: true });
});

test('stores a server-generated reply and restores it from a reopened database', async () => {
  const saved = await request(student, 'POST', {
    question: 'Taateewwan dhufan', language: 'om', user_id: 4, reply: 'untrusted',
  });
  assert.ok(saved.reply.notices.length);
  assert.equal(saved.language, 'om');
  assert.ok(saved.created_at);
  assert.equal(saved.reply.notices[0].review_note, undefined);
  await db.close();
  db = await initDb(settings);
  assert.deepEqual((await request(student)).turns, [saved]);
  assert.deepEqual((await request(admin)).turns, []);
  const followUp = await request(student, 'POST', { question: 'Tell me more', language: 'en' });
  assert.equal(followUp.reply.notices[0].id, saved.reply.notices[0].id);
});

test('account history is isolated, paginated, and independently erasable', async () => {
  for (let i = 0; i < 21; i++) {
    await request(admin, 'POST', { question: 'መጪ ዝግጅቶች', language: 'am' });
  }
  const latest = await request(admin);
  assert.equal(latest.turns.length, 20);
  assert.equal(latest.hasMore, true);
  const first = await request(admin, 'GET', undefined, '/chat?before=' + latest.turns[0].id);
  assert.equal(first.turns.length, 1);
  assert.equal(first.hasMore, false);
  assert.equal(first.turns[0].question, 'መጪ ዝግጅቶች');
  assert.equal((await request(student)).turns.length, 2);
  assert.equal((await request(admin)).turns.length, 20);
  await request(admin, 'DELETE');
  assert.deepEqual((await request(admin)).turns, []);
  assert.equal((await request(student)).turns.length, 2);
  await request(student, 'DELETE');
  assert.deepEqual((await request(student)).turns, []);
});

test('rejects invalid sessions, mismatched account identities and malformed input', async () => {
  for (const headers of [{}, guest, { ...guest, Authorization: 'Bearer invalid' }, { ...admin, 'X-Chat-Account': '1' }]) {
    await request(headers, 'GET', undefined, '/chat', 401);
  }
  await request(student, 'GET', undefined, '/chat?before=bad', 400);
  await request(guest, 'POST', { question: 'hello', language: 'en' }, '/chat', 401);
  await request(guest, 'DELETE', undefined, '/chat', 401);
  await request(student, 'POST', { question: ' ', language: 'en' }, '/chat', 400);
  await request(student, 'POST', { question: 'hello', language: 'bad' }, '/chat', 400);
});

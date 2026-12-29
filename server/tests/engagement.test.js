import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { initDb } from '../src/db/database.js';
import { createApp } from '../src/app.js';
import { campusDay, sendReminders } from '../src/services/reminders.js';

let server, db, base, student, owner, other, peer;
async function call(token, path, method = 'GET', body, status = 200) {
  const res = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', Authorization: token ? 'Bearer ' + token : '' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  assert.equal(res.status, status, method + ' ' + path + ' ' + text.slice(0, 150));
  return text.startsWith('{') ? JSON.parse(text) : {};
}
const login = async name => (await call(null, '/auth/login', 'POST',
  { identifier: name + '@astu.edu.et', password: 'Password123!' })).token;
async function publish(fields = {}) {
  return (await call(owner, '/announcements', 'POST', {
    title: 'Campus forum', description: 'Meet the faculty', department_id: 2, category_id: 1,
    audience_type: 'department', audience_department_id: 2, ...fields,
  }, 201)).announcement.id;
}
const day = offset => campusDay(Date.now() + offset * 86400000) + 'T00:00:00Z';
const me = '/engagement/me';
const publisher = '/engagement/publisher';
const registration = { action: 'register', enabled: true };

before(async () => {
  db = await initDb({ forceSqlite: true, sqlitePath: ':memory:', silent: true });
  server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
  student = await login('student');
  owner = await login('publisher');
  other = await login('osa.pub');
  peer = (await call(null, '/auth/register', 'POST', {
    university_id: 'UGR/12345/16', full_name: 'Other Student', email: 'peer@astu.edu.et', password: 'Password123!', department_id: 4,
  }, 201)).token;
});
after(async () => {
  await new Promise(resolve => server.close(resolve));
  await db.close();
});

test('only students can save and submit private feedback, only the author can reply', async () => {
  const id = await publish();
  const path = '/engagement/' + id;
  const save = { action: 'save', enabled: true };
  await call(null, me, 'GET', undefined, 401);
  await call(null, path, 'PUT', save, 401);
  await call(owner, path, 'PUT', save, 403);
  await call(student, publisher, 'GET', undefined, 403);
  await call(student, path, 'PUT', registration, 400);
  await call(student, path, 'PUT', save);
  assert.equal((await call(student, me)).items[0].engagement.saved, 1);
  assert.equal((await call(owner, publisher)).rows.length, 0);
  for (const rating of [0, 6, 2.5, null]) await call(student, path, 'PUT', { action: 'feedback', rating }, 400);
  await call(student, path, 'PUT', { action: 'feedback', rating: 5, comment: 'Helpful' });
  const row = (await call(owner, publisher)).rows[0];
  assert.equal(row.comment_text, 'Helpful');
  assert.equal((await call(other, publisher)).rows.length, 0);
  await call(peer, path, 'GET', undefined, 404);
  const target = publisher + '/' + id + '/' + row.student_id;
  const reply = { action: 'reply', reply: 'Thank you', submitted_at: row.submitted_at };
  await call(other, target, 'POST', reply, 409);
  await call(student, target, 'POST', reply, 403);
  await call(owner, target, 'POST', reply);
  assert.equal((await call(student, path)).engagement.reply, 'Thank you');
  await call(student, path, 'PUT', { ...save, enabled: false });
  assert.equal((await call(student, path)).engagement.saved, 0);
  await db.run("UPDATE announcements SET status = 'withdrawn' WHERE id = ?", [id]);
  await call(student, path, 'PUT', save, 404);
  await call(student, path, 'PUT', { action: 'feedback', rating: 4 }, 404);
});

test('a reply creates one private inbox item only for the student who submitted the feedback', async () => {
  const id = await publish({ audience_type: 'campus', audience_department_id: null });
  const path = '/engagement/' + id;
  const inbox = async token => (await call(token, '/notifications')).notifications
    .filter(n => n.announcement_id === id && n.type === 'feedback_reply');
  for (const token of [peer, student]) {
    await call(token, path, 'PUT', { action: 'feedback', rating: 5, comment: token === peer ? 'Peer' : 'Original' });
  }
  const rows = async token => (await call(token, publisher)).rows.filter(r => r.announcement_id === id);
  const original = (await rows(owner)).find(row => row.comment_text === 'Original');
  const target = publisher + '/' + id + '/' + original.student_id;
  const reply = 'Private reply for the original student';
  const body = { action: 'reply', submitted_at: original.submitted_at, reply };
  await call(other, target, 'POST', body, 409);
  await call(owner, target, 'POST', { ...body, submitted_at: 'stale' }, 409);
  assert.deepEqual(await inbox(student), []);
  await call(owner, target, 'POST', body);
  await call(owner, target, 'POST', body, 409);
  const alerts = await inbox(student);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].message, reply);
  assert.equal(alerts[0].is_read, 0);
  assert.ok((await rows(owner)).some(r => r.reply === reply));
  assert.equal((await call(student, path)).engagement.reply, reply);
  assert.equal((await call(peer, path)).engagement.reply, null);
  const admin = await login('admin');
  for (const token of [peer, other, owner, admin]) assert.deepEqual(await inbox(token), []);
  for (const token of [other, admin]) assert.deepEqual(await rows(token), []);
  await call(null, '/notifications', 'GET', undefined, 401);
  assert.ok(!JSON.stringify(await call(null, '/announcements/' + id)).includes(reply));
  const read = '/notifications/' + alerts[0].id + '/read';
  await call(peer, read, 'PATCH');
  assert.equal((await inbox(student))[0].is_read, 0);
  await call(student, read, 'PATCH');
  assert.equal((await inbox(student))[0].is_read, 1);
});

test('reminders respect preferences, registration dates and cancellation', async () => {
  const prefs = '/engagement/preferences';
  await call(student, prefs, 'PUT', { important: 0, deadlines: 0, reminders: 0 });
  const id = await publish({ event_date: day(1), is_important: true });
  const path = '/engagement/' + id;
  const count = async () => (await call(student, '/notifications')).notifications.filter(n => n.announcement_id === id).length;
  assert.ok((await call(student, me)).recommended.some(i => i.notice.id === id));
  await call(student, path, 'PUT', registration);
  assert.ok(!(await call(student, me)).recommended.some(i => i.notice.id === id));
  await sendReminders();
  assert.equal(await count(), 0);
  await call(student, prefs, 'PUT', { important: 1, deadlines: 1, reminders: 1 });
  await sendReminders();
  await sendReminders();
  assert.equal(await count(), 1);
  const row = (await call(owner, publisher)).rows.find(r => r.announcement_id === id);
  await call(owner, publisher + '/' + id + '/' + row.student_id, 'POST', { action: 'attend' }, 400);
  await call(student, path, 'PUT', { ...registration, enabled: false });
  assert.equal(await count(), 0);
  const closed = await publish({ event_date: day(1), deadline_date: day(-1) });
  await call(student, '/engagement/' + closed, 'PUT', registration, 400);
});

test('certificates require attendance and stay private after archiving', async () => {
  const id = await publish({ event_date: day(0) });
  const path = '/engagement/' + id;
  await call(student, path, 'PUT', registration);
  await call(student, path, 'PUT', { action: 'feedback', rating: 4 });
  const row = (await call(owner, publisher)).rows.find(r => r.announcement_id === id);
  assert.equal(row.rating, 4);
  const target = publisher + '/' + id + '/' + row.student_id;
  const attend = { action: 'attend' };
  await call(student, target, 'POST', attend, 403);
  await call(other, target, 'POST', attend, 404);
  assert.equal((await call(student, me)).history[0].certificate, null);
  await call(owner, target, 'POST', attend);
  await call(owner, target, 'POST', attend, 409);
  await call(student, path, 'PUT', { ...registration, enabled: false }, 409);
  const cert = (await call(student, me)).history[0].certificate;
  assert.equal(cert.university_id, row.university_id);
  await db.run("UPDATE announcements SET status = 'archived' WHERE id = ?", [id]);
  assert.deepEqual((await call(student, me)).history[0].certificate, cert);
  assert.deepEqual((await call(peer, me)).history, []);
});

import express from 'express';
import { randomUUID } from 'node:crypto';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { getDb } from '../db/database.js';
import { campusDay } from '../services/reminders.js';
import { BASE_SELECT } from './announcements.js';
import { audienceFilter } from '../utils/audience.js';

const router = express.Router();
const student = authorizeRoles('student');
const author = authorizeRoles('publisher', 'admin');
router.param('id', validateId);
router.param('studentId', validateId);

function validateId(req, res, next, value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: 'Invalid ID.' });
  next();
}

const route = handler => (req, res, next) => handler(req, res, getDb()).catch(next);
const reject = (res, error) => res.status(400).json({ error });
const validText = value => typeof value === 'string' && value.trim() && value.length <= 1500;
const defaults = { important: 1, deadlines: 1, reminders: 1 };

router.use(authenticate, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

function registrationOpen(notice) {
  const today = campusDay();
  return Boolean(notice.event_date && campusDay(notice.event_date) >= today &&
    (!notice.deadline_date || campusDay(notice.deadline_date) >= today));
}

router.get('/me', student, route(async ({ user }, res, db) => {
  const preferences = await db.get(
    'SELECT important, deadlines, reminders FROM student_preferences WHERE student_id = ?', [user.id]);
  const activity = await db.query(`SELECT s.* FROM student_activity s JOIN announcements a ON a.id = s.announcement_id
    WHERE s.student_id = ? AND a.status NOT IN ('withdrawn', 'rejected')`, [user.id]);
  const visibility = audienceFilter(user);
  const notices = await db.query(
    `${BASE_SELECT} WHERE a.status = 'published' AND ${visibility.sql}`,
    visibility.params
  );
  const byId = new Map(activity.map(row => [row.announcement_id, row]));
  const interests = new Set();
  for (const notice of notices) {
    const row = byId.get(notice.id);
    if (row?.saved || row?.registered_at || row?.rating >= 4) interests.add(notice.department_id);
  }
  const items = notices.map(notice => {
    const engagement = byId.get(notice.id) || {};
    const score = (notice.department_id === user.department_id ? 4 : 0)
      + (interests.has(notice.department_id) ? 2 : 0) + Number(engagement.saved || 0);
    return { notice, engagement, score, open: registrationOpen(notice) };
  });
  const recommended = items.filter(i => i.open && !i.engagement.registered_at)
    .sort((a, b) => b.score - a.score || new Date(a.notice.event_date) - new Date(b.notice.event_date))
    .slice(0, 4);
  const history = activity.filter(row => row.registered_at).map(row => ({
    id: row.announcement_id, registered: row.registered_at,
    certificate: row.certificate_data ? JSON.parse(row.certificate_data) : null,
  })).sort((a, b) => b.registered.localeCompare(a.registered));
  res.json({ preferences: preferences || defaults, history, recommended,
    items: items.filter(i => i.engagement.saved || i.engagement.registered_at || i.engagement.submitted_at) });
}));

router.put('/preferences', student, route(async ({ user, body }, res, db) => {
  const values = Object.keys(defaults).map(key => body?.[key]);
  if (!values.every(v => v === 0 || v === 1)) return reject(res, 'Invalid preferences.');
  await db.run(`INSERT INTO student_preferences (student_id, important, deadlines, reminders)
    VALUES (?, ?, ?, ?) ON CONFLICT(student_id) DO UPDATE SET important = excluded.important,
    deadlines = excluded.deadlines, reminders = excluded.reminders`, [user.id, ...values]);
  res.json({ ok: true });
}));

router.get('/publisher', author, route(async ({ user }, res, db) => {
  const rows = await db.query(`
    SELECT s.student_id, s.announcement_id, s.registered_at, s.attended_at, s.rating,
      s.comment_text, s.submitted_at, s.reply, u.full_name, u.university_id, a.title, a.event_date
    FROM student_activity s JOIN announcements a ON a.id = s.announcement_id
    JOIN users u ON u.id = s.student_id
    WHERE a.author_id = ? AND a.status = 'published'
      AND (s.registered_at IS NOT NULL OR s.submitted_at IS NOT NULL)
    ORDER BY COALESCE(s.submitted_at, s.registered_at) DESC`, [user.id]);
  const today = campusDay();
  res.json({ rows: rows.map(row => ({
    ...row, eligible: Boolean(row.event_date && campusDay(row.event_date) && campusDay(row.event_date) <= today),
  })) });
}));

router.post('/publisher/:id/:studentId', author, route(async ({ user, params, body }, res, db) => {
  const ids = [Number(params.id), Number(params.studentId), user.id];
  const ownership = `announcement_id = ? AND student_id = ? AND announcement_id IN
    (SELECT id FROM announcements WHERE author_id = ? AND status = 'published')`;
  let result;
  if (body?.action === 'reply' && validText(body.reply)) {
    result = await db.run(`UPDATE student_activity SET reply = ? WHERE ${ownership}
      AND submitted_at = ? AND reply IS NULL`, [body.reply.trim(), ...ids, body.submitted_at || '']);
  } else if (body?.action === 'attend') {
    const event = await db.get(`SELECT a.title, a.event_date, a.source_office, u.full_name, u.university_id
      FROM announcements a JOIN users u ON u.id = ? WHERE a.id = ? AND a.author_id = ?
      AND a.status = 'published' AND u.role = 'student'`, [ids[1], ids[0], user.id]);
    if (!event) return res.sendStatus(404);
    if (!event.event_date || !campusDay(event.event_date) || campusDay(event.event_date) > campusDay()) {
      return reject(res, 'Attendance can only be confirmed from the event day.');
    }
    const certificate = { ...event, id: randomUUID(), issued: new Date().toISOString() };
    result = await db.run(`UPDATE student_activity SET attended_at = ?, certificate_id = ?, certificate_data = ?
      WHERE ${ownership} AND registered_at IS NOT NULL AND attended_at IS NULL`,
      [certificate.issued, certificate.id, JSON.stringify(certificate), ...ids]);
  } else return reject(res, 'Invalid response.');
  if (!result.changes) return res.status(409).json({ error: 'Record unavailable or already processed.' });
  res.json({ ok: true });
}));

router.get('/:id', student, route(async ({ user, params }, res, db) => {
  const visibility = audienceFilter(user);
  const notice = await db.get(
    `SELECT a.* FROM announcements a WHERE a.id = ? AND a.status = 'published' AND ${visibility.sql}`,
    [Number(params.id), ...visibility.params]
  );
  if (!notice) return res.sendStatus(404);
  const engagement = await db.get('SELECT * FROM student_activity WHERE student_id = ? AND announcement_id = ?',
    [user.id, notice.id]);
  res.json({ engagement: engagement || {}, open: registrationOpen(notice) });
}));

router.put('/:id', student, route(async ({ user, params, body }, res, db) => {
  const visibility = audienceFilter(user);
  const notice = await db.get(
    `SELECT a.* FROM announcements a WHERE a.id = ? AND a.status = 'published' AND ${visibility.sql}`,
    [Number(params.id), ...visibility.params]
  );
  if (!notice) return res.sendStatus(404);
  const ids = [user.id, notice.id];
  const now = new Date().toISOString();
  const { action, enabled, rating = null, comment = '' } = body || {};
  let result;
  if (action === 'save' && typeof enabled === 'boolean') {
    result = await db.run(`INSERT INTO student_activity(student_id, announcement_id, saved)
      VALUES (?, ?, ?) ON CONFLICT(student_id, announcement_id) DO UPDATE SET saved = excluded.saved`,
      [...ids, Number(enabled)]);
  } else if (action === 'register' && typeof enabled === 'boolean') {
    if (enabled) {
      if (!registrationOpen(notice)) return reject(res, 'Registration closed.');
      result = await db.run(`INSERT INTO student_activity(student_id, announcement_id, registered_at)
        VALUES (?, ?, ?) ON CONFLICT(student_id, announcement_id) DO UPDATE SET registered_at = excluded.registered_at
        WHERE student_activity.registered_at IS NULL`, [...ids, now]);
    } else {
      result = await db.run(`UPDATE student_activity SET registered_at = NULL WHERE student_id = ?
        AND announcement_id = ? AND registered_at IS NOT NULL AND attended_at IS NULL`, ids);
      if (result.changes) await db.run(`DELETE FROM notifications WHERE user_id = ? AND announcement_id = ?
        AND type = 'deadline_reminder' AND substr(title, 1, 14) = 'Event reminder'`, ids);
    }
  } else if (action === 'feedback') {
    if ((rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) ||
        typeof comment !== 'string' || comment.length > 1500 || (!rating && !comment.trim())) {
      return reject(res, 'Choose a rating or leave a comment.');
    }
    result = await db.run(`INSERT INTO student_activity(student_id, announcement_id, rating, comment_text, submitted_at)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(student_id, announcement_id) DO UPDATE SET
      rating = excluded.rating, comment_text = excluded.comment_text, submitted_at = excluded.submitted_at
      WHERE student_activity.reply IS NULL`, [...ids, rating, comment.trim(), now]);
  } else return reject(res, 'Invalid action.');
  if (!result.changes) return res.status(409).json({ error: 'This record has already been processed.' });
  res.json({ ok: true });
}));

export default router;

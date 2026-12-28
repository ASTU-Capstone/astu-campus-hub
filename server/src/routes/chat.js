import express from 'express';
import { createHash } from 'node:crypto';
import { getDb } from '../db/database.js';
import { optionalAuth } from '../middleware/auth.js';
import { answerCampusQuestion } from '../../../client/src/assistant/engine.js';

const router = express.Router();
const pageSize = 20;

// Scope every operation to a verified account or an opaque guest capability.
// Never treat an expired login as a guest or accept a user ID in the payload.
router.use(optionalAuth, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const guest = req.get('X-Chat-Guest');
  const account = req.get('X-Chat-Account');
  if (req.user && !guest && (!account || account === String(req.user.id))) {
    req.chatOwner = { column: 'user_id', value: req.user.id };
  } else if (!req.get('Authorization') && /^[a-f0-9]{64}$/.test(guest || '')) {
    req.chatOwner = { column: 'guest_hash', value: createHash('sha256').update(guest).digest('hex') };
  } else {
    return res.status(401).json({ error: 'A valid chat session is required.' });
  }
  next();
});

function turn(row) {
  return { ...row, reply: JSON.parse(row.reply) };
}

router.get('/', async (req, res, next) => {
  try {
    const { column, value } = req.chatOwner;
    const before = req.query.before === undefined ? null : Number(req.query.before);
    if (before !== null && (!Number.isSafeInteger(before) || before < 1)) {
      return res.status(400).json({ error: 'Invalid history cursor.' });
    }
    const rows = await getDb().query(
      `SELECT id, question, reply, language, created_at FROM chat_history
       WHERE ${column} = ? ${before ? 'AND id < ?' : ''}
       ORDER BY id DESC LIMIT ${pageSize + 1}`,
      before ? [value, before] : [value]
    );
    res.json({ turns: rows.slice(0, pageSize).reverse().map(turn), hasMore: rows.length > pageSize });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { question, language, fromPrompt } = req.body || {};
    if (typeof question !== 'string' || !question.trim() || question.length > 500 ||
        !['en', 'om', 'am'].includes(language)) {
      return res.status(400).json({ error: 'Invalid question or language.' });
    }
    const { column, value } = req.chatOwner;
    const db = getDb();
    const [history, notices, departments] = await Promise.all([
      db.query(`SELECT reply FROM chat_history WHERE ${column} = ? ORDER BY id DESC LIMIT 20`, [value]),
      db.query(`SELECT a.id, a.status, a.title, a.description, a.department_id, a.source_office,
                       a.publication_date, a.deadline_date, a.event_date, a.is_important, a.created_at,
                       c.name AS category_name, d.name AS department_name, d.code AS department_code
                FROM announcements a
                JOIN departments d ON a.department_id = d.id
                JOIN categories c ON a.category_id = c.id
                WHERE a.status = 'published' ORDER BY a.id DESC`),
      db.query('SELECT id, name, code, description, college_id FROM departments ORDER BY name'),
    ]);
    const replies = history.map((row) => JSON.parse(row.reply));
    const last = fromPrompt ? null : replies[0];
    const reply = answerCampusQuestion(question, {
      notices, departments, departmentId: req.user?.department_id,
      previous: {
        noticeId: last?.notices?.[0]?.id,
        interests: replies.find((item) => item.interests?.length)?.interests,
        askInterest: last?.askInterest,
      },
    });
    // Keep a snapshot of the displayed sources, without unrelated notice metadata.
    if (reply.notices) {
      reply.notices = reply.notices.map((notice, i) => ({
        id: notice.id, title: notice.title, event_date: notice.event_date,
        deadline_date: notice.deadline_date, publication_date: notice.publication_date,
        source_office: notice.source_office || notice.department_name,
        description: reply.detail && i === 0 ? notice.description : undefined,
      }));
    }
    const row = await db.get(
      `INSERT INTO chat_history (${column}, question, reply, language)
       VALUES (?, ?, ?, ?) RETURNING id, question, reply, language, created_at`,
      [value, question.trim(), JSON.stringify(reply), language]
    );
    res.status(201).json(turn(row));
  } catch (error) {
    next(error);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    const { column, value } = req.chatOwner;
    await getDb().run(`DELETE FROM chat_history WHERE ${column} = ?`, [value]);
    res.json({ cleared: true });
  } catch (error) {
    next(error);
  }
});

export default router;

import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { answerCampusQuestion } from '../../../client/src/assistant/engine.js';
import { audienceFilter } from '../utils/audience.js';

const router = express.Router();
const pageSize = 20;

router.use(authenticate, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const account = req.get('X-Chat-Account');
  if (req.get('X-Chat-Guest') || (account && account !== String(req.user.id))) {
    return res.status(401).json({ error: 'A valid chat session is required.' });
  }
  next();
});

function turn(row) {
  return { ...row, reply: JSON.parse(row.reply) };
}

router.get('/', async (req, res, next) => {
  try {
    const value = req.user.id;
    const before = req.query.before === undefined ? null : Number(req.query.before);
    if (before !== null && (!Number.isSafeInteger(before) || before < 1)) {
      return res.status(400).json({ error: 'Invalid history cursor.' });
    }
    const rows = await getDb().query(
      `SELECT id, question, reply, language, created_at FROM chat_history
       WHERE user_id = ? ${before ? 'AND id < ?' : ''}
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
    const value = req.user.id;
    const db = getDb();
    const visibility = audienceFilter(req.user);
    const [history, notices, departments] = await Promise.all([
      db.query(`SELECT reply FROM chat_history WHERE user_id = ? ORDER BY id DESC LIMIT 20`, [value]),
      db.query(`SELECT a.id, a.status, a.title, a.description, a.department_id, a.source_office,
                       a.publication_date, a.deadline_date, a.event_date, a.is_important, a.created_at,
                       a.audience_type, c.name AS category_name, d.name AS department_name, d.code AS department_code,
                       target_department.name AS audience_department_name, target_college.name AS audience_college_name
                FROM announcements a
                JOIN departments d ON a.department_id = d.id
                JOIN categories c ON a.category_id = c.id
                LEFT JOIN departments target_department ON a.audience_department_id = target_department.id
                LEFT JOIN colleges target_college ON a.audience_college_id = target_college.id
                WHERE a.status = 'published' ${visibility.sql ? `AND ${visibility.sql}` : ''}
                ORDER BY a.id DESC`, visibility.params),
      db.query('SELECT id, name, code, description, college_id FROM departments ORDER BY name'),
    ]);
    const replies = history.map((row) => JSON.parse(row.reply));
    const last = fromPrompt ? null : replies[0];
    const reply = answerCampusQuestion(question, {
      notices, departments, departmentId: req.user.department_id, personalize: req.user.role === 'student',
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
        audience_type: notice.audience_type,
        audience_department_name: notice.audience_department_name,
        audience_college_name: notice.audience_college_name,
        source_office: notice.source_office || notice.department_name,
        description: reply.detail && i === 0 ? notice.description : undefined,
      }));
    }
    const row = await db.get(
      `INSERT INTO chat_history (user_id, question, reply, language)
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
    const value = req.user.id;
    await getDb().run(`DELETE FROM chat_history WHERE user_id = ?`, [value]);
    res.json({ cleared: true });
  } catch (error) {
    next(error);
  }
});

export default router;

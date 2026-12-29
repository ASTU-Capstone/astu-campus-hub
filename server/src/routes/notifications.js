import { sendReminders } from '../services/reminders.js';
import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { audienceFilter } from '../utils/audience.js';

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const db = getDb();
    if (req.user.role === 'student') await sendReminders(req.user.id);
    const visibility = audienceFilter(req.user, 'a');
    const notifications = await db.query(
      `SELECT n.*, a.status AS announcement_status, a.deadline_date, a.event_date
       FROM notifications n
       JOIN announcements a ON n.announcement_id = a.id
       WHERE n.user_id = ?
         AND (a.status = 'published' OR n.user_id = a.author_id OR ? = 'admin')
         ${visibility.sql ? `AND ${visibility.sql}` : ''}
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 50`,
      [req.user.id, req.user.role, ...visibility.params]
    );

    const unreadCount = notifications.filter((n) => !n.is_read).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const db = getDb();
    await db.run(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      [Number(req.params.id), req.user.id]
    );
    res.json({ message: 'Notification marked as read.' });
  } catch (err) {
    next(err);
  }
});

router.post('/read-all', async (req, res, next) => {
  try {
    const db = getDb();
    await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
});

export default router;

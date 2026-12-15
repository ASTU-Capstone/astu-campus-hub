import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/', async (req, res, next) => {
  try {
    const db = getDb();
    const logs = await db.query(
      `SELECT l.*, u.full_name AS actor_name, u.role AS actor_role
       FROM activity_logs l
       LEFT JOIN users u ON l.user_id = u.id
       ORDER BY l.created_at DESC
       LIMIT 100`
    );

    const statusRows = await db.query(
      `SELECT status, COUNT(*) AS count FROM announcements GROUP BY status`
    );
    const statusSummary = {
      published: 0,
      pending: 0,
      rejected: 0,
      withdrawn: 0,
      archived: 0,
    };
    for (const r of statusRows) {
      statusSummary[r.status] = Number(r.count);
    }

    const userCountRow = await db.get('SELECT COUNT(*) AS count FROM users WHERE is_active = 1');
    const deptCountRow = await db.get('SELECT COUNT(*) AS count FROM departments');

    res.json({
      logs,
      stats: {
        announcements: statusSummary,
        activeUsers: Number(userCountRow?.count || 0),
        departments: Number(deptCountRow?.count || 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;

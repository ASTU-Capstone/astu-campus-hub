import express from 'express';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword } from '../utils/auth.js';
import { startSession, endSession } from '../services/sessions.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { logActivity } from '../services/audit.js';

const router = express.Router();
const STUDENT_ID_PATTERN = /^UGR\/\d{5}\/(?:1[5-9]|[2-9]\d)$/;

router.post('/login', async (req, res, next) => {
  try {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Email or University ID and password are required.' });
    }

    const db = getDb();
    const user = await db.get(
      `SELECT u.*, d.name AS department_name, d.code AS department_code
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE LOWER(u.email) = LOWER(?) OR LOWER(u.university_id) = LOWER(?)`,
      [identifier.trim(), identifier.trim()]
    );

    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact an administrator.' });
    }

    await logActivity({
      userId: user.id,
      action: 'user_login',
      entityType: 'user',
      entityId: user.id,
      details: `${user.full_name} (${user.role}) signed in`,
    });

    const { password_hash, ...safeUser } = user;
    res.json(await startSession(req, res, safeUser));
  } catch (err) {
    next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const { university_id, full_name, email, password, department_id } = req.body || {};
    if (!university_id || !full_name || !email || !password) {
      return res.status(400).json({ error: 'University ID, full name, email, and password are required.' });
    }
    const studentId = typeof university_id === 'string' ? university_id.trim().toUpperCase() : '';
    if (!STUDENT_ID_PATTERN.test(studentId)) {
      return res.status(400).json({ error: 'Use UGR/12345/15 format with admission year 2015 or later.' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    const db = getDb();
    const existing = await db.get(
      'SELECT id FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(university_id) = LOWER(?)',
      [email.trim(), studentId]
    );
    if (existing) {
      return res.status(409).json({ error: 'An account with this email or university ID already exists.' });
    }

    const passwordHash = hashPassword(password);
    // Public registration always assigns 'student' role (RBAC security requirement 3.3.2)
    const result = await db.insert(
      `INSERT INTO users (university_id, full_name, email, password_hash, role, department_id, is_active)
       VALUES (?, ?, ?, ?, 'student', ?, 1)`,
      [studentId, full_name.trim(), email.trim().toLowerCase(), passwordHash, department_id || null]
    );

    const newUser = await db.get(
      `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active,
              d.name AS department_name, d.code AS department_code
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`,
      [result.lastInsertRowid]
    );

    await logActivity({
      userId: newUser.id,
      action: 'user_registered',
      entityType: 'user',
      entityId: newUser.id,
      details: `Student registered: ${newUser.full_name} (${newUser.university_id})`,
    });

    res.status(201).json(await startSession(req, res, newUser));
  } catch (err) {
    next(err);
  }
});

router.post('/session', authenticate, async (req, res, next) => {
  try {
    if (!req.headers.authorization || req.get('X-ASTU-Session') !== 'cookie') {
      return res.status(400).json({ error: 'A bearer session is required for migration.' });
    }
    res.json(await startSession(req, res, req.user, req.expiresAt));
  } catch (err) {
    next(err);
  }
});

router.post('/logout', optionalAuth, async (req, res, next) => {
  try {
    await endSession(req, res);
    if (!req.user) return res.json({ message: 'Signed out successfully.' });
    await logActivity({
      userId: req.user.id,
      action: 'user_logout',
      entityType: 'user',
      entityId: req.user.id,
      details: `${req.user.full_name} signed out`,
    });
    res.json({ message: 'Signed out successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user, expiresAt: req.expiresAt });
});

router.patch('/profile', authenticate, async (req, res, next) => {
  try {
    const { full_name, department_id, current_password, new_password } = req.body || {};
    const db = getDb();

    if (new_password) {
      if (String(new_password).length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }
      const fullUser = await db.get('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
      if (!current_password || !verifyPassword(current_password, fullUser.password_hash)) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      await db.run(
        `UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [hashPassword(new_password), req.user.id]
      );
    }

    if (full_name !== undefined || department_id !== undefined) {
      await db.run(
        `UPDATE users
         SET full_name = COALESCE(?, full_name),
             department_id = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [full_name ? full_name.trim() : null, department_id ?? req.user.department_id, req.user.id]
      );
    }

    const updated = await db.get(
      `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active,
              d.name AS department_name, d.code AS department_code
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`,
      [req.user.id]
    );

    await logActivity({
      userId: req.user.id,
      action: 'profile_updated',
      entityType: 'user',
      entityId: req.user.id,
      details: `${updated.full_name} updated profile`,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;

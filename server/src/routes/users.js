import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { hashPassword } from '../utils/auth.js';
import { logActivity } from '../services/audit.js';

const router = express.Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/', async (req, res, next) => {
  try {
    const db = getDb();
    const users = await db.query(
      `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active, u.created_at,
              d.name AS department_name, d.code AS department_code
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       ORDER BY u.created_at DESC`
    );
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { university_id, full_name, email, password, role, department_id } = req.body || {};
    if (!university_id || !full_name || !email || !password) {
      return res.status(400).json({ error: 'University ID, full name, email, and password are required.' });
    }
    const validRoles = ['student', 'publisher', 'admin'];
    if (role !== undefined && !validRoles.includes(role)) {
      return res.status(400).json({ error: 'Role must be student, publisher, or admin.' });
    }
    const assignedRole = role || 'student';

    const db = getDb();
    const result = await db.insert(
      `INSERT INTO users (university_id, full_name, email, password_hash, role, department_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        String(university_id).trim(),
        String(full_name).trim(),
        String(email).trim().toLowerCase(),
        hashPassword(password),
        assignedRole,
        department_id || null,
      ]
    );

    const created = await db.get(
      `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active,
              d.name AS department_name, d.code AS department_code
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`,
      [result.lastInsertRowid]
    );

    await logActivity({
      userId: req.user.id,
      action: 'user_created',
      entityType: 'user',
      entityId: created.id,
      details: `Admin created ${created.full_name} with role '${created.role}'`,
    });

    res.status(201).json({ user: created });
  } catch (err) {
    if (String(err.message).toLowerCase().includes('unique')) {
      return res.status(409).json({ error: 'Email or University ID already exists.' });
    }
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { full_name, role, department_id, is_active } = req.body || {};
    const db = getDb();
    const existing = await db.get('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'User not found.' });

    const validRoles = ['student', 'publisher', 'admin'];
    if (role !== undefined && !validRoles.includes(role)) {
      return res.status(400).json({ error: 'Role must be student, publisher, or admin.' });
    }
    const nextRole = role ?? existing.role;

    await db.run(
      `UPDATE users
       SET full_name = ?,
           role = ?,
           department_id = ?,
           is_active = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        full_name !== undefined ? String(full_name).trim() : existing.full_name,
        nextRole,
        department_id !== undefined ? (department_id || null) : existing.department_id,
        is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    const updated = await db.get(
      `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active,
              d.name AS department_name, d.code AS department_code
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`,
      [id]
    );

    await logActivity({
      userId: req.user.id,
      action: 'user_updated',
      entityType: 'user',
      entityId: id,
      details: `Updated ${updated.full_name}: role=${updated.role}, active=${updated.is_active}`,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;

import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { logActivity } from '../services/audit.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const db = getDb();
    const departments = await db.query(
      `SELECT d.*, c.name AS college_name, c.code AS college_code,
          parent.name AS parent_department_name, parent.code AS parent_department_code
       FROM departments d
       LEFT JOIN colleges c ON c.id = d.college_id
       LEFT JOIN departments parent ON parent.id = d.parent_department_id
       ORDER BY c.name NULLS LAST, d.name ASC`
    );
    res.json({ departments });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const { name, code, description, college_id } = req.body || {};
    if (!name || !code) {
      return res.status(400).json({ error: 'Department name and code are required.' });
    }
    const db = getDb();
    const collegeId = college_id ? Number(college_id) : null;
    if (college_id && !await db.get('SELECT id FROM colleges WHERE id = ?', [collegeId])) {
      return res.status(400).json({ error: 'Invalid college.' });
    }
    const result = await db.insert(
      'INSERT INTO departments (name, code, description, college_id) VALUES (?, ?, ?, ?)',
      [String(name).trim(), String(code).trim().toUpperCase(), description ? String(description).trim() : '', collegeId]
    );
    const created = await db.get(
      `SELECT d.*, c.name AS college_name, c.code AS college_code
       FROM departments d LEFT JOIN colleges c ON c.id = d.college_id WHERE d.id = ?`,
      [result.lastInsertRowid]
    );
    await logActivity({
      userId: req.user.id,
      action: 'department_created',
      entityType: 'department',
      entityId: created.id,
      details: `Created department ${created.name} (${created.code})`,
    });
    res.status(201).json({ department: created });
  } catch (err) {
    if (String(err.message).toLowerCase().includes('unique')) {
      return res.status(409).json({ error: 'Department name or code already exists.' });
    }
    next(err);
  }
});

router.patch('/:id', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, code, description, college_id } = req.body || {};
    const db = getDb();
    const existing = await db.get('SELECT * FROM departments WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Department not found.' });

    const collegeId = college_id === undefined
      ? existing.college_id
      : college_id ? Number(college_id) : null;
    if (collegeId && !await db.get('SELECT id FROM colleges WHERE id = ?', [collegeId])) {
      return res.status(400).json({ error: 'Invalid college.' });
    }

    await db.run(
      'UPDATE departments SET name = ?, code = ?, description = ?, college_id = ? WHERE id = ?',
      [
        name !== undefined ? String(name).trim() : existing.name,
        code !== undefined ? String(code).trim().toUpperCase() : existing.code,
        description !== undefined ? String(description).trim() : existing.description,
        collegeId,
        id,
      ]
    );
    const updated = await db.get('SELECT * FROM departments WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      action: 'department_updated',
      entityType: 'department',
      entityId: id,
      details: `Updated department ${updated.name} (${updated.code})`,
    });
    res.json({ department: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const ref = await db.get('SELECT COUNT(*) AS cnt FROM announcements WHERE department_id = ?', [id]);
    if (Number(ref.cnt) > 0) {
      return res.status(400).json({ error: 'Cannot delete a department that has announcements.' });
    }
    const existing = await db.get('SELECT * FROM departments WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Department not found.' });

    await db.run('DELETE FROM departments WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      action: 'department_deleted',
      entityType: 'department',
      entityId: id,
      details: `Deleted department ${existing.name}`,
    });
    res.json({ message: 'Department deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;

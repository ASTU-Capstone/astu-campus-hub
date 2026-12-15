import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { logActivity } from '../services/audit.js';

const router = express.Router();

function slugify(text) {
  return String(text)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

router.get('/', async (req, res, next) => {
  try {
    const db = getDb();
    const categories = await db.query('SELECT * FROM categories ORDER BY name ASC');
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const { name, color } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Category name is required.' });
    const db = getDb();
    const result = await db.insert(
      'INSERT INTO categories (name, slug, color) VALUES (?, ?, ?)',
      [String(name).trim(), slugify(name), color || '#2563eb']
    );
    const created = await db.get('SELECT * FROM categories WHERE id = ?', [result.lastInsertRowid]);
    await logActivity({
      userId: req.user.id,
      action: 'category_created',
      entityType: 'category',
      entityId: created.id,
      details: `Created category ${created.name}`,
    });
    res.status(201).json({ category: created });
  } catch (err) {
    if (String(err.message).toLowerCase().includes('unique')) {
      return res.status(409).json({ error: 'Category already exists.' });
    }
    next(err);
  }
});

router.patch('/:id', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, color } = req.body || {};
    const db = getDb();
    const existing = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Category not found.' });

    const nextName = name !== undefined ? String(name).trim() : existing.name;
    await db.run(
      'UPDATE categories SET name = ?, slug = ?, color = ? WHERE id = ?',
      [nextName, slugify(nextName), color !== undefined ? color : existing.color, id]
    );
    const updated = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      action: 'category_updated',
      entityType: 'category',
      entityId: id,
      details: `Updated category ${updated.name}`,
    });
    res.json({ category: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const ref = await db.get('SELECT COUNT(*) AS cnt FROM announcements WHERE category_id = ?', [id]);
    if (Number(ref.cnt) > 0) {
      return res.status(400).json({ error: 'Cannot delete a category that has announcements.' });
    }
    const existing = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Category not found.' });

    await db.run('DELETE FROM categories WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      action: 'category_deleted',
      entityType: 'category',
      entityId: id,
      details: `Deleted category ${existing.name}`,
    });
    res.json({ message: 'Category deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;

import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles, optionalAuth } from '../middleware/auth.js';
import { logActivity } from '../services/audit.js';
import { notifyOnPublish, notifyAuthorReview } from '../services/notifications.js';
import { audienceFilter } from '../utils/audience.js';

const router = express.Router();

export const BASE_SELECT = `
  SELECT a.*,
         c.name AS category_name, c.slug AS category_slug, c.color AS category_color,
         d.name AS department_name, d.code AS department_code,
         source_college.name AS college_name, source_college.code AS college_code,
         target_department.name AS audience_department_name,
         target_college.name AS audience_college_name,
         author.full_name AS author_name, author.university_id AS author_university_id,
         reviewer.full_name AS reviewer_name
  FROM announcements a
  JOIN categories c ON a.category_id = c.id
  JOIN departments d ON a.department_id = d.id
  LEFT JOIN colleges source_college ON d.college_id = source_college.id
  LEFT JOIN departments target_department ON a.audience_department_id = target_department.id
  LEFT JOIN colleges target_college ON a.audience_college_id = target_college.id
  JOIN users author ON a.author_id = author.id
  LEFT JOIN users reviewer ON a.reviewer_id = reviewer.id
`;

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const {
      q,
      categoryId,
      departmentId,
      status,
      mine,
      importantOnly,
      upcomingOnly,
      fromDate,
      toDate,
    } = req.query;

    const conditions = [];
    const params = [];

    const user = req.user;
    const isAdmin = user?.role === 'admin';

    if (mine === 'true' && user) {
      conditions.push('a.author_id = ?');
      params.push(user.id);
      if (status) {
        conditions.push('a.status = ?');
        params.push(status);
      }
    } else if (isAdmin && status && status !== 'all') {
      conditions.push('a.status = ?');
      params.push(status);
    } else if (isAdmin && status === 'all') {
      // no status filter
    } else {
      // Default public/student view: ONLY verified published official notices
      conditions.push("a.status = 'published'");
    }

    const visibility = audienceFilter(user);
    if (visibility.sql) {
      conditions.push(visibility.sql);
      params.push(...visibility.params);
    }

    if (q && String(q).trim()) {
      const pattern = `%${String(q).trim()}%`;
      conditions.push('(LOWER(a.title) LIKE LOWER(?) OR LOWER(a.description) LIKE LOWER(?) OR LOWER(a.source_office) LIKE LOWER(?))');
      params.push(pattern, pattern, pattern);
    }

    if (categoryId) {
      conditions.push('a.category_id = ?');
      params.push(Number(categoryId));
    }

    if (departmentId) {
      conditions.push('a.department_id = ?');
      params.push(Number(departmentId));
    }

    if (importantOnly === 'true') {
      conditions.push('a.is_important = 1');
    }

    if (upcomingOnly === 'true') {
      const nowIso = new Date().toISOString();
      conditions.push('((a.deadline_date IS NOT NULL AND a.deadline_date >= ?) OR (a.event_date IS NOT NULL AND a.event_date >= ?))');
      params.push(nowIso, nowIso);
    }

    if (fromDate) {
      conditions.push('COALESCE(a.publication_date, a.created_at) >= ?');
      params.push(new Date(fromDate).toISOString());
    }

    if (toDate) {
      const end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
      conditions.push('COALESCE(a.publication_date, a.created_at) <= ?');
      params.push(end.toISOString());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `${BASE_SELECT} ${whereClause} ORDER BY a.is_important DESC, COALESCE(a.publication_date, a.created_at) DESC`;

    const db = getDb();
    const rows = await db.query(sql, params);
    res.json({ announcements: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const visibility = audienceFilter(req.user);
    const notice = await db.get(
      `${BASE_SELECT} WHERE a.id = ? ${visibility.sql ? `AND ${visibility.sql}` : ''}`,
      [Number(req.params.id), ...visibility.params]
    );
    if (!notice) {
      return res.status(404).json({ error: 'Announcement not found.' });
    }

    const user = req.user;
    const canViewUnpublished =
      user &&
      (user.role === 'admin' ||
        user.id === notice.author_id);

    if (notice.status !== 'published' && !canViewUnpublished) {
      return res.status(403).json({ error: 'You do not have permission to view this unverified announcement.' });
    }

    res.json({ announcement: notice });
  } catch (err) {
    next(err);
  }
});

function invalidDates({ event_date, deadline_date } = {}) {
  return [event_date, deadline_date].some(value => value != null && value !== '' &&
    (typeof value !== 'string' || !Number.isFinite(Date.parse(value))));
}

function positiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function resolveAudience(db, type, departmentValue, collegeValue) {
  if (!['department', 'college', 'campus'].includes(type)) {
    return { error: 'Audience must be department, college, or campus.' };
  }
  if (type === 'department') {
    const id = positiveId(departmentValue);
    const department = id && await db.get('SELECT id, name FROM departments WHERE id = ?', [id]);
    return department ? { department, college: null } : { error: 'Select a valid target department.' };
  }
  if (type === 'college') {
    const id = positiveId(collegeValue);
    const college = id && await db.get('SELECT id, name FROM colleges WHERE id = ?', [id]);
    return college ? { department: null, college } : { error: 'Select a valid target college.' };
  }
  return { department: null, college: null };
}

async function resolveSourceDepartment(db, departmentValue, audience, publisherDepartmentId) {
  const requestedId = positiveId(departmentValue);
  if (requestedId) {
    const requested = await db.get('SELECT id FROM departments WHERE id = ?', [requestedId]);
    if (requested) return requested;
  }
  if (audience.department) return audience.department;
  if (audience.college) {
    const collegeDepartment = await db.get(
      'SELECT id FROM departments WHERE college_id = ? ORDER BY id LIMIT 1',
      [audience.college.id]
    );
    if (collegeDepartment) return collegeDepartment;
  }
  const publisherDepartment = positiveId(publisherDepartmentId);
  if (publisherDepartment) {
    const ownDepartment = await db.get('SELECT id FROM departments WHERE id = ?', [publisherDepartment]);
    if (ownDepartment) return ownDepartment;
  }
  return db.get('SELECT id FROM departments ORDER BY id LIMIT 1');
}

router.post('/', authenticate, authorizeRoles('publisher', 'admin'), async (req, res, next) => {
  try {
    if (invalidDates(req.body)) return res.status(400).json({ error: 'Invalid event date or deadline.' });
    const {
      title,
      description,
      category_id,
      department_id,
      audience_type,
      audience_department_id,
      audience_college_id,
      source_office,
      is_important,
      deadline_date,
      event_date,
    } = req.body || {};

    if (!title || !description || !category_id || !audience_type) {
      return res.status(400).json({
        error: 'Title, description, category, and audience are required.',
      });
    }

    const db = getDb();
    const audience = await resolveAudience(db, audience_type, audience_department_id, audience_college_id);
    if (audience.error) return res.status(400).json({ error: audience.error });

    const cat = await db.get('SELECT id FROM categories WHERE id = ?', [Number(category_id)]);
    if (!cat) return res.status(400).json({ error: 'Invalid category.' });

    const dept = await resolveSourceDepartment(db, department_id, audience, req.user.department_id);
    if (!dept) return res.status(400).json({ error: 'A valid source department is required.' });
    const defaultOffice = audience_type === 'department'
      ? audience.department.name
      : audience_type === 'college'
        ? audience.college.name
        : 'Adama Science and Technology University';
    const office = (source_office && String(source_office).trim()) || defaultOffice;
    const nowIso = new Date().toISOString();
    // Publishers and admins publish announcements directly without requiring admin approval
    const result = await db.insert(
      `INSERT INTO announcements (
        title, description, category_id, department_id, author_id, source_office,
        audience_type, audience_department_id, audience_college_id,
        status, is_important, publication_date, deadline_date, event_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?)`,
      [
        String(title).trim(),
        String(description).trim(),
        Number(category_id),
        dept.id,
        req.user.id,
        office,
        audience_type,
        audience.department?.id ?? null,
        audience.college?.id ?? null,
        is_important ? 1 : 0,
        nowIso,
        deadline_date || null,
        event_date || null,
      ]
    );

    const created = await db.get(`${BASE_SELECT} WHERE a.id = ?`, [result.lastInsertRowid]);
    await logActivity({
      userId: req.user.id,
      action: 'announcement_published',
      entityType: 'announcement',
      entityId: created.id,
      details: `Published "${created.title}" directly`,
    });

    await notifyOnPublish(created);

    res.status(201).json({ announcement: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', authenticate, authorizeRoles('publisher', 'admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const existing = await db.get('SELECT * FROM announcements WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Announcement not found.' });

    if (req.user.role === 'publisher' && existing.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Publishers can only edit their own announcements.' });
    }
    if (req.user.role === 'publisher' && !['published', 'pending', 'rejected'].includes(existing.status)) {
      return res.status(400).json({ error: 'Withdrawn or archived announcements cannot be edited.' });
    }

    if (invalidDates(req.body)) return res.status(400).json({ error: 'Invalid event date or deadline.' });
    const {
      title,
      description,
      category_id,
      department_id,
      audience_type,
      audience_department_id,
      audience_college_id,
      source_office,
      is_important,
      deadline_date,
      event_date,
    } = req.body || {};

    const nowIso = new Date().toISOString();
    const nextStatus = existing.status === 'pending' ? 'published' : existing.status;
    const nextPubDate = existing.publication_date || (nextStatus === 'published' ? nowIso : null);
    const nextAudienceType = audience_type ?? existing.audience_type;
    const nextAudienceDepartmentId = audience_department_id !== undefined
      ? audience_department_id
      : nextAudienceType === existing.audience_type ? existing.audience_department_id : null;
    const nextAudienceCollegeId = audience_college_id !== undefined
      ? audience_college_id
      : nextAudienceType === existing.audience_type ? existing.audience_college_id : null;
    const audience = await resolveAudience(db, nextAudienceType, nextAudienceDepartmentId, nextAudienceCollegeId);
    if (audience.error) return res.status(400).json({ error: audience.error });
    const nextDepartmentId = department_id !== undefined ? positiveId(department_id) : existing.department_id;
    if (!nextDepartmentId || !await db.get('SELECT id FROM departments WHERE id = ?', [nextDepartmentId])) {
      return res.status(400).json({ error: 'Invalid source department.' });
    }

    const editResult = await db.run(
      `UPDATE announcements
       SET title = ?,
           description = ?,
           category_id = ?,
           department_id = ?,
           audience_type = ?,
           audience_department_id = ?,
           audience_college_id = ?,
           source_office = ?,
           is_important = ?,
           deadline_date = ?,
           event_date = ?,
           status = ?,
           publication_date = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = ?`,
      [
        title !== undefined ? String(title).trim() : existing.title,
        description !== undefined ? String(description).trim() : existing.description,
        category_id !== undefined ? Number(category_id) : existing.category_id,
        nextDepartmentId,
        nextAudienceType,
        audience.department?.id ?? null,
        audience.college?.id ?? null,
        source_office !== undefined ? String(source_office).trim() : existing.source_office,
        is_important !== undefined ? (is_important ? 1 : 0) : existing.is_important,
        deadline_date !== undefined ? (deadline_date || null) : existing.deadline_date,
        event_date !== undefined ? (event_date || null) : existing.event_date,
        nextStatus,
        nextPubDate,
        id,
        existing.status,
      ]
    );
    if (!editResult.changes) return res.status(409).json({ error: 'Announcement status changed. Refresh and try again.' });

    const updated = await db.get(`${BASE_SELECT} WHERE a.id = ?`, [id]);
    await logActivity({
      userId: req.user.id,
      action: 'announcement_edited',
      entityType: 'announcement',
      entityId: id,
      details: `Updated "${updated.title}"`,
    });

    res.json({ announcement: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/withdraw', authenticate, authorizeRoles('publisher', 'admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const existing = await db.get('SELECT * FROM announcements WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Announcement not found.' });

    if (req.user.role === 'admin') {
      return await moderate(req, res, existing, 'withdraw');
    }
    if (existing.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Publishers can only withdraw their own announcements.' });
    }

    await db.run(
      `UPDATE announcements SET status = 'withdrawn', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [id]
    );

    await logActivity({
      userId: req.user.id,
      action: 'announcement_withdrawn',
      entityType: 'announcement',
      entityId: id,
      details: `Withdrew "${existing.title}"`,
    });

    const updated = await db.get(`${BASE_SELECT} WHERE a.id = ?`, [id]);
    res.json({ announcement: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/review', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { decision } = req.body || {};
    if (!['approve', 'reject'].includes(decision)) {
      return res.status(400).json({ error: "Decision must be 'approve' or 'reject'." });
    }
    const existing = await getDb().get('SELECT * FROM announcements WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Announcement not found.' });
    return await moderate(req, res, existing, decision);
  } catch (err) {
    next(err);
  }
});

async function moderate(req, res, existing, decision) {
  const input = req.body?.reason ?? req.body?.review_note;
  const reason = typeof input === 'string' ? input.trim() : '';
  if (decision !== 'approve' && !reason) {
    return res.status(400).json({ error: 'A reason is required.' });
  }
  if (decision !== 'approve' && !['published', 'pending'].includes(existing.status)) {
    return res.status(409).json({ error: 'This announcement is no longer active.' });
  }

  const db = getDb();
  const status = { approve: 'published', reject: 'rejected', withdraw: 'withdrawn' }[decision];
  const now = new Date().toISOString();
  const result = await db.run(
    `UPDATE announcements
     SET status = ?, reviewer_id = ?, review_note = ?, reviewed_at = ?,
         publication_date = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = ?`,
    [status, req.user.id, reason || null, now, decision === 'approve' ? now : existing.publication_date,
      existing.id, existing.status]
  );
  if (!result.changes) return res.status(409).json({ error: 'Announcement status changed. Refresh and try again.' });

  await notifyAuthorReview(existing, status, reason);
  await logActivity({
    userId: req.user.id,
    action: decision === 'approve' ? 'announcement_approved' : `announcement_${status}`,
    entityType: 'announcement',
    entityId: existing.id,
    details: decision === 'approve' ? `Approved and published "${existing.title}"` : `${status}: "${existing.title}" - ${reason}`,
  });
  const updated = await db.get(`${BASE_SELECT} WHERE a.id = ?`, [existing.id]);
  if (status === 'published') await notifyOnPublish(updated);
  res.json({ announcement: updated });
}

router.post('/:id/archive', authenticate, authorizeRoles('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const db = getDb();
    const existing = await db.get('SELECT * FROM announcements WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Announcement not found.' });

    await db.run(
      `UPDATE announcements SET status = 'archived', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [id]
    );

    await logActivity({
      userId: req.user.id,
      action: 'announcement_archived',
      entityType: 'announcement',
      entityId: id,
      details: `Archived "${existing.title}"`,
    });

    const updated = await db.get(`${BASE_SELECT} WHERE a.id = ?`, [id]);
    res.json({ announcement: updated });
  } catch (err) {
    next(err);
  }
});

export default router;

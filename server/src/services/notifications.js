import { getDb } from '../db/database.js';

export async function notifyOnPublish(announcement) {
  const db = getDb();
  const hasUpcomingDeadline =
    announcement.deadline_date &&
    new Date(announcement.deadline_date).getTime() > Date.now() &&
    new Date(announcement.deadline_date).getTime() - Date.now() <= 14 * 86400000;

  if (!announcement.is_important && !hasUpcomingDeadline) {
    return;
  }

  const audienceCondition = announcement.audience_type === 'department'
    ? 'u.department_id = ?'
    : announcement.audience_type === 'college'
      ? 'u.department_id IN (SELECT id FROM departments WHERE college_id = ?)'
      : '1 = 1';
  const audienceId = announcement.audience_type === 'department'
    ? announcement.audience_department_id
    : announcement.audience_college_id;
  const audienceParams = announcement.audience_type === 'campus' ? [] : [audienceId];
  const users = await db.query(
    `SELECT u.id FROM users u LEFT JOIN student_preferences p ON p.student_id = u.id
     WHERE u.is_active = 1 AND u.role = 'student' AND ${audienceCondition}
       AND COALESCE(${announcement.is_important ? 'p.important' : 'p.deadlines'}, 1) = 1`,
    audienceParams
  );
  const type = announcement.is_important ? 'important_notice' : 'deadline_reminder';
  const title = announcement.is_important
    ? `Important Official Notice: ${announcement.title}`
    : `Upcoming Deadline: ${announcement.title}`;
  const message = `Published by ${announcement.source_office}${
    announcement.deadline_date
      ? ` • Deadline: ${new Date(announcement.deadline_date).toLocaleDateString()}`
      : ''
  }`;

  for (const u of users) {
    await db.insert(
      `INSERT INTO notifications (user_id, announcement_id, title, message, type, is_read)
       VALUES (?, ?, ?, ?, ?, 0)`,
      [u.id, announcement.id, title, message, type]
    );
  }
}

export async function notifyAuthorReview(announcement, decision, reviewNote) {
  const db = getDb();
  const title =
    decision === 'published'
      ? `Approved & Published: ${announcement.title}`
      : decision === 'withdrawn' ? `Withdrawn: ${announcement.title}`
      : `Revision Needed / Rejected: ${announcement.title}`;
  const message =
    decision === 'published'
      ? 'Your submitted announcement has been verified and published as an official notice.'
      : `Administrator review note: ${reviewNote || 'No reason provided.'}`;

  await db.insert(
    `INSERT INTO notifications (user_id, announcement_id, title, message, type, is_read)
     VALUES (?, ?, ?, ?, 'approval_update', 0)`,
    [announcement.author_id, announcement.id, title, message]
  );
}

import { getDb } from '../db/database.js';

// The publishing form records whole days. Use the campus day, including on UTC hosts.
export function campusDay(date = Date.now()) {
  const time = new Date(date).getTime();
  return Number.isFinite(time) ? new Date(time + 3 * 3600000).toISOString().slice(0, 10) : null;
}

export async function sendReminders(studentId = null) {
  const db = getDb();
  const day = db.dialect === 'postgres'
    ? "to_char(a.event_date AT TIME ZONE 'Africa/Addis_Ababa', 'YYYY-MM-DD')"
    : "date(a.event_date, '+3 hours')";
  // A unique partial index makes overlapping worker, login and registration runs safe.
  await db.run(`
    INSERT INTO notifications (user_id, announcement_id, type, title, message, is_read)
    SELECT s.student_id, a.id, 'deadline_reminder', 'Event reminder · ' || ${day},
           a.title || ' · ' || a.source_office, 0
    FROM student_activity s JOIN announcements a ON a.id = s.announcement_id
    JOIN users u ON u.id = s.student_id
    LEFT JOIN student_preferences p ON p.student_id = s.student_id
    WHERE s.registered_at IS NOT NULL AND s.attended_at IS NULL
      AND u.role = 'student' AND u.is_active = 1 AND a.status = 'published'
      AND (a.audience_type = 'campus'
        OR (a.audience_type = 'department' AND a.audience_department_id = u.department_id)
        OR (a.audience_type = 'college' AND a.audience_college_id =
          (SELECT college_id FROM departments WHERE id = u.department_id)))
      AND COALESCE(p.reminders, 1) = 1 AND ${day} IN (?, ?)
      ${studentId ? 'AND s.student_id = ?' : ''}
    ON CONFLICT DO NOTHING`,
    [campusDay(), campusDay(Date.now() + 86400000), ...(studentId ? [studentId] : [])]);
}

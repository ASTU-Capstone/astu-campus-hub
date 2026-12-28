CREATE TABLE IF NOT EXISTS student_preferences (
  student_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  important INTEGER NOT NULL DEFAULT 1,
  deadlines INTEGER NOT NULL DEFAULT 1,
  reminders INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS student_activity (
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  announcement_id INTEGER NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  saved INTEGER NOT NULL DEFAULT 0,
  registered_at TEXT,
  attended_at TEXT,
  certificate_id TEXT UNIQUE,
  certificate_data TEXT,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment_text TEXT,
  submitted_at TEXT,
  reply TEXT,
  PRIMARY KEY (student_id, announcement_id)
);

CREATE INDEX IF NOT EXISTS activity_by_notice ON student_activity(announcement_id);
CREATE UNIQUE INDEX IF NOT EXISTS one_event_alert
  ON notifications(user_id, announcement_id, title)
  WHERE type = 'deadline_reminder' AND substr(title, 1, 14) = 'Event reminder';

-- Digital Campus Notice and Event Aggregator
-- Neon PostgreSQL Schema

CREATE TABLE IF NOT EXISTS colleges (
  id SERIAL PRIMARY KEY,
  name VARCHAR(180) NOT NULL UNIQUE,
  code VARCHAR(20) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departments (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE,
  code VARCHAR(30) NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  college_id INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL,
  parent_department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS college_id INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL;
ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS parent_department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  color VARCHAR(20) DEFAULT '#2563eb',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  university_id VARCHAR(50) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'student',
  department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE users SET role = 'admin' WHERE role = 'reviewer';
UPDATE users SET role = 'publisher'
WHERE LOWER(email) IN ('publisher@astu.edu.et', 'osa.pub@astu.edu.et') AND role = 'admin';
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student', 'publisher', 'admin'));

CREATE TABLE IF NOT EXISTS announcements (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  author_id INTEGER NOT NULL REFERENCES users(id),
  source_office VARCHAR(150) NOT NULL,
  audience_type VARCHAR(20) NOT NULL DEFAULT 'department',
  audience_department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
  audience_college_id INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'published', 'rejected', 'withdrawn', 'archived')) DEFAULT 'pending',
  is_important INTEGER NOT NULL DEFAULT 0,
  publication_date TIMESTAMPTZ NULL,
  deadline_date TIMESTAMPTZ NULL,
  event_date TIMESTAMPTZ NULL,
  reviewer_id INTEGER NULL REFERENCES users(id),
  review_note TEXT NULL,
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS audience_type VARCHAR(20) NOT NULL DEFAULT 'department';
ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS audience_department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL;
ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS audience_college_id INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL;
UPDATE announcements
SET audience_department_id = department_id
WHERE audience_type = 'department' AND audience_department_id IS NULL;

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  announcement_id INTEGER NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(30) NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('important_notice', 'deadline_reminder', 'approval_update', 'feedback_reply'));

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id INTEGER NULL,
  details TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_history (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  guest_hash TEXT,
  question TEXT NOT NULL CHECK (length(question) BETWEEN 1 AND 500),
  reply TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'om', 'am')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((user_id IS NULL) <> (guest_hash IS NULL))
);
CREATE INDEX IF NOT EXISTS chat_history_user ON chat_history(user_id, id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS chat_history_guest ON chat_history(guest_hash, id) WHERE guest_hash IS NOT NULL;

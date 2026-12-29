import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { hashPassword, verifyPassword } from '../utils/auth.js';

const { Pool } = pg;

let dbAdapter = null;

const sessionSchema = `
  CREATE TABLE IF NOT EXISTS browser_sessions (
    session_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS browser_sessions_expiry ON browser_sessions(expires_at);
`;

function toPgPlaceholders(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

export function getDb() {
  if (!dbAdapter) {
    throw new Error('Database has not been initialized. Call initDb() first.');
  }
  return dbAdapter;
}

function ensureSqliteNotifications(sqlite) {
  const schema = `
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      announcement_id INTEGER NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('important_notice', 'deadline_reminder', 'approval_update', 'feedback_reply')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `;
  const existing = sqlite.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'notifications'").get();
  if (!existing || existing.sql.includes("'feedback_reply'")) {
    sqlite.exec(schema);
    return;
  }
  // SQLite requires a table rebuild to extend the type check. Engagement indexes are created below.
  sqlite.exec(`
    BEGIN IMMEDIATE;
    ALTER TABLE notifications RENAME TO previous_notifications;
    ${schema}
    INSERT INTO notifications (id, user_id, announcement_id, title, message, type, is_read, created_at)
      SELECT id, user_id, announcement_id, title, message, type, is_read, created_at FROM previous_notifications;
    DROP TABLE previous_notifications;
    COMMIT;
  `);
}

// Run inside the feedback update so a failed or duplicate reply cannot generate a notification.
const replyNotification = `
  INSERT INTO notifications (user_id, announcement_id, type, title, message, is_read)
  SELECT NEW.student_id, NEW.announcement_id, 'feedback_reply',
         'Publisher reply: ' || substr(title, 1, 230), NEW.reply, 0
  FROM announcements WHERE id = NEW.announcement_id;
`;

function migrateSqliteRoles(sqlite) {
  const schema = sqlite.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  ).get()?.sql || '';
  const hasPublisherRole = schema.includes("'publisher'");
  if (hasPublisherRole && !schema.includes("'reviewer'")) return hasPublisherRole;

  sqlite.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
  try {
    sqlite.exec(`
      CREATE TABLE users_role_migration (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        university_id TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('student', 'publisher', 'admin')) DEFAULT 'student',
        department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      INSERT INTO users_role_migration (
        id, university_id, full_name, email, password_hash, role,
        department_id, is_active, created_at, updated_at
      )
      SELECT id, university_id, full_name, email, password_hash,
             CASE WHEN role = 'reviewer' THEN 'admin' ELSE role END,
             department_id, is_active, created_at, updated_at
      FROM users;

      DROP TABLE users;
      ALTER TABLE users_role_migration RENAME TO users;
      COMMIT;
    `);
  } catch (error) {
    sqlite.exec('ROLLBACK;');
    throw error;
  } finally {
    sqlite.exec('PRAGMA foreign_keys = ON;');
  }

  return hasPublisherRole;
}

const engagementSchema = fs.readFileSync(new URL('./engagement.sql', import.meta.url), 'utf8');

function postgresAdapter(pool, connection = pool) {
  return {
    dialect: 'postgres',
    pool,
    async query(sql, params = []) {
      const res = await connection.query(toPgPlaceholders(sql), params);
      return res.rows;
    },
    async get(sql, params = []) {
      const res = await connection.query(toPgPlaceholders(sql), params);
      return res.rows[0] || null;
    },
    async run(sql, params = []) {
      const res = await connection.query(toPgPlaceholders(sql), params);
      return { changes: res.rowCount || 0, lastInsertRowid: res.rows?.[0]?.id ?? null };
    },
    async insert(sql, params = []) {
      const pgSql = toPgPlaceholders(sql).replace(/;\s*$/, '') + ' RETURNING id';
      const res = await connection.query(pgSql, params);
      return { lastInsertRowid: res.rows[0]?.id ?? null, changes: res.rowCount || 0 };
    },
    async close() {
      await pool.end();
    },
  };
}

export async function preparePostgres(connection) {
  const adapter = postgresAdapter(null, connection);
  const schemaSql = fs.readFileSync(new URL('./neon_schema.sql', import.meta.url), 'utf8');
  await connection.query(schemaSql);
  await connection.query(engagementSchema);
  await connection.query(`
    CREATE OR REPLACE FUNCTION notify_feedback_reply() RETURNS trigger AS $$
    BEGIN
      ${replyNotification}
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
    DROP TRIGGER IF EXISTS feedback_reply_notification ON student_activity;
    CREATE TRIGGER feedback_reply_notification AFTER UPDATE OF reply ON student_activity
      FOR EACH ROW WHEN (OLD.reply IS NULL AND NEW.reply IS NOT NULL AND NEW.submitted_at IS NOT NULL)
      EXECUTE FUNCTION notify_feedback_reply();
  `);
  await connection.query(sessionSchema);
  await seedIfEmpty(adapter);
}

export async function initDb(options = {}) {
  const connectionString = options.databaseUrl ?? process.env.DATABASE_URL;

  if (connectionString && !options.forceSqlite) {
    const pool = new Pool({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 10000,
      ssl: { rejectUnauthorized: true },
    });

    if (options.runtimeOnly) await pool.query('SELECT 1');

    const adapter = postgresAdapter(pool);
    if (!options.runtimeOnly) {
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        await connection.query('SELECT pg_advisory_xact_lock(714820)');
        await preparePostgres(connection);
        await connection.query('COMMIT');
      } catch (error) {
        await connection.query('ROLLBACK');
        throw error;
      } finally {
        connection.release();
      }
    }
    dbAdapter = adapter;
    console.log('Connected to Neon PostgreSQL database.');
    return adapter;
  }

  if (options.runtimeOnly || process.env.VERCEL) throw new Error('DATABASE_URL is required on Vercel.');
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath =
    options.sqlitePath ||
    process.env.DB_PATH ||
    path.resolve(process.cwd(), 'data', 'campus_notices.sqlite');

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA foreign_keys = ON;');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS colleges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      college_id INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL,
      parent_department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      color TEXT DEFAULT '#2563eb',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      university_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'publisher', 'admin')) DEFAULT 'student',
      department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      department_id INTEGER NOT NULL REFERENCES departments(id),
      author_id INTEGER NOT NULL REFERENCES users(id),
      source_office TEXT NOT NULL,
      audience_type TEXT NOT NULL DEFAULT 'department',
      audience_department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
      audience_college_id INTEGER NULL REFERENCES colleges(id) ON DELETE SET NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'published', 'rejected', 'withdrawn', 'archived')) DEFAULT 'pending',
      is_important INTEGER NOT NULL DEFAULT 0,
      publication_date TEXT NULL,
      deadline_date TEXT NULL,
      event_date TEXT NULL,
      reviewer_id INTEGER NULL REFERENCES users(id),
      review_note TEXT NULL,
      reviewed_at TEXT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      guest_hash TEXT,
      question TEXT NOT NULL CHECK (length(question) BETWEEN 1 AND 500),
      reply TEXT NOT NULL,
      language TEXT NOT NULL CHECK (language IN ('en', 'om', 'am')),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      CHECK ((user_id IS NULL) <> (guest_hash IS NULL))
    );
    CREATE INDEX IF NOT EXISTS chat_history_user ON chat_history(user_id, id) WHERE user_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS chat_history_guest ON chat_history(guest_hash, id) WHERE guest_hash IS NOT NULL;

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NULL,
      details TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const departmentColumns = sqlite.prepare('PRAGMA table_info(departments)').all();
  if (!departmentColumns.some((column) => column.name === 'college_id')) {
    sqlite.exec('ALTER TABLE departments ADD COLUMN college_id INTEGER REFERENCES colleges(id) ON DELETE SET NULL;');
  }
  if (!departmentColumns.some((column) => column.name === 'parent_department_id')) {
    sqlite.exec('ALTER TABLE departments ADD COLUMN parent_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL;');
  }
  const announcementColumns = sqlite.prepare('PRAGMA table_info(announcements)').all();
  if (!announcementColumns.some((column) => column.name === 'audience_type')) {
    sqlite.exec("ALTER TABLE announcements ADD COLUMN audience_type TEXT NOT NULL DEFAULT 'department';");
  }
  if (!announcementColumns.some((column) => column.name === 'audience_department_id')) {
    sqlite.exec('ALTER TABLE announcements ADD COLUMN audience_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL;');
  }
  if (!announcementColumns.some((column) => column.name === 'audience_college_id')) {
    sqlite.exec('ALTER TABLE announcements ADD COLUMN audience_college_id INTEGER REFERENCES colleges(id) ON DELETE SET NULL;');
  }
  sqlite.exec(`
    UPDATE announcements
    SET audience_department_id = department_id
    WHERE audience_type = 'department' AND audience_department_id IS NULL;
  `);

  const adapter = {
    dialect: 'sqlite',
    async query(sql, params = []) {
      return sqlite.prepare(sql).all(...params);
    },
    async get(sql, params = []) {
      return sqlite.prepare(sql).get(...params) || null;
    },
    async run(sql, params = []) {
      const info = sqlite.prepare(sql).run(...params);
      return { changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) };
    },
    async insert(sql, params = []) {
      const info = sqlite.prepare(sql).run(...params);
      return { lastInsertRowid: Number(info.lastInsertRowid), changes: info.changes };
    },
    async close() {
      sqlite.close();
    },
  };

  const hadPublisherRole = migrateSqliteRoles(sqlite);
  ensureSqliteNotifications(sqlite);
  sqlite.exec(engagementSchema);
  sqlite.exec(`
    CREATE TRIGGER IF NOT EXISTS feedback_reply_notification AFTER UPDATE OF reply ON student_activity
    WHEN OLD.reply IS NULL AND NEW.reply IS NOT NULL AND NEW.submitted_at IS NOT NULL
    BEGIN
      ${replyNotification}
    END;
  `);
  sqlite.exec(sessionSchema);
  await sqlite.prepare("UPDATE users SET role = 'admin' WHERE role = 'reviewer'").run();
  if (!hadPublisherRole) {
    await sqlite.prepare(
      "UPDATE users SET role = 'publisher' WHERE LOWER(email) IN ('publisher@astu.edu.et', 'osa.pub@astu.edu.et') AND role = 'admin'"
    ).run();
  }
  await seedIfEmpty(adapter);
  dbAdapter = adapter;
  if (!options.silent) {
    console.log('DATABASE_URL not set — using local SQLite fallback. Set DATABASE_URL in server/.env for Neon PostgreSQL.');
  }
  return adapter;
}

async function ensureProductionAdmin(db) {
  const demos = await db.query(`SELECT password_hash FROM users WHERE is_active = 1 AND LOWER(email) IN
    ('student@astu.edu.et', 'publisher@astu.edu.et', 'reviewer@astu.edu.et', 'admin@astu.edu.et', 'osa.pub@astu.edu.et')`);
  if (demos.some(user => verifyPassword('Password123!', user.password_hash))) {
    throw new Error('Active demo credentials detected. Disable demo accounts or use a clean production database.');
  }
  if (await db.get("SELECT id FROM users WHERE role = 'admin' AND is_active = 1 LIMIT 1")) return;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const universityId = process.env.ADMIN_UNIVERSITY_ID?.trim() || 'ASTU-ADMIN';
  if (!email || !email.includes('@') || !password || password.trim().length < 16) {
    throw new Error('First deployment requires ADMIN_EMAIL and a private ADMIN_PASSWORD of at least 16 characters.');
  }
  await db.insert(`INSERT INTO users (university_id, full_name, email, password_hash, role, is_active)
    VALUES (?, ?, ?, ?, 'admin', 1)`, [universityId, 'ASTU Pulse Administrator', email, hashPassword(password)]);
}

async function seedIfEmpty(db) {
  const existingDepartments = await db.get('SELECT COUNT(*) AS cnt FROM departments');
  const production = process.env.NODE_ENV === 'production' || process.env.VERCEL;
  // Preserve administrator changes to departments on subsequent production builds.
  if (production && Number(existingDepartments.cnt) > 0) return ensureProductionAdmin(db);
  await seedCollegesAndDepartments(db);
  if (Number(existingDepartments.cnt) > 0) return;

  const categories = [
    ['Examinations', 'examinations', '#dc2626'],
    ['Academic Results', 'academic-results', '#7c3aed'],
    ['Scholarships', 'scholarships', '#059669'],
    ['Academic Deadlines', 'academic-deadlines', '#d97706'],
    ['General Notices', 'general-notices', '#2563eb'],
    ['Campus Events', 'campus-events', '#0891b2'],
  ];
  for (const c of categories) {
    await db.insert('INSERT INTO categories (name, slug, color) VALUES (?, ?, ?)', c);
  }

  if (production) return ensureProductionAdmin(db);

  const demoPass = hashPassword('Password123!');
  const users = [
    ['UGR/30645/15', 'Helen Demeke', 'student@astu.edu.et', demoPass, 'student', 2, 1],
    ['STF/1042/14', 'Dr. Dawit Bekele', 'publisher@astu.edu.et', demoPass, 'publisher', 2, 1],
    ['STF/0815/12', 'Prof. Selamawit Tadesse', 'reviewer@astu.edu.et', demoPass, 'admin', 1, 1],
    ['ADM/0001/10', 'Abebe Kebede (Admin)', 'admin@astu.edu.et', demoPass, 'admin', 1, 1],
    ['STF/1102/15', 'Mekdes Alemu', 'osa.pub@astu.edu.et', demoPass, 'publisher', 4, 1],
  ];
  for (const u of users) {
    await db.insert(
      `INSERT INTO users (university_id, full_name, email, password_hash, role, department_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      u
    );
  }

  const now = new Date();
  const daysFromNow = (days) => new Date(now.getTime() + days * 86400000).toISOString();

  const notices = [
    [
      'Final Examination Schedule - Fall Semester 2026',
      'The official final examination timetable for all undergraduate engineering and computing programs has been finalized. Students must bring their valid ASTU Student ID card to every exam hall. Any course overlap must be reported to the Registrar Office at least 48 hours prior.',
      1, 1, 2, 'Office of the Registrar',
      'published', 1, daysFromNow(-2), daysFromNow(5), daysFromNow(10),
      3, 'Verified against Registrar master timetable.', daysFromNow(-2),
    ],
    [
      'Course Add/Drop Deadline for Regular Students',
      'Regular undergraduate students wishing to add or drop courses for the current semester must complete the process via the student portal before the deadline. Late submissions will not be accepted without Dean approval.',
      4, 1, 2, 'Office of the Registrar',
      'published', 1, daysFromNow(-1), daysFromNow(3), null,
      3, 'Approved for immediate publication.', daysFromNow(-1),
    ],
    [
      'ASTU Annual Tech & Innovation Expo 2026',
      'Join the Computer Science & Engineering and Software Engineering departments at the Main Auditorium for the annual student capstone & innovation showcase. Industry partners and alumni will be present.',
      6, 2, 5, 'Student Affairs & Dean Office',
      'published', 0, daysFromNow(-3), null, daysFromNow(6),
      3, 'Verified event schedule and venue booking.', daysFromNow(-3),
    ],
    [
      'Undergraduate Merit Scholarship Applications Open',
      'Applications for the 2026/2027 Academic Excellence & Need-Based Scholarship are now open for 2nd to 5th year students with CGPA >= 3.50. Submit transcripts and recommendation letters to the Scholarship & International Relations Office.',
      3, 5, 2, 'Scholarship & International Relations',
      'published', 1, daysFromNow(-4), daysFromNow(14), null,
      3, 'Approved by Academic VP office.', daysFromNow(-4),
    ],
    [
      'CSE-3201 Operating Systems Lab Make-up Session',
      'A make-up laboratory session for Section B students who missed the Monday lab due to power maintenance will be held this Friday at Lab Block 508, Room 204.',
      5, 2, 2, 'Computer Science & Engineering',
      'pending', 0, null, null, daysFromNow(2),
      null, null, null,
    ],
    [
      'Mid-Semester Grade Appeal Window',
      'Students who have inquiries regarding their posted mid-semester grades should submit formal appeal forms to their respective department heads.',
      2, 2, 2, 'Computer Science & Engineering',
      'rejected', 0, null, daysFromNow(4), null,
      3, 'Please specify exact room numbers and office hours for appeal submission.', daysFromNow(-1),
    ],
  ];

  for (const n of notices) {
    await db.insert(
      `INSERT INTO announcements (
        title, description, category_id, department_id, author_id, source_office,
        audience_type, audience_department_id,
        status, is_important, publication_date, deadline_date, event_date,
        reviewer_id, review_note, reviewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'department', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...n.slice(0, 6), n[3], ...n.slice(6)]
    );
  }

  await db.insert(
    `INSERT INTO notifications (user_id, announcement_id, title, message, type, is_read)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [1, 1, 'Important Official Notice: Final Examination Schedule - Fall Semester 2026', 'Published by Office of the Registrar. Exam period begins soon.', 'important_notice', 0]
  );
  await db.insert(
    `INSERT INTO notifications (user_id, announcement_id, title, message, type, is_read)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [1, 2, 'Upcoming Deadline: Course Add/Drop Deadline for Regular Students', 'Deadline is in 3 days. Please complete your registration adjustments.', 'deadline_reminder', 0]
  );

  const logs = [
    [2, 'announcement_submitted', 'announcement', 1, 'Submitted "Final Examination Schedule - Fall Semester 2026"'],
    [3, 'announcement_approved', 'announcement', 1, 'Approved and published "Final Examination Schedule - Fall Semester 2026"'],
    [2, 'announcement_submitted', 'announcement', 5, 'Submitted "CSE-3201 Operating Systems Lab Make-up Session" for review'],
    [3, 'announcement_rejected', 'announcement', 6, 'Rejected "Mid-Semester Grade Appeal Window": missing office hours'],
  ];
  for (const l of logs) {
    await db.insert(
      `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, ?, ?, ?)`,
      l
    );
  }
}

async function seedCollegesAndDepartments(db) {
  const colleges = [
    ['College of Applied Natural Sciences', 'CoANS'],
    ['College of Civil Engineering and Architecture', 'CoCEA'],
    ['College of Electrical Engineering and Computing', 'CoEEC'],
    ['College of Mechanical, Chemical and Materials Engineering', 'CoMCME'],
  ];
  const collegeIds = new Map();

  for (const [name, code] of colleges) {
    let college = await db.get('SELECT id FROM colleges WHERE code = ?', [code]);
    if (!college) {
      const result = await db.insert('INSERT INTO colleges (name, code) VALUES (?, ?)', [name, code]);
      college = { id: result.lastInsertRowid };
    } else {
      await db.run('UPDATE colleges SET name = ? WHERE id = ?', [name, college.id]);
    }
    collegeIds.set(code, college.id);
  }

  const departments = [
    ['Office of the Registrar', 'REG', 'Central university academic records, registration, and exam schedules', null],
    ['Computer Science and Engineering (CSE)', 'CSE', 'College of Electrical Engineering and Computing', 'CoEEC'],
    ['Software Engineering Program', 'SE', 'Program under Computer Science and Engineering', 'CoEEC', 'CSE'],
    ['Student Affairs & Dean Office', 'OSA', 'Campus life, student welfare, clubs, and general events', null],
    ['Scholarship & International Relations', 'SIR', 'Local and international scholarships, exchange programs, and grants', null],
    ['Civil Engineering', 'CE', 'School of Civil Engineering and Architecture', 'CoCEA'],
    ['Applied Biology', 'ABIO', '', 'CoANS'],
    ['Applied Chemistry', 'ACHEM', '', 'CoANS'],
    ['Applied Geology', 'AGEOL', '', 'CoANS'],
    ['Applied Mathematics', 'AMATH', '', 'CoANS'],
    ['Applied Physics', 'APHY', '', 'CoANS'],
    ['Pharmacy', 'PHARM', '', 'CoANS'],
    ['Industrial Chemistry', 'ICHEM', '', 'CoANS'],
    ['Architecture', 'ARCH', '', 'CoCEA'],
    ['Construction Technology and Management', 'CTM', '', 'CoCEA'],
    ['Urban Planning and Design', 'UPD', '', 'CoCEA'],
    ['Geomatics Engineering', 'GEOM', '', 'CoCEA'],
    ['Water Resources Engineering', 'WRE', '', 'CoCEA'],
    ['Electronics and Communication Engineering (ECE)', 'ECE', '', 'CoEEC'],
    ['Electrical Power and Control Engineering (EPCE)', 'EPCE', '', 'CoEEC'],
    ['Chemical Engineering', 'CHE', '', 'CoMCME'],
    ['Materials Science and Engineering', 'MSE', '', 'CoMCME'],
    ['Mechanical Design and Manufacturing Engineering', 'MDME', '', 'CoMCME'],
    ['Office of the Registrar', 'REG', 'Central university academic records, registration, and exam schedules', null],
    ['Student Affairs & Dean Office', 'OSA', 'Campus life, student welfare, clubs, and general events', null],
    ['Scholarship & International Relations', 'SIR', 'Local and international scholarships, exchange programs, and grants', null],
  ];

  for (const [name, code, description, collegeCode, parentCode] of departments) {
    const existing = await db.get(
      `SELECT id FROM departments
       WHERE code = ? OR name = ?
       ORDER BY CASE WHEN code = ? THEN 0 ELSE 1 END
       LIMIT 1`,
      [code, name, code]
    );
    const collegeId = collegeCode ? collegeIds.get(collegeCode) : null;
    const parentDepartment = parentCode
      ? await db.get('SELECT id FROM departments WHERE code = ?', [parentCode])
      : null;
    const parentDepartmentId = parentDepartment?.id ?? null;

    if (existing) {
      await db.run(
        'UPDATE departments SET name = ?, code = ?, description = ?, college_id = ?, parent_department_id = ? WHERE id = ?',
        [name, code, description, collegeId, parentDepartmentId, existing.id]
      );
    } else {
      await db.insert(
        'INSERT INTO departments (name, code, description, college_id, parent_department_id) VALUES (?, ?, ?, ?, ?)',
        [name, code, description, collegeId, parentDepartmentId]
      );
    }
  }
}

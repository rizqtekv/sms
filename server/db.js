import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, '..', 'data');
export const DB_PATH = path.join(DATA_DIR, 'school.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      designation TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Academics',
      qualification TEXT DEFAULT '',
      subjects_taught TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      joining_date TEXT DEFAULT '',
      monthly_salary REAL DEFAULT 0,
      class_teacher_of TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      address TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'teacher',
      staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admission_no TEXT UNIQUE NOT NULL,
      roll_no INTEGER NOT NULL DEFAULT 1,
      full_name TEXT NOT NULL,
      class_num INTEGER NOT NULL CHECK(class_num BETWEEN 1 AND 12),
      section TEXT NOT NULL DEFAULT 'A',
      stream TEXT NOT NULL DEFAULT 'General',
      gender TEXT NOT NULL DEFAULT 'Male',
      dob TEXT DEFAULT '',
      blood_group TEXT DEFAULT '',
      guardian_name TEXT NOT NULL,
      guardian_relation TEXT DEFAULT 'Father',
      guardian_phone TEXT DEFAULT '',
      guardian_email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      admission_date TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      class_group TEXT NOT NULL,
      max_marks REAL NOT NULL DEFAULT 100,
      pass_marks REAL NOT NULL DEFAULT 33,
      is_optional INTEGER NOT NULL DEFAULT 0,
      UNIQUE(code, class_group)
    );

    CREATE TABLE IF NOT EXISTS exams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      term TEXT NOT NULL DEFAULT 'Term 1',
      academic_year TEXT NOT NULL DEFAULT '2026-27',
      start_date TEXT DEFAULT '',
      end_date TEXT DEFAULT '',
      max_marks_override REAL,
      status TEXT NOT NULL DEFAULT 'upcoming',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      marks_obtained REAL,
      max_marks REAL NOT NULL DEFAULT 100,
      is_absent INTEGER NOT NULL DEFAULT 0,
      remarks TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(exam_id, student_id, subject_id)
    );

    CREATE TABLE IF NOT EXISTS exam_remarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      teacher_remark TEXT DEFAULT '',
      conduct TEXT DEFAULT 'Very Good',
      promoted_to TEXT DEFAULT '',
      UNIQUE(exam_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('present','absent','late','excused')),
      note TEXT DEFAULT '',
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS fee_structures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_group TEXT NOT NULL,
      fee_head TEXT NOT NULL,
      amount REAL NOT NULL,
      frequency TEXT NOT NULL DEFAULT 'quarterly',
      academic_year TEXT NOT NULL DEFAULT '2026-27',
      UNIQUE(class_group, fee_head, academic_year)
    );

    CREATE TABLE IF NOT EXISTS fee_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT UNIQUE NOT NULL,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      fee_head TEXT NOT NULL,
      period_label TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL,
      due_date TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fee_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no TEXT UNIQUE NOT NULL,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      invoice_id INTEGER REFERENCES fee_invoices(id) ON DELETE SET NULL,
      amount_paid REAL NOT NULL,
      payment_date TEXT NOT NULL,
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      reference_no TEXT DEFAULT '',
      received_by TEXT DEFAULT 'Office',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_num INTEGER NOT NULL CHECK(class_num BETWEEN 1 AND 12),
      section TEXT NOT NULL DEFAULT 'A',
      day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Mon','Tue','Wed','Thu','Fri','Sat')),
      period_no INTEGER NOT NULL CHECK(period_no BETWEEN 1 AND 8),
      subject_name TEXT NOT NULL,
      teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
      UNIQUE(class_num, section, day_of_week, period_no)
    );

    CREATE TABLE IF NOT EXISTS online_tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subject_name TEXT NOT NULL,
      class_num INTEGER NOT NULL CHECK(class_num BETWEEN 1 AND 12),
      section TEXT NOT NULL DEFAULT 'all',
      join_code TEXT UNIQUE NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 15,
      total_marks REAL NOT NULL DEFAULT 0,
      show_result_immediately INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','live','ended')),
      started_at TEXT,
      ended_at TEXT,
      created_by TEXT DEFAULT 'Admin',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS online_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_id INTEGER NOT NULL REFERENCES online_tests(id) ON DELETE CASCADE,
      q_order INTEGER NOT NULL DEFAULT 1,
      question_text TEXT NOT NULL,
      option_a TEXT NOT NULL,
      option_b TEXT NOT NULL,
      option_c TEXT NOT NULL,
      option_d TEXT NOT NULL,
      correct_option TEXT NOT NULL CHECK(correct_option IN ('A','B','C','D')),
      marks REAL NOT NULL DEFAULT 1,
      explanation TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS online_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_id INTEGER NOT NULL REFERENCES online_tests(id) ON DELETE CASCADE,
      student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      student_name TEXT NOT NULL,
      roll_no TEXT DEFAULT '',
      class_label TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress','submitted')),
      answers_json TEXT NOT NULL DEFAULT '{}',
      answered_count INTEGER NOT NULL DEFAULT 0,
      score REAL NOT NULL DEFAULT 0,
      max_score REAL NOT NULL DEFAULT 0,
      tab_switches INTEGER NOT NULL DEFAULT 0,
      started_at TEXT DEFAULT (datetime('now')),
      submitted_at TEXT,
      last_seen_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL DEFAULT 'system',
      severity TEXT NOT NULL DEFAULT 'info' CHECK(severity IN ('info','success','warning','danger')),
      title TEXT NOT NULL,
      message TEXT DEFAULT '',
      actor TEXT DEFAULT 'System',
      meta_json TEXT DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER,
      class_num INTEGER,
      section TEXT DEFAULT 'all',
      category TEXT NOT NULL DEFAULT 'general',
      title TEXT NOT NULL,
      message TEXT DEFAULT '',
      refresh_topic TEXT DEFAULT 'overview',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL DEFAULT 'notice' CHECK(kind IN ('notice','homework')),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      subject_name TEXT DEFAULT '',
      target_class INTEGER NOT NULL DEFAULT 0,
      target_section TEXT NOT NULL DEFAULT 'all',
      due_date TEXT DEFAULT '',
      pinned INTEGER NOT NULL DEFAULT 0,
      posted_by TEXT DEFAULT 'Principal',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS issued_certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cert_no TEXT UNIQUE NOT NULL,
      cert_type TEXT NOT NULL CHECK(cert_type IN ('bonafide','tc','character')),
      student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      student_name TEXT NOT NULL,
      admission_no TEXT DEFAULT '',
      class_label TEXT DEFAULT '',
      reason TEXT DEFAULT '',
      conduct TEXT DEFAULT 'Good',
      issued_by TEXT DEFAULT 'Principal',
      issued_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fee_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      adj_type TEXT NOT NULL CHECK(adj_type IN ('discount','fine')),
      label TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      adj_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_by TEXT DEFAULT 'Admin',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cashbook_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_type TEXT NOT NULL CHECK(entry_type IN ('income','expense')),
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      entry_date TEXT NOT NULL,
      payment_mode TEXT DEFAULT 'Cash',
      notes TEXT DEFAULT '',
      created_by TEXT DEFAULT 'Admin',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_type TEXT NOT NULL DEFAULT 'staff' CHECK(account_type IN ('staff','student')),
      identifier TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
      full_name TEXT DEFAULT '',
      role_or_class TEXT DEFAULT '',
      note TEXT DEFAULT '',
      code_hash TEXT DEFAULT '',
      expires_at TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','issued','completed','dismissed')),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_num, section, status);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id, date);
    CREATE INDEX IF NOT EXISTS idx_marks_exam_student ON marks(exam_id, student_id);
    CREATE INDEX IF NOT EXISTS idx_payments_student ON fee_payments(student_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_student ON fee_invoices(student_id);
    CREATE INDEX IF NOT EXISTS idx_fee_adj_student ON fee_adjustments(student_id);
    CREATE INDEX IF NOT EXISTS idx_cashbook_date ON cashbook_entries(entry_date DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_online_questions_test ON online_questions(test_id, q_order);
    CREATE INDEX IF NOT EXISTS idx_online_attempts_test ON online_attempts(test_id, status);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_cat ON activity_logs(category, id DESC);
    CREATE INDEX IF NOT EXISTS idx_stu_notif_target ON student_notifications(student_id, class_num, id DESC);
    CREATE INDEX IF NOT EXISTS idx_notices_target ON notices(target_class, kind, id DESC);
  `);

  // Safe migration: add result_visibility ('full' | 'score_only' | 'hidden') to existing online_tests
  const testCols = db.prepare(`PRAGMA table_info(online_tests)`).all().map((c) => c.name);
  if (!testCols.includes('result_visibility')) {
    db.exec(`ALTER TABLE online_tests ADD COLUMN result_visibility TEXT NOT NULL DEFAULT 'full';`);
    db.exec(`UPDATE online_tests SET result_visibility = CASE WHEN show_result_immediately = 1 THEN 'full' ELSE 'hidden' END;`);
  }
  if (!testCols.includes('results_published')) {
    db.exec(`ALTER TABLE online_tests ADD COLUMN results_published INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!testCols.includes('scheduled_start')) {
    db.exec(`ALTER TABLE online_tests ADD COLUMN scheduled_start TEXT;`);
  }
  if (!testCols.includes('scheduled_end')) {
    db.exec(`ALTER TABLE online_tests ADD COLUMN scheduled_end TEXT;`);
  }

  // Safe migration: add student portal login fields to students
  const stuCols = db.prepare(`PRAGMA table_info(students)`).all().map((c) => c.name);
  if (!stuCols.includes('password_hash')) {
    db.exec(`ALTER TABLE students ADD COLUMN password_hash TEXT DEFAULT '';`);
  }
  if (!stuCols.includes('login_enabled')) {
    db.exec(`ALTER TABLE students ADD COLUMN login_enabled INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!stuCols.includes('last_login_at')) {
    db.exec(`ALTER TABLE students ADD COLUMN last_login_at TEXT;`);
  }
  if (!stuCols.includes('last_notif_seen_id')) {
    db.exec(`ALTER TABLE students ADD COLUMN last_notif_seen_id INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!stuCols.includes('photo_data')) {
    db.exec(`ALTER TABLE students ADD COLUMN photo_data TEXT DEFAULT '';`);
  }

  // Safe migration: attempt_token on online_attempts for tamper-proof exam sessions
  const attCols = db.prepare(`PRAGMA table_info(online_attempts)`).all().map((c) => c.name);
  if (!attCols.includes('attempt_token')) {
    db.exec(`ALTER TABLE online_attempts ADD COLUMN attempt_token TEXT;`);
  }

  // Safe migration: entity_id on activity_logs for exact testId / entity filtering
  const logCols = db.prepare(`PRAGMA table_info(activity_logs)`).all().map((c) => c.name);
  if (!logCols.includes('entity_id')) {
    db.exec(`ALTER TABLE activity_logs ADD COLUMN entity_id INTEGER;`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON activity_logs(category, entity_id, id DESC);`);
  }

  // Clear legacy personal gift dedication string if still present
  db.prepare(`
    UPDATE settings SET value = ''
    WHERE key = 'dedication_note' AND value LIKE '%very first mentor%'
  `).run();

  // Replace placeholder school address with SRM Public School real address
  db.prepare(`
    UPDATE settings SET value = 'Itauaa Kedarnath Bhojipura Bareilly 243202'
    WHERE key = 'address' AND (value = '' OR value LIKE '%Lucknow%')
  `).run();

  // Rename legacy SRMS College branding to SRM Public School
  db.prepare(`
    UPDATE settings SET value = 'SRM Public School'
    WHERE key = 'school_name' AND value = 'SRMS College'
  `).run();
  db.prepare(`
    UPDATE notices SET title = REPLACE(title, 'SRMS College', 'SRM Public School'),
      body = REPLACE(body, 'SRMS College', 'SRM Public School')
    WHERE title LIKE '%SRMS College%' OR body LIKE '%SRMS College%'
  `).run();
  db.prepare(`
    UPDATE activity_logs SET title = REPLACE(title, 'SRMS College', 'SRM Public School')
    WHERE title LIKE '%SRMS College%'
  `).run();
}

export function getClassGroup(classNum, stream = 'General') {
  if (classNum <= 5) return 'primary';
  if (classNum <= 8) return 'middle';
  if (classNum <= 10) return 'secondary';
  const s = (stream || 'Science').toLowerCase();
  if (s === 'commerce') return 'commerce';
  if (s === 'arts' || s === 'humanities') return 'arts';
  return 'science';
}

export function getFeeTier(classNum) {
  if (classNum <= 5) return 'primary';
  if (classNum <= 8) return 'middle';
  if (classNum <= 10) return 'secondary';
  return 'senior';
}

export function calculateGrade(percent, passingPercent = 33) {
  if (percent >= 91) return { grade: 'A1', label: 'Outstanding' };
  if (percent >= 81) return { grade: 'A2', label: 'Excellent' };
  if (percent >= 71) return { grade: 'B1', label: 'Very Good' };
  if (percent >= 61) return { grade: 'B2', label: 'Good' };
  if (percent >= 51) return { grade: 'C1', label: 'Above Average' };
  if (percent >= 41) return { grade: 'C2', label: 'Average' };
  if (percent >= passingPercent) return { grade: 'D', label: 'Pass' };
  return { grade: 'E', label: 'Needs Improvement' };
}

export function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, String(value));
}

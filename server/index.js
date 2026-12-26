import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db, DB_PATH, initSchema, getClassGroup, getFeeTier,
  calculateGrade, getAllSettings, getSetting, setSetting,
} from './db.js';
import { hashPassword, verifyPassword, signToken, verifyToken, parseCookies, rateLimit } from './auth.js';
import { seedDatabase } from './seed.js';
import { registerLiveTestRoutes } from './liveTests.js';
import { registerLogRoutes, logActivity } from './logger.js';
import { registerStudentPortalRoutes, requireStudent } from './studentAuth.js';
import { registerBatchBRoutes } from './featuresB.js';
import { registerBatchCRoutes, getStudentFeeBalance } from './featuresC.js';
import { pushStudentEvent } from './studentEvents.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

// Auto-initialize and seed on first run if empty
initSchema();
seedDatabase({ force: false });

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Auth middleware helpers
function getSessionUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = bearer || cookies.srms_token;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload?.id) return null;
  return db.prepare('SELECT id, username, full_name, role, staff_id FROM users WHERE id = ?').get(payload.id) || null;
}

function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  req.user = user;
  next();
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    next();
  };
}

// Wrap sync SQLite route handlers nicely
const safe = (fn) => (req, res, next) => {
  try {
    const result = fn(req, res, next);
    if (result && typeof result.catch === 'function') result.catch(next);
  } catch (err) {
    next(err);
  }
};

// ---------------- PUBLIC & AUTH ROUTES ----------------

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/public/school-info', safe((req, res) => {
  const s = getAllSettings();
  res.json({
    school_name: s.school_name || 'School Management System',
    tagline: s.tagline || '',
    dedication_note: s.dedication_note || '',
    academic_year: s.academic_year || '2026-27',
    principal_name: s.principal_name || '',
    address: s.address || '',
    phone: s.phone || '',
    currency_symbol: s.currency_symbol || '₹',
    school_logo_data: s.school_logo_data || '',
  });
}));

app.post('/api/auth/login', rateLimit({ windowMs: 60_000, max: 15, message: 'Too many login attempts. Please wait a minute.' }), safe((req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username).trim().toLowerCase());
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  const token = signToken({ id: user.id, role: user.role });
  res.setHeader('Set-Cookie', `srms_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`);
  res.json({
    user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role, staff_id: user.staff_id },
    token,
  });
}));

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'srms_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/auth/me', safe((req, res) => {
  const user = getSessionUser(req);
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ user, settings: getAllSettings() });
}));

app.post('/api/auth/change-password', requireAuth, safe((req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(String(currentPassword), user.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), req.user.id);
  res.json({ ok: true, message: 'Password updated successfully.' });
}));

const hashResetCode = (code) => crypto.createHash('sha256').update(String(code).trim()).digest('hex');

app.post('/api/auth/forgot-password', rateLimit({ windowMs: 60_000, max: 10, message: 'Too many reset requests. Please wait a minute.' }), safe((req, res) => {
  const raw = String(req.body?.username || '').trim().toLowerCase();
  const note = String(req.body?.note || '').trim().slice(0, 240);
  if (!raw) {
    return res.status(400).json({ error: 'Please enter your username or registered email.' });
  }
  const user = db.prepare(`SELECT id, username, full_name, role, staff_id FROM users WHERE LOWER(username) = ?`).get(raw)
    || db.prepare(`
        SELECT u.id, u.username, u.full_name, u.role, u.staff_id
        FROM users u JOIN staff s ON s.id = u.staff_id
        WHERE LOWER(s.email) = ?
      `).get(raw);

  if (user) {
    db.prepare(`
      INSERT INTO password_reset_requests (account_type, identifier, user_id, full_name, role_or_class, note, status)
      VALUES ('staff', ?, ?, ?, ?, ?, 'pending')
    `).run(user.username, user.id, user.full_name, user.role, note);

    logActivity({
      category: 'system',
      severity: 'warning',
      title: `Password reset requested: @${user.username}`,
      message: `${user.full_name} (${user.role}) requested a password reset${note ? ` — "${note}"` : ''}. Open School Settings → Staff Login Accounts to generate a 6-digit reset code.`,
      actor: user.full_name,
    });
  }

  res.json({
    ok: true,
    message: 'If this account exists, a reset request has been sent to the Principal / Admin office. Ask them for your 6-digit reset code to set a new password.',
  });
}));

app.post('/api/auth/reset-password', rateLimit({ windowMs: 60_000, max: 10, message: 'Too many reset attempts. Please wait a minute.' }), safe((req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim().replace(/\s+/g, '');
  const newPassword = String(req.body?.newPassword || '');

  if (!username || !code || newPassword.length < 6) {
    return res.status(400).json({ error: 'Username, 6-digit reset code, and new password (6+ chars) are required.' });
  }
  const user = db.prepare('SELECT id, username, full_name FROM users WHERE LOWER(username) = ?').get(username);
  if (!user) {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }
  const codeHash = hashResetCode(code);
  const reqRow = db.prepare(`
    SELECT * FROM password_reset_requests
    WHERE user_id = ? AND account_type = 'staff' AND status = 'issued'
      AND code_hash = ? AND expires_at > datetime('now')
    ORDER BY id DESC LIMIT 1
  `).get(user.id, codeHash);

  if (!reqRow) {
    return res.status(400).json({ error: 'Invalid or expired reset code. Please request a new code from your Admin.' });
  }

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
    db.prepare(`UPDATE password_reset_requests SET status = 'completed', code_hash = '' WHERE user_id = ? AND status IN ('pending','issued')`).run(user.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  logActivity({
    category: 'system',
    severity: 'success',
    title: `Password reset completed: @${user.username}`,
    message: `${user.full_name} set a new password using a verified reset code.`,
    actor: user.full_name,
  });

  res.json({ ok: true, message: 'Password updated! You can now sign in with your new password.' });
}));

app.get('/api/password-resets', requireAuth, requireRoles('admin'), safe((req, res) => {
  const rows = db.prepare(`
    SELECT id, account_type, identifier, user_id, student_id, full_name, role_or_class, note, expires_at, status, created_at
    FROM password_reset_requests
    WHERE status IN ('pending','issued')
    ORDER BY id DESC
    LIMIT 30
  `).all();
  res.json(rows);
}));

app.post('/api/users/:id/issue-reset-code', requireAuth, requireRoles('admin'), safe((req, res) => {
  const userId = Number(req.params.id);
  const user = db.prepare('SELECT id, username, full_name, role FROM users WHERE id = ?').get(userId);
  if (!user) return res.status(404).json({ error: 'User account not found.' });

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashResetCode(code);
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString().replace('T', ' ').slice(0, 19);

  db.exec('BEGIN');
  try {
    db.prepare(`UPDATE password_reset_requests SET status = 'dismissed', code_hash = '' WHERE user_id = ? AND status IN ('pending','issued')`).run(userId);
    db.prepare(`
      INSERT INTO password_reset_requests (account_type, identifier, user_id, full_name, role_or_class, code_hash, expires_at, status)
      VALUES ('staff', ?, ?, ?, ?, ?, ?, 'issued')
    `).run(user.username, user.id, user.full_name, user.role, codeHash, expiresAt);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  logActivity({
    category: 'system',
    severity: 'info',
    title: `Reset code issued for @${user.username}`,
    message: `Admin generated a 15-minute 6-digit password reset code for ${user.full_name}.`,
    actor: req.user.full_name,
  });

  res.json({ ok: true, code, expiresAt, username: user.username, fullName: user.full_name });
}));

app.post('/api/password-resets/:id/dismiss', requireAuth, requireRoles('admin'), safe((req, res) => {
  db.prepare(`UPDATE password_reset_requests SET status = 'dismissed', code_hash = '' WHERE id = ?`).run(Number(req.params.id));
  res.json({ ok: true });
}));

// ---------------- DASHBOARD ----------------

app.get('/api/dashboard', requireAuth, safe((req, res) => {
  const totalStudents = db.prepare(`SELECT COUNT(*) as c FROM students WHERE status = 'active'`).get().c;
  const totalStaff = db.prepare(`SELECT COUNT(*) as c FROM staff WHERE status = 'active'`).get().c;
  const maleCount = db.prepare(`SELECT COUNT(*) as c FROM students WHERE status = 'active' AND gender = 'Male'`).get().c;
  const femaleCount = db.prepare(`SELECT COUNT(*) as c FROM students WHERE status = 'active' AND gender = 'Female'`).get().c;

  // Class 1-12 enrollment
  const classRows = db.prepare(`
    SELECT class_num, COUNT(*) as count
    FROM students WHERE status = 'active'
    GROUP BY class_num ORDER BY class_num
  `).all();
  const enrollmentByClass = Array.from({ length: 12 }, (_, idx) => {
    const found = classRows.find((r) => r.class_num === idx + 1);
    return { class_num: idx + 1, label: `C${idx + 1}`, count: found ? found.count : 0 };
  });

  // Attendance stats for latest recorded date
  const latestAttDate = db.prepare(`SELECT MAX(date) as d FROM attendance`).get()?.d || new Date().toISOString().slice(0, 10);
  const attTodayRows = db.prepare(`SELECT status, COUNT(*) as c FROM attendance WHERE date = ? GROUP BY status`).all(latestAttDate);
  const attMap = Object.fromEntries(attTodayRows.map((r) => [r.status, r.c]));
  const attTotal = (attMap.present || 0) + (attMap.absent || 0) + (attMap.late || 0) + (attMap.excused || 0);
  const attendanceRate = attTotal > 0 ? Math.round((((attMap.present || 0) + (attMap.late || 0)) / attTotal) * 1000) / 10 : 0;

  // Attendance trend last 7 recorded days
  const trendRows = db.prepare(`
    SELECT date,
      SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) as present,
      SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
      COUNT(*) as total
    FROM attendance
    GROUP BY date
    ORDER BY date DESC
    LIMIT 7
  `).all().reverse();
  const attendanceTrend = trendRows.map((r) => ({
    date: r.date.slice(5),
    fullDate: r.date,
    rate: r.total > 0 ? Math.round((r.present / r.total) * 100) : 0,
    present: r.present,
    absent: r.absent,
  }));

  // Fee totals (including concessions/discounts & late fines)
  const totalBilled = db.prepare(`SELECT COALESCE(SUM(amount), 0) as s FROM fee_invoices`).get().s;
  const totalCollected = db.prepare(`SELECT COALESCE(SUM(amount_paid), 0) as s FROM fee_payments`).get().s;
  const totalDiscounts = db.prepare(`SELECT COALESCE(SUM(amount), 0) as s FROM fee_adjustments WHERE adj_type = 'discount'`).get().s;
  const totalFines = db.prepare(`SELECT COALESCE(SUM(amount), 0) as s FROM fee_adjustments WHERE adj_type = 'fine'`).get().s;
  const netBilled = Math.max(0, totalBilled + totalFines - totalDiscounts);
  const totalPending = Math.max(0, netBilled - totalCollected);

  // Monthly fee collection
  const feeMonthlyRows = db.prepare(`
    SELECT substr(payment_date, 1, 7) as month, SUM(amount_paid) as collected
    FROM fee_payments
    GROUP BY month
    ORDER BY month
  `).all();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const feeCollectionTrend = feeMonthlyRows.map((r) => {
    const [, m] = r.month.split('-');
    return { month: monthNames[Number(m) - 1] || r.month, collected: Math.round(r.collected) };
  });

  // Recent payments
  const recentPayments = db.prepare(`
    SELECT p.id, p.receipt_no, p.amount_paid, p.payment_date, p.payment_mode,
           s.full_name as student_name, s.class_num, s.section
    FROM fee_payments p
    JOIN students s ON s.id = p.student_id
    ORDER BY p.payment_date DESC, p.id DESC
    LIMIT 6
  `).all();

  // Exams list
  const exams = db.prepare(`SELECT * FROM exams ORDER BY start_date DESC LIMIT 4`).all();

  // Tiers summary
  const tiers = {
    primary: db.prepare(`SELECT COUNT(*) as c FROM students WHERE status = 'active' AND class_num BETWEEN 1 AND 5`).get().c,
    middle: db.prepare(`SELECT COUNT(*) as c FROM students WHERE status = 'active' AND class_num BETWEEN 6 AND 8`).get().c,
    secondary: db.prepare(`SELECT COUNT(*) as c FROM students WHERE status = 'active' AND class_num BETWEEN 9 AND 10`).get().c,
    senior: db.prepare(`SELECT COUNT(*) as c FROM students WHERE status = 'active' AND class_num BETWEEN 11 AND 12`).get().c,
  };

  res.json({
    kpis: {
      totalStudents,
      totalStaff,
      maleCount,
      femaleCount,
      latestAttDate,
      attendanceRate,
      presentCount: (attMap.present || 0) + (attMap.late || 0),
      absentCount: attMap.absent || 0,
      totalBilled,
      totalCollected,
      totalPending,
      collectionRate: totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 1000) / 10 : 0,
    },
    tiers,
    enrollmentByClass,
    attendanceTrend,
    feeCollectionTrend,
    recentPayments,
    exams,
  });
}));

// ---------------- STUDENTS ----------------

app.get('/api/students', requireAuth, safe((req, res) => {
  const { search = '', classNum = '', section = '', status = 'active', stream = '' } = req.query;
  const where = [];
  const params = [];

  if (status && status !== 'all') {
    where.push('s.status = ?');
    params.push(String(status));
  }
  if (classNum && classNum !== 'all') {
    where.push('s.class_num = ?');
    params.push(Number(classNum));
  }
  if (section && section !== 'all') {
    where.push('s.section = ?');
    params.push(String(section));
  }
  if (stream && stream !== 'all') {
    where.push('s.stream = ?');
    params.push(String(stream));
  }
  if (String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(s.full_name LIKE ? OR s.admission_no LIKE ? OR s.guardian_name LIKE ? OR s.guardian_phone LIKE ?)');
    params.push(q, q, q, q);
  }

  const sql = `
    SELECT s.*,
      COALESCE((SELECT SUM(amount) FROM fee_invoices fi WHERE fi.student_id = s.id), 0) as fee_billed,
      COALESCE((SELECT SUM(amount_paid) FROM fee_payments fp WHERE fp.student_id = s.id), 0) as fee_paid,
      COALESCE((SELECT SUM(amount) FROM fee_adjustments fa WHERE fa.student_id = s.id AND fa.adj_type = 'discount'), 0) as fee_discounts,
      COALESCE((SELECT SUM(amount) FROM fee_adjustments fa WHERE fa.student_id = s.id AND fa.adj_type = 'fine'), 0) as fee_fines,
      COALESCE((SELECT ROUND(100.0 * SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1)
                FROM attendance a WHERE a.student_id = s.id), 0) as attendance_pct
    FROM students s
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY s.class_num ASC, s.section ASC, s.roll_no ASC, s.full_name ASC
  `;
  const rows = db.prepare(sql).all(...params);
  res.json(rows.map((r) => ({ ...r, fee_due: Math.max(0, r.fee_billed + r.fee_fines - r.fee_discounts - r.fee_paid) })));
}));

app.get('/api/students/:id', requireAuth, safe((req, res) => {
  const id = Number(req.params.id);
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });

  const attSummary = db.prepare(`
    SELECT
      COUNT(*) as total_days,
      SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present,
      SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
      SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late,
      SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) as excused
    FROM attendance WHERE student_id = ?
  `).get(id);
  const attPct = attSummary.total_days > 0
    ? Math.round(((attSummary.present + attSummary.late) / attSummary.total_days) * 1000) / 10
    : 0;

  const invoices = db.prepare('SELECT * FROM fee_invoices WHERE student_id = ? ORDER BY due_date DESC').all(id);
  const payments = db.prepare('SELECT * FROM fee_payments WHERE student_id = ? ORDER BY payment_date DESC, id DESC').all(id);
  const feeBilled = invoices.reduce((sum, i) => sum + i.amount, 0);
  const feePaid = payments.reduce((sum, p) => sum + p.amount_paid, 0);

  const examResults = db.prepare(`
    SELECT e.id as exam_id, e.name as exam_name, e.term, e.status,
           SUM(CASE WHEN m.is_absent = 0 THEN COALESCE(m.marks_obtained, 0) ELSE 0 END) as obtained,
           SUM(m.max_marks) as max_total,
           COUNT(m.id) as subjects_count
    FROM marks m
    JOIN exams e ON e.id = m.exam_id
    WHERE m.student_id = ?
    GROUP BY e.id
    ORDER BY e.start_date DESC
  `).all(id).map((r) => {
    const pct = r.max_total > 0 ? Math.round((r.obtained / r.max_total) * 1000) / 10 : 0;
    const { grade } = calculateGrade(pct, Number(getSetting('passing_percent', '33')));
    return { ...r, percentage: pct, grade };
  });

  res.json({
    student,
    attendance: { ...attSummary, percentage: attPct },
    fees: { billed: feeBilled, paid: feePaid, due: Math.max(0, feeBilled - feePaid), invoices, payments },
    examResults,
  });
}));

app.post('/api/students', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const b = req.body || {};
  if (!b.full_name || !b.class_num || !b.guardian_name) {
    return res.status(400).json({ error: 'Student name, class, and guardian name are required.' });
  }
  const classNum = Number(b.class_num);
  const section = String(b.section || 'A').toUpperCase();
  const stream = classNum >= 11 ? (b.stream || 'Science') : 'General';

  let admissionNo = String(b.admission_no || '').trim();
  if (!admissionNo) {
    const prefix = getSetting('admission_prefix', 'SRMS');
    const year = new Date().getFullYear();
    const maxId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM students').get().m;
    admissionNo = `${prefix}-${year}-${1001 + maxId}`;
  }

  let rollNo = Number(b.roll_no);
  if (!rollNo) {
    const maxRoll = db.prepare(`SELECT COALESCE(MAX(roll_no), 0) as m FROM students WHERE class_num = ? AND section = ? AND status = 'active'`).get(classNum, section).m;
    rollNo = maxRoll + 1;
  }

  const info = db.prepare(`
    INSERT INTO students (admission_no, roll_no, full_name, class_num, section, stream, gender, dob, blood_group, guardian_name, guardian_relation, guardian_phone, guardian_email, address, admission_date, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    admissionNo, rollNo, String(b.full_name).trim(), classNum, section, stream,
    b.gender || 'Male', b.dob || '', b.blood_group || '',
    String(b.guardian_name).trim(), b.guardian_relation || 'Father',
    b.guardian_phone || '', b.guardian_email || '', b.address || '',
    b.admission_date || new Date().toISOString().slice(0, 10),
    b.status || 'active', b.notes || ''
  );
  const created = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(info.lastInsertRowid));
  logActivity({
    category: 'student',
    severity: 'success',
    title: `Student admitted: ${created.full_name}`,
    message: `Class ${created.class_num}-${created.section} • Adm. No. ${created.admission_no}`,
    actor: req.user.full_name,
  });
  res.status(201).json(created);
}));

app.put('/api/students/:id', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Student not found.' });
  const b = req.body || {};
  const classNum = b.class_num !== undefined ? Number(b.class_num) : existing.class_num;
  const stream = classNum >= 11 ? (b.stream || existing.stream || 'Science') : 'General';

  db.prepare(`
    UPDATE students SET
      admission_no = ?, roll_no = ?, full_name = ?, class_num = ?, section = ?, stream = ?,
      gender = ?, dob = ?, blood_group = ?, guardian_name = ?, guardian_relation = ?,
      guardian_phone = ?, guardian_email = ?, address = ?, admission_date = ?, status = ?, notes = ?
    WHERE id = ?
  `).run(
    b.admission_no ?? existing.admission_no,
    b.roll_no !== undefined ? Number(b.roll_no) : existing.roll_no,
    b.full_name ?? existing.full_name,
    classNum,
    b.section ?? existing.section,
    stream,
    b.gender ?? existing.gender,
    b.dob ?? existing.dob,
    b.blood_group ?? existing.blood_group,
    b.guardian_name ?? existing.guardian_name,
    b.guardian_relation ?? existing.guardian_relation,
    b.guardian_phone ?? existing.guardian_phone,
    b.guardian_email ?? existing.guardian_email,
    b.address ?? existing.address,
    b.admission_date ?? existing.admission_date,
    b.status ?? existing.status,
    b.notes ?? existing.notes,
    id
  );
  res.json(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
}));

app.post('/api/students/bulk', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { students } = req.body || {};
  if (!Array.isArray(students) || students.length === 0) {
    return res.status(400).json({ error: 'No student rows provided for import.' });
  }
  if (students.length > 2000) {
    return res.status(400).json({ error: 'Please import at most 2,000 students at a time.' });
  }

  const prefix = getSetting('admission_prefix', 'SRMS');
  const year = new Date().getFullYear();
  let seq = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM students').get().m;

  const checkDup = db.prepare('SELECT id FROM students WHERE admission_no = ?');
  const getMaxRoll = db.prepare(`SELECT COALESCE(MAX(roll_no), 0) as m FROM students WHERE class_num = ? AND section = ? AND status = 'active'`);
  const insert = db.prepare(`
    INSERT INTO students (
      admission_no, roll_no, full_name, class_num, section, stream,
      gender, dob, blood_group, guardian_name, guardian_relation,
      guardian_phone, guardian_email, address, admission_date, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `);

  const today = new Date().toISOString().slice(0, 10);
  const rollCache = new Map();
  let imported = 0;
  let skipped = 0;
  const errors = [];

  db.exec('BEGIN TRANSACTION;');
  try {
    students.forEach((raw, idx) => {
      const name = String(raw?.full_name || '').trim();
      if (!name) {
        skipped++;
        errors.push(`Row ${idx + 1}: Missing student name`);
        return;
      }

      const rawClass = Number(raw?.class_num);
      const classNum = Number.isFinite(rawClass) && rawClass >= 1 && rawClass <= 12 ? Math.round(rawClass) : 1;
      const section = String(raw?.section || 'A').trim().toUpperCase().slice(0, 2) || 'A';
      const streamRaw = String(raw?.stream || '').trim();
      const stream = classNum >= 11
        ? (['Science', 'Commerce', 'Arts'].find((s) => s.toLowerCase() === streamRaw.toLowerCase()) || 'Science')
        : 'General';

      let admNo = String(raw?.admission_no || '').trim();
      if (admNo && checkDup.get(admNo)) {
        skipped++;
        errors.push(`Row ${idx + 1} (${name}): Duplicate admission no. ${admNo}`);
        return;
      }
      if (!admNo) {
        seq++;
        admNo = `${prefix}-${year}-${1001 + seq}`;
        while (checkDup.get(admNo)) {
          seq++;
          admNo = `${prefix}-${year}-${1001 + seq}`;
        }
      }

      const rollKey = `${classNum}-${section}`;
      let rollNo = Number(raw?.roll_no);
      if (!rollNo || rollNo <= 0) {
        if (!rollCache.has(rollKey)) {
          rollCache.set(rollKey, getMaxRoll.get(classNum, section).m);
        }
        rollNo = rollCache.get(rollKey) + 1;
        rollCache.set(rollKey, rollNo);
      }

      const gRaw = String(raw?.gender || '').trim().toLowerCase();
      const gender = gRaw.startsWith('f') ? 'Female' : gRaw.startsWith('o') ? 'Other' : 'Male';
      const guardian = String(raw?.guardian_name || '').trim() || 'Parent / Guardian';

      insert.run(
        admNo,
        rollNo,
        name,
        classNum,
        section,
        stream,
        gender,
        String(raw?.dob || '').trim(),
        String(raw?.blood_group || '').trim(),
        guardian,
        String(raw?.guardian_relation || 'Father').trim(),
        String(raw?.guardian_phone || '').trim(),
        String(raw?.guardian_email || '').trim(),
        String(raw?.address || '').trim(),
        String(raw?.admission_date || today).trim(),
        String(raw?.notes || 'Imported').trim()
      );
      imported++;
    });
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  logActivity({
    category: 'student',
    severity: 'success',
    title: `Bulk imported ${imported} student${imported === 1 ? '' : 's'}`,
    message: skipped ? `${skipped} duplicate or blank rows skipped` : 'Imported cleanly via Excel/Image import',
    actor: req.user.full_name,
  });
  res.status(201).json({ ok: true, imported, skipped, errors: errors.slice(0, 20) });
}));

app.post('/api/students/bulk-delete', requireAuth, requireRoles('admin'), safe((req, res) => {
  const { studentIds } = req.body || {};
  if (!Array.isArray(studentIds) || studentIds.length === 0) {
    return res.status(400).json({ error: 'Select at least one student to delete.' });
  }
  const ids = [...new Set(studentIds.map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) {
    return res.status(400).json({ error: 'No valid student IDs provided.' });
  }

  const del = db.prepare('DELETE FROM students WHERE id = ?');
  let deleted = 0;
  db.exec('BEGIN TRANSACTION;');
  try {
    for (const id of ids) {
      const info = del.run(id);
      deleted += Number(info.changes || 0);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  logActivity({
    category: 'student',
    severity: 'warning',
    title: `Bulk deleted ${deleted} student${deleted === 1 ? '' : 's'}`,
    message: 'Selected student records and linked data removed permanently.',
    actor: req.user.full_name,
  });
  res.json({ ok: true, deleted });
}));

app.delete('/api/students/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM students WHERE id = ?').run(id);
  res.json({ ok: true });
}));

app.post('/api/students/promote', requireAuth, requireRoles('admin'), safe((req, res) => {
  const { fromClass, section = 'all', studentIds } = req.body || {};
  let targets = [];
  if (Array.isArray(studentIds) && studentIds.length > 0) {
    targets = studentIds.map((id) => db.prepare('SELECT id, class_num FROM students WHERE id = ?').get(Number(id))).filter(Boolean);
  } else if (fromClass) {
    if (section && section !== 'all') {
      targets = db.prepare(`SELECT id, class_num FROM students WHERE status = 'active' AND class_num = ? AND section = ?`).all(Number(fromClass), String(section));
    } else {
      targets = db.prepare(`SELECT id, class_num FROM students WHERE status = 'active' AND class_num = ?`).all(Number(fromClass));
    }
  }
  const update = db.prepare('UPDATE students SET class_num = ?, status = ? WHERE id = ?');
  let promoted = 0;
  let graduated = 0;
  for (const s of targets) {
    if (s.class_num >= 12) {
      update.run(12, 'alumni', s.id);
      graduated++;
    } else {
      update.run(s.class_num + 1, 'active', s.id);
      promoted++;
    }
  }
  res.json({ promoted, graduated, total: targets.length });
}));

// ---------------- ATTENDANCE ----------------

app.get('/api/attendance', requireAuth, safe((req, res) => {
  const classNum = Number(req.query.classNum || 10);
  const section = String(req.query.section || 'A');
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));

  const students = db.prepare(`
    SELECT s.id, s.admission_no, s.roll_no, s.full_name, s.gender, s.guardian_phone,
           a.status, a.note
    FROM students s
    LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
    WHERE s.status = 'active' AND s.class_num = ? AND s.section = ?
    ORDER BY s.roll_no ASC, s.full_name ASC
  `).all(date, classNum, section);

  res.json({ classNum, section, date, students });
}));

app.post('/api/attendance', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { date, records } = req.body || {};
  if (!date || !Array.isArray(records)) {
    return res.status(400).json({ error: 'Date and attendance records are required.' });
  }
  const upsert = db.prepare(`
    INSERT INTO attendance (student_id, date, status, note)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(student_id, date) DO UPDATE SET status = excluded.status, note = excluded.note
  `);
  for (const r of records) {
    if (!['present', 'absent', 'late', 'excused'].includes(r.status)) continue;
    upsert.run(Number(r.student_id), String(date), r.status, String(r.note || ''));
    pushStudentEvent({
      studentId: Number(r.student_id),
      category: 'attendance',
      title: `Attendance marked: ${r.status.toUpperCase()}`,
      message: `Date: ${date}${r.note ? ` • ${r.note}` : ''}`,
      refreshTopic: 'attendance',
    });
  }
  logActivity({
    category: 'attendance',
    severity: 'info',
    title: `Attendance saved (${date})`,
    message: `${records.length} student attendance entries updated`,
    actor: req.user.full_name,
  });
  res.json({ ok: true, saved: records.length, date });
}));

app.get('/api/attendance/monthly', requireAuth, safe((req, res) => {
  const classNum = Number(req.query.classNum || 10);
  const section = String(req.query.section || 'A');
  const month = String(req.query.month || '2026-12'); // YYYY-MM

  const students = db.prepare(`
    SELECT id, roll_no, admission_no, full_name
    FROM students
    WHERE status = 'active' AND class_num = ? AND section = ?
    ORDER BY roll_no ASC, full_name ASC
  `).all(classNum, section);

  const records = db.prepare(`
    SELECT a.student_id, a.date, a.status
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    WHERE s.status = 'active' AND s.class_num = ? AND s.section = ? AND a.date LIKE ?
    ORDER BY a.date ASC
  `).all(classNum, section, `${month}%`);

  const datesSet = new Set(records.map((r) => r.date));
  const dates = Array.from(datesSet).sort();

  const byStudent = {};
  for (const r of records) {
    if (!byStudent[r.student_id]) byStudent[r.student_id] = {};
    byStudent[r.student_id][r.date] = r.status;
  }

  const rows = students.map((s) => {
    const days = byStudent[s.id] || {};
    let present = 0; let absent = 0; let late = 0; let excused = 0;
    for (const d of dates) {
      const st = days[d];
      if (st === 'present') present++;
      else if (st === 'absent') absent++;
      else if (st === 'late') late++;
      else if (st === 'excused') excused++;
    }
    const marked = present + absent + late + excused;
    const pct = marked > 0 ? Math.round(((present + late) / marked) * 1000) / 10 : 0;
    return { ...s, days, present, absent, late, excused, marked, percentage: pct };
  });

  res.json({ classNum, section, month, dates, rows });
}));

// ---------------- SUBJECTS, EXAMS & MARKS ----------------

app.get('/api/subjects', requireAuth, safe((req, res) => {
  const { classGroup, classNum, stream } = req.query;
  if (classGroup) {
    return res.json(db.prepare('SELECT * FROM subjects WHERE class_group = ? ORDER BY is_optional ASC, name ASC').all(String(classGroup)));
  }
  if (classNum) {
    const grp = getClassGroup(Number(classNum), stream ? String(stream) : 'Science');
    return res.json(db.prepare('SELECT * FROM subjects WHERE class_group = ? ORDER BY is_optional ASC, name ASC').all(grp));
  }
  res.json(db.prepare('SELECT * FROM subjects ORDER BY class_group, name').all());
}));

app.post('/api/subjects', requireAuth, requireRoles('admin'), safe((req, res) => {
  const { name, code, class_group, max_marks = 100, pass_marks = 33, is_optional = 0 } = req.body || {};
  if (!name || !code || !class_group) {
    return res.status(400).json({ error: 'Name, code, and class group are required.' });
  }
  const info = db.prepare(`INSERT INTO subjects (name, code, class_group, max_marks, pass_marks, is_optional) VALUES (?, ?, ?, ?, ?, ?)`).run(
    String(name).trim(), String(code).trim().toUpperCase(), String(class_group), Number(max_marks), Number(pass_marks), is_optional ? 1 : 0
  );
  const created = db.prepare('SELECT * FROM subjects WHERE id = ?').get(Number(info.lastInsertRowid));
  logActivity({
    category: 'system',
    severity: 'info',
    title: `Subject added: ${created.name}`,
    message: `${created.code} • ${created.class_group} (Max ${created.max_marks})`,
    actor: req.user.full_name,
  });
  res.status(201).json(created);
}));

app.put('/api/subjects/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM subjects WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Subject not found.' });
  const b = req.body || {};
  db.prepare(`
    UPDATE subjects SET
      name = ?, code = ?, class_group = ?, max_marks = ?, pass_marks = ?, is_optional = ?
    WHERE id = ?
  `).run(
    b.name !== undefined ? String(b.name).trim() : existing.name,
    b.code !== undefined ? String(b.code).trim().toUpperCase() : existing.code,
    b.class_group !== undefined ? String(b.class_group) : existing.class_group,
    b.max_marks !== undefined ? Number(b.max_marks) : existing.max_marks,
    b.pass_marks !== undefined ? Number(b.pass_marks) : existing.pass_marks,
    b.is_optional !== undefined ? (b.is_optional ? 1 : 0) : existing.is_optional,
    id
  );
  const updated = db.prepare('SELECT * FROM subjects WHERE id = ?').get(id);
  res.json(updated);
}));

app.delete('/api/subjects/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT name, code, class_group FROM subjects WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Subject not found.' });
  db.prepare('DELETE FROM subjects WHERE id = ?').run(id);
  logActivity({
    category: 'system',
    severity: 'warning',
    title: `Subject removed: ${existing.name}`,
    message: `${existing.code} • ${existing.class_group}`,
    actor: req.user.full_name,
  });
  res.json({ ok: true });
}));

app.get('/api/exams', requireAuth, safe((req, res) => {
  const rows = db.prepare(`
    SELECT e.*,
      (SELECT COUNT(DISTINCT student_id) FROM marks m WHERE m.exam_id = e.id) as students_graded
    FROM exams e
    ORDER BY e.start_date DESC, e.id DESC
  `).all();
  res.json(rows);
}));

app.post('/api/exams', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'Exam name is required.' });
  const academicYear = b.academic_year || getSetting('academic_year', '2026-27');
  const info = db.prepare(`
    INSERT INTO exams (name, term, academic_year, start_date, end_date, max_marks_override, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(b.name).trim(), b.term || 'Term 1', academicYear,
    b.start_date || '', b.end_date || '',
    b.max_marks_override ? Number(b.max_marks_override) : null,
    b.status || 'upcoming'
  );
  res.status(201).json(db.prepare('SELECT * FROM exams WHERE id = ?').get(Number(info.lastInsertRowid)));
}));

app.put('/api/exams/:id', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM exams WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Exam not found.' });
  const b = req.body || {};
  db.prepare(`
    UPDATE exams SET name = ?, term = ?, start_date = ?, end_date = ?, max_marks_override = ?, status = ?
    WHERE id = ?
  `).run(
    b.name ?? existing.name,
    b.term ?? existing.term,
    b.start_date ?? existing.start_date,
    b.end_date ?? existing.end_date,
    b.max_marks_override !== undefined ? (b.max_marks_override ? Number(b.max_marks_override) : null) : existing.max_marks_override,
    b.status ?? existing.status,
    id
  );
  res.json(db.prepare('SELECT * FROM exams WHERE id = ?').get(id));
}));

app.delete('/api/exams/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
  db.prepare('DELETE FROM exams WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
}));

app.get('/api/marks/sheet', requireAuth, safe((req, res) => {
  const examId = Number(req.query.examId);
  const classNum = Number(req.query.classNum || 10);
  const section = String(req.query.section || 'A');
  const subjectId = Number(req.query.subjectId);
  if (!examId || !subjectId) return res.status(400).json({ error: 'examId and subjectId are required.' });

  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId);
  const subject = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId);
  if (!exam || !subject) return res.status(404).json({ error: 'Exam or subject not found.' });

  const maxMarks = exam.max_marks_override ? Math.min(subject.max_marks, exam.max_marks_override) : subject.max_marks;

  let streamFilter = '';
  const params = [examId, subjectId, classNum, section];
  if (classNum >= 11) {
    streamFilter = 'AND LOWER(s.stream) = ?';
    params.push(subject.class_group);
  }

  const students = db.prepare(`
    SELECT s.id, s.roll_no, s.admission_no, s.full_name, s.stream,
           m.marks_obtained, m.is_absent, m.remarks
    FROM students s
    LEFT JOIN marks m ON m.student_id = s.id AND m.exam_id = ? AND m.subject_id = ?
    WHERE s.status = 'active' AND s.class_num = ? AND s.section = ? ${streamFilter}
    ORDER BY s.roll_no ASC, s.full_name ASC
  `).all(...params);

  res.json({ exam, subject, maxMarks, students });
}));

app.post('/api/marks/sheet', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { examId, subjectId, maxMarks, entries } = req.body || {};
  if (!examId || !subjectId || !Array.isArray(entries)) {
    return res.status(400).json({ error: 'examId, subjectId, and entries are required.' });
  }
  const maxM = Number(maxMarks || 100);
  const upsert = db.prepare(`
    INSERT INTO marks (exam_id, student_id, subject_id, marks_obtained, max_marks, is_absent, remarks, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(exam_id, student_id, subject_id) DO UPDATE SET
      marks_obtained = excluded.marks_obtained,
      max_marks = excluded.max_marks,
      is_absent = excluded.is_absent,
      remarks = excluded.remarks,
      updated_at = datetime('now')
  `);
  for (const e of entries) {
    const absent = e.is_absent ? 1 : 0;
    const rawScore = e.marks_obtained === '' || e.marks_obtained === null || e.marks_obtained === undefined ? null : Number(e.marks_obtained);
    const score = absent ? null : (rawScore !== null ? Math.max(0, Math.min(maxM, rawScore)) : null);
    upsert.run(Number(examId), Number(e.student_id), Number(subjectId), score, maxM, absent, String(e.remarks || ''));
    if (score !== null || absent) {
      const subj = db.prepare('SELECT name FROM subjects WHERE id = ?').get(Number(subjectId));
      pushStudentEvent({
        studentId: Number(e.student_id),
        category: 'result',
        title: `Marks updated: ${subj?.name || 'Subject'}`,
        message: absent ? 'Marked Absent' : `Score recorded: ${score}/${maxM}`,
        refreshTopic: 'results',
      });
    }
  }
  res.json({ ok: true, saved: entries.length });
}));

app.get('/api/report-card', requireAuth, safe((req, res) => {
  const examId = Number(req.query.examId);
  const studentId = Number(req.query.studentId);
  if (!examId || !studentId) return res.status(400).json({ error: 'examId and studentId are required.' });

  const settings = getAllSettings();
  const passingPct = Number(settings.passing_percent || 33);
  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId);
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
  if (!exam || !student) return res.status(404).json({ error: 'Exam or student not found.' });

  const group = getClassGroup(student.class_num, student.stream);
  const subjects = db.prepare('SELECT * FROM subjects WHERE class_group = ? ORDER BY is_optional ASC, id ASC').all(group);
  const savedMarks = db.prepare('SELECT * FROM marks WHERE exam_id = ? AND student_id = ?').all(examId, studentId);
  const marksBySubj = Object.fromEntries(savedMarks.map((m) => [m.subject_id, m]));

  let totalObtained = 0;
  let totalMax = 0;
  let passedAll = true;
  const rows = subjects.map((subj) => {
    const m = marksBySubj[subj.id];
    const effMax = m?.max_marks || (exam.max_marks_override ? Math.min(subj.max_marks, exam.max_marks_override) : subj.max_marks);
    const effPass = Math.round((effMax * passingPct) / 100);
    const isAbsent = m?.is_absent === 1;
    const obtained = isAbsent ? null : (m?.marks_obtained ?? null);
    const pct = obtained !== null && effMax > 0 ? Math.round((obtained / effMax) * 1000) / 10 : 0;
    const gradeInfo = obtained !== null ? calculateGrade(pct, passingPct) : { grade: isAbsent ? 'AB' : '—', label: isAbsent ? 'Absent' : 'Pending' };

    totalMax += effMax;
    if (obtained !== null) {
      totalObtained += obtained;
      if (obtained < effPass && !subj.is_optional) passedAll = false;
    } else if (isAbsent && !subj.is_optional) {
      passedAll = false;
    }

    return {
      subject_id: subj.id,
      subject_name: subj.name,
      subject_code: subj.code,
      is_optional: subj.is_optional,
      max_marks: effMax,
      pass_marks: effPass,
      marks_obtained: obtained,
      is_absent: isAbsent,
      percentage: pct,
      grade: gradeInfo.grade,
      remark: m?.remarks || '',
    };
  });

  const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  const overallGrade = calculateGrade(overallPct, passingPct);

  // Tie-aware standard competition ranking (1, 1, 3)
  const peerTotals = db.prepare(`
    SELECT s.id, SUM(CASE WHEN m.is_absent = 0 THEN COALESCE(m.marks_obtained, 0) ELSE 0 END) as total,
           COUNT(m.id) as graded_count
    FROM students s
    LEFT JOIN marks m ON m.student_id = s.id AND m.exam_id = ?
    WHERE s.status = 'active' AND s.class_num = ? AND s.section = ?
    GROUP BY s.id
    ORDER BY total DESC
  `).all(examId, student.class_num, student.section);
  let rank = null;
  let currentRank = 0;
  let lastTotal = null;
  peerTotals.forEach((p, i) => {
    if (lastTotal === null || p.total !== lastTotal) {
      currentRank = i + 1;
      lastTotal = p.total;
    }
    if (p.id === student.id) rank = currentRank;
  });

  const gradedSubjectsCount = rows.filter((r) => r.marks_obtained !== null || r.is_absent).length;
  const isResultPending = gradedSubjectsCount === 0;

  // Attendance summary
  const att = db.prepare(`
    SELECT COUNT(*) as total_days,
           SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) as present_days
    FROM attendance WHERE student_id = ?
  `).get(studentId);
  const attPct = att.total_days > 0 ? Math.round((att.present_days / att.total_days) * 1000) / 10 : 0;

  // Class teacher name
  const ctKey = `${student.class_num}-${student.section}`;
  const classTeacher = db.prepare(`SELECT full_name FROM staff WHERE class_teacher_of = ? AND status = 'active'`).get(ctKey)?.full_name || 'Class Teacher';

  const remarkRow = db.prepare('SELECT * FROM exam_remarks WHERE exam_id = ? AND student_id = ?').get(examId, studentId);

  res.json({
    school: settings,
    exam,
    student,
    classTeacher,
    subjects: rows,
    summary: {
      totalObtained,
      totalMax,
      percentage: overallPct,
      grade: isResultPending ? '—' : overallGrade.grade,
      gradeLabel: isResultPending ? 'Pending' : overallGrade.label,
      result: isResultPending ? 'PENDING' : (passedAll && overallPct >= passingPct ? 'PASS' : 'NEEDS IMPROVEMENT'),
      rank: isResultPending ? null : rank,
      classSize: peerTotals.length,
    },
    attendance: {
      totalDays: att.total_days,
      presentDays: att.present_days || 0,
      percentage: attPct,
    },
    remarks: {
      teacher_remark: remarkRow?.teacher_remark || '',
      conduct: remarkRow?.conduct || 'Very Good',
      promoted_to: remarkRow?.promoted_to || '',
    },
  });
}));

app.post('/api/report-card/remarks', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { examId, studentId, teacher_remark = '', conduct = 'Very Good', promoted_to = '' } = req.body || {};
  db.prepare(`
    INSERT INTO exam_remarks (exam_id, student_id, teacher_remark, conduct, promoted_to)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(exam_id, student_id) DO UPDATE SET
      teacher_remark = excluded.teacher_remark,
      conduct = excluded.conduct,
      promoted_to = excluded.promoted_to
  `).run(Number(examId), Number(studentId), String(teacher_remark), String(conduct), String(promoted_to));
  res.json({ ok: true });
}));

// ---------------- FEES & RECEIPTS ----------------

app.get('/api/fees/structures', requireAuth, safe((req, res) => {
  res.json(db.prepare('SELECT * FROM fee_structures ORDER BY class_group, fee_head').all());
}));

app.post('/api/fees/structures', requireAuth, requireRoles('admin', 'accountant'), safe((req, res) => {
  const { class_group, fee_head, amount, frequency = 'quarterly', academic_year } = req.body || {};
  if (!class_group || !fee_head || amount === undefined) {
    return res.status(400).json({ error: 'Class tier, fee head, and amount are required.' });
  }
  const yr = academic_year || getSetting('academic_year', '2026-27');
  db.prepare(`
    INSERT INTO fee_structures (class_group, fee_head, amount, frequency, academic_year)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(class_group, fee_head, academic_year) DO UPDATE SET amount = excluded.amount, frequency = excluded.frequency
  `).run(String(class_group), String(fee_head).trim(), Number(amount), String(frequency), yr);
  res.status(201).json(db.prepare('SELECT * FROM fee_structures ORDER BY class_group, fee_head').all());
}));

app.delete('/api/fees/structures/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
  db.prepare('DELETE FROM fee_structures WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
}));

app.post('/api/fees/generate-invoices', requireAuth, requireRoles('admin', 'accountant'), safe((req, res) => {
  const { fee_head, period_label, due_date, classNum = 'all' } = req.body || {};
  if (!fee_head || !period_label || !due_date) {
    return res.status(400).json({ error: 'Fee head, period label, and due date are required.' });
  }
  const students = classNum === 'all'
    ? db.prepare(`SELECT id, class_num FROM students WHERE status = 'active'`).all()
    : db.prepare(`SELECT id, class_num FROM students WHERE status = 'active' AND class_num = ?`).all(Number(classNum));

  let created = 0;
  let seq = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM fee_invoices').get().m + 1;
  const getAmt = db.prepare('SELECT amount FROM fee_structures WHERE class_group = ? AND fee_head = ? LIMIT 1');
  const checkDup = db.prepare('SELECT id FROM fee_invoices WHERE student_id = ? AND fee_head = ? AND period_label = ?');
  const insert = db.prepare('INSERT INTO fee_invoices (invoice_no, student_id, fee_head, period_label, amount, due_date) VALUES (?, ?, ?, ?, ?, ?)');

  for (const s of students) {
    if (checkDup.get(s.id, fee_head, period_label)) continue;
    const tier = getFeeTier(s.class_num);
    const struct = getAmt.get(tier, fee_head);
    if (!struct) continue;
    insert.run(`INV-26-${String(seq++).padStart(4, '0')}`, s.id, fee_head, period_label, struct.amount, due_date);
    created++;
  }
  res.json({ ok: true, created });
}));

app.get('/api/fees/ledger', requireAuth, safe((req, res) => {
  const { classNum = 'all', section = 'all', search = '', dueOnly = 'false' } = req.query;
  const where = [`s.status = 'active'`];
  const params = [];

  if (classNum && classNum !== 'all') {
    where.push('s.class_num = ?');
    params.push(Number(classNum));
  }
  if (section && section !== 'all') {
    where.push('s.section = ?');
    params.push(String(section));
  }
  if (String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(s.full_name LIKE ? OR s.admission_no LIKE ? OR s.guardian_name LIKE ?)');
    params.push(q, q, q);
  }

  let rows = db.prepare(`
    SELECT s.id, s.admission_no, s.full_name, s.class_num, s.section, s.roll_no, s.guardian_name, s.guardian_phone,
      COALESCE((SELECT SUM(amount) FROM fee_invoices fi WHERE fi.student_id = s.id), 0) as total_billed,
      COALESCE((SELECT SUM(amount_paid) FROM fee_payments fp WHERE fp.student_id = s.id), 0) as total_paid,
      COALESCE((SELECT SUM(amount) FROM fee_adjustments fa WHERE fa.student_id = s.id AND fa.adj_type = 'discount'), 0) as total_discounts,
      COALESCE((SELECT SUM(amount) FROM fee_adjustments fa WHERE fa.student_id = s.id AND fa.adj_type = 'fine'), 0) as total_fines,
      (SELECT MAX(payment_date) FROM fee_payments fp WHERE fp.student_id = s.id) as last_payment_date
    FROM students s
    WHERE ${where.join(' AND ')}
    ORDER BY s.class_num ASC, s.section ASC, s.roll_no ASC
  `).all(...params).map((r) => {
    const netBilled = Math.max(0, r.total_billed + r.total_fines - r.total_discounts);
    const balance = Math.max(0, netBilled - r.total_paid);
    return {
      ...r,
      net_billed: netBilled,
      balance,
      status: netBilled === 0 ? 'No Dues' : r.total_paid >= netBilled ? 'Paid' : r.total_paid > 0 ? 'Partial' : 'Pending',
    };
  });

  if (dueOnly === 'true') {
    rows = rows.filter((r) => r.balance > 0);
  }
  res.json(rows);
}));

app.get('/api/fees/student/:studentId', requireAuth, safe((req, res) => {
  const id = Number(req.params.studentId);
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  const invoices = db.prepare(`
    SELECT fi.*,
      COALESCE((SELECT SUM(fp.amount_paid) FROM fee_payments fp WHERE fp.invoice_id = fi.id), 0) as paid_against
    FROM fee_invoices fi
    WHERE fi.student_id = ?
    ORDER BY fi.due_date DESC, fi.id DESC
  `).all(id);
  const payments = db.prepare('SELECT * FROM fee_payments WHERE student_id = ? ORDER BY payment_date DESC, id DESC').all(id);
  const adjustments = db.prepare('SELECT * FROM fee_adjustments WHERE student_id = ? ORDER BY adj_date DESC, id DESC').all(id);
  const bal = getStudentFeeBalance(id);
  res.json({ student, invoices, payments, adjustments, totalBilled: bal.billed, totalPaid: bal.paid, totalDiscounts: bal.discounts, totalFines: bal.fines, netBilled: bal.netBilled, balance: bal.due });
}));

app.get('/api/fees/payments', requireAuth, safe((req, res) => {
  const limit = Number(req.query.limit || 50);
  const rows = db.prepare(`
    SELECT p.*, s.full_name as student_name, s.admission_no, s.class_num, s.section,
           fi.fee_head, fi.period_label
    FROM fee_payments p
    JOIN students s ON s.id = p.student_id
    LEFT JOIN fee_invoices fi ON fi.id = p.invoice_id
    ORDER BY p.payment_date DESC, p.id DESC
    LIMIT ?
  `).all(limit);
  res.json(rows);
}));

app.post('/api/fees/payments', requireAuth, requireRoles('admin', 'accountant'), safe((req, res) => {
  const { student_id, invoice_id, amount_paid, payment_date, payment_mode = 'Cash', reference_no = '', notes = '' } = req.body || {};
  if (!student_id || !amount_paid || Number(amount_paid) <= 0) {
    return res.status(400).json({ error: 'Valid student and positive payment amount are required.' });
  }
  const prefix = getSetting('receipt_prefix', 'SRMS-RCP');
  const nextNum = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM fee_payments').get().m + 1;
  const receiptNo = `${prefix}-${String(nextNum).padStart(4, '0')}`;

  const info = db.prepare(`
    INSERT INTO fee_payments (receipt_no, student_id, invoice_id, amount_paid, payment_date, payment_mode, reference_no, received_by, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    receiptNo,
    Number(student_id),
    invoice_id ? Number(invoice_id) : null,
    Number(amount_paid),
    payment_date || new Date().toISOString().slice(0, 10),
    String(payment_mode),
    String(reference_no),
    req.user.full_name,
    String(notes)
  );
  const created = db.prepare('SELECT * FROM fee_payments WHERE id = ?').get(Number(info.lastInsertRowid));
  const stu = db.prepare('SELECT full_name, class_num, section FROM students WHERE id = ?').get(Number(student_id));
  logActivity({
    category: 'fee',
    severity: 'success',
    title: `Fee collected: ₹${Number(amount_paid).toLocaleString('en-IN')}`,
    message: `${stu?.full_name || 'Student'} (${stu?.class_num}-${stu?.section}) • ${payment_mode} • ${receiptNo}`,
    actor: req.user.full_name,
  });
  pushStudentEvent({
    studentId: Number(student_id),
    category: 'fee',
    title: `Fee receipt generated: ₹${Number(amount_paid).toLocaleString('en-IN')}`,
    message: `Receipt ${receiptNo} (${payment_mode}) received on ${payment_date || new Date().toISOString().slice(0, 10)}`,
    refreshTopic: 'fees',
  });
  res.status(201).json(created);
}));

app.get('/api/fees/receipts/:id', requireAuth, safe((req, res) => {
  const id = Number(req.params.id);
  const payment = db.prepare(`
    SELECT p.*, fi.fee_head, fi.period_label, fi.invoice_no
    FROM fee_payments p
    LEFT JOIN fee_invoices fi ON fi.id = p.invoice_id
    WHERE p.id = ?
  `).get(id);
  if (!payment) return res.status(404).json({ error: 'Receipt not found.' });
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(payment.student_id);
  const bal = getStudentFeeBalance(student.id);
  res.json({
    school: getAllSettings(),
    payment,
    student,
    accountSummary: { totalBilled: bal.netBilled, totalPaid: bal.paid, totalDiscounts: bal.discounts, totalFines: bal.fines, balanceRemaining: bal.due },
  });
}));

// ---------------- STAFF & TIMETABLE ----------------

app.get('/api/staff', requireAuth, safe((req, res) => {
  const { search = '', status = 'all' } = req.query;
  const where = [];
  const params = [];
  if (status && status !== 'all') {
    where.push('status = ?');
    params.push(String(status));
  }
  if (String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(full_name LIKE ? OR designation LIKE ? OR subjects_taught LIKE ? OR employee_code LIKE ?)');
    params.push(q, q, q, q);
  }
  const rows = db.prepare(`
    SELECT * FROM staff
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY id ASC
  `).all(...params);
  res.json(rows);
}));

app.post('/api/staff', requireAuth, requireRoles('admin'), safe((req, res) => {
  const b = req.body || {};
  if (!b.full_name || !b.designation) {
    return res.status(400).json({ error: 'Full name and designation are required.' });
  }
  let code = String(b.employee_code || '').trim();
  if (!code) {
    const maxId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM staff').get().m;
    code = `EMP-${String(maxId + 1).padStart(3, '0')}`;
  }
  const info = db.prepare(`
    INSERT INTO staff (employee_code, full_name, designation, department, qualification, subjects_taught, phone, email, joining_date, monthly_salary, class_teacher_of, status, address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code, String(b.full_name).trim(), String(b.designation).trim(),
    b.department || 'Academics', b.qualification || '', b.subjects_taught || '',
    b.phone || '', b.email || '', b.joining_date || new Date().toISOString().slice(0, 10),
    Number(b.monthly_salary || 0), b.class_teacher_of || '', b.status || 'active', b.address || ''
  );
  res.status(201).json(db.prepare('SELECT * FROM staff WHERE id = ?').get(Number(info.lastInsertRowid)));
}));

app.put('/api/staff/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Staff member not found.' });
  const b = req.body || {};
  db.prepare(`
    UPDATE staff SET
      full_name = ?, designation = ?, department = ?, qualification = ?, subjects_taught = ?,
      phone = ?, email = ?, joining_date = ?, monthly_salary = ?, class_teacher_of = ?, status = ?, address = ?
    WHERE id = ?
  `).run(
    b.full_name ?? existing.full_name,
    b.designation ?? existing.designation,
    b.department ?? existing.department,
    b.qualification ?? existing.qualification,
    b.subjects_taught ?? existing.subjects_taught,
    b.phone ?? existing.phone,
    b.email ?? existing.email,
    b.joining_date ?? existing.joining_date,
    b.monthly_salary !== undefined ? Number(b.monthly_salary) : existing.monthly_salary,
    b.class_teacher_of ?? existing.class_teacher_of,
    b.status ?? existing.status,
    b.address ?? existing.address,
    id
  );
  res.json(db.prepare('SELECT * FROM staff WHERE id = ?').get(id));
}));

app.delete('/api/staff/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT full_name, employee_code FROM staff WHERE id = ?').get(id);
  db.prepare('DELETE FROM staff WHERE id = ?').run(id);
  if (existing) {
    logActivity({
      category: 'staff',
      severity: 'warning',
      title: `Staff Removed: ${existing.full_name}`,
      message: `Removed ${existing.full_name} (${existing.employee_code}) from faculty directory.`,
      actor: req.user.full_name,
    });
  }
  res.json({ ok: true });
}));

app.post('/api/staff/bulk-delete', requireAuth, requireRoles('admin'), safe((req, res) => {
  const raw = Array.isArray(req.body?.staffIds) ? req.body.staffIds : [];
  const ids = [...new Set(raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) {
    return res.status(400).json({ error: 'Please select at least one staff member to delete.' });
  }
  const placeholders = ids.map(() => '?').join(',');
  const delStmt = db.prepare(`DELETE FROM staff WHERE id IN (${placeholders})`);
  let deleted = 0;
  db.exec('BEGIN');
  try {
    const info = delStmt.run(...ids);
    deleted = Number(info.changes || 0);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  logActivity({
    category: 'staff',
    severity: 'warning',
    title: `Bulk Deleted ${deleted} Staff Member${deleted === 1 ? '' : 's'}`,
    message: `Admin removed ${deleted} selected staff record${deleted === 1 ? '' : 's'}.`,
    actor: req.user.full_name,
  });
  res.json({ ok: true, deleted });
}));

app.post('/api/staff/bulk-status', requireAuth, requireRoles('admin'), safe((req, res) => {
  const raw = Array.isArray(req.body?.staffIds) ? req.body.staffIds : [];
  const ids = [...new Set(raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))];
  const nextStatus = String(req.body?.status || '').trim();
  if (!ids.length) {
    return res.status(400).json({ error: 'Please select at least one staff member.' });
  }
  if (!['active', 'on_leave', 'inactive'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid status value.' });
  }
  const placeholders = ids.map(() => '?').join(',');
  const updStmt = db.prepare(`UPDATE staff SET status = ? WHERE id IN (${placeholders})`);
  let updated = 0;
  db.exec('BEGIN');
  try {
    const info = updStmt.run(nextStatus, ...ids);
    updated = Number(info.changes || 0);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  logActivity({
    category: 'staff',
    severity: 'info',
    title: `Updated Status for ${updated} Staff Member${updated === 1 ? '' : 's'}`,
    message: `Set status to "${nextStatus.replace('_', ' ')}" for ${updated} selected member${updated === 1 ? '' : 's'}.`,
    actor: req.user.full_name,
  });
  res.json({ ok: true, updated, status: nextStatus });
}));

app.get('/api/timetable', requireAuth, safe((req, res) => {
  const { classNum, section = 'A', teacherId } = req.query;
  if (teacherId) {
    const slots = db.prepare(`
      SELECT t.*, st.full_name as teacher_name
      FROM timetable t
      LEFT JOIN staff st ON st.id = t.teacher_id
      WHERE t.teacher_id = ?
      ORDER BY t.period_no ASC
    `).all(Number(teacherId));
    return res.json(slots);
  }
  const c = Number(classNum || 10);
  const slots = db.prepare(`
    SELECT t.*, st.full_name as teacher_name
    FROM timetable t
    LEFT JOIN staff st ON st.id = t.teacher_id
    WHERE t.class_num = ? AND t.section = ?
    ORDER BY t.period_no ASC
  `).all(c, String(section));
  res.json(slots);
}));

app.post('/api/timetable', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { class_num, section = 'A', day_of_week, period_no, subject_name, teacher_id } = req.body || {};
  if (!class_num || !day_of_week || !period_no || !subject_name) {
    return res.status(400).json({ error: 'Class, day, period, and subject are required.' });
  }
  const c = Number(class_num);
  const p = Number(period_no);
  const sec = String(section);

  let warning = null;
  if (teacher_id) {
    const conflict = db.prepare(`
      SELECT t.class_num, t.section, t.subject_name, st.full_name
      FROM timetable t
      JOIN staff st ON st.id = t.teacher_id
      WHERE t.teacher_id = ? AND t.day_of_week = ? AND t.period_no = ?
        AND NOT (t.class_num = ? AND t.section = ?)
    `).get(Number(teacher_id), String(day_of_week), p, c, sec);
    if (conflict) {
      warning = `${conflict.full_name} is also assigned to Class ${conflict.class_num}-${conflict.section} (${conflict.subject_name}) in this period.`;
    }
  }

  db.prepare(`
    INSERT INTO timetable (class_num, section, day_of_week, period_no, subject_name, teacher_id)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(class_num, section, day_of_week, period_no) DO UPDATE SET
      subject_name = excluded.subject_name,
      teacher_id = excluded.teacher_id
  `).run(c, sec, String(day_of_week), p, String(subject_name).trim(), teacher_id ? Number(teacher_id) : null);

  const slot = db.prepare(`
    SELECT t.*, st.full_name as teacher_name
    FROM timetable t
    LEFT JOIN staff st ON st.id = t.teacher_id
    WHERE t.class_num = ? AND t.section = ? AND t.day_of_week = ? AND t.period_no = ?
  `).get(c, sec, String(day_of_week), p);
  pushStudentEvent({
    classNum: c,
    section: sec,
    category: 'timetable',
    title: `Timetable updated (${day_of_week} P${p})`,
    message: `${String(subject_name).trim()}${slot?.teacher_name ? ` — ${slot.teacher_name}` : ''}`,
    refreshTopic: 'timetable',
  });
  res.json({ slot, warning });
}));

app.delete('/api/timetable/:id', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  db.prepare('DELETE FROM timetable WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
}));

app.get('/api/timetable/availability', requireAuth, safe((req, res) => {
  const { day, period, classNum, section } = req.query;
  const busyRows = db.prepare(`
    SELECT teacher_id, class_num, section, subject_name
    FROM timetable
    WHERE teacher_id IS NOT NULL
      AND day_of_week = ? AND period_no = ?
      AND NOT (class_num = ? AND section = ?)
  `).all(String(day || 'Mon'), Number(period || 1), Number(classNum || 0), String(section || ''));
  const busyMap = {};
  for (const r of busyRows) {
    busyMap[r.teacher_id] = `${r.class_num}-${r.section} (${r.subject_name})`;
  }
  res.json({ busyMap });
}));

app.get('/api/timetable/conflicts', requireAuth, safe((req, res) => {
  const rows = db.prepare(`
    SELECT t.day_of_week, t.period_no, t.teacher_id, st.full_name as teacher_name,
           GROUP_CONCAT(t.class_num || '-' || t.section || ' (' || t.subject_name || ')', ' & ') as classes,
           COUNT(*) as cnt
    FROM timetable t
    JOIN staff st ON st.id = t.teacher_id
    WHERE t.teacher_id IS NOT NULL
    GROUP BY t.day_of_week, t.period_no, t.teacher_id
    HAVING cnt > 1
    ORDER BY t.period_no ASC
  `).all();
  res.json(rows);
}));

app.post('/api/timetable/swap', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { class_num, section = 'A', from, to } = req.body || {};
  if (!class_num || !from?.day || !from?.period || !to?.day || !to?.period) {
    return res.status(400).json({ error: 'Source and target periods are required.' });
  }
  const c = Number(class_num);
  const sec = String(section);

  const getSlot = db.prepare(`SELECT * FROM timetable WHERE class_num = ? AND section = ? AND day_of_week = ? AND period_no = ?`);
  const delSlot = db.prepare(`DELETE FROM timetable WHERE class_num = ? AND section = ? AND day_of_week = ? AND period_no = ?`);
  const insSlot = db.prepare(`INSERT INTO timetable (class_num, section, day_of_week, period_no, subject_name, teacher_id) VALUES (?, ?, ?, ?, ?, ?)`);

  db.exec('BEGIN TRANSACTION;');
  try {
    const a = getSlot.get(c, sec, String(from.day), Number(from.period));
    const b = getSlot.get(c, sec, String(to.day), Number(to.period));
    delSlot.run(c, sec, String(from.day), Number(from.period));
    delSlot.run(c, sec, String(to.day), Number(to.period));
    if (a) insSlot.run(c, sec, String(to.day), Number(to.period), a.subject_name, a.teacher_id);
    if (b) insSlot.run(c, sec, String(from.day), Number(from.period), b.subject_name, b.teacher_id);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  pushStudentEvent({
    classNum: c,
    section: sec,
    category: 'timetable',
    title: `Timetable periods swapped`,
    message: `${from.day} P${from.period} ↔ ${to.day} P${to.period}`,
    refreshTopic: 'timetable',
  });
  res.json({ ok: true });
}));

app.post('/api/timetable/copy', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { fromClass, fromSection, toClass, toSection, mode = 'class', fromDay, toDay } = req.body || {};
  const delSlot = db.prepare(`DELETE FROM timetable WHERE class_num = ? AND section = ? AND day_of_week = ? AND period_no = ?`);
  const insSlot = db.prepare(`INSERT INTO timetable (class_num, section, day_of_week, period_no, subject_name, teacher_id) VALUES (?, ?, ?, ?, ?, ?)`);

  let copied = 0;
  db.exec('BEGIN TRANSACTION;');
  try {
    if (mode === 'day') {
      const rows = db.prepare(`SELECT * FROM timetable WHERE class_num = ? AND section = ? AND day_of_week = ?`).all(Number(fromClass), String(fromSection), String(fromDay));
      db.prepare(`DELETE FROM timetable WHERE class_num = ? AND section = ? AND day_of_week = ?`).run(Number(fromClass), String(fromSection), String(toDay));
      for (const r of rows) {
        insSlot.run(Number(fromClass), String(fromSection), String(toDay), r.period_no, r.subject_name, r.teacher_id);
        copied++;
      }
    } else {
      const rows = db.prepare(`SELECT * FROM timetable WHERE class_num = ? AND section = ?`).all(Number(fromClass), String(fromSection));
      db.prepare(`DELETE FROM timetable WHERE class_num = ? AND section = ?`).run(Number(toClass), String(toSection));
      for (const r of rows) {
        delSlot.run(Number(toClass), String(toSection), r.day_of_week, r.period_no);
        insSlot.run(Number(toClass), String(toSection), r.day_of_week, r.period_no, r.subject_name, r.teacher_id);
        copied++;
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  res.json({ ok: true, copied });
}));

app.post('/api/timetable/auto-fill', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { class_num, section = 'A', overwrite = false } = req.body || {};
  const c = Number(class_num);
  const sec = String(section);
  if (!c || c < 1 || c > 12) return res.status(400).json({ error: 'Valid class (1–12) is required.' });

  const grp = getClassGroup(c, sec === 'B' ? 'Commerce' : 'Science');
  const subjs = db.prepare('SELECT name FROM subjects WHERE class_group = ? ORDER BY is_optional ASC, id ASC').all(grp).map((s) => s.name);
  const pool = [...subjs, 'Physical Education'];
  const activeStaff = db.prepare(`SELECT id, full_name, subjects_taught FROM staff WHERE status = 'active'`).all();

  const findTeacher = (subjName, day, period) => {
    const busy = new Set(
      db.prepare(`SELECT teacher_id FROM timetable WHERE day_of_week = ? AND period_no = ? AND teacher_id IS NOT NULL`).all(day, period).map((r) => r.teacher_id)
    );
    const matching = activeStaff.filter((st) =>
      !busy.has(st.id) &&
      (st.subjects_taught || '').toLowerCase().includes(subjName.toLowerCase().split(' ')[0])
    );
    if (matching.length) return matching[0].id;
    const anyFree = activeStaff.find((st) => !busy.has(st.id));
    return anyFree ? anyFree.id : null;
  };

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const ins = db.prepare(`
    INSERT INTO timetable (class_num, section, day_of_week, period_no, subject_name, teacher_id)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(class_num, section, day_of_week, period_no) DO UPDATE SET
      subject_name = excluded.subject_name,
      teacher_id = excluded.teacher_id
  `);
  const existsStmt = db.prepare(`SELECT id FROM timetable WHERE class_num = ? AND section = ? AND day_of_week = ? AND period_no = ?`);

  let filled = 0;
  db.exec('BEGIN TRANSACTION;');
  try {
    if (overwrite) {
      db.prepare(`DELETE FROM timetable WHERE class_num = ? AND section = ?`).run(c, sec);
    }
    days.forEach((day, dIdx) => {
      const periods = day === 'Sat' ? 5 : 7;
      for (let p = 1; p <= periods; p++) {
        if (!overwrite && existsStmt.get(c, sec, day, p)) continue;
        const subjectName = pool[(dIdx * 2 + p + c) % pool.length];
        const teacherId = findTeacher(subjectName, day, p);
        ins.run(c, sec, day, p, subjectName, teacherId);
        filled++;
      }
    });
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  pushStudentEvent({
    classNum: c,
    section: sec,
    category: 'timetable',
    title: `Class timetable updated`,
    message: `${filled} periods scheduled for Class ${c}-${sec}`,
    refreshTopic: 'timetable',
  });
  res.json({ ok: true, filled });
}));

app.get('/api/timetable/period-times', requireAuth, safe((req, res) => {
  const raw = getSetting('period_times', '');
  let times = null;
  if (raw) {
    try { times = JSON.parse(raw); } catch {}
  }
  res.json({ period_times: times });
}));

app.put('/api/timetable/period-times', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
  const { period_times } = req.body || {};
  if (!period_times || typeof period_times !== 'object') {
    return res.status(400).json({ error: 'period_times object is required.' });
  }
  setSetting('period_times', JSON.stringify(period_times));
  res.json({ ok: true, period_times });
}));

app.post('/api/timetable/clear', requireAuth, requireRoles('admin'), safe((req, res) => {
  const { class_num, section = 'A' } = req.body || {};
  db.prepare(`DELETE FROM timetable WHERE class_num = ? AND section = ?`).run(Number(class_num), String(section));
  res.json({ ok: true });
}));

// ---------------- ONLINE & REAL-TIME TESTS ----------------

registerLiveTestRoutes(app, { requireAuth, requireRoles, safe });

// ---------------- REAL-TIME NOTIFICATIONS & ACTIVITY LOGS ----------------

registerLogRoutes(app, { requireAuth, requireRoles, safe });

// ---------------- STUDENT LOGIN & PORTAL ----------------

registerStudentPortalRoutes(app, { requireAuth, requireRoles, safe });

// ---------------- BATCH B: ACCOUNTS, NOTICES, HOMEWORK, CERTIFICATES ----------------

registerBatchBRoutes(app, { requireAuth, requireRoles, requireStudent, safe });

// ---------------- BATCH C: CONCESSIONS, CASHBOOK, BATCH REPORT CARDS ----------------

registerBatchCRoutes(app, { requireAuth, requireRoles, safe });

// ---------------- SETTINGS & BACKUP ----------------

app.get('/api/settings', requireAuth, safe((req, res) => {
  res.json(getAllSettings());
}));

app.put('/api/settings', requireAuth, requireRoles('admin'), safe((req, res) => {
  const allowed = [
    'school_name', 'tagline', 'dedication_note', 'principal_name', 'address',
    'phone', 'email', 'website', 'affiliation_code', 'academic_year',
    'currency_symbol', 'receipt_prefix', 'admission_prefix', 'passing_percent',
    'sections', 'school_logo_data',
  ];
  for (const k of allowed) {
    if (req.body && req.body[k] !== undefined) {
      setSetting(k, req.body[k]);
    }
  }
  res.json(getAllSettings());
}));

app.get('/api/backup/download', requireAuth, requireRoles('admin'), safe((req, res) => {
  const filename = `school-backup-${new Date().toISOString().slice(0, 10)}.db`;
  const tempPath = path.join(path.dirname(DB_PATH), `snapshot-${Date.now()}.db`);
  // WAL-safe atomic SQLite snapshot using VACUUM INTO
  const escaped = tempPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}';`);
  res.download(tempPath, filename, () => {
    try { fs.unlinkSync(tempPath); } catch {}
  });
}));

// Live transactional SQLite restore (validates SQLite magic bytes + required tables before swapping)
app.post(
  '/api/backup/restore',
  requireAuth,
  requireRoles('admin'),
  express.raw({ type: ['application/octet-stream', 'application/x-sqlite3'], limit: '50mb' }),
  safe((req, res) => {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 1024) {
      return res.status(400).json({ error: 'Please upload a valid SQLite (.db) backup file.' });
    }
    const header = buf.subarray(0, 16).toString('utf8');
    if (header !== 'SQLite format 3\0') {
      return res.status(400).json({ error: 'Invalid file format — expected a SQLite 3 database backup (.db).' });
    }

    const tempPath = path.join(path.dirname(DB_PATH), `restore-${Date.now()}.db`);
    const safetyPath = path.join(path.dirname(DB_PATH), `pre-restore-safety-${Date.now()}.db`);
    fs.writeFileSync(tempPath, buf);

    const restorableTables = [
      'settings', 'staff', 'users', 'students', 'subjects', 'exams', 'marks',
      'exam_remarks', 'attendance', 'fee_structures', 'fee_invoices', 'fee_payments',
      'timetable', 'online_tests', 'online_questions', 'online_attempts',
      'activity_logs', 'student_notifications', 'notices', 'issued_certificates',
      'fee_adjustments', 'cashbook_entries', 'password_reset_requests',
    ];

    try {
      // Save safety snapshot before modifying live DB
      db.exec(`VACUUM INTO '${safetyPath.replace(/'/g, "''")}';`);

      db.exec(`ATTACH DATABASE '${tempPath.replace(/'/g, "''")}' AS backup_db;`);
      try {
        const backupTables = new Set(
          db.prepare(`SELECT name FROM backup_db.sqlite_master WHERE type = 'table'`).all().map((r) => r.name)
        );
        if (!backupTables.has('settings') || !backupTables.has('users') || !backupTables.has('students')) {
          return res.status(400).json({ error: 'Backup file is missing core SRMS tables (settings, users, students).' });
        }

        let restoredTables = 0;
        db.exec('PRAGMA foreign_keys = OFF;');
        db.exec('BEGIN;');
        try {
          for (const tbl of restorableTables) {
            if (!backupTables.has(tbl)) continue;
            const liveCols = db.prepare(`PRAGMA table_info("${tbl}")`).all().map((c) => c.name);
            const bkpCols = new Set(db.prepare(`PRAGMA backup_db.table_info("${tbl}")`).all().map((c) => c.name));
            const shared = liveCols.filter((c) => bkpCols.has(c));
            if (!shared.length) continue;
            const colList = shared.map((c) => `"${c}"`).join(', ');
            db.exec(`DELETE FROM main."${tbl}";`);
            db.exec(`INSERT INTO main."${tbl}" (${colList}) SELECT ${colList} FROM backup_db."${tbl}";`);
            restoredTables++;
          }
          db.exec('COMMIT;');
        } catch (inner) {
          db.exec('ROLLBACK;');
          throw inner;
        } finally {
          db.exec('PRAGMA foreign_keys = ON;');
        }

        const counts = {
          students: db.prepare('SELECT COUNT(*) as c FROM students').get().c,
          staff: db.prepare('SELECT COUNT(*) as c FROM staff').get().c,
          users: db.prepare('SELECT COUNT(*) as c FROM users').get().c,
        };
        logActivity({
          category: 'system',
          severity: 'warning',
          title: 'Database restored from backup',
          message: `Restored ${restoredTables} tables (${counts.students} students, ${counts.staff} staff).`,
          actor: req.user.full_name,
        });
        res.json({ ok: true, restoredTables, counts });
      } finally {
        try { db.exec('DETACH DATABASE backup_db;'); } catch {}
      }
    } finally {
      try { fs.unlinkSync(tempPath); } catch {}
      try { fs.unlinkSync(safetyPath); } catch {}
    }
  })
);

app.post('/api/demo/reset', requireAuth, requireRoles('admin'), safe((req, res) => {
  const result = seedDatabase({ force: true });
  res.json(result);
}));

// ---------------- SERVE PRODUCTION BUILD ----------------

const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    },
  }));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use((err, req, res, next) => {
  console.error('[API Error]', err);
  if (String(err.message || '').includes('UNIQUE constraint failed')) {
    return res.status(409).json({ error: 'A record with this unique number or code already exists.' });
  }
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`SRMS API server running on http://localhost:${PORT}`);
});

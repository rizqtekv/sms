import { db, getAllSettings, calculateGrade, getClassGroup } from './db.js';
import { hashPassword, verifyPassword, signToken, verifyToken, parseCookies, rateLimit } from './auth.js';
import { logActivity } from './logger.js';
import { subscribeStudentStream, getNotificationsForStudent } from './studentEvents.js';
import { getStudentFeeBalance } from './featuresC.js';

const DEFAULT_STUDENT_PW = 'student123';

function getSessionStudent(req) {
  const cookies = parseCookies(req.headers.cookie);
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = bearer || cookies.srms_student_token;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload || payload.kind !== 'student' || !payload.id) return null;
  return db.prepare(`
    SELECT id, admission_no, roll_no, full_name, class_num, section, stream, gender, dob,
           blood_group, guardian_name, guardian_relation, guardian_phone, guardian_email,
           address, admission_date, status, login_enabled, last_login_at, last_notif_seen_id, photo_data
    FROM students WHERE id = ?
  `).get(payload.id) || null;
}

export function requireStudent(req, res, next) {
  const student = getSessionStudent(req);
  if (!student || !student.login_enabled) {
    return res.status(401).json({ error: 'Please sign in with your student account.' });
  }
  req.student = student;
  next();
}

export function registerStudentPortalRoutes(app, { requireAuth, requireRoles, safe }) {
  // Public demo student helper (exposes first active Class 10 student's admission no for 1-click demo)
  app.get('/api/student-auth/demo-hint', safe((req, res) => {
    const stu = db.prepare(`
      SELECT admission_no, full_name, class_num, section
      FROM students WHERE status = 'active' AND login_enabled = 1 AND class_num = 10
      ORDER BY roll_no ASC LIMIT 1
    `).get() || db.prepare(`
      SELECT admission_no, full_name, class_num, section
      FROM students WHERE status = 'active' AND login_enabled = 1
      ORDER BY id ASC LIMIT 1
    `).get();
    res.json({
      student: stu || null,
      defaultPassword: DEFAULT_STUDENT_PW,
    });
  }));

  app.post('/api/student-auth/login', rateLimit({ windowMs: 60_000, max: 15, message: 'Too many login attempts. Please wait a minute.' }), safe((req, res) => {
    const { admission_no, password } = req.body || {};
    if (!admission_no || !password) {
      return res.status(400).json({ error: 'Admission number and password are required.' });
    }
    const cleanAdm = String(admission_no).trim().toUpperCase();
    const stu = db.prepare(`SELECT * FROM students WHERE UPPER(admission_no) = ?`).get(cleanAdm);
    if (!stu) {
      return res.status(401).json({ error: 'No student found with that Admission Number.' });
    }
    if (!stu.login_enabled) {
      return res.status(403).json({ error: 'Your portal login is disabled. Please contact the school office.' });
    }
    const pw = String(password);
    const valid = stu.password_hash
      ? verifyPassword(pw, stu.password_hash)
      : pw === DEFAULT_STUDENT_PW || (stu.dob && pw === stu.dob.replace(/-/g, ''));
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect password. Default password is "student123".' });
    }

    db.prepare(`UPDATE students SET last_login_at = datetime('now') WHERE id = ?`).run(stu.id);
    const token = signToken({ kind: 'student', id: stu.id });
    res.setHeader('Set-Cookie', `srms_student_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`);

    logActivity({
      category: 'student',
      severity: 'info',
      title: `Student login: ${stu.full_name}`,
      message: `${stu.admission_no} • Class ${stu.class_num}-${stu.section}`,
      actor: stu.full_name,
    });

    const safeStudent = db.prepare(`
      SELECT id, admission_no, roll_no, full_name, class_num, section, stream, gender, dob,
             blood_group, guardian_name, guardian_relation, guardian_phone, guardian_email,
             address, admission_date, status, login_enabled, last_login_at
      FROM students WHERE id = ?
    `).get(stu.id);
    res.json({ student: safeStudent, school: getAllSettings(), token });
  }));

  app.post('/api/student-auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', 'srms_student_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });

  app.post('/api/student-auth/forgot-password', rateLimit({ windowMs: 60_000, max: 10, message: 'Too many requests. Please wait a minute.' }), safe((req, res) => {
    const cleanAdm = String(req.body?.admission_no || '').trim().toUpperCase();
    const note = String(req.body?.note || '').trim().slice(0, 240);
    if (!cleanAdm) {
      return res.status(400).json({ error: 'Please enter your Admission Number.' });
    }
    const stu = db.prepare(`SELECT id, admission_no, full_name, class_num, section FROM students WHERE UPPER(admission_no) = ?`).get(cleanAdm);
    if (stu) {
      db.prepare(`
        INSERT INTO password_reset_requests (account_type, identifier, student_id, full_name, role_or_class, note, status)
        VALUES ('student', ?, ?, ?, ?, ?, 'pending')
      `).run(stu.admission_no, stu.id, stu.full_name, `Class ${stu.class_num}-${stu.section}`, note);

      logActivity({
        category: 'student',
        severity: 'warning',
        title: `Student password reset requested: ${stu.full_name}`,
        message: `${stu.admission_no} • Class ${stu.class_num}-${stu.section}${note ? ` — "${note}"` : ''}. Reset from Students Directory or School Settings.`,
        actor: stu.full_name,
      });
    }
    res.json({
      ok: true,
      message: 'Reset request sent to the school office. Your class teacher or Admin will reset your password to the default (student123) or share a new one.',
    });
  }));

  app.get('/api/student-auth/me', safe((req, res) => {
    const student = getSessionStudent(req);
    if (!student || !student.login_enabled) return res.status(401).json({ error: 'Not signed in' });
    res.json({ student, school: getAllSettings() });
  }));

  app.post('/api/student-auth/change-password', requireStudent, safe((req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const raw = db.prepare('SELECT password_hash, dob FROM students WHERE id = ?').get(req.student.id);
    const cur = String(currentPassword || '');
    const ok = raw.password_hash
      ? verifyPassword(cur, raw.password_hash)
      : cur === DEFAULT_STUDENT_PW || (raw.dob && cur === raw.dob.replace(/-/g, ''));
    if (!ok) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    db.prepare('UPDATE students SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), req.student.id);
    res.json({ ok: true, message: 'Password updated successfully.' });
  }));

  // ---------------- STUDENT PORTAL DATA ----------------

  app.get('/api/student/overview', requireStudent, safe((req, res) => {
    const s = req.student;
    const att = db.prepare(`
      SELECT COUNT(*) as total,
             SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) as present,
             SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
             SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late
      FROM attendance WHERE student_id = ?
    `).get(s.id);
    const attPct = att.total > 0 ? Math.round(((att.present || 0) / att.total) * 1000) / 10 : 0;

    const feeBal = getStudentFeeBalance(s.id);

    const liveTests = db.prepare(`
      SELECT t.*, (SELECT COUNT(*) FROM online_questions q WHERE q.test_id = t.id) as question_count
      FROM online_tests t
      WHERE t.status = 'live' AND t.class_num = ? AND (t.section = 'all' OR t.section = ?)
        AND NOT EXISTS (
          SELECT 1 FROM online_attempts a
          WHERE a.test_id = t.id AND a.status = 'submitted'
            AND (a.student_id = ? OR LOWER(a.student_name) = LOWER(?))
        )
      ORDER BY t.id DESC
    `).all(s.class_num, s.section, s.id, s.full_name);

    const recentResults = db.prepare(`
      SELECT e.id as exam_id, e.name as exam_name, e.term,
             SUM(CASE WHEN m.is_absent = 0 THEN COALESCE(m.marks_obtained, 0) ELSE 0 END) as obtained,
             SUM(m.max_marks) as max_total
      FROM marks m JOIN exams e ON e.id = m.exam_id
      WHERE m.student_id = ?
      GROUP BY e.id ORDER BY e.start_date DESC LIMIT 3
    `).all(s.id).map((r) => {
      const pct = r.max_total > 0 ? Math.round((r.obtained / r.max_total) * 1000) / 10 : 0;
      return { ...r, percentage: pct, grade: calculateGrade(pct, 33).grade };
    });

    const classTeacher = db.prepare(`SELECT full_name, phone FROM staff WHERE class_teacher_of = ? AND status = 'active'`).get(`${s.class_num}-${s.section}`) || null;

    const jsDay = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
    const activeDay = jsDay === 'Sun' ? 'Mon' : jsDay;
    const todaySchedule = db.prepare(`
      SELECT t.period_no, t.subject_name, st.full_name as teacher_name
      FROM timetable t
      LEFT JOIN staff st ON st.id = t.teacher_id
      WHERE t.class_num = ? AND t.section = ? AND t.day_of_week = ?
      ORDER BY t.period_no ASC
    `).all(s.class_num, s.section, activeDay);

    res.json({
      student: s,
      classTeacher,
      todayDay: activeDay,
      isSunday: jsDay === 'Sun',
      todaySchedule,
      attendance: { ...att, present: att.present || 0, absent: att.absent || 0, late: att.late || 0, percentage: attPct },
      fees: { billed: feeBal.netBilled, paid: feeBal.paid, discounts: feeBal.discounts, fines: feeBal.fines, due: feeBal.due },
      liveTests,
      recentResults,
    });
  }));

  app.get('/api/student/tests', requireStudent, safe((req, res) => {
    const s = req.student;
    const tests = db.prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM online_questions q WHERE q.test_id = t.id) as question_count
      FROM online_tests t
      WHERE t.class_num = ? AND (t.section = 'all' OR t.section = ?)
      ORDER BY CASE t.status WHEN 'live' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, t.id DESC
    `).all(s.class_num, s.section);

    const myAttempts = db.prepare(`
      SELECT * FROM online_attempts WHERE student_id = ? OR LOWER(student_name) = LOWER(?)
      ORDER BY id DESC
    `).all(s.id, s.full_name);

    const out = tests.map((t) => {
      const att = myAttempts.find((a) => a.test_id === t.id) || null;
      const isPublished = Number(t.results_published) === 1;
      const vis = isPublished ? (t.result_visibility === 'score_only' ? 'score_only' : 'full') : 'hidden';
      return {
        ...t,
        results_published: isPublished,
        result_visibility: vis,
        myAttempt: att
          ? {
              id: att.id,
              status: att.status,
              answered_count: att.answered_count,
              submitted_at: att.submitted_at,
              score: isPublished ? att.score : null,
              max_score: isPublished ? att.max_score : null,
              percentage: isPublished ? (att.max_score > 0 ? Math.round((att.score / att.max_score) * 100) : 0) : null,
            }
          : null,
      };
    });
    res.json(out);
  }));

  app.get('/api/student/tests/:testId/review', requireStudent, safe((req, res) => {
    const testId = Number(req.params.testId);
    const s = req.student;
    const test = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(testId);
    if (!test) return res.status(404).json({ error: 'Test not found.' });

    const attempt = db.prepare(`
      SELECT * FROM online_attempts
      WHERE test_id = ? AND status = 'submitted'
        AND (student_id = ? OR LOWER(student_name) = LOWER(?))
      ORDER BY id DESC LIMIT 1
    `).get(testId, s.id, s.full_name);

    if (!attempt) {
      return res.status(404).json({ error: 'You have not submitted this test.' });
    }
    const isPublished = Number(test.results_published) === 1;
    if (!isPublished) {
      return res.status(403).json({ error: 'Results have not been published by your teacher yet.' });
    }

    let ansMap = {};
    try { ansMap = JSON.parse(attempt.answers_json || '{}'); } catch {}
    const qs = db.prepare('SELECT * FROM online_questions WHERE test_id = ? ORDER BY q_order ASC, id ASC').all(testId);
    const isFull = test.result_visibility !== 'score_only';

    const items = isFull
      ? qs.map((q) => ({
          id: q.id,
          question_text: q.question_text,
          options: { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d },
          selected: ansMap[String(q.id)] || null,
          correct_option: q.correct_option,
          is_correct: ansMap[String(q.id)] === q.correct_option,
          marks: q.marks,
          explanation: q.explanation || '',
        }))
      : null;

    const pct = attempt.max_score > 0 ? Math.round((attempt.score / attempt.max_score) * 100) : 0;
    res.json({
      test: { id: test.id, title: test.title, subject_name: test.subject_name, join_code: test.join_code },
      result_visibility: isFull ? 'full' : 'score_only',
      score: attempt.score,
      max_score: attempt.max_score,
      percentage: pct,
      grade: calculateGrade(pct, 33).grade,
      review: items,
    });
  }));

  app.get('/api/student/results', requireStudent, safe((req, res) => {
    const s = req.student;
    const exams = db.prepare(`
      SELECT DISTINCT e.* FROM exams e
      JOIN marks m ON m.exam_id = e.id
      WHERE m.student_id = ?
      ORDER BY e.start_date DESC
    `).all(s.id);

    const data = exams.map((ex) => {
      const marks = db.prepare(`
        SELECT m.*, sub.name as subject_name, sub.code as subject_code
        FROM marks m JOIN subjects sub ON sub.id = m.subject_id
        WHERE m.exam_id = ? AND m.student_id = ?
        ORDER BY sub.is_optional ASC, sub.id ASC
      `).all(ex.id, s.id);
      const obtained = marks.reduce((sum, m) => sum + (m.is_absent ? 0 : (m.marks_obtained || 0)), 0);
      const maxTotal = marks.reduce((sum, m) => sum + (m.max_marks || 0), 0);
      const pct = maxTotal > 0 ? Math.round((obtained / maxTotal) * 1000) / 10 : 0;
      const remark = db.prepare('SELECT * FROM exam_remarks WHERE exam_id = ? AND student_id = ?').get(ex.id, s.id);
      return {
        exam: ex,
        marks,
        obtained,
        maxTotal,
        percentage: pct,
        grade: calculateGrade(pct, 33).grade,
        remark: remark?.teacher_remark || '',
        conduct: remark?.conduct || 'Good',
      };
    });
    res.json(data);
  }));

  app.get('/api/student/attendance', requireStudent, safe((req, res) => {
    const rows = db.prepare(`SELECT date, status, note FROM attendance WHERE student_id = ? ORDER BY date DESC LIMIT 365`).all(req.student.id);
    const summary = {
      present: rows.filter((r) => r.status === 'present').length,
      absent: rows.filter((r) => r.status === 'absent').length,
      late: rows.filter((r) => r.status === 'late').length,
      excused: rows.filter((r) => r.status === 'excused').length,
      total: rows.length,
    };
    const percentage = summary.total > 0 ? Math.round(((summary.present + summary.late) / summary.total) * 1000) / 10 : 0;
    res.json({ summary: { ...summary, percentage }, records: rows });
  }));

  app.get('/api/student/fees', requireStudent, safe((req, res) => {
    const invoices = db.prepare('SELECT * FROM fee_invoices WHERE student_id = ? ORDER BY due_date DESC').all(req.student.id);
    const payments = db.prepare('SELECT * FROM fee_payments WHERE student_id = ? ORDER BY payment_date DESC, id DESC').all(req.student.id);
    const adjustments = db.prepare('SELECT * FROM fee_adjustments WHERE student_id = ? ORDER BY adj_date DESC, id DESC').all(req.student.id);
    const bal = getStudentFeeBalance(req.student.id);
    res.json({ totalBilled: bal.netBilled, totalPaid: bal.paid, totalDiscounts: bal.discounts, totalFines: bal.fines, balance: bal.due, invoices, payments, adjustments });
  }));

  app.get('/api/student/stream', requireStudent, (req, res) => {
    subscribeStudentStream(req.student, req, res);
  });

  app.get('/api/student/notifications', requireStudent, safe((req, res) => {
    res.json({
      items: getNotificationsForStudent(req.student),
      lastSeenId: req.student.last_notif_seen_id || 0,
    });
  }));

  app.post('/api/student/notifications/read-all', requireStudent, safe((req, res) => {
    const maxId = db.prepare(`
      SELECT COALESCE(MAX(id), 0) as m FROM student_notifications
      WHERE student_id = ?
         OR (student_id IS NULL AND class_num = ? AND (section = 'all' OR section = ?))
         OR (student_id IS NULL AND class_num IS NULL)
    `).get(req.student.id, req.student.class_num, req.student.section).m;
    db.prepare('UPDATE students SET last_notif_seen_id = ? WHERE id = ?').run(maxId, req.student.id);
    res.json({ ok: true, lastSeenId: maxId });
  }));

  app.get('/api/student/timetable', requireStudent, safe((req, res) => {
    const slots = db.prepare(`
      SELECT t.*, st.full_name as teacher_name
      FROM timetable t
      LEFT JOIN staff st ON st.id = t.teacher_id
      WHERE t.class_num = ? AND t.section = ?
      ORDER BY t.period_no ASC
    `).all(req.student.class_num, req.student.section);
    res.json(slots);
  }));

  // ---------------- ADMIN STUDENT ACCOUNT MANAGEMENT ----------------

  app.post('/api/students/:id/reset-password', requireAuth, requireRoles('admin'), safe((req, res) => {
    const id = Number(req.params.id);
    const stu = db.prepare('SELECT id, full_name, admission_no FROM students WHERE id = ?').get(id);
    if (!stu) return res.status(404).json({ error: 'Student not found.' });
    const newPw = String(req.body?.password || DEFAULT_STUDENT_PW).trim();
    if (newPw.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    db.prepare('UPDATE students SET password_hash = ? WHERE id = ?').run(hashPassword(newPw), id);
    logActivity({
      category: 'student',
      severity: 'info',
      title: `Portal password reset: ${stu.full_name}`,
      message: `Admission No. ${stu.admission_no}`,
      actor: req.user.full_name,
    });
    res.json({ ok: true, admission_no: stu.admission_no, password: newPw });
  }));

  app.post('/api/students/:id/toggle-login', requireAuth, requireRoles('admin'), safe((req, res) => {
    const id = Number(req.params.id);
    const stu = db.prepare('SELECT id, full_name, login_enabled FROM students WHERE id = ?').get(id);
    if (!stu) return res.status(404).json({ error: 'Student not found.' });
    const next = stu.login_enabled ? 0 : 1;
    db.prepare('UPDATE students SET login_enabled = ? WHERE id = ?').run(next, id);
    logActivity({
      category: 'student',
      severity: next ? 'success' : 'warning',
      title: `Student portal ${next ? 'enabled' : 'disabled'}: ${stu.full_name}`,
      actor: req.user.full_name,
    });
    res.json({ ok: true, login_enabled: next });
  }));
}

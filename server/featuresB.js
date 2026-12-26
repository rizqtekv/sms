import { db, getAllSettings } from './db.js';
import { hashPassword } from './auth.js';
import { logActivity } from './logger.js';
import { pushStudentEvent } from './studentEvents.js';

export function registerBatchBRoutes(app, { requireAuth, requireRoles, requireStudent, safe }) {
  // Seed a welcoming school notice if empty
  const nCount = db.prepare('SELECT COUNT(*) as c FROM notices').get().c;
  if (nCount === 0) {
    db.prepare(`
      INSERT INTO notices (kind, title, body, target_class, target_section, pinned, posted_by)
      VALUES ('notice', ?, ?, 0, 'all', 1, 'Principal')
    `).run(
      'Welcome to SRM Public School Digital Portal',
      'Students and teachers can now access live timetables, online tests, daily homework, attendance, and printable certificates right from this portal.'
    );
  }

  // ---------------- STAFF USER ACCOUNT MANAGEMENT ----------------

  app.get('/api/users', requireAuth, requireRoles('admin'), safe((req, res) => {
    const rows = db.prepare(`
      SELECT u.id, u.username, u.full_name, u.role, u.staff_id, u.created_at,
             st.designation, st.employee_code
      FROM users u
      LEFT JOIN staff st ON st.id = u.staff_id
      ORDER BY u.id ASC
    `).all();
    res.json(rows);
  }));

  app.post('/api/users', requireAuth, requireRoles('admin'), safe((req, res) => {
    const { username, password, full_name, role = 'teacher', staff_id = null } = req.body || {};
    if (!username || !password || !full_name) {
      return res.status(400).json({ error: 'Username, password, and full name are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (!['admin', 'teacher', 'accountant'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const cleanUser = String(username).trim().toLowerCase();
    const info = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, role, staff_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(cleanUser, hashPassword(String(password)), String(full_name).trim(), role, staff_id ? Number(staff_id) : null);

    logActivity({
      category: 'system',
      severity: 'success',
      title: `Staff account created: ${cleanUser}`,
      message: `${full_name} (${role})`,
      actor: req.user.full_name,
    });
    res.status(201).json(db.prepare('SELECT id, username, full_name, role, staff_id, created_at FROM users WHERE id = ?').get(Number(info.lastInsertRowid)));
  }));

  app.post('/api/users/:id/reset-password', requireAuth, requireRoles('admin'), safe((req, res) => {
    const id = Number(req.params.id);
    const { newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const u = db.prepare('SELECT id, username FROM users WHERE id = ?').get(id);
    if (!u) return res.status(404).json({ error: 'Account not found.' });
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), id);
    logActivity({
      category: 'system',
      severity: 'info',
      title: `Staff password reset: ${u.username}`,
      actor: req.user.full_name,
    });
    res.json({ ok: true });
  }));

  app.delete('/api/users/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own active account.' });
    }
    const u = db.prepare('SELECT username FROM users WHERE id = ?').get(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    if (u) {
      logActivity({
        category: 'system',
        severity: 'warning',
        title: `Staff account removed: ${u.username}`,
        actor: req.user.full_name,
      });
    }
    res.json({ ok: true });
  }));

  // ---------------- NOTICES & HOMEWORK ----------------

  app.get('/api/notices', requireAuth, safe((req, res) => {
    const { kind = 'all', classNum = 'all' } = req.query;
    const where = [];
    const params = [];
    if (kind && kind !== 'all') {
      where.push('kind = ?');
      params.push(String(kind));
    }
    if (classNum && classNum !== 'all') {
      where.push('(target_class = 0 OR target_class = ?)');
      params.push(Number(classNum));
    }
    const rows = db.prepare(`
      SELECT * FROM notices
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY pinned DESC, id DESC
      LIMIT 100
    `).all(...params);
    res.json(rows);
  }));

  app.post('/api/notices', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const { kind = 'notice', title, body, subject_name = '', target_class = 0, target_section = 'all', due_date = '', pinned = 0 } = req.body || {};
    if (!title || !body) {
      return res.status(400).json({ error: 'Title and message are required.' });
    }
    const k = kind === 'homework' ? 'homework' : 'notice';
    const cls = Number(target_class || 0);
    const sec = String(target_section || 'all');

    const info = db.prepare(`
      INSERT INTO notices (kind, title, body, subject_name, target_class, target_section, due_date, pinned, posted_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(k, String(title).trim(), String(body).trim(), String(subject_name).trim(), cls, sec, String(due_date || ''), pinned ? 1 : 0, req.user.full_name);

    const created = db.prepare('SELECT * FROM notices WHERE id = ?').get(Number(info.lastInsertRowid));
    logActivity({
      category: 'system',
      severity: 'info',
      title: `${k === 'homework' ? 'Homework posted' : 'Notice published'}: ${created.title}`,
      message: cls === 0 ? 'All Classes' : `Class ${cls}${sec === 'all' ? '' : `-${sec}`}`,
      actor: req.user.full_name,
    });
    pushStudentEvent({
      classNum: cls === 0 ? null : cls,
      section: sec,
      category: k,
      title: `${k === 'homework' ? 'New Homework' : 'School Notice'}: ${created.title}`,
      message: created.body.slice(0, 110),
      refreshTopic: 'notices',
    });
    res.status(201).json(created);
  }));

  app.delete('/api/notices/:id', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    db.prepare('DELETE FROM notices WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  }));

  // Student-scoped notices & homework
  app.get('/api/student/notices', requireStudent, safe((req, res) => {
    const s = req.student;
    const rows = db.prepare(`
      SELECT * FROM notices
      WHERE target_class = 0
         OR (target_class = ? AND (target_section = 'all' OR target_section = ?))
      ORDER BY pinned DESC, id DESC
      LIMIT 60
    `).all(s.class_num, s.section);
    res.json(rows);
  }));

  // ---------------- STUDENT PHOTO & CERTIFICATES ----------------

  app.post('/api/students/:id/photo', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const id = Number(req.params.id);
    const { photo_data = '' } = req.body || {};
    if (photo_data && String(photo_data).length > 1_500_000) {
      return res.status(400).json({ error: 'Photo is too large. Please choose a smaller image.' });
    }
    db.prepare('UPDATE students SET photo_data = ? WHERE id = ?').run(String(photo_data), id);
    res.json({ ok: true });
  }));

  app.get('/api/certificates', requireAuth, safe((req, res) => {
    res.json(db.prepare('SELECT * FROM issued_certificates ORDER BY id DESC LIMIT 100').all());
  }));

  app.post('/api/certificates', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const { cert_type, student_id, reason = '', conduct = 'Good' } = req.body || {};
    if (!['bonafide', 'tc', 'character'].includes(cert_type) || !student_id) {
      return res.status(400).json({ error: 'Valid certificate type and student are required.' });
    }
    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(student_id));
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const prefixMap = { bonafide: 'BNF', tc: 'TC', character: 'CHR' };
    const seq = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM issued_certificates').get().m + 1;
    const certNo = `${prefixMap[cert_type]}-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
    const classLabel = `${student.class_num}-${student.section}`;

    const info = db.prepare(`
      INSERT INTO issued_certificates (cert_no, cert_type, student_id, student_name, admission_no, class_label, reason, conduct, issued_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(certNo, cert_type, student.id, student.full_name, student.admission_no, classLabel, String(reason), String(conduct), req.user.full_name);

    logActivity({
      category: 'student',
      severity: 'info',
      title: `Certificate issued (${cert_type.toUpperCase()}): ${student.full_name}`,
      message: `Certificate No: ${certNo}`,
      actor: req.user.full_name,
    });

    res.status(201).json({
      certificate: db.prepare('SELECT * FROM issued_certificates WHERE id = ?').get(Number(info.lastInsertRowid)),
      student,
      school: getAllSettings(),
    });
  }));
}

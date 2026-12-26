import { db } from './db.js';

// Connected SSE students: Set of { studentId, classNum, section, res }
const studentClients = new Set();

export function pushStudentEvent({
  studentId = null,
  classNum = null,
  section = 'all',
  category = 'general',
  title,
  message = '',
  refreshTopic = 'overview',
}) {
  if (!title) return null;
  const info = db.prepare(`
    INSERT INTO student_notifications (student_id, class_num, section, category, title, message, refresh_topic)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    studentId ? Number(studentId) : null,
    classNum ? Number(classNum) : null,
    String(section || 'all'),
    String(category),
    String(title),
    String(message),
    String(refreshTopic)
  );
  const item = db.prepare('SELECT * FROM student_notifications WHERE id = ?').get(Number(info.lastInsertRowid));
  const payload = `data: ${JSON.stringify({ type: 'notification', item, refreshTopic })}\n\n`;

  for (const client of studentClients) {
    const matchesStudent = studentId && Number(client.studentId) === Number(studentId);
    const matchesClass =
      !studentId &&
      classNum &&
      Number(client.classNum) === Number(classNum) &&
      (section === 'all' || String(client.section) === String(section));
    const isGlobal = !studentId && !classNum;

    if (matchesStudent || matchesClass || isGlobal) {
      try {
        client.res.write(payload);
      } catch {
        studentClients.delete(client);
      }
    }
  }
  return item;
}

export function getNotificationsForStudent(student) {
  return db.prepare(`
    SELECT * FROM student_notifications
    WHERE student_id = ?
       OR (student_id IS NULL AND class_num = ? AND (section = 'all' OR section = ?))
       OR (student_id IS NULL AND class_num IS NULL)
    ORDER BY id DESC
    LIMIT 25
  `).all(student.id, student.class_num, student.section);
}

export function subscribeStudentStream(student, req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const client = {
    studentId: student.id,
    classNum: student.class_num,
    section: student.section,
    res,
  };
  studentClients.add(client);

  const items = getNotificationsForStudent(student);
  res.write(`data: ${JSON.stringify({ type: 'init', items })}\n\n`);

  const ping = setInterval(() => {
    try { res.write(': ping\n\n'); } catch {}
  }, 20000);

  req.on('close', () => {
    clearInterval(ping);
    studentClients.delete(client);
  });
}

import { db } from './db.js';

// Connected SSE subscribers: Set of { role, res }
const notifSubscribers = new Set();

function allowedCategoriesForRole(role) {
  if (role === 'admin') return null; // all categories
  if (role === 'teacher') return ['test', 'attendance', 'student', 'timetable', 'exam'];
  if (role === 'accountant') return ['fee', 'student'];
  return ['system'];
}

export function logActivity({
  category = 'system',
  severity = 'info',
  title,
  message = '',
  actor = 'System',
  meta = {},
  entityId = null,
}) {
  if (!title) return null;
  const resolvedEntityId = entityId ?? (meta?.testId ? Number(meta.testId) : null);
  const info = db.prepare(`
    INSERT INTO activity_logs (category, severity, title, message, actor, meta_json, entity_id, is_read)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    String(category),
    ['info', 'success', 'warning', 'danger'].includes(severity) ? severity : 'info',
    String(title),
    String(message),
    String(actor),
    JSON.stringify(meta || {}),
    resolvedEntityId
  );
  const row = db.prepare('SELECT * FROM activity_logs WHERE id = ?').get(Number(info.lastInsertRowid));
  const unreadCount = db.prepare('SELECT COUNT(*) as c FROM activity_logs WHERE is_read = 0').get().c;

  for (const sub of notifSubscribers) {
    const allowed = allowedCategoriesForRole(sub.role);
    if (allowed && !allowed.includes(row.category)) continue;
    try {
      sub.res.write(`data: ${JSON.stringify({ type: 'notification', item: row, unreadCount })}\n\n`);
    } catch {
      notifSubscribers.delete(sub);
    }
  }
  return row;
}

export function registerLogRoutes(app, { requireAuth, requireRoles, safe }) {
  const count = db.prepare('SELECT COUNT(*) as c FROM activity_logs').get().c;
  if (count === 0) {
    logActivity({
      category: 'system',
      severity: 'success',
      title: 'SRM Public School portal initialized',
      message: 'Real-time notifications and audit logging are active.',
      actor: 'System',
    });
  }

  app.get('/api/notifications/stream', requireAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sub = { role: req.user.role, res };
    notifSubscribers.add(sub);

    const allowed = allowedCategoriesForRole(req.user.role);
    const recent = allowed
      ? db.prepare(`SELECT * FROM activity_logs WHERE category IN (${allowed.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 12`).all(...allowed)
      : db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 12').all();
    const unreadCount = allowed
      ? db.prepare(`SELECT COUNT(*) as c FROM activity_logs WHERE is_read = 0 AND category IN (${allowed.map(() => '?').join(',')})`).get(...allowed).c
      : db.prepare('SELECT COUNT(*) as c FROM activity_logs WHERE is_read = 0').get().c;

    res.write(`data: ${JSON.stringify({ type: 'init', items: recent, unreadCount })}\n\n`);

    const ping = setInterval(() => {
      try { res.write(': ping\n\n'); } catch {}
    }, 20000);

    req.on('close', () => {
      clearInterval(ping);
      notifSubscribers.delete(sub);
    });
  });

  app.get('/api/logs', requireAuth, safe((req, res) => {
    const { category = 'all', severity = 'all', search = '', limit = '150' } = req.query;
    const allowed = allowedCategoriesForRole(req.user.role);
    const where = [];
    const params = [];

    if (allowed) {
      where.push(`category IN (${allowed.map(() => '?').join(',')})`);
      params.push(...allowed);
    }
    if (category && category !== 'all') {
      where.push('category = ?');
      params.push(String(category));
    }
    if (severity && severity !== 'all') {
      where.push('severity = ?');
      params.push(String(severity));
    }
    if (String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      where.push('(title LIKE ? OR message LIKE ? OR actor LIKE ?)');
      params.push(q, q, q);
    }
    const maxRows = Math.min(500, Math.max(10, Number(limit) || 150));
    const rows = db.prepare(`
      SELECT * FROM activity_logs
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY id DESC
      LIMIT ?
    `).all(...params, maxRows);
    const unreadCount = allowed
      ? db.prepare(`SELECT COUNT(*) as c FROM activity_logs WHERE is_read = 0 AND category IN (${allowed.map(() => '?').join(',')})`).get(...allowed).c
      : db.prepare('SELECT COUNT(*) as c FROM activity_logs WHERE is_read = 0').get().c;
    res.json({ logs: rows, unreadCount });
  }));

  app.post('/api/logs/read-all', requireAuth, safe((req, res) => {
    db.prepare('UPDATE activity_logs SET is_read = 1 WHERE is_read = 0').run();
    const payload = `data: ${JSON.stringify({ type: 'read_all', unreadCount: 0 })}\n\n`;
    for (const s of notifSubscribers) {
      try { s.res.write(payload); } catch {}
    }
    res.json({ ok: true, unreadCount: 0 });
  }));

  app.delete('/api/logs/clear', requireAuth, requireRoles('admin'), safe((req, res) => {
    db.prepare('DELETE FROM activity_logs').run();
    logActivity({
      category: 'system',
      severity: 'info',
      title: 'Activity log cleared',
      message: 'Previous log entries were cleared by administrator.',
      actor: req.user.full_name,
    });
    res.json({ ok: true });
  }));
}

import crypto from 'node:crypto';
import { db, getAllSettings, calculateGrade } from './db.js';
import { logActivity } from './logger.js';
import { pushStudentEvent } from './studentEvents.js';
import { rateLimit } from './auth.js';

// In-memory SSE subscribers keyed by testId
const sseSubscribers = new Map();

function broadcast(testId, payload) {
  const set = sseSubscribers.get(Number(testId));
  if (!set || set.size === 0) return;
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(msg);
    } catch {
      set.delete(res);
    }
  }
}

function generateJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(chars.length)];
  }
  return code;
}

function uniqueJoinCode() {
  let code = generateJoinCode();
  const check = db.prepare('SELECT id FROM online_tests WHERE join_code = ?');
  while (check.get(code)) code = generateJoinCode();
  return code;
}

function recalcTotalMarks(testId) {
  const sum = db.prepare('SELECT COALESCE(SUM(marks), 0) as s FROM online_questions WHERE test_id = ?').get(testId).s;
  db.prepare('UPDATE online_tests SET total_marks = ? WHERE id = ?').run(sum, testId);
  return sum;
}

function scoreAttempt(testId, answersObj) {
  const questions = db.prepare('SELECT id, correct_option, marks FROM online_questions WHERE test_id = ?').all(testId);
  let score = 0;
  let maxScore = 0;
  let answered = 0;
  for (const q of questions) {
    maxScore += q.marks;
    const ans = answersObj[String(q.id)];
    if (ans && ['A', 'B', 'C', 'D'].includes(ans)) {
      answered++;
      if (ans === q.correct_option) score += q.marks;
    }
  }
  return { score, maxScore, answered, totalQuestions: questions.length };
}

function buildResultPayload(test, attempt) {
  let ansMap = {};
  try { ansMap = JSON.parse(attempt.answers_json || '{}'); } catch {}
  const stats = scoreAttempt(test.id, ansMap);
  const pct = stats.maxScore > 0 ? Math.round((stats.score / stats.maxScore) * 100) : 0;
  const isPublished = Number(test.results_published) === 1;
  const mode = test.result_visibility === 'score_only' ? 'score_only' : 'full';
  const effectiveVisibility = !isPublished ? 'hidden' : mode;

  const qs = db.prepare('SELECT * FROM online_questions WHERE test_id = ? ORDER BY q_order ASC, id ASC').all(test.id);
  let correctCount = 0;
  let wrongCount = 0;
  for (const q of qs) {
    const pick = ansMap[String(q.id)];
    if (!pick) continue;
    if (pick === q.correct_option) correctCount++;
    else wrongCount++;
  }
  const skippedCount = Math.max(0, qs.length - correctCount - wrongCount);
  const gradeInfo = calculateGrade(pct, 33);

  const startedMs = attempt.started_at ? new Date(String(attempt.started_at).replace(' ', 'T') + 'Z').getTime() : Date.now();
  const submittedMs = attempt.submitted_at ? new Date(String(attempt.submitted_at).replace(' ', 'T') + 'Z').getTime() : Date.now();
  const timeTakenSec = Math.max(1, Math.round((submittedMs - startedMs) / 1000));
  const refId = `${test.join_code}-${String(attempt.id).padStart(4, '0')}`;

  const basePayload = {
    ref_id: refId,
    student_name: attempt.student_name,
    roll_no: attempt.roll_no,
    class_label: attempt.class_label,
    submitted_at: attempt.submitted_at || new Date().toISOString(),
    time_taken_seconds: timeTakenSec,
    answered: stats.answered,
    total_questions: stats.totalQuestions,
    results_published: isPublished,
    result_visibility: effectiveVisibility,
    show_result_immediately: isPublished,
  };

  if (!isPublished) {
    return {
      ...basePayload,
      message: `Thank you, ${attempt.student_name}. Your exam has been securely submitted. Results have not been published yet — you will be notified as soon as your teacher publishes them.`,
    };
  }

  const personalizedMessage =
    pct >= 85 ? `Outstanding work, ${attempt.student_name}! You demonstrated excellent mastery of ${test.subject_name}.` :
    pct >= 65 ? `Well done, ${attempt.student_name}! Strong performance — review the missed concepts to reach the top.` :
    pct >= 40 ? `Good effort, ${attempt.student_name}. A bit more focused practice in ${test.subject_name} will lift your score.` :
    `Thank you for completing the test, ${attempt.student_name}. Don't be discouraged — revisit the chapter with your teacher's guidance and try again.`;

  let review = null;
  if (effectiveVisibility === 'full') {
    review = qs.map((q) => ({
      id: q.id,
      question_text: q.question_text,
      selected: ansMap[String(q.id)] || null,
      correct_option: q.correct_option,
      options: { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d },
      is_correct: ansMap[String(q.id)] === q.correct_option,
      marks: q.marks,
      explanation: q.explanation,
    }));
  }

  return {
    ...basePayload,
    score: stats.score,
    max_score: stats.maxScore,
    percentage: pct,
    grade: gradeInfo.grade,
    grade_label: gradeInfo.label,
    correct_count: correctCount,
    wrong_count: wrongCount,
    skipped_count: skippedCount,
    tab_switches: attempt.tab_switches || 0,
    message: personalizedMessage,
    review,
  };
}

function findExistingSubmittedAttempt(testId, { student_id, student_name, roll_no }) {
  if (student_id) {
    const byId = db.prepare(`
      SELECT * FROM online_attempts
      WHERE test_id = ? AND student_id = ? AND status = 'submitted'
      ORDER BY id DESC LIMIT 1
    `).get(testId, Number(student_id));
    if (byId) return byId;
  }
  const cleanName = String(student_name || '').trim().toLowerCase();
  if (cleanName) {
    const cleanRoll = String(roll_no || '').trim();
    const byName = cleanRoll
      ? db.prepare(`
          SELECT * FROM online_attempts
          WHERE test_id = ? AND LOWER(student_name) = ? AND TRIM(roll_no) = ? AND status = 'submitted'
          ORDER BY id DESC LIMIT 1
        `).get(testId, cleanName, cleanRoll)
      : db.prepare(`
          SELECT * FROM online_attempts
          WHERE test_id = ? AND LOWER(student_name) = ? AND status = 'submitted'
          ORDER BY id DESC LIMIT 1
        `).get(testId, cleanName);
    if (byName) return byName;
  }
  return null;
}

function getTestEvents(testId) {
  const id = Number(testId);
  return db.prepare(`
    SELECT * FROM activity_logs
    WHERE category = 'test' AND (entity_id = ? OR meta_json LIKE ? OR meta_json LIKE ?)
    ORDER BY id DESC LIMIT 40
  `).all(id, `%"testId":${id},%`, `%"testId":${id}}%`);
}

function finalizeInProgressAttempts(testId) {
  const active = db.prepare(`SELECT * FROM online_attempts WHERE test_id = ? AND status = 'in_progress'`).all(testId);
  if (!active.length) return 0;
  const upd = db.prepare(`
    UPDATE online_attempts
    SET status = 'submitted', answered_count = ?, score = ?, max_score = ?, submitted_at = datetime('now'), last_seen_at = datetime('now')
    WHERE id = ?
  `);
  for (const a of active) {
    let ansMap = {};
    try { ansMap = JSON.parse(a.answers_json || '{}'); } catch {}
    const stats = scoreAttempt(testId, ansMap);
    upd.run(stats.answered, stats.score, stats.maxScore, a.id);
  }
  return active.length;
}

function findExistingInProgressAttempt(testId, { student_id, student_name, roll_no }) {
  if (student_id) {
    const byId = db.prepare(`
      SELECT * FROM online_attempts
      WHERE test_id = ? AND student_id = ? AND status = 'in_progress'
      ORDER BY id DESC LIMIT 1
    `).get(testId, Number(student_id));
    if (byId) return byId;
  }
  const cleanName = String(student_name || '').trim().toLowerCase();
  if (cleanName) {
    const cleanRoll = String(roll_no || '').trim();
    return cleanRoll
      ? db.prepare(`
          SELECT * FROM online_attempts
          WHERE test_id = ? AND LOWER(student_name) = ? AND TRIM(roll_no) = ? AND status = 'in_progress'
          ORDER BY id DESC LIMIT 1
        `).get(testId, cleanName, cleanRoll)
      : db.prepare(`
          SELECT * FROM online_attempts
          WHERE test_id = ? AND LOWER(student_name) = ? AND status = 'in_progress'
          ORDER BY id DESC LIMIT 1
        `).get(testId, cleanName);
  }
  return null;
}

function verifyAttemptToken(req, attempt) {
  if (!attempt.attempt_token) return true; // legacy rows without token
  const supplied = req.headers['x-attempt-token'] || req.body?.attempt_token;
  return Boolean(supplied && supplied === attempt.attempt_token);
}

function getTestAnalytics(testId) {
  const questions = db.prepare('SELECT * FROM online_questions WHERE test_id = ? ORDER BY q_order ASC, id ASC').all(testId);
  const attempts = db.prepare('SELECT * FROM online_attempts WHERE test_id = ? ORDER BY score DESC, submitted_at ASC, id DESC').all(testId);

  const qStats = questions.map((q, idx) => {
    let attempted = 0;
    let correct = 0;
    for (const a of attempts) {
      let ansMap = {};
      try { ansMap = JSON.parse(a.answers_json || '{}'); } catch {}
      const pick = ansMap[String(q.id)];
      if (pick) {
        attempted++;
        if (pick === q.correct_option) correct++;
      }
    }
    return {
      question_id: q.id,
      label: `Q${idx + 1}`,
      question_text: q.question_text,
      correct_option: q.correct_option,
      attempted,
      correct,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
    };
  });

  const submitted = attempts.filter((a) => a.status === 'submitted');
  const inProgress = attempts.filter((a) => a.status === 'in_progress');
  const avgScore = submitted.length > 0
    ? Math.round((submitted.reduce((s, a) => s + a.score, 0) / submitted.length) * 10) / 10
    : 0;
  const maxScore = questions.reduce((s, q) => s + q.marks, 0);
  const tabAlerts = attempts.reduce((s, a) => s + (a.tab_switches || 0), 0);

  return {
    summary: {
      totalJoined: attempts.length,
      inProgress: inProgress.length,
      submitted: submitted.length,
      avgScore,
      maxScore,
      avgPercent: maxScore > 0 ? Math.round((avgScore / maxScore) * 100) : 0,
      tabAlerts,
    },
    attempts: attempts.map((a) => ({
      ...a,
      percentage: a.max_score > 0 ? Math.round((a.score / a.max_score) * 100) : 0,
      total_questions: questions.length,
    })),
    questionStats: qStats,
    events: getTestEvents(testId),
  };
}

export function seedSampleLiveTests() {
  const existing = db.prepare('SELECT COUNT(*) as c FROM online_tests').get().c;
  if (existing > 0) return;

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Live demo Maths quiz for Class 10 (Join Code: MATH10)
    const t1 = Number(
      db.prepare(`
        INSERT INTO online_tests (title, subject_name, class_num, section, join_code, duration_minutes, total_marks, show_result_immediately, status, started_at, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live', datetime('now'), 'Mr. Deepak Pandey')
      `).run('Class X Quick Maths Quiz', 'Mathematics', 10, 'A', 'MATH10', 15, 5, 1).lastInsertRowid
    );

    const insQ = db.prepare(`
      INSERT INTO online_questions (test_id, q_order, question_text, option_a, option_b, option_c, option_d, correct_option, marks, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const q1 = Number(insQ.run(t1, 1, 'What is the value of sin² 30° + cos² 30°?', '0', '1/2', '1', '√3/2', 'C', 1, 'For any angle θ, sin²θ + cos²θ = 1.').lastInsertRowid);
    const q2 = Number(insQ.run(t1, 2, 'The quadratic equation x² − 5x + 6 = 0 has roots:', '1 and 6', '2 and 3', '−2 and −3', '−2 and 3', 'B', 1, 'Factoring gives (x − 2)(x − 3) = 0, so x = 2, 3.').lastInsertRowid);
    const q3 = Number(insQ.run(t1, 3, 'What is the HCF of 24 and 36?', '6', '8', '12', '18', 'C', 1, 'The greatest common factor of 24 and 36 is 12.').lastInsertRowid);
    const q4 = Number(insQ.run(t1, 4, 'If the radius of a circle is 7 cm, its circumference (π = 22/7) is:', '22 cm', '44 cm', '88 cm', '154 cm', 'B', 1, 'Circumference = 2πr = 2 × (22/7) × 7 = 44 cm.').lastInsertRowid);
    const q5 = Number(insQ.run(t1, 5, 'The 10th term of the AP 3, 7, 11, 15, ... is:', '35', '39', '41', '43', 'B', 1, 'a₁₀ = a + 9d = 3 + 9(4) = 39.').lastInsertRowid);

    // Seed 3 sample attempts so Live Monitor looks rich out of the box
    const class10 = db.prepare(`SELECT id, full_name, roll_no FROM students WHERE class_num = 10 AND section = 'A' LIMIT 3`).all();
    const insA = db.prepare(`
      INSERT INTO online_attempts (test_id, student_id, student_name, roll_no, class_label, status, answers_json, answered_count, score, max_score, tab_switches, started_at, submitted_at)
      VALUES (?, ?, ?, ?, '10-A', ?, ?, ?, ?, 5, ?, datetime('now', '-8 minutes'), ?)
    `);
    if (class10[0]) {
      const ans = { [q1]: 'C', [q2]: 'B', [q3]: 'C', [q4]: 'B', [q5]: 'B' };
      insA.run(t1, class10[0].id, class10[0].full_name, String(class10[0].roll_no), 'submitted', JSON.stringify(ans), 5, 5, 0, new Date().toISOString());
    }
    if (class10[1]) {
      const ans = { [q1]: 'C', [q2]: 'B', [q3]: 'A', [q4]: 'B', [q5]: 'B' };
      insA.run(t1, class10[1].id, class10[1].full_name, String(class10[1].roll_no), 'submitted', JSON.stringify(ans), 5, 4, 1, new Date().toISOString());
    }
    if (class10[2]) {
      const ans = { [q1]: 'C', [q2]: 'B', [q3]: 'C' };
      insA.run(t1, class10[2].id, class10[2].full_name, String(class10[2].roll_no), 'in_progress', JSON.stringify(ans), 3, 3, 0, null);
    }

    // 2. Draft Science quiz
    const t2 = Number(
      db.prepare(`
        INSERT INTO online_tests (title, subject_name, class_num, section, join_code, duration_minutes, total_marks, show_result_immediately, status, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'Dr. Kavita Tiwari')
      `).run('Electricity & Circuits Check', 'Science', 10, 'all', 'SCI10A', 20, 3, 1).lastInsertRowid
    );
    insQ.run(t2, 1, 'The SI unit of electric current is:', 'Volt', 'Ohm', 'Ampere', 'Watt', 'C', 1, 'Ampere (A) is the SI unit of electric current.');
    insQ.run(t2, 2, 'Ohm’s law states the relation:', 'V = IR', 'P = VI', 'V = I/R', 'R = VI', 'A', 1, 'Voltage V equals current I multiplied by resistance R.');
    insQ.run(t2, 3, 'Which metal is most commonly used as a filament in electric bulbs?', 'Copper', 'Aluminium', 'Tungsten', 'Iron', 'C', 1, 'Tungsten has a very high melting point.');

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function registerLiveTestRoutes(app, { requireAuth, requireRoles, safe }) {
  seedSampleLiveTests();

  // Automatic background scheduler: starts & ends scheduled tests on time!
  const runSchedulerTick = () => {
    try {
      const nowMs = Date.now();
      const drafts = db.prepare(`
        SELECT t.*, (SELECT COUNT(*) FROM online_questions q WHERE q.test_id = t.id) as q_count
        FROM online_tests t
        WHERE t.status = 'draft' AND t.scheduled_start IS NOT NULL AND TRIM(t.scheduled_start) != ''
      `).all();
      for (const t of drafts) {
        const startMs = new Date(t.scheduled_start).getTime();
        if (!Number.isNaN(startMs) && startMs <= nowMs && t.q_count > 0) {
          db.prepare(`UPDATE online_tests SET status = 'live', started_at = datetime('now'), ended_at = NULL WHERE id = ?`).run(t.id);
          const updated = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(t.id);
          logActivity({
            category: 'test',
            severity: 'success',
            title: `Scheduled test auto-started: ${updated.title}`,
            message: `Join code ${updated.join_code} • Class ${updated.class_num}`,
            actor: 'Scheduler',
            meta: { testId: updated.id, joinCode: updated.join_code },
          });
          pushStudentEvent({
            classNum: updated.class_num,
            section: updated.section,
            category: 'test',
            title: `Live test started: ${updated.title}`,
            message: `Code: ${updated.join_code} • ${updated.duration_minutes} mins`,
            refreshTopic: 'tests',
          });
          broadcast(updated.id, { type: 'status', status: 'live', test: updated, ...getTestAnalytics(updated.id) });
        }
      }

      const lives = db.prepare(`
        SELECT * FROM online_tests
        WHERE status = 'live' AND scheduled_end IS NOT NULL AND TRIM(scheduled_end) != ''
      `).all();
      for (const t of lives) {
        const endMs = new Date(t.scheduled_end).getTime();
        if (!Number.isNaN(endMs) && endMs <= nowMs) {
          // NOTE: Ending a scheduled test keeps results_published = 0 until teacher publishes!
          const autoClosed = finalizeInProgressAttempts(t.id);
          db.prepare(`UPDATE online_tests SET status = 'ended', ended_at = datetime('now') WHERE id = ?`).run(t.id);
          const updated = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(t.id);
          logActivity({
            category: 'test',
            severity: 'warning',
            title: `Scheduled test auto-ended: ${updated.title}`,
            message: `Submissions closed${autoClosed ? ` (${autoClosed} active attempt(s) auto-submitted)` : ''}. Results remain held until published.`,
            actor: 'Scheduler',
            meta: { testId: updated.id },
          });
          pushStudentEvent({
            classNum: updated.class_num,
            section: updated.section,
            category: 'test',
            title: `Test ended: ${updated.title}`,
            message: 'Submissions closed. Results will be shared once published.',
            refreshTopic: 'tests',
          });
          broadcast(updated.id, { type: 'status', status: 'ended', test: updated, ...getTestAnalytics(updated.id) });
        }
      }
    } catch {}
  };
  setInterval(runSchedulerTick, 15000);

  // ---------------- TEACHER / ADMIN ROUTES ----------------

  app.get('/api/live-tests', requireAuth, safe((req, res) => {
    const rows = db.prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM online_questions q WHERE q.test_id = t.id) as question_count,
        (SELECT COUNT(*) FROM online_attempts a WHERE a.test_id = t.id) as attempt_count,
        (SELECT COUNT(*) FROM online_attempts a WHERE a.test_id = t.id AND a.status = 'in_progress') as active_count,
        (SELECT COUNT(*) FROM online_attempts a WHERE a.test_id = t.id AND a.status = 'submitted') as submitted_count
      FROM online_tests t
      ORDER BY CASE t.status WHEN 'live' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, t.id DESC
    `).all();
    res.json(rows);
  }));

  app.post('/api/live-tests', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const b = req.body || {};
    if (!b.title || !b.subject_name) {
      return res.status(400).json({ error: 'Test title and subject are required.' });
    }
    const joinCode = uniqueJoinCode();
    const visibility = b.result_visibility === 'score_only' ? 'score_only' : 'full';
    const publishNow = b.results_published === true ? 1 : 0;
    const info = db.prepare(`
      INSERT INTO online_tests (title, subject_name, class_num, section, join_code, duration_minutes, show_result_immediately, result_visibility, results_published, scheduled_start, scheduled_end, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
    `).run(
      String(b.title).trim(),
      String(b.subject_name).trim(),
      Number(b.class_num || 10),
      String(b.section || 'all'),
      joinCode,
      Math.max(1, Number(b.duration_minutes || 15)),
      publishNow,
      visibility,
      publishNow,
      b.scheduled_start ? String(b.scheduled_start).trim() : null,
      b.scheduled_end ? String(b.scheduled_end).trim() : null,
      req.user.full_name
    );
    const created = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(Number(info.lastInsertRowid));
    logActivity({
      category: 'test',
      severity: 'info',
      title: `Test created: ${created.title}`,
      message: `Join code ${created.join_code} • Class ${created.class_num} • ${created.subject_name}`,
      actor: req.user.full_name,
      meta: { testId: created.id, joinCode: created.join_code },
    });
    res.status(201).json(created);
  }));

  app.get('/api/live-tests/:id', requireAuth, safe((req, res) => {
    const id = Number(req.params.id);
    const test = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    if (!test) return res.status(404).json({ error: 'Test not found.' });
    const questions = db.prepare('SELECT * FROM online_questions WHERE test_id = ? ORDER BY q_order ASC, id ASC').all(id);
    const analytics = getTestAnalytics(id);
    res.json({ test, questions, ...analytics });
  }));

  app.delete('/api/live-tests/:id', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    db.prepare('DELETE FROM online_tests WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  }));

  app.post('/api/live-tests/:id/status', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};
    if (!['draft', 'live', 'ended'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    const test = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    if (!test) return res.status(404).json({ error: 'Test not found.' });

    let autoClosed = 0;
    if (status === 'live') {
      const qCount = db.prepare('SELECT COUNT(*) as c FROM online_questions WHERE test_id = ?').get(id).c;
      if (qCount === 0) {
        return res.status(400).json({ error: 'Add at least 1 question before starting this live test.' });
      }
      db.prepare(`UPDATE online_tests SET status = 'live', started_at = datetime('now'), ended_at = NULL WHERE id = ?`).run(id);
    } else if (status === 'ended') {
      autoClosed = finalizeInProgressAttempts(id);
      db.prepare(`UPDATE online_tests SET status = 'ended', ended_at = datetime('now') WHERE id = ?`).run(id);
    } else {
      db.prepare(`UPDATE online_tests SET status = 'draft' WHERE id = ?`).run(id);
    }
    const updated = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    logActivity({
      category: 'test',
      severity: status === 'live' ? 'success' : status === 'ended' ? 'warning' : 'info',
      title: status === 'live' ? `Live test started: ${updated.title}` : status === 'ended' ? `Test ended: ${updated.title}` : `Test moved to draft: ${updated.title}`,
      message: status === 'ended' && autoClosed
        ? `Code ${updated.join_code} • ${autoClosed} in-progress attempt(s) auto-submitted`
        : `Code ${updated.join_code} • Class ${updated.class_num}`,
      actor: req.user.full_name,
      meta: { testId: id, joinCode: updated.join_code },
    });
    if (status === 'live' || status === 'ended') {
      pushStudentEvent({
        classNum: updated.class_num,
        section: updated.section,
        category: 'test',
        title: status === 'live' ? `Live test started: ${updated.title}` : `Test ended: ${updated.title}`,
        message: status === 'live'
          ? `Subject: ${updated.subject_name} • Code: ${updated.join_code} • ${updated.duration_minutes} mins`
          : `Submission closed for ${updated.title}`,
        refreshTopic: 'tests',
      });
    }
    broadcast(id, { type: 'status', status, test: updated, ...getTestAnalytics(id) });
    res.json(updated);
  }));

  app.post('/api/live-tests/:id/schedule', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const id = Number(req.params.id);
    const { scheduled_start, scheduled_end } = req.body || {};
    const test = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    if (!test) return res.status(404).json({ error: 'Test not found.' });

    const startVal = scheduled_start ? String(scheduled_start).trim() : null;
    const endVal = scheduled_end ? String(scheduled_end).trim() : null;
    if (startVal && endVal && new Date(endVal).getTime() <= new Date(startVal).getTime()) {
      return res.status(400).json({ error: 'End time must be after start time.' });
    }
    db.prepare(`UPDATE online_tests SET scheduled_start = ?, scheduled_end = ? WHERE id = ?`).run(startVal, endVal, id);
    const updated = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);

    logActivity({
      category: 'test',
      severity: 'info',
      title: startVal ? `Test scheduled: ${updated.title}` : `Schedule cleared: ${updated.title}`,
      message: startVal
        ? `Starts ${startVal.replace('T', ' ')}${endVal ? ` • Ends ${endVal.replace('T', ' ')}` : ''}`
        : 'Manual start/stop mode enabled',
      actor: req.user.full_name,
      meta: { testId: id },
    });
    if (startVal) {
      pushStudentEvent({
        classNum: updated.class_num,
        section: updated.section,
        category: 'test',
        title: `Upcoming test scheduled: ${updated.title}`,
        message: `${updated.subject_name} • Starts ${startVal.replace('T', ' ')}`,
        refreshTopic: 'tests',
      });
    }
    broadcast(id, { type: 'status', status: updated.status, test: updated, ...getTestAnalytics(id) });
    res.json(updated);
  }));

  app.post('/api/live-tests/:id/publish-results', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const id = Number(req.params.id);
    const { published, result_visibility } = req.body || {};
    const test = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    if (!test) return res.status(404).json({ error: 'Test not found.' });

    const nextPub = published ? 1 : 0;
    const nextVis = result_visibility === 'score_only' || result_visibility === 'full'
      ? result_visibility
      : (test.result_visibility === 'score_only' ? 'score_only' : 'full');

    db.prepare(`
      UPDATE online_tests
      SET results_published = ?, show_result_immediately = ?, result_visibility = ?
      WHERE id = ?
    `).run(nextPub, nextPub, nextVis, id);

    const updated = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    logActivity({
      category: 'test',
      severity: nextPub ? 'success' : 'warning',
      title: nextPub ? `Results published: ${updated.title}` : `Results held back: ${updated.title}`,
      message: nextPub
        ? `Students can now view ${nextVis === 'full' ? 'Score + Answer Review' : 'Score Only'}`
        : 'Scores are hidden until published again.',
      actor: req.user.full_name,
      meta: { testId: id, results_published: nextPub, result_visibility: nextVis },
    });
    pushStudentEvent({
      classNum: updated.class_num,
      section: updated.section,
      category: 'result',
      title: nextPub ? `Results published: ${updated.title}` : `Results temporarily held: ${updated.title}`,
      message: nextPub
        ? `Open Online Tests to view your ${nextVis === 'full' ? 'scorecard & answer review' : 'score & grade'}.`
        : 'Your teacher has unpublished results for review.',
      refreshTopic: 'tests',
    });
    broadcast(id, { type: 'status', status: updated.status, test: updated, ...getTestAnalytics(id) });
    res.json(updated);
  }));

  app.delete('/api/live-tests/:id/attempts/:attemptId', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const testId = Number(req.params.id);
    const attemptId = Number(req.params.attemptId);
    const att = db.prepare('SELECT * FROM online_attempts WHERE id = ? AND test_id = ?').get(attemptId, testId);
    if (!att) return res.status(404).json({ error: 'Attempt not found.' });
    db.prepare('DELETE FROM online_attempts WHERE id = ?').run(attemptId);
    logActivity({
      category: 'test',
      severity: 'warning',
      title: `Retake allowed for ${att.student_name}`,
      message: 'Previous attempt was reset by teacher.',
      actor: req.user.full_name,
      meta: { testId },
    });
    broadcast(testId, { type: 'update', event: 'reset', student_name: att.student_name, ...getTestAnalytics(testId) });
    res.json({ ok: true });
  }));

  app.post('/api/live-tests/:id/result-sharing', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const id = Number(req.params.id);
    const { result_visibility } = req.body || {};
    if (!['full', 'score_only', 'hidden'].includes(result_visibility)) {
      return res.status(400).json({ error: 'result_visibility must be full, score_only, or hidden.' });
    }
    const test = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    if (!test) return res.status(404).json({ error: 'Test not found.' });
    const nextPub = result_visibility === 'hidden' ? 0 : 1;
    const storedVis = result_visibility === 'hidden' ? (test.result_visibility === 'score_only' ? 'score_only' : 'full') : result_visibility;
    db.prepare(`UPDATE online_tests SET results_published = ?, show_result_immediately = ?, result_visibility = ? WHERE id = ?`).run(
      nextPub,
      nextPub,
      storedVis,
      id
    );
    const updated = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(id);
    const labelMap = { full: 'Published: Score + Answer Review', score_only: 'Published: Score Only', hidden: 'Unpublished / Held' };
    logActivity({
      category: 'test',
      severity: nextPub ? 'success' : 'info',
      title: `Result sharing updated: ${updated.title}`,
      message: labelMap[result_visibility],
      actor: req.user.full_name,
      meta: { testId: id, result_visibility, results_published: nextPub },
    });
    pushStudentEvent({
      classNum: updated.class_num,
      section: updated.section,
      category: 'test',
      title: nextPub ? `Results published: ${updated.title}` : `Results held: ${updated.title}`,
      message: labelMap[result_visibility],
      refreshTopic: 'tests',
    });
    broadcast(id, { type: 'status', status: updated.status, test: updated, ...getTestAnalytics(id) });
    res.json(updated);
  }));

  app.post('/api/live-tests/:id/questions', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const testId = Number(req.params.id);
    const b = req.body || {};
    if (!b.question_text || !b.option_a || !b.option_b || !b.option_c || !b.option_d) {
      return res.status(400).json({ error: 'Question text and all 4 options (A–D) are required.' });
    }
    const correct = String(b.correct_option || 'A').toUpperCase();
    if (!['A', 'B', 'C', 'D'].includes(correct)) {
      return res.status(400).json({ error: 'Correct option must be A, B, C, or D.' });
    }
    const order = db.prepare('SELECT COALESCE(MAX(q_order), 0) as m FROM online_questions WHERE test_id = ?').get(testId).m + 1;
    const info = db.prepare(`
      INSERT INTO online_questions (test_id, q_order, question_text, option_a, option_b, option_c, option_d, correct_option, marks, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      testId, order,
      String(b.question_text).trim(),
      String(b.option_a).trim(), String(b.option_b).trim(),
      String(b.option_c).trim(), String(b.option_d).trim(),
      correct, Number(b.marks || 1), String(b.explanation || '').trim()
    );
    const total = recalcTotalMarks(testId);
    res.status(201).json({
      question: db.prepare('SELECT * FROM online_questions WHERE id = ?').get(Number(info.lastInsertRowid)),
      total_marks: total,
    });
  }));

  app.post('/api/live-tests/:id/questions/bulk', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const testId = Number(req.params.id);
    const { questions } = req.body || {};
    if (!Array.isArray(questions) || !questions.length) {
      return res.status(400).json({ error: 'No questions provided.' });
    }
    let order = db.prepare('SELECT COALESCE(MAX(q_order), 0) as m FROM online_questions WHERE test_id = ?').get(testId).m;
    const ins = db.prepare(`
      INSERT INTO online_questions (test_id, q_order, question_text, option_a, option_b, option_c, option_d, correct_option, marks, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let added = 0;
    db.exec('BEGIN TRANSACTION;');
    try {
      for (const q of questions) {
        if (!q.question_text || !q.option_a || !q.option_b) continue;
        order++;
        const ans = ['A', 'B', 'C', 'D'].includes(String(q.correct_option || 'A').toUpperCase())
          ? String(q.correct_option).toUpperCase() : 'A';
        ins.run(
          testId, order,
          String(q.question_text).trim(),
          String(q.option_a).trim(), String(q.option_b).trim(),
          String(q.option_c || '—').trim(), String(q.option_d || '—').trim(),
          ans, Number(q.marks || 1), String(q.explanation || '').trim()
        );
        added++;
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
    const total = recalcTotalMarks(testId);
    res.status(201).json({ ok: true, added, total_marks: total });
  }));

  app.delete('/api/live-tests/questions/:qId', requireAuth, requireRoles('admin', 'teacher'), safe((req, res) => {
    const q = db.prepare('SELECT id, test_id FROM online_questions WHERE id = ?').get(Number(req.params.qId));
    if (!q) return res.status(404).json({ error: 'Question not found.' });
    db.prepare('DELETE FROM online_questions WHERE id = ?').run(q.id);
    const total = recalcTotalMarks(q.test_id);
    res.json({ ok: true, total_marks: total });
  }));

  // Real-time Server-Sent Events (SSE) stream for live teacher monitoring
  app.get('/api/live-tests/:id/stream', requireAuth, (req, res) => {
    const testId = Number(req.params.id);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (!sseSubscribers.has(testId)) sseSubscribers.set(testId, new Set());
    sseSubscribers.get(testId).add(res);

    // Send initial snapshot immediately
    const initial = getTestAnalytics(testId);
    res.write(`data: ${JSON.stringify({ type: 'snapshot', ...initial })}\n\n`);

    const keepAlive = setInterval(() => {
      try { res.write(': ping\n\n'); } catch {}
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseSubscribers.get(testId)?.delete(res);
    });
  });

  // ---------------- PUBLIC STUDENT EXAM ROUTES ----------------

  app.get('/api/public/test/:code', safe((req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const test = db.prepare('SELECT * FROM online_tests WHERE UPPER(join_code) = ?').get(code);
    if (!test) return res.status(404).json({ error: `No test found with join code "${code}".` });

    const questions = db.prepare(`
      SELECT id, q_order, question_text, option_a, option_b, option_c, option_d, marks
      FROM online_questions WHERE test_id = ? ORDER BY q_order ASC, id ASC
    `).all(test.id);

    const students = test.section === 'all'
      ? db.prepare(`SELECT id, full_name, roll_no, class_num, section FROM students WHERE status = 'active' AND class_num = ? ORDER BY section, roll_no`).all(test.class_num)
      : db.prepare(`SELECT id, full_name, roll_no, class_num, section FROM students WHERE status = 'active' AND class_num = ? AND section = ? ORDER BY roll_no`).all(test.class_num, test.section);

    const { studentId, studentName, rollNo } = req.query;
    const existingSub = findExistingSubmittedAttempt(test.id, {
      student_id: studentId,
      student_name: studentName,
      roll_no: rollNo,
    });
    const isPub = Number(test.results_published) === 1;
    const s = getAllSettings();
    res.json({
      school: {
        school_name: s.school_name || 'SRM Public School',
        tagline: s.tagline || '',
        principal_name: s.principal_name || 'Principal',
        address: s.address || '',
        phone: s.phone || '',
        academic_year: s.academic_year || '2026-27',
      },
      test: {
        id: test.id,
        title: test.title,
        subject_name: test.subject_name,
        class_num: test.class_num,
        section: test.section,
        join_code: test.join_code,
        duration_minutes: test.duration_minutes,
        total_marks: test.total_marks,
        results_published: isPub,
        show_result_immediately: isPub,
        result_visibility: isPub ? (test.result_visibility === 'score_only' ? 'score_only' : 'full') : 'hidden',
        status: test.status,
      },
      questions,
      classStudents: students,
      existingResult: existingSub ? buildResultPayload(test, existingSub) : null,
    });
  }));

  app.post('/api/public/test/:code/join', rateLimit({ windowMs: 60_000, max: 30, message: 'Too many join attempts. Please wait a minute.' }), safe((req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const test = db.prepare('SELECT * FROM online_tests WHERE UPPER(join_code) = ?').get(code);
    if (!test) return res.status(404).json({ error: 'Invalid join code.' });
    if (test.status !== 'live') {
      return res.status(400).json({ error: test.status === 'draft' ? 'This test has not started yet. Please wait for your teacher.' : 'This test has already ended.' });
    }
    const { student_id, student_name, roll_no = '' } = req.body || {};
    const name = String(student_name || '').trim();
    if (!name) return res.status(400).json({ error: 'Please enter or select your name.' });

    // 1. Strict ONE-ATTEMPT rule: block re-attempting once submitted!
    const already = findExistingSubmittedAttempt(test.id, { student_id, student_name: name, roll_no });
    if (already) {
      return res.status(409).json({
        error: 'You have already submitted this test. Re-attempting is not allowed.',
        alreadySubmitted: true,
        result: buildResultPayload(test, already),
      });
    }

    // 2. Resume an existing in_progress attempt cleanly (survives page refresh / Wi-Fi blip!)
    const existingActive = findExistingInProgressAttempt(test.id, { student_id, student_name: name, roll_no });
    if (existingActive) {
      let savedAnswers = {};
      try { savedAnswers = JSON.parse(existingActive.answers_json || '{}'); } catch {}
      const startedMs = existingActive.started_at ? new Date(String(existingActive.started_at).replace(' ', 'T') + 'Z').getTime() : Date.now();
      const elapsedSec = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      const remainingSeconds = Math.max(10, (test.duration_minutes || 15) * 60 - elapsedSec);
      const token = existingActive.attempt_token || crypto.randomBytes(24).toString('hex');
      if (!existingActive.attempt_token) {
        db.prepare('UPDATE online_attempts SET attempt_token = ? WHERE id = ?').run(token, existingActive.id);
      }
      return res.json({
        resumed: true,
        attempt: { ...existingActive, attempt_token: token },
        answers: savedAnswers,
        remainingSeconds,
      });
    }

    const maxScore = db.prepare('SELECT COALESCE(SUM(marks), 0) as s FROM online_questions WHERE test_id = ?').get(test.id).s;
    const classLabel = test.section === 'all' ? `Class ${test.class_num}` : `${test.class_num}-${test.section}`;
    const attemptToken = crypto.randomBytes(24).toString('hex');
    const info = db.prepare(`
      INSERT INTO online_attempts (test_id, student_id, student_name, roll_no, class_label, status, answers_json, answered_count, score, max_score, attempt_token)
      VALUES (?, ?, ?, ?, ?, 'in_progress', '{}', 0, 0, ?, ?)
    `).run(test.id, student_id ? Number(student_id) : null, name, String(roll_no), classLabel, maxScore, attemptToken);

    const attempt = db.prepare('SELECT * FROM online_attempts WHERE id = ?').get(Number(info.lastInsertRowid));
    logActivity({
      category: 'test',
      severity: 'info',
      title: `${name} joined "${test.title}"`,
      message: `${classLabel}${roll_no ? ` • Roll #${roll_no}` : ''} • Code ${test.join_code}`,
      actor: name,
      meta: { testId: test.id, attemptId: attempt.id },
    });
    broadcast(test.id, { type: 'update', event: 'joined', student_name: name, ...getTestAnalytics(test.id) });
    res.status(201).json({
      attempt,
      answers: {},
      remainingSeconds: (test.duration_minutes || 15) * 60,
    });
  }));

  app.post('/api/public/test/attempt/:attemptId/answer', safe((req, res) => {
    const id = Number(req.params.attemptId);
    const { question_id, option } = req.body || {};
    const attempt = db.prepare('SELECT * FROM online_attempts WHERE id = ?').get(id);
    if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });
    if (!verifyAttemptToken(req, attempt)) return res.status(403).json({ error: 'Invalid attempt session token.' });
    if (attempt.status === 'submitted') return res.status(400).json({ error: 'Test already submitted.' });

    const test = db.prepare('SELECT status FROM online_tests WHERE id = ?').get(attempt.test_id);
    if (test?.status === 'ended') return res.status(400).json({ error: 'Your teacher has ended this test.' });

    let ansMap = {};
    try { ansMap = JSON.parse(attempt.answers_json || '{}'); } catch {}
    if (option && ['A', 'B', 'C', 'D'].includes(option)) {
      ansMap[String(question_id)] = option;
    } else {
      delete ansMap[String(question_id)];
    }

    const stats = scoreAttempt(attempt.test_id, ansMap);
    db.prepare(`
      UPDATE online_attempts
      SET answers_json = ?, answered_count = ?, score = ?, max_score = ?, last_seen_at = datetime('now')
      WHERE id = ?
    `).run(JSON.stringify(ansMap), stats.answered, stats.score, stats.maxScore, id);

    broadcast(attempt.test_id, { type: 'update', event: 'answer', student_name: attempt.student_name, ...getTestAnalytics(attempt.test_id) });
    res.json({ ok: true, answered_count: stats.answered });
  }));

  app.post('/api/public/test/attempt/:attemptId/tab-switch', safe((req, res) => {
    const id = Number(req.params.attemptId);
    const attempt = db.prepare('SELECT * FROM online_attempts WHERE id = ?').get(id);
    if (!attempt || attempt.status === 'submitted') return res.json({ ok: true });
    if (!verifyAttemptToken(req, attempt)) return res.status(403).json({ error: 'Invalid attempt session token.' });
    db.prepare(`UPDATE online_attempts SET tab_switches = tab_switches + 1, last_seen_at = datetime('now') WHERE id = ?`).run(id);
    const updatedAttempt = db.prepare('SELECT tab_switches FROM online_attempts WHERE id = ?').get(id);
    const testMeta = db.prepare('SELECT title FROM online_tests WHERE id = ?').get(attempt.test_id);
    logActivity({
      category: 'test',
      severity: 'warning',
      title: `Tab switch alert: ${attempt.student_name}`,
      message: `Switched away (${updatedAttempt.tab_switches}×) during "${testMeta?.title || 'Online Test'}"`,
      actor: attempt.student_name,
      meta: { testId: attempt.test_id, attemptId: id, tabSwitches: updatedAttempt.tab_switches },
    });
    broadcast(attempt.test_id, { type: 'update', event: 'tab_switch', student_name: attempt.student_name, ...getTestAnalytics(attempt.test_id) });
    res.json({ ok: true });
  }));

  app.post('/api/public/test/attempt/:attemptId/submit', safe((req, res) => {
    const id = Number(req.params.attemptId);
    const attempt = db.prepare('SELECT * FROM online_attempts WHERE id = ?').get(id);
    if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });
    if (!verifyAttemptToken(req, attempt)) return res.status(403).json({ error: 'Invalid attempt session token.' });

    const test = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(attempt.test_id);
    let ansMap = {};
    try { ansMap = JSON.parse(attempt.answers_json || '{}'); } catch {}
    const stats = scoreAttempt(attempt.test_id, ansMap);

    db.prepare(`
      UPDATE online_attempts
      SET status = 'submitted', answered_count = ?, score = ?, max_score = ?, submitted_at = datetime('now'), last_seen_at = datetime('now')
      WHERE id = ?
    `).run(stats.answered, stats.score, stats.maxScore, id);

    const updatedAttempt = db.prepare('SELECT * FROM online_attempts WHERE id = ?').get(id);
    const pct = stats.maxScore > 0 ? Math.round((stats.score / stats.maxScore) * 100) : 0;

    logActivity({
      category: 'test',
      severity: 'success',
      title: `${attempt.student_name} submitted "${test.title}"`,
      message: `Scored ${stats.score}/${stats.maxScore} (${pct}%) • ${stats.answered}/${stats.totalQuestions} answered`,
      actor: attempt.student_name,
      meta: { testId: test.id, attemptId: id, score: stats.score, maxScore: stats.maxScore },
    });

    broadcast(attempt.test_id, { type: 'update', event: 'submitted', student_name: attempt.student_name, ...getTestAnalytics(attempt.test_id) });

    res.json({
      ok: true,
      result: buildResultPayload(test, updatedAttempt),
    });
  }));
}

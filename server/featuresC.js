import { db, getAllSettings, getClassGroup, calculateGrade } from './db.js';
import { logActivity } from './logger.js';
import { pushStudentEvent } from './studentEvents.js';

export function getStudentFeeBalance(studentId) {
  const id = Number(studentId);
  const billed = db.prepare('SELECT COALESCE(SUM(amount), 0) as s FROM fee_invoices WHERE student_id = ?').get(id).s;
  const paid = db.prepare('SELECT COALESCE(SUM(amount_paid), 0) as s FROM fee_payments WHERE student_id = ?').get(id).s;
  const discounts = db.prepare(`SELECT COALESCE(SUM(amount), 0) as s FROM fee_adjustments WHERE student_id = ? AND adj_type = 'discount'`).get(id).s;
  const fines = db.prepare(`SELECT COALESCE(SUM(amount), 0) as s FROM fee_adjustments WHERE student_id = ? AND adj_type = 'fine'`).get(id).s;
  return {
    billed,
    paid,
    discounts,
    fines,
    netBilled: Math.max(0, billed + fines - discounts),
    due: Math.max(0, billed + fines - discounts - paid),
  };
}

export function buildSingleReportCard(examId, student, settings, peerRankMap, classSize) {
  const passingPct = Number(settings.passing_percent || 33);
  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId);
  const group = getClassGroup(student.class_num, student.stream);
  const subjects = db.prepare('SELECT * FROM subjects WHERE class_group = ? ORDER BY is_optional ASC, id ASC').all(group);
  const savedMarks = db.prepare('SELECT * FROM marks WHERE exam_id = ? AND student_id = ?').all(examId, student.id);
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
    const gradeInfo = obtained !== null
      ? calculateGrade(pct, passingPct)
      : { grade: isAbsent ? 'AB' : '—', label: isAbsent ? 'Absent' : 'Pending' };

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

  const gradedCount = rows.filter((r) => r.marks_obtained !== null || r.is_absent).length;
  const isPending = gradedCount === 0;
  const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  const overallGrade = calculateGrade(overallPct, passingPct);

  const att = db.prepare(`
    SELECT COUNT(*) as total_days,
           SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) as present_days
    FROM attendance WHERE student_id = ?
  `).get(student.id);
  const attPct = att.total_days > 0 ? Math.round((att.present_days / att.total_days) * 1000) / 10 : 0;

  const classTeacher = db.prepare(`SELECT full_name FROM staff WHERE class_teacher_of = ? AND status = 'active'`).get(`${student.class_num}-${student.section}`)?.full_name || 'Class Teacher';
  const remarkRow = db.prepare('SELECT * FROM exam_remarks WHERE exam_id = ? AND student_id = ?').get(examId, student.id);

  return {
    school: settings,
    exam,
    student,
    classTeacher,
    subjects: rows,
    summary: {
      totalObtained,
      totalMax,
      percentage: overallPct,
      grade: isPending ? '—' : overallGrade.grade,
      gradeLabel: isPending ? 'Pending' : overallGrade.label,
      result: isPending ? 'PENDING' : (passedAll && overallPct >= passingPct ? 'PASS' : 'NEEDS IMPROVEMENT'),
      rank: isPending ? null : (peerRankMap.get(student.id) ?? null),
      classSize,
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
  };
}

export function registerBatchCRoutes(app, { requireAuth, requireRoles, safe }) {
  // ---------------- FEE CONCESSIONS, DISCOUNTS & LATE FINES ----------------

  app.get('/api/fees/adjustments', requireAuth, safe((req, res) => {
    const { studentId } = req.query;
    const rows = studentId
      ? db.prepare(`
          SELECT fa.*, s.full_name as student_name, s.class_num, s.section, s.admission_no
          FROM fee_adjustments fa
          JOIN students s ON s.id = fa.student_id
          WHERE fa.student_id = ?
          ORDER BY fa.adj_date DESC, fa.id DESC
        `).all(Number(studentId))
      : db.prepare(`
          SELECT fa.*, s.full_name as student_name, s.class_num, s.section, s.admission_no
          FROM fee_adjustments fa
          JOIN students s ON s.id = fa.student_id
          ORDER BY fa.adj_date DESC, fa.id DESC
          LIMIT 200
        `).all();
    res.json(rows);
  }));

  app.post('/api/fees/adjustments', requireAuth, requireRoles('admin', 'accountant'), safe((req, res) => {
    const { student_id, adj_type, label, amount, adj_date, notes = '' } = req.body || {};
    if (!student_id || !['discount', 'fine'].includes(adj_type) || !label || !Number(amount) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Student, type (discount/fine), label, and positive amount are required.' });
    }
    const stu = db.prepare('SELECT id, full_name, class_num, section FROM students WHERE id = ?').get(Number(student_id));
    if (!stu) return res.status(404).json({ error: 'Student not found.' });

    const info = db.prepare(`
      INSERT INTO fee_adjustments (student_id, adj_type, label, amount, adj_date, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      Number(student_id),
      adj_type,
      String(label).trim(),
      Number(amount),
      adj_date || new Date().toISOString().slice(0, 10),
      String(notes || '').trim(),
      req.user.full_name
    );

    const created = db.prepare('SELECT * FROM fee_adjustments WHERE id = ?').get(Number(info.lastInsertRowid));
    logActivity({
      category: 'fee',
      severity: adj_type === 'discount' ? 'success' : 'warning',
      title: `${adj_type === 'discount' ? 'Fee concession' : 'Late fine'} applied: ₹${Number(amount).toLocaleString('en-IN')}`,
      message: `${stu.full_name} (${stu.class_num}-${stu.section}) • ${label}`,
      actor: req.user.full_name,
    });
    pushStudentEvent({
      studentId: stu.id,
      category: 'fee',
      title: `${adj_type === 'discount' ? 'Fee concession applied' : 'Fee fine added'}: ₹${Number(amount).toLocaleString('en-IN')}`,
      message: `${label}${notes ? ` — ${notes}` : ''}`,
      refreshTopic: 'fees',
    });
    res.status(201).json(created);
  }));

  app.delete('/api/fees/adjustments/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
    db.prepare('DELETE FROM fee_adjustments WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  }));

  // ---------------- SCHOOL INCOME & EXPENSE CASHBOOK ----------------

  app.get('/api/cashbook', requireAuth, requireRoles('admin', 'accountant'), safe((req, res) => {
    const { month = '', entryType = 'all' } = req.query;
    const whereManual = [];
    const paramsManual = [];
    const whereFees = [];
    const paramsFees = [];

    if (month && /^\d{4}-\d{2}$/.test(String(month))) {
      whereManual.push('entry_date LIKE ?');
      paramsManual.push(`${month}%`);
      whereFees.push('p.payment_date LIKE ?');
      paramsFees.push(`${month}%`);
    }

    const manualRows = db.prepare(`
      SELECT id, entry_type, category, title, amount, entry_date, payment_mode, notes, created_by, 'manual' as source
      FROM cashbook_entries
      ${whereManual.length ? 'WHERE ' + whereManual.join(' AND ') : ''}
      ORDER BY entry_date DESC, id DESC
    `).all(...paramsManual);

    const feeRows = db.prepare(`
      SELECT p.id, 'income' as entry_type, 'Fee Collection' as category,
             ('Fee: ' || s.full_name || ' (' || p.receipt_no || ')') as title,
             p.amount_paid as amount, p.payment_date as entry_date,
             p.payment_mode, p.notes, p.received_by as created_by, 'fee_payment' as source
      FROM fee_payments p
      JOIN students s ON s.id = p.student_id
      ${whereFees.length ? 'WHERE ' + whereFees.join(' AND ') : ''}
      ORDER BY p.payment_date DESC, p.id DESC
    `).all(...paramsFees);

    let all = [...feeRows, ...manualRows].sort((a, b) =>
      String(b.entry_date).localeCompare(String(a.entry_date))
    );

    const totalIncome = all.filter((x) => x.entry_type === 'income').reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalFees = feeRows.reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalOtherIncome = totalIncome - totalFees;
    const totalExpense = all.filter((x) => x.entry_type === 'expense').reduce((s, x) => s + Number(x.amount || 0), 0);

    if (entryType === 'income' || entryType === 'expense') {
      all = all.filter((x) => x.entry_type === entryType);
    }

    // Category expense breakdown
    const expByCat = {};
    for (const r of manualRows) {
      if (r.entry_type !== 'expense') continue;
      expByCat[r.category] = (expByCat[r.category] || 0) + Number(r.amount || 0);
    }

    res.json({
      summary: {
        totalIncome,
        totalFees,
        totalOtherIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
      },
      expenseByCategory: Object.entries(expByCat).map(([category, amount]) => ({ category, amount })),
      entries: all,
    });
  }));

  app.post('/api/cashbook', requireAuth, requireRoles('admin', 'accountant'), safe((req, res) => {
    const { entry_type, category, title, amount, entry_date, payment_mode = 'Cash', notes = '' } = req.body || {};
    if (!['income', 'expense'].includes(entry_type) || !category || !title || !Number(amount) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Type, category, title, and positive amount are required.' });
    }
    const info = db.prepare(`
      INSERT INTO cashbook_entries (entry_type, category, title, amount, entry_date, payment_mode, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entry_type,
      String(category).trim(),
      String(title).trim(),
      Number(amount),
      entry_date || new Date().toISOString().slice(0, 10),
      String(payment_mode),
      String(notes || '').trim(),
      req.user.full_name
    );
    logActivity({
      category: 'fee',
      severity: entry_type === 'income' ? 'success' : 'info',
      title: `Cashbook ${entry_type}: ₹${Number(amount).toLocaleString('en-IN')}`,
      message: `${category} — ${title}`,
      actor: req.user.full_name,
    });
    res.status(201).json(db.prepare('SELECT * FROM cashbook_entries WHERE id = ?').get(Number(info.lastInsertRowid)));
  }));

  app.delete('/api/cashbook/:id', requireAuth, requireRoles('admin'), safe((req, res) => {
    db.prepare('DELETE FROM cashbook_entries WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  }));

  // ---------------- BATCH CLASS REPORT CARD PDF ----------------

  app.get('/api/report-card/batch', requireAuth, safe((req, res) => {
    const examId = Number(req.query.examId);
    const classNum = Number(req.query.classNum);
    const section = String(req.query.section || 'A');
    if (!examId || !classNum) {
      return res.status(400).json({ error: 'examId and classNum are required.' });
    }
    const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(examId);
    if (!exam) return res.status(404).json({ error: 'Exam not found.' });

    const students = db.prepare(`
      SELECT * FROM students
      WHERE status = 'active' AND class_num = ? AND section = ?
      ORDER BY roll_no ASC, full_name ASC
    `).all(classNum, section);

    const peerTotals = db.prepare(`
      SELECT s.id, SUM(CASE WHEN m.is_absent = 0 THEN COALESCE(m.marks_obtained, 0) ELSE 0 END) as total
      FROM students s
      LEFT JOIN marks m ON m.student_id = s.id AND m.exam_id = ?
      WHERE s.status = 'active' AND s.class_num = ? AND s.section = ?
      GROUP BY s.id
      ORDER BY total DESC
    `).all(examId, classNum, section);

    const rankMap = new Map();
    let curRank = 0;
    let lastTotal = null;
    peerTotals.forEach((p, idx) => {
      if (lastTotal === null || p.total !== lastTotal) {
        curRank = idx + 1;
        lastTotal = p.total;
      }
      rankMap.set(p.id, curRank);
    });

    const settings = getAllSettings();
    const cards = students.map((stu) => buildSingleReportCard(examId, stu, settings, rankMap, peerTotals.length));
    res.json({ exam, classNum, section, count: cards.length, cards });
  }));
}

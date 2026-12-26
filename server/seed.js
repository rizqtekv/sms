import { db, initSchema, getClassGroup, getFeeTier } from './db.js';
import { hashPassword } from './auth.js';

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedDatabase({ force = false } = {}) {
  initSchema();

  const existing = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (existing > 0 && !force) {
    return { seeded: false, message: 'Database already populated' };
  }

  const rand = mulberry32(20261226);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN TRANSACTION;');
  try {
  if (force) {
    for (const tbl of [
      'timetable', 'fee_payments', 'fee_invoices', 'fee_structures',
      'attendance', 'exam_remarks', 'marks', 'exams', 'subjects',
      'students', 'users', 'staff', 'settings',
    ]) {
      db.exec(`DELETE FROM ${tbl};`);
      db.exec(`DELETE FROM sqlite_sequence WHERE name = '${tbl}';`);
    }
  }

  // 1. Settings (Warm customizable defaults — editable anytime in Settings)
  const defaultSettings = {
    school_name: 'SRMS College',
    tagline: 'Nurturing Knowledge, Character & Excellence (Classes I – XII)',
    dedication_note: 'A token of gratitude for our very first mentor — shaping young minds from Class 1 to 12.',
    principal_name: 'Shri Rajeshwar Sharma',
    address: 'Station Road, Civil Lines, Lucknow – 226001',
    phone: '+91 98765 43210',
    email: 'office@srmscollege.edu.in',
    website: 'www.srmscollege.edu.in',
    affiliation_code: 'AFF/UP/2026/0142',
    academic_year: '2026-27',
    currency_symbol: '₹',
    receipt_prefix: 'SRMS-RCP',
    admission_prefix: 'SRMS',
    passing_percent: '33',
    sections: 'A,B',
  };
  const upsertSetting = db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`);
  for (const [k, v] of Object.entries(defaultSettings)) {
    upsertSetting.run(k, v);
  }

  // 2. Staff (14 teachers & staff covering Classes 1–12)
  const staffSeed = [
    ['EMP-001', 'Shri Rajeshwar Sharma', 'Principal & Founder', 'Administration', 'M.A., M.Ed.', 'Mathematics, Moral Science', '+91 98765 43210', 'principal@vidyasetu-school.edu.in', '2004-04-01', 65000, '', 'active', 'Civil Lines'],
    ['EMP-002', 'Mrs. Sunita Verma', 'Vice Principal / PGT English', 'Languages', 'M.A. (English), B.Ed.', 'English', '+91 98111 22001', 'sunita.v@school.edu.in', '2009-07-01', 48000, '12-A', 'active', 'Gomti Nagar'],
    ['EMP-003', 'Mr. Arvind Mishra', 'PGT Physics', 'Science', 'M.Sc. (Physics), B.Ed.', 'Physics, Science', '+91 98111 22002', 'arvind.m@school.edu.in', '2012-04-10', 44000, '11-A', 'active', 'Indira Nagar'],
    ['EMP-004', 'Dr. Kavita Tiwari', 'PGT Chemistry', 'Science', 'Ph.D. (Chemistry)', 'Chemistry, Science', '+91 98111 22003', 'kavita.t@school.edu.in', '2014-07-15', 46000, '10-A', 'active', 'Mahanagar'],
    ['EMP-005', 'Mr. Deepak Pandey', 'PGT Mathematics', 'Mathematics', 'M.Sc. (Maths), B.Ed.', 'Mathematics', '+91 98111 22004', 'deepak.p@school.edu.in', '2013-04-01', 43000, '10-B', 'active', 'Aliganj'],
    ['EMP-006', 'Mrs. Meenakshi Gupta', 'PGT Commerce', 'Commerce', 'M.Com., B.Ed.', 'Accountancy, Business Studies, Economics', '+91 98111 22005', 'meenakshi.g@school.edu.in', '2015-08-01', 41000, '12-B', 'active', 'Hazratganj'],
    ['EMP-007', 'Mr. Suresh Yadav', 'TGT Social Studies', 'Humanities', 'M.A. (History), B.Ed.', 'Social Science, History, Political Science', '+91 98111 22006', 'suresh.y@school.edu.in', '2016-04-01', 34000, '9-A', 'active', 'Rajajipuram'],
    ['EMP-008', 'Ms. Priya Nair', 'TGT Computer Science', 'Technology', 'MCA, B.Ed.', 'Computer Science, IT', '+91 98111 22007', 'priya.n@school.edu.in', '2018-07-01', 36000, '8-A', 'active', 'Vibhuti Khand'],
    ['EMP-009', 'Mrs. Rekha Joshi', 'TGT Hindi & Sanskrit', 'Languages', 'M.A. (Hindi), B.Ed.', 'Hindi, Sanskrit', '+91 98111 22008', 'rekha.j@school.edu.in', '2015-04-01', 33000, '7-A', 'active', 'Nirala Nagar'],
    ['EMP-010', 'Mr. Manoj Tripathi', 'TGT Biology', 'Science', 'M.Sc. (Botany), B.Ed.', 'Biology, Science, EVS', '+91 98111 22009', 'manoj.t@school.edu.in', '2017-04-12', 35000, '6-A', 'active', 'Jankipuram'],
    ['EMP-011', 'Ms. Anjali Dubey', 'PRT Primary In-charge', 'Primary', 'B.A., D.El.Ed.', 'English, Mathematics, EVS', '+91 98111 22010', 'anjali.d@school.edu.in', '2019-04-01', 26000, '3-A', 'active', 'Ashiyana'],
    ['EMP-012', 'Mrs. Pooja Srivastava', 'PRT All Subjects', 'Primary', 'B.Sc., B.Ed.', 'Mathematics, EVS, Hindi, Art & Craft', '+91 98111 22011', 'pooja.s@school.edu.in', '2020-07-01', 24000, '1-A', 'active', 'Chowk'],
    ['EMP-013', 'Mr. Vikram Rathore', 'Physical Education Coach', 'Sports', 'M.P.Ed.', 'Physical Education, Yoga', '+91 98111 22012', 'vikram.r@school.edu.in', '2019-08-01', 28000, '', 'active', 'Aminabad'],
    ['EMP-014', 'Mr. Ramesh Kumar', 'Accountant & Office Clerk', 'Administration', 'B.Com.', 'Accounts & Records', '+91 98111 22013', 'accounts@school.edu.in', '2011-04-01', 27000, '', 'active', 'Station Road'],
  ];
  const insertStaff = db.prepare(`
    INSERT INTO staff (employee_code, full_name, designation, department, qualification, subjects_taught, phone, email, joining_date, monthly_salary, class_teacher_of, status, address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of staffSeed) insertStaff.run(...s);

  // 3. Users (3 demo accounts with clearly documented passwords)
  const insertUser = db.prepare(`INSERT INTO users (username, password_hash, full_name, role, staff_id) VALUES (?, ?, ?, ?, ?)`);
  insertUser.run('admin', hashPassword('admin123'), 'Shri Rajeshwar Sharma', 'admin', 1);
  insertUser.run('teacher', hashPassword('teacher123'), 'Mrs. Sunita Verma', 'teacher', 2);
  insertUser.run('accountant', hashPassword('accounts123'), 'Mr. Ramesh Kumar', 'accountant', 14);

  // 4. Subjects across Class 1–12
  const subjectsSeed = [
    // Primary (1-5)
    ['English', 'ENG', 'primary', 100, 33, 0],
    ['Hindi', 'HIN', 'primary', 100, 33, 0],
    ['Mathematics', 'MAT', 'primary', 100, 33, 0],
    ['Environmental Studies', 'EVS', 'primary', 100, 33, 0],
    ['General Knowledge', 'GK', 'primary', 50, 17, 1],
    // Middle (6-8)
    ['English', 'ENG', 'middle', 100, 33, 0],
    ['Hindi', 'HIN', 'middle', 100, 33, 0],
    ['Mathematics', 'MAT', 'middle', 100, 33, 0],
    ['Science', 'SCI', 'middle', 100, 33, 0],
    ['Social Science', 'SST', 'middle', 100, 33, 0],
    ['Computer Science', 'CS', 'middle', 100, 33, 0],
    // Secondary (9-10)
    ['English', 'ENG', 'secondary', 100, 33, 0],
    ['Hindi', 'HIN', 'secondary', 100, 33, 0],
    ['Mathematics', 'MAT', 'secondary', 100, 33, 0],
    ['Science', 'SCI', 'secondary', 100, 33, 0],
    ['Social Science', 'SST', 'secondary', 100, 33, 0],
    ['Information Tech', 'IT', 'secondary', 100, 33, 0],
    // Senior Secondary Science (11-12)
    ['English Core', 'ENG', 'science', 100, 33, 0],
    ['Physics', 'PHY', 'science', 100, 33, 0],
    ['Chemistry', 'CHE', 'science', 100, 33, 0],
    ['Mathematics', 'MAT', 'science', 100, 33, 0],
    ['Computer Science', 'CS', 'science', 100, 33, 0],
    // Senior Secondary Commerce (11-12)
    ['English Core', 'ENG', 'commerce', 100, 33, 0],
    ['Accountancy', 'ACC', 'commerce', 100, 33, 0],
    ['Business Studies', 'BST', 'commerce', 100, 33, 0],
    ['Economics', 'ECO', 'commerce', 100, 33, 0],
    ['Mathematics', 'MAT', 'commerce', 100, 33, 0],
    // Senior Secondary Arts (11-12)
    ['English Core', 'ENG', 'arts', 100, 33, 0],
    ['History', 'HIS', 'arts', 100, 33, 0],
    ['Political Science', 'POL', 'arts', 100, 33, 0],
    ['Geography', 'GEO', 'arts', 100, 33, 0],
    ['Hindi Literature', 'HIN', 'arts', 100, 33, 0],
  ];
  const insertSubject = db.prepare(`INSERT INTO subjects (name, code, class_group, max_marks, pass_marks, is_optional) VALUES (?, ?, ?, ?, ?, ?)`);
  for (const subj of subjectsSeed) insertSubject.run(...subj);

  const allSubjects = db.prepare('SELECT * FROM subjects').all();
  const subjectsByGroup = {};
  for (const s of allSubjects) {
    if (!subjectsByGroup[s.class_group]) subjectsByGroup[s.class_group] = [];
    subjectsByGroup[s.class_group].push(s);
  }

  // 5. Students — 96 students spread across Classes 1–12 (8 per class: 5 in A, 3 in B or mixed streams for 11-12)
  const boyNames = ['Aarav', 'Vihaan', 'Aditya', 'Rohan', 'Arjun', 'Kabir', 'Pranav', 'Siddharth', 'Yash', 'Harsh', 'Karan', 'Nikhil', 'Ansh', 'Dev', 'Ayush', 'Shubham', 'Ritvik', 'Varun', 'Manav', 'Krish', 'Samarth', 'Lakshya', 'Dhruv', 'Tanmay'];
  const girlNames = ['Ananya', 'Diya', 'Priya', 'Sneha', 'Kavya', 'Ishita', 'Riya', 'Aanya', 'Meera', 'Sanya', 'Neha', 'Pooja', 'Shreya', 'Aditi', 'Tanvi', 'Nandini', 'Kriti', 'Bhavna', 'Divya', 'Manya', 'Avni', 'Siya', 'Nisha', 'Aarohi'];
  const lastNames = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Mishra', 'Tiwari', 'Pandey', 'Yadav', 'Patel', 'Joshi', 'Dubey', 'Srivastava', 'Nair', 'Rathore', 'Kumar', 'Chauhan', 'Agarwal', 'Saxena', 'Bhatt', 'Kulkarni'];
  const areas = ['Civil Lines', 'Gomti Nagar', 'Indira Nagar', 'Aliganj', 'Mahanagar', 'Rajajipuram', 'Hazratganj', 'Ashiyana', 'Jankipuram', 'Nirala Nagar', 'Station Road', 'Aminabad'];
  const bloodGroups = ['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-'];
  const fatherFirst = ['Ramesh', 'Suresh', 'Mahesh', 'Rajesh', 'Dinesh', 'Naresh', 'Vijay', 'Sanjay', 'Ashok', 'Prakash', 'Anil', 'Sunil', 'Manoj', 'Vinod', 'Pankaj', 'Rakesh'];

  const insertStudent = db.prepare(`
    INSERT INTO students (admission_no, roll_no, full_name, class_num, section, stream, gender, dob, blood_group, guardian_name, guardian_relation, guardian_phone, guardian_email, address, admission_date, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const studentRows = [];
  let admCounter = 1001;
  for (let c = 1; c <= 12; c++) {
    const countInA = c >= 9 ? 6 : 5;
    const countInB = c >= 9 ? 4 : 3;
    const sections = [
      ...Array(countInA).fill('A'),
      ...Array(countInB).fill('B'),
    ];
    let rollA = 1;
    let rollB = 1;
    for (let idx = 0; idx < sections.length; idx++) {
      const section = sections[idx];
      const rollNo = section === 'A' ? rollA++ : rollB++;
      const gender = idx % 2 === 0 ? 'Male' : 'Female';
      const first = gender === 'Male' ? pick(boyNames) : pick(girlNames);
      const last = pick(lastNames);
      const fullName = `${first} ${last}`;
      const stream = c <= 10 ? 'General' : section === 'A' ? 'Science' : (idx % 2 === 0 ? 'Commerce' : 'Arts');
      const birthYear = 2026 - (c + 5);
      const dob = `${birthYear}-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 27)).padStart(2, '0')}`;
      const guardianName = `${pick(fatherFirst)} ${last}`;
      const admNo = `SRMS-${2026 - Math.min(c - 1, 5)}-${admCounter++}`;
      const phone = `+91 9${Math.floor(100000000 + rand() * 899999999)}`;
      const email = `${first.toLowerCase()}.${last.toLowerCase()}${admCounter}@example.com`;
      const admDate = `${2026 - Math.min(c - 1, 5)}-04-${String(1 + Math.floor(rand() * 15)).padStart(2, '0')}`;

      const info = insertStudent.run(
        admNo, rollNo, fullName, c, section, stream, gender, dob,
        pick(bloodGroups), guardianName, 'Father', phone, email,
        `${Math.floor(10 + rand() * 200)}, ${pick(areas)}, Lucknow`,
        admDate, 'active', idx === 0 && c === 10 ? 'Class Monitor' : ''
      );
      studentRows.push({ id: Number(info.lastInsertRowid), class_num: c, section, stream, full_name: fullName, roll_no: rollNo });
    }
  }

  // 6. Exams (Academic Year 2026-27)
  const insertExam = db.prepare(`INSERT INTO exams (name, term, academic_year, start_date, end_date, max_marks_override, status) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const e1 = Number(insertExam.run('Unit Test 1', 'Term 1', '2026-27', '2026-07-13', '2026-07-18', 50, 'published').lastInsertRowid);
  const e2 = Number(insertExam.run('Half-Yearly Examination', 'Term 1', '2026-27', '2026-09-21', '2026-10-03', 100, 'published').lastInsertRowid);
  const e3 = Number(insertExam.run('Unit Test 2', 'Term 2', '2026-27', '2026-12-07', '2026-12-12', 50, 'ongoing').lastInsertRowid);
  insertExam.run('Annual Examination', 'Annual', '2026-27', '2027-03-08', '2027-03-22', 100, 'upcoming');

  // 7. Marks for Unit Test 1 & Half-Yearly Examination (plus partial UT2 for classes 9-12)
  const insertMark = db.prepare(`
    INSERT INTO marks (exam_id, student_id, subject_id, marks_obtained, max_marks, is_absent, remarks)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertRemark = db.prepare(`
    INSERT INTO exam_remarks (exam_id, student_id, teacher_remark, conduct, promoted_to)
    VALUES (?, ?, ?, ?, ?)
  `);
  const remarkPoolHigh = [
    'Exemplary performance! Consistently diligent and respectful.',
    'Outstanding grasp of concepts. Keep inspiring your classmates!',
    'Excellent effort across all subjects with neat presentation.',
  ];
  const remarkPoolMid = [
    'Good steady progress. More focus on revision will yield top grades.',
    'Sincere student. Encouraged to participate more in class discussions.',
    'Satisfactory work. Regular practice in core subjects is recommended.',
  ];
  const remarkPoolLow = [
    'Needs dedicated attention and regular practice at home.',
    'Parent-teacher meeting advised to build a stronger study routine.',
  ];

  for (const stu of studentRows) {
    const group = getClassGroup(stu.class_num, stu.stream);
    const subjs = subjectsByGroup[group] || [];
    const ability = 0.52 + rand() * 0.42; // 52% to 94% baseline per student

    for (const exam of [
      { id: e1, maxOverride: 50 },
      { id: e2, maxOverride: 100 },
      ...(stu.class_num >= 10 ? [{ id: e3, maxOverride: 50 }] : []),
    ]) {
      let total = 0;
      let maxTotal = 0;
      for (const subj of subjs) {
        const effMax = exam.maxOverride ? Math.min(subj.max_marks, exam.maxOverride) : subj.max_marks;
        const absent = rand() < 0.015 ? 1 : 0;
        let score = null;
        if (!absent) {
          const raw = ability + (rand() - 0.5) * 0.22;
          const clamped = Math.max(0.24, Math.min(0.99, raw));
          score = Math.round(clamped * effMax);
          total += score;
        }
        maxTotal += effMax;
        insertMark.run(exam.id, stu.id, subj.id, score, effMax, absent, absent ? 'Absent' : '');
      }
      const pct = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
      const remark = pct >= 80 ? pick(remarkPoolHigh) : pct >= 55 ? pick(remarkPoolMid) : pick(remarkPoolLow);
      const conduct = pct >= 80 ? 'Exemplary' : pct >= 55 ? 'Very Good' : 'Good';
      insertRemark.run(exam.id, stu.id, remark, conduct, '');
    }
  }

  // 8. Attendance — last 20 school days up to 2026-12-26
  const insertAtt = db.prepare(`INSERT OR IGNORE INTO attendance (student_id, date, status, note) VALUES (?, ?, ?, ?)`);
  const schoolDays = [];
  const cursor = new Date('2026-12-26T00:00:00Z');
  while (schoolDays.length < 20) {
    if (cursor.getUTCDay() !== 0) { // Skip Sundays
      schoolDays.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  for (const stu of studentRows) {
    const attendanceHabit = 0.84 + rand() * 0.14;
    for (const day of schoolDays) {
      const r = rand();
      let status = 'present';
      if (r > attendanceHabit + 0.05) status = 'absent';
      else if (r > attendanceHabit + 0.02) status = 'late';
      else if (r > attendanceHabit) status = 'excused';
      insertAtt.run(stu.id, day, status, status === 'absent' ? 'Uninformed' : status === 'late' ? 'Arrived 10 min late' : '');
    }
  }

  // 9. Fee Structures (Realistic Class 1–12 tiers)
  const feeSeed = [
    // primary (1-5)
    ['primary', 'Tuition Fee', 4500, 'quarterly'],
    ['primary', 'Annual Charges', 2500, 'annual'],
    ['primary', 'Exam Fee', 600, 'quarterly'],
    // middle (6-8)
    ['middle', 'Tuition Fee', 5800, 'quarterly'],
    ['middle', 'Annual Charges', 3200, 'annual'],
    ['middle', 'Exam Fee', 800, 'quarterly'],
    // secondary (9-10)
    ['secondary', 'Tuition Fee', 7200, 'quarterly'],
    ['secondary', 'Annual Charges', 4000, 'annual'],
    ['secondary', 'Lab & Library Fee', 1500, 'quarterly'],
    ['secondary', 'Exam Fee', 1000, 'quarterly'],
    // senior (11-12)
    ['senior', 'Tuition Fee', 9000, 'quarterly'],
    ['senior', 'Annual Charges', 5000, 'annual'],
    ['senior', 'Lab & Library Fee', 2000, 'quarterly'],
    ['senior', 'Exam Fee', 1200, 'quarterly'],
  ];
  const insertFeeStruct = db.prepare(`INSERT INTO fee_structures (class_group, fee_head, amount, frequency, academic_year) VALUES (?, ?, ?, ?, '2026-27')`);
  const feeByTier = {};
  for (const [tier, head, amt, freq] of feeSeed) {
    insertFeeStruct.run(tier, head, amt, freq);
    if (!feeByTier[tier]) feeByTier[tier] = [];
    feeByTier[tier].push({ fee_head: head, amount: amt, frequency: freq });
  }

  // 10. Fee Invoices & Payments (Q1 Paid, Q2 Mostly Paid, Q3 Mix of Paid/Partial/Pending)
  const insertInv = db.prepare(`INSERT INTO fee_invoices (invoice_no, student_id, fee_head, period_label, amount, due_date) VALUES (?, ?, ?, ?, ?, ?)`);
  const insertPay = db.prepare(`INSERT INTO fee_payments (receipt_no, student_id, invoice_id, amount_paid, payment_date, payment_mode, reference_no, received_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const modes = ['UPI', 'Cash', 'Bank Transfer', 'Cheque'];
  let invSeq = 1;
  let rcpSeq = 1;
  const quarters = [
    { label: 'Q1 (Apr–Jun 2026)', due: '2026-04-20', payMonths: ['2026-04', '2026-05'], payChance: 0.96 },
    { label: 'Q2 (Jul–Sep 2026)', due: '2026-07-20', payMonths: ['2026-07', '2026-08', '2026-09'], payChance: 0.85 },
    { label: 'Q3 (Oct–Dec 2026)', due: '2026-10-20', payMonths: ['2026-10', '2026-11', '2026-12'], payChance: 0.62 },
  ];

  for (const stu of studentRows) {
    const tier = getFeeTier(stu.class_num);
    const items = feeByTier[tier] || [];
    const tuition = items.find((i) => i.fee_head === 'Tuition Fee');
    const annual = items.find((i) => i.fee_head === 'Annual Charges');

    if (annual) {
      const invId = Number(insertInv.run(`INV-26-${String(invSeq++).padStart(4, '0')}`, stu.id, 'Annual Charges', 'Annual 2026-27', annual.amount, '2026-04-20').lastInsertRowid);
      if (rand() < 0.92) {
        const mode = pick(modes);
        const day = String(3 + Math.floor(rand() * 20)).padStart(2, '0');
        insertPay.run(
          `SRMS-RCP-${String(rcpSeq++).padStart(4, '0')}`, stu.id, invId, annual.amount,
          `2026-04-${day}`, mode, mode === 'UPI' ? `UPI${Math.floor(100000 + rand() * 899999)}` : mode === 'Bank Transfer' ? `NEFT${Math.floor(10000 + rand() * 89999)}` : '',
          'Mr. Ramesh Kumar', 'Annual charges received'
        );
      }
    }

    if (tuition) {
      for (const q of quarters) {
        const invId = Number(insertInv.run(`INV-26-${String(invSeq++).padStart(4, '0')}`, stu.id, 'Tuition Fee', q.label, tuition.amount, q.due).lastInsertRowid);
        const r = rand();
        if (r < q.payChance) {
          const mode = pick(modes);
          const month = pick(q.payMonths);
          const day = String(2 + Math.floor(rand() * 23)).padStart(2, '0');
          insertPay.run(
            `SRMS-RCP-${String(rcpSeq++).padStart(4, '0')}`, stu.id, invId, tuition.amount,
            `${month}-${day}`, mode, mode === 'UPI' ? `UPI${Math.floor(100000 + rand() * 899999)}` : mode === 'Cheque' ? `CHQ${Math.floor(100000 + rand() * 899999)}` : '',
            'Mr. Ramesh Kumar', `${q.label} tuition fee`
          );
        } else if (r < q.payChance + 0.14 && q.label.startsWith('Q3')) {
          const partial = Math.round(tuition.amount * 0.5 / 100) * 100;
          insertPay.run(
            `SRMS-RCP-${String(rcpSeq++).padStart(4, '0')}`, stu.id, invId, partial,
            `2026-12-${String(2 + Math.floor(rand() * 18)).padStart(2, '0')}`, 'Cash', '',
            'Mr. Ramesh Kumar', 'Partial payment received'
          );
        }
      }
    }
  }

  // 11. Timetable for Classes 1–12 Section A (Mon–Sat, 7 periods)
  const insertSlot = db.prepare(`
    INSERT OR IGNORE INTO timetable (class_num, section, day_of_week, period_no, subject_name, teacher_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const subjectTeacherMap = {
    'English': 2, 'English Core': 2,
    'Physics': 3, 'Chemistry': 4, 'Mathematics': 5,
    'Accountancy': 6, 'Business Studies': 6, 'Economics': 6,
    'Social Science': 7, 'History': 7, 'Political Science': 7, 'Geography': 7,
    'Computer Science': 8, 'Information Tech': 8,
    'Hindi': 9, 'Hindi Literature': 9,
    'Science': 10, 'Environmental Studies': 11,
    'General Knowledge': 12, 'Physical Education': 13,
  };
  const allTeacherIds = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1];
  const busyBySlot = new Map();
  for (let c = 1; c <= 12; c++) {
    const group = getClassGroup(c, 'Science');
    const pool = [...(subjectsByGroup[group] || []).map((s) => s.name), 'Physical Education'];
    for (let dIdx = 0; dIdx < days.length; dIdx++) {
      const day = days[dIdx];
      const periods = day === 'Sat' ? 5 : 7;
      for (let p = 1; p <= periods; p++) {
        const key = `${day}-${p}`;
        if (!busyBySlot.has(key)) busyBySlot.set(key, new Set());
        const busy = busyBySlot.get(key);
        const subjectName = pool[(dIdx * 2 + p + c) % pool.length];
        const preferred = c <= 2 && p % 2 === 1 ? 12 : c <= 5 && p % 2 === 0 ? 11 : (subjectTeacherMap[subjectName] || 2);
        const teacherId = !busy.has(preferred)
          ? preferred
          : (allTeacherIds.find((id) => !busy.has(id)) ?? null);
        if (teacherId !== null) busy.add(teacherId);
        insertSlot.run(c, 'A', day, p, subjectName, teacherId);
      }
    }
  }

  db.exec('COMMIT;');
  db.exec('PRAGMA foreign_keys = ON;');

  return {
    seeded: true,
    students: studentRows.length,
    staff: staffSeed.length,
    subjects: subjectsSeed.length,
    exams: 4,
    message: 'Sample Class 1–12 school data loaded successfully',
  };
  } catch (err) {
    db.exec('ROLLBACK;');
    db.exec('PRAGMA foreign_keys = ON;');
    throw err;
  }
}

// Allow running directly: `node server/seed.js` or `node server/seed.js --force`
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const res = seedDatabase({ force });
  console.log(res.message, res);
}

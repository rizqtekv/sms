import React, { useEffect, useState, useCallback } from 'react';
import {
  Award,
  ClipboardEdit,
  Printer,
  Plus,
  Save,
  GraduationCap,
  Calendar,
  Trash2,
  Files,
} from 'lucide-react';
import { api } from '../api';
import { Exam, SchoolSettings, Student, Subject, User } from '../types';
import { classRoman, formatDate } from '../utils';
import { Badge, ConfirmDialog, LoadingState, Modal } from '../components/ui';

export function ExamsPage({
  school,
  user,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [tab, setTab] = useState<'reports' | 'marks' | 'exams'>('reports');
  const [exams, setExams] = useState<Exam[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<number>(0);
  const [classNum, setClassNum] = useState(10);
  const [section, setSection] = useState('A');
  const [stream, setStream] = useState('Science');

  // Marks entry state
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState<number>(0);
  const [sheet, setSheet] = useState<any>(null);
  const [entries, setEntries] = useState<any[]>([]);
  const [savingMarks, setSavingMarks] = useState(false);

  // Report card state
  const [classStudents, setClassStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<number>(0);
  const [report, setReport] = useState<any>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [batchCards, setBatchCards] = useState<any[] | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [remarkDraft, setRemarkDraft] = useState({ teacher_remark: '', conduct: 'Very Good', promoted_to: '' });

  // New Exam Modal
  const [examModal, setExamModal] = useState(false);
  const [newExam, setNewExam] = useState({ name: '', term: 'Term 2', start_date: '', end_date: '', max_marks_override: 100, status: 'upcoming' });

  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const sections = (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean);

  const loadExams = useCallback(async () => {
    const rows = await api<Exam[]>('/api/exams');
    setExams(rows);
    if (rows.length && !selectedExamId) {
      const pub = rows.find((e) => e.status === 'published') || rows[0];
      setSelectedExamId(pub.id);
    }
  }, [selectedExamId]);

  useEffect(() => {
    loadExams().catch((e) => notify('error', e.message));
  }, [loadExams, notify]);

  // Load subjects for selected class
  useEffect(() => {
    const qs = new URLSearchParams({ classNum: String(classNum), stream });
    api<Subject[]>(`/api/subjects?${qs}`).then((rows) => {
      setSubjects(rows);
      if (rows.length) setSubjectId(rows[0].id);
    });
  }, [classNum, stream]);

  // Load students for report cards
  useEffect(() => {
    api<Student[]>(`/api/students?classNum=${classNum}&section=${section}&status=active`).then((rows) => {
      setClassStudents(rows);
      if (rows.length) setSelectedStudentId(rows[0].id);
      else setSelectedStudentId(0);
    });
  }, [classNum, section]);

  // Load marks sheet
  const loadSheet = useCallback(async () => {
    if (!selectedExamId || !subjectId) return;
    const res = await api(`/api/marks/sheet?examId=${selectedExamId}&classNum=${classNum}&section=${section}&subjectId=${subjectId}`);
    setSheet(res);
    setEntries(
      res.students.map((s: any) => ({
        student_id: s.id,
        roll_no: s.roll_no,
        full_name: s.full_name,
        admission_no: s.admission_no,
        marks_obtained: s.marks_obtained ?? '',
        is_absent: Boolean(s.is_absent),
        remarks: s.remarks || '',
      }))
    );
  }, [selectedExamId, subjectId, classNum, section]);

  useEffect(() => {
    if (tab === 'marks') loadSheet().catch(() => {});
  }, [tab, loadSheet]);

  // Load report card
  const loadReport = useCallback(async () => {
    if (!selectedExamId || !selectedStudentId) {
      setReport(null);
      return;
    }
    setReportLoading(true);
    try {
      const data = await api(`/api/report-card?examId=${selectedExamId}&studentId=${selectedStudentId}`);
      setReport(data);
      setRemarkDraft({
        teacher_remark: data.remarks.teacher_remark || '',
        conduct: data.remarks.conduct || 'Very Good',
        promoted_to: data.remarks.promoted_to || '',
      });
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setReportLoading(false);
    }
  }, [selectedExamId, selectedStudentId, notify]);

  useEffect(() => {
    if (tab === 'reports') loadReport();
  }, [tab, loadReport]);

  const saveMarks = async () => {
    setSavingMarks(true);
    try {
      await api('/api/marks/sheet', {
        method: 'POST',
        body: JSON.stringify({ examId: selectedExamId, subjectId, maxMarks: sheet.maxMarks, entries }),
      });
      notify('success', `Saved marks for ${sheet.subject.name} (Class ${classRoman(classNum)}-${section})`);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSavingMarks(false);
    }
  };

  const saveRemarks = async () => {
    try {
      await api('/api/report-card/remarks', {
        method: 'POST',
        body: JSON.stringify({ examId: selectedExamId, studentId: selectedStudentId, ...remarkDraft }),
      });
      notify('success', 'Report card remarks saved');
      loadReport();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const printWholeClass = async () => {
    if (!selectedExamId) return;
    setBatchLoading(true);
    try {
      const data = await api<{ cards: any[] }>(
        `/api/report-card/batch?examId=${selectedExamId}&classNum=${classNum}&section=${section}`
      );
      if (!data.cards.length) {
        notify('error', `No students found in Class ${classRoman(classNum)}-${section}.`);
        return;
      }
      setBatchCards(data.cards);
      notify('success', `Prepared ${data.cards.length} report cards — click Print / Save PDF!`);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setBatchLoading(false);
    }
  };

  const createExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/exams', { method: 'POST', body: JSON.stringify(newExam) });
      notify('success', `Created exam: ${newExam.name}`);
      setExamModal(false);
      setNewExam({ name: '', term: 'Term 2', start_date: '', end_date: '', max_marks_override: 100, status: 'upcoming' });
      loadExams();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Exams, Marks & Report Cards</h1>
          <p className="text-sm text-stone-500">Enter subject marks and print prestigious A4 report cards for any student</p>
        </div>
        <div className="inline-flex rounded-xl bg-stone-200/70 p-1">
          {[
            ['reports', 'Report Cards', Award],
            ['marks', 'Marks Entry', ClipboardEdit],
            ['exams', 'Exam Schedule', Calendar],
          ].map(([id, label, Icon]: any) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === id ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              <Icon className="w-4 h-4" /> <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* REPORT CARD TAB */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3 no-print">
            <select value={selectedExamId} onChange={(e) => setSelectedExamId(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-medium">
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name} ({ex.term})</option>)}
            </select>
            <select value={classNum} onChange={(e) => setClassNum(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)} ({i + 1})</option>
              ))}
            </select>
            <select value={section} onChange={(e) => setSection(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
              {sections.map((s) => <option key={s} value={s}>Sec {s}</option>)}
            </select>
            <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white min-w-[200px]">
              {classStudents.map((s) => <option key={s.id} value={s.id}>#{s.roll_no} — {s.full_name}</option>)}
            </select>
            <div className="ml-auto flex flex-wrap gap-2">
              <button
                onClick={printWholeClass}
                disabled={batchLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Files className="w-4 h-4" /> {batchLoading ? 'Loading...' : 'Whole Class PDF'}
              </button>
              <button
                onClick={() => {
                  setBatchCards(null);
                  setTimeout(() => window.print(), 80);
                }}
                disabled={!report}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
            </div>
          </div>

          {/* Batch Whole-Class Printable Preview Modal */}
          {batchCards && (
            <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                <p className="text-sm font-bold text-amber-950">
                  Batch Ready: {batchCards.length} Report Cards — Class {classRoman(classNum)}-{section}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-4 h-4" /> Print All {batchCards.length} Cards (PDF)
                  </button>
                  <button
                    onClick={() => setBatchCards(null)}
                    className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold cursor-pointer"
                  >
                    Close Batch
                  </button>
                </div>
              </div>
              <div className="space-y-6">
                {batchCards.map((rc) => (
                  <div key={rc.student.id} className="print-sheet bg-white rounded-2xl border-2 border-[#0f4c5c]/25 p-6 sm:p-8 break-after-page">
                    <div className="border-2 border-double border-[#0f4c5c] p-5 rounded-lg">
                      <div className="text-center border-b-2 border-amber-600/60 pb-3">
                        {rc.school.school_logo_data ? (
                          <img src={rc.school.school_logo_data} alt="" className="w-12 h-12 object-contain mx-auto mb-1" />
                        ) : (
                          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0f4c5c] text-amber-300 mb-1">
                            <GraduationCap className="w-5 h-5" />
                          </div>
                        )}
                        <h2 className="font-serif-doc text-xl font-bold text-[#0f4c5c] uppercase">{rc.school.school_name}</h2>
                        <p className="text-[11px] text-stone-500">{rc.school.address}</p>
                        <div className="mt-2 inline-block px-4 py-0.5 rounded-full bg-[#0f4c5c] text-amber-200 text-[10px] font-bold uppercase tracking-widest">
                          Progress Report — {rc.exam.name} ({rc.school.academic_year})
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2 py-3 text-xs border-b border-stone-200">
                        <div><span className="text-stone-500">Name:</span> <strong>{rc.student.full_name}</strong></div>
                        <div><span className="text-stone-500">Adm No:</span> <strong className="font-mono">{rc.student.admission_no}</strong></div>
                        <div><span className="text-stone-500">Class:</span> <strong>{classRoman(rc.student.class_num)}-{rc.student.section} (#{rc.student.roll_no})</strong></div>
                      </div>
                      <div className="overflow-x-auto my-3">
                      <table className="w-full border border-stone-300 text-xs min-w-[360px]">
                        <thead className="bg-[#0f4c5c] text-white">
                          <tr>
                            <th className="py-1.5 px-2 text-left">Subject</th>
                            <th className="py-1.5 px-2 text-center">Max</th>
                            <th className="py-1.5 px-2 text-center">Obtained</th>
                            <th className="py-1.5 px-2 text-center">Grade</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200">
                          {rc.subjects.map((sub: any) => (
                            <tr key={sub.subject_id}>
                              <td className="py-1.5 px-2 font-medium">{sub.subject_name}</td>
                              <td className="py-1.5 px-2 text-center">{sub.max_marks}</td>
                              <td className="py-1.5 px-2 text-center font-bold">{sub.is_absent ? 'AB' : (sub.marks_obtained ?? '—')}</td>
                              <td className="py-1.5 px-2 text-center font-bold text-[#0f4c5c]">{sub.grade}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-amber-50 font-bold border-t border-[#0f4c5c]">
                          <tr>
                            <td className="py-1.5 px-2">TOTAL ({rc.summary.result})</td>
                            <td className="py-1.5 px-2 text-center">{rc.summary.totalMax}</td>
                            <td className="py-1.5 px-2 text-center text-[#0f4c5c]">{rc.summary.totalObtained} ({rc.summary.percentage}%)</td>
                            <td className="py-1.5 px-2 text-center">{rc.summary.grade}</td>
                          </tr>
                        </tfoot>
                      </table>
                      </div>
                      <div className="flex justify-between text-[11px] pt-8">
                        <span className="border-t border-stone-400 pt-1 px-4">{rc.classTeacher} (Class Teacher)</span>
                        <span className="border-t border-stone-400 pt-1 px-4">Parent</span>
                        <span className="border-t border-stone-400 pt-1 px-4 font-bold text-[#0f4c5c]">{rc.school.principal_name} (Principal)</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {reportLoading ? (
            <LoadingState label="Generating report card..." />
          ) : report ? (
            <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
              {/* Printable A4 Report Card */}
              <div className="xl:col-span-3 print-sheet bg-white rounded-2xl border-2 border-[#0f4c5c]/25 shadow-sm p-6 sm:p-10 mx-auto w-full">
                <div className="border-2 border-double border-[#0f4c5c] p-5 sm:p-7 rounded-lg">
                  {/* Letterhead */}
                  <div className="text-center border-b-2 border-amber-600/60 pb-4">
                    {report.school.school_logo_data ? (
                      <img src={report.school.school_logo_data} alt="" className="w-14 h-14 object-contain mx-auto mb-2" />
                    ) : (
                      <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#0f4c5c] text-amber-300 mb-2">
                        <GraduationCap className="w-6 h-6" />
                      </div>
                    )}
                    <h2 className="font-serif-doc text-2xl sm:text-3xl font-bold text-[#0f4c5c] uppercase tracking-wide">
                      {report.school.school_name}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">{report.school.address}</p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Ph: {report.school.phone} • {report.school.email} • Affiliation: {report.school.affiliation_code}
                    </p>
                    <div className="mt-3 inline-block px-5 py-1 rounded-full bg-[#0f4c5c] text-amber-200 text-xs font-bold uppercase tracking-widest">
                      Progress Report — {report.exam.name} ({report.school.academic_year})
                    </div>
                  </div>

                  {/* Student Meta */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-2.5 gap-x-4 py-4 border-b border-stone-200 text-xs sm:text-sm">
                    <div><span className="text-stone-500">Student Name:</span> <strong className="text-stone-900">{report.student.full_name}</strong></div>
                    <div><span className="text-stone-500">Admission No:</span> <strong className="font-mono text-stone-900">{report.student.admission_no}</strong></div>
                    <div><span className="text-stone-500">Class / Sec:</span> <strong className="text-stone-900">{classRoman(report.student.class_num)} - {report.student.section}</strong></div>
                    <div><span className="text-stone-500">Guardian:</span> <strong className="text-stone-900">{report.student.guardian_name}</strong></div>
                    <div><span className="text-stone-500">Roll No:</span> <strong className="text-stone-900">{report.student.roll_no}</strong></div>
                    <div><span className="text-stone-500">Date of Birth:</span> <strong className="text-stone-900">{formatDate(report.student.dob)}</strong></div>
                  </div>

                  {/* Marks Table */}
                  <div className="my-5 overflow-x-auto">
                    <table className="w-full border border-stone-300 text-xs sm:text-sm">
                      <thead className="bg-[#0f4c5c] text-white">
                        <tr>
                          <th className="py-2.5 px-3 text-left border-r border-teal-700">Code</th>
                          <th className="py-2.5 px-3 text-left border-r border-teal-700">Subject</th>
                          <th className="py-2.5 px-3 text-center border-r border-teal-700">Max</th>
                          <th className="py-2.5 px-3 text-center border-r border-teal-700">Pass</th>
                          <th className="py-2.5 px-3 text-center border-r border-teal-700">Obtained</th>
                          <th className="py-2.5 px-3 text-center border-r border-teal-700">%</th>
                          <th className="py-2.5 px-3 text-center">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {report.subjects.map((sub: any) => (
                          <tr key={sub.subject_id} className="even:bg-stone-50/70">
                            <td className="py-2 px-3 font-mono text-xs text-stone-500 border-r border-stone-200">{sub.subject_code}</td>
                            <td className="py-2 px-3 font-medium text-stone-900 border-r border-stone-200">
                              {sub.subject_name} {sub.is_optional ? <span className="text-[10px] text-stone-400">(Opt)</span> : ''}
                            </td>
                            <td className="py-2 px-3 text-center border-r border-stone-200">{sub.max_marks}</td>
                            <td className="py-2 px-3 text-center text-stone-500 border-r border-stone-200">{sub.pass_marks}</td>
                            <td className="py-2 px-3 text-center font-bold border-r border-stone-200">
                              {sub.is_absent ? <span className="text-rose-700">AB</span> : (sub.marks_obtained ?? '—')}
                            </td>
                            <td className="py-2 px-3 text-center border-r border-stone-200">{sub.marks_obtained !== null ? `${sub.percentage}%` : '—'}</td>
                            <td className="py-2 px-3 text-center font-bold text-[#0f4c5c]">{sub.grade}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-amber-50 font-bold border-t-2 border-[#0f4c5c]">
                        <tr>
                          <td colSpan={2} className="py-2.5 px-3 border-r border-stone-200">GRAND TOTAL</td>
                          <td className="py-2.5 px-3 text-center border-r border-stone-200">{report.summary.totalMax}</td>
                          <td className="py-2.5 px-3 text-center border-r border-stone-200">—</td>
                          <td className="py-2.5 px-3 text-center text-[#0f4c5c] border-r border-stone-200">{report.summary.totalObtained}</td>
                          <td className="py-2.5 px-3 text-center text-[#0f4c5c] border-r border-stone-200">{report.summary.percentage}%</td>
                          <td className="py-2.5 px-3 text-center text-amber-800">{report.summary.grade}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mb-5">
                    <div className="p-2.5 rounded-lg bg-[#faf9f6] border border-stone-200">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500">Overall Result</p>
                      <p className={`text-sm font-bold mt-0.5 ${report.summary.result === 'PASS' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {report.summary.result}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#faf9f6] border border-stone-200">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500">Class Rank</p>
                      <p className="text-sm font-bold text-[#0f4c5c] mt-0.5">
                        {report.summary.rank} / {report.summary.classSize}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#faf9f6] border border-stone-200">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500">Attendance</p>
                      <p className="text-sm font-bold text-stone-900 mt-0.5">
                        {report.attendance.presentDays}/{report.attendance.totalDays} ({report.attendance.percentage}%)
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#faf9f6] border border-stone-200">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500">Conduct</p>
                      <p className="text-sm font-bold text-stone-900 mt-0.5">{report.remarks.conduct}</p>
                    </div>
                  </div>

                  {/* Teacher's Remark */}
                  <div className="p-3.5 rounded-lg border border-stone-200 bg-stone-50/70 text-xs sm:text-sm mb-8">
                    <span className="font-bold text-stone-700">Class Teacher’s Remark: </span>
                    <span className="italic font-serif-doc text-stone-800">
                      {report.remarks.teacher_remark || 'Sincere and hardworking student. Keep up the good effort.'}
                    </span>
                    {report.remarks.promoted_to && (
                      <p className="mt-1 font-semibold text-emerald-800">Promoted to: {report.remarks.promoted_to}</p>
                    )}
                  </div>

                  {/* Signatures */}
                  <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
                    <div>
                      <div className="border-t border-stone-400 pt-1.5 font-semibold text-stone-700">
                        {report.classTeacher}
                      </div>
                      <p className="text-[10px] text-stone-500">Class Teacher</p>
                    </div>
                    <div>
                      <div className="border-t border-stone-400 pt-1.5 font-semibold text-stone-700">
                        Parent / Guardian
                      </div>
                      <p className="text-[10px] text-stone-500">Signature</p>
                    </div>
                    <div>
                      <div className="border-t border-stone-400 pt-1.5 font-semibold text-[#0f4c5c]">
                        {report.school.principal_name}
                      </div>
                      <p className="text-[10px] text-stone-500">Principal</p>
                    </div>
                  </div>

                  <p className="mt-6 pt-3 border-t border-dashed border-stone-200 text-center text-[10px] text-stone-400">
                    Grading Scale: A1 (91–100%) • A2 (81–90%) • B1 (71–80%) • B2 (61–70%) • C1 (51–60%) • C2 (41–50%) • D (Pass–40%) • E (Needs Improvement)
                  </p>
                </div>
              </div>

              {/* Side editor for remarks (hidden when printing) */}
              {canEdit && (
                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 no-print">
                  <h4 className="font-bold text-stone-900 text-sm">Customize Remarks</h4>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">Conduct</label>
                    <select
                      value={remarkDraft.conduct}
                      onChange={(e) => setRemarkDraft({ ...remarkDraft, conduct: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                    >
                      <option>Exemplary</option>
                      <option>Very Good</option>
                      <option>Good</option>
                      <option>Satisfactory</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">Teacher’s Remark</label>
                    <textarea
                      rows={4}
                      value={remarkDraft.teacher_remark}
                      onChange={(e) => setRemarkDraft({ ...remarkDraft, teacher_remark: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">Promoted To (Optional)</label>
                    <input
                      value={remarkDraft.promoted_to}
                      onChange={(e) => setRemarkDraft({ ...remarkDraft, promoted_to: e.target.value })}
                      placeholder={`e.g. Class ${classRoman(Math.min(12, classNum + 1))}`}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <button
                    onClick={saveRemarks}
                    className="w-full py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold cursor-pointer"
                  >
                    Save Remarks
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 py-14 text-center text-stone-500 text-sm">
              Select a student to preview their printable report card.
            </div>
          )}
        </div>
      )}

      {/* MARKS ENTRY TAB */}
      {tab === 'marks' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
            <select value={selectedExamId} onChange={(e) => setSelectedExamId(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-medium">
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
            </select>
            <select value={classNum} onChange={(e) => setClassNum(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)}</option>
              ))}
            </select>
            <select value={section} onChange={(e) => setSection(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
              {sections.map((s) => <option key={s} value={s}>Sec {s}</option>)}
            </select>
            {classNum >= 11 && (
              <select value={stream} onChange={(e) => setStream(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
                <option value="Science">Science</option>
                <option value="Commerce">Commerce</option>
                <option value="Arts">Arts</option>
              </select>
            )}
            <select value={subjectId} onChange={(e) => setSubjectId(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white min-w-[180px]">
              {subjects.map((sub) => <option key={sub.id} value={sub.id}>{sub.name}</option>)}
            </select>
            {canEdit && (
              <button
                onClick={saveMarks}
                disabled={savingMarks || !entries.length}
                className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" /> {savingMarks ? 'Saving...' : 'Save Marks'}
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            {sheet && (
              <div className="px-5 py-3 bg-[#faf9f6] border-b border-stone-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700">
                  {sheet.exam.name} • {sheet.subject.name} • Class {classRoman(classNum)}-{section}
                </span>
                <Badge tone="teal">Max Marks: {sheet.maxMarks}</Badge>
              </div>
            )}
            {entries.length === 0 ? (
              <div className="py-12 text-center text-sm text-stone-500">No students found for this selection.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                    <tr>
                      <th className="py-3 px-4 text-left w-16">Roll</th>
                      <th className="py-3 px-3 text-left">Student</th>
                      <th className="py-3 px-3 text-center w-36">Marks / {sheet?.maxMarks ?? 100}</th>
                      <th className="py-3 px-3 text-center w-24">Absent</th>
                      <th className="py-3 px-3 text-center w-24">Percent</th>
                      <th className="py-3 px-4 text-left">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {entries.map((e, idx) => {
                      const maxM = sheet?.maxMarks || 100;
                      const pct = !e.is_absent && e.marks_obtained !== '' ? Math.round((Number(e.marks_obtained) / maxM) * 1000) / 10 : null;
                      return (
                        <tr key={e.student_id} className="hover:bg-stone-50/70">
                          <td className="py-2.5 px-4 font-bold text-stone-500">#{e.roll_no}</td>
                          <td className="py-2.5 px-3 font-semibold text-stone-900">{e.full_name}</td>
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="number"
                              min={0}
                              max={maxM}
                              disabled={!canEdit || e.is_absent}
                              value={e.is_absent ? '' : e.marks_obtained}
                              onChange={(ev) => {
                                const val = ev.target.value;
                                setEntries((prev) => prev.map((x, i) => (i === idx ? { ...x, marks_obtained: val } : x)));
                              }}
                              className="w-24 text-center px-2 py-1.5 rounded-lg border border-stone-300 font-semibold disabled:bg-stone-100"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={e.is_absent}
                              onChange={(ev) =>
                                setEntries((prev) => prev.map((x, i) => (i === idx ? { ...x, is_absent: ev.target.checked } : x)))
                              }
                              className="w-4 h-4 accent-rose-600 cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {e.is_absent ? <Badge tone="rose">AB</Badge> : pct !== null ? <Badge tone={pct >= 70 ? 'emerald' : pct >= 33 ? 'amber' : 'rose'}>{pct}%</Badge> : '—'}
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              disabled={!canEdit}
                              value={e.remarks}
                              onChange={(ev) =>
                                setEntries((prev) => prev.map((x, i) => (i === idx ? { ...x, remarks: ev.target.value } : x)))
                              }
                              placeholder="Optional note"
                              className="w-full max-w-xs px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXAM SCHEDULE TAB */}
      {tab === 'exams' && (
        <div className="space-y-4">
          {canEdit && (
            <div className="flex justify-end">
              <button
                onClick={() => setExamModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Schedule New Exam
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {exams.map((ex) => (
              <div key={ex.id} className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-stone-900 font-display">{ex.name}</h3>
                    <p className="text-xs text-stone-500 mt-0.5">{ex.term} • Session {ex.academic_year}</p>
                  </div>
                  <Badge tone={ex.status === 'published' ? 'emerald' : ex.status === 'ongoing' ? 'amber' : 'sky'}>
                    {ex.status}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs bg-[#faf9f6] rounded-xl p-3 border border-stone-200/70">
                  <div><span className="text-stone-400 block">Dates</span><strong>{formatDate(ex.start_date)}</strong></div>
                  <div><span className="text-stone-400 block">Max Marks</span><strong>{ex.max_marks_override || 100}</strong></div>
                  <div><span className="text-stone-400 block">Graded</span><strong>{ex.students_graded || 0} students</strong></div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => { setSelectedExamId(ex.id); setTab('marks'); }}
                    className="flex-1 py-2 rounded-xl border border-stone-300 text-xs font-semibold hover:bg-stone-50 cursor-pointer"
                  >
                    Enter Marks
                  </button>
                  <button
                    onClick={() => { setSelectedExamId(ex.id); setTab('reports'); }}
                    className="flex-1 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-semibold hover:bg-[#0c3f4d] cursor-pointer"
                  >
                    Report Cards
                  </button>
                  {user.role === 'admin' && (
                    <button
                      onClick={() => setDeleteTarget(ex)}
                      title="Delete exam"
                      className="p-2 rounded-xl border border-stone-200 text-stone-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={examModal} onClose={() => setExamModal(false)} title="Schedule New Examination" maxWidth="max-w-md">
        <form onSubmit={createExam} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Exam Name *</label>
            <input required value={newExam.name} onChange={(e) => setNewExam({ ...newExam, name: e.target.value })} placeholder="e.g. Pre-Board Examination" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Term</label>
              <select value={newExam.term} onChange={(e) => setNewExam({ ...newExam, term: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option>Term 1</option><option>Term 2</option><option>Annual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Max Marks</label>
              <input type="number" value={newExam.max_marks_override} onChange={(e) => setNewExam({ ...newExam, max_marks_override: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Start Date</label>
              <input type="date" value={newExam.start_date} onChange={(e) => setNewExam({ ...newExam, start_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Status</label>
              <select value={newExam.status} onChange={(e) => setNewExam({ ...newExam, status: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option value="upcoming">Upcoming</option><option value="ongoing">Ongoing</option><option value="published">Published</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setExamModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white font-semibold cursor-pointer">Create Exam</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete Exam "${deleteTarget.name}"?` : ''}
        message="Permanently deletes this exam along with all entered marks and report card remarks."
        confirmLabel="Delete Exam"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const ex = deleteTarget;
          setDeleteTarget(null);
          try {
            await api(`/api/exams/${ex.id}`, { method: 'DELETE' });
            notify('success', `Deleted ${ex.name}`);
            loadExams();
          } catch (err: any) {
            notify('error', err.message);
          }
        }}
      />
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  List,
  Lock,
  Phone,
  Printer,
  Receipt,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Wallet,
  X,
  AlertTriangle,
  MapPin,
  Droplets,
  UserCheck,
  FileText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { SchoolSettings, Student } from '../types';
import { amountToWords, classRoman, formatCurrency, formatDate, getInitials } from '../utils';
import { Badge, Modal, StatCard } from './ui';
import { useTheme } from '../theme';

function subjectGrade(pct: number) {
  if (pct >= 91) return { grade: 'A1', tone: 'emerald' as const, bar: 'bg-emerald-500' };
  if (pct >= 81) return { grade: 'A2', tone: 'emerald' as const, bar: 'bg-emerald-500' };
  if (pct >= 71) return { grade: 'B1', tone: 'teal' as const, bar: 'bg-teal-500' };
  if (pct >= 61) return { grade: 'B2', tone: 'teal' as const, bar: 'bg-teal-500' };
  if (pct >= 51) return { grade: 'C1', tone: 'sky' as const, bar: 'bg-sky-500' };
  if (pct >= 41) return { grade: 'C2', tone: 'amber' as const, bar: 'bg-amber-500' };
  if (pct >= 33) return { grade: 'D', tone: 'amber' as const, bar: 'bg-amber-500' };
  return { grade: 'E', tone: 'rose' as const, bar: 'bg-rose-500' };
}

/* =====================================================================
   1. SMART EXAM RESULTS HUB
   ===================================================================== */
export function SmartResultsView({
  results,
  student,
  school,
}: {
  results: any[];
  student: Student;
  school: SchoolSettings | null;
}) {
  const { isDark } = useTheme();
  const [printExam, setPrintExam] = useState<any>(null);

  const analytics = useMemo(() => {
    if (!results.length) return null;
    const avgPct = Math.round((results.reduce((s, r) => s + Number(r.percentage || 0), 0) / results.length) * 10) / 10;
    const bestExam = [...results].sort((a, b) => Number(b.percentage) - Number(a.percentage))[0];

    const subMap = new Map<string, { sum: number; max: number }>();
    for (const r of results) {
      for (const m of r.marks || []) {
        if (m.is_absent) continue;
        const cur = subMap.get(m.subject_name) || { sum: 0, max: 0 };
        cur.sum += Number(m.marks_obtained || 0);
        cur.max += Number(m.max_marks || 0);
        subMap.set(m.subject_name, cur);
      }
    }
    let topSub = { name: '—', pct: 0 };
    for (const [name, v] of subMap.entries()) {
      const pct = v.max > 0 ? Math.round((v.sum / v.max) * 1000) / 10 : 0;
      if (pct >= topSub.pct) topSub = { name, pct };
    }

    const trend = [...results].reverse().map((r) => ({
      name: r.exam.name.length > 14 ? `${r.exam.name.slice(0, 12)}…` : r.exam.name,
      fullName: r.exam.name,
      percentage: Number(r.percentage || 0),
    }));

    return { avgPct, bestExam, topSub, trend };
  }, [results]);

  if (results.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center space-y-2">
        <Award className="w-10 h-10 text-stone-300 mx-auto" />
        <p className="text-sm font-semibold text-stone-700">No exam results published yet</p>
        <p className="text-xs text-stone-400">Once your teacher publishes exam marks, your smart report cards will appear here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Overview */}
      {analytics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <StatCard label="Overall Average" value={`${analytics.avgPct}%`} sub={`Grade ${subjectGrade(analytics.avgPct).grade}`} icon={TrendingUp} accent="teal" />
          <StatCard label="Best Exam" value={`${analytics.bestExam.percentage}%`} sub={analytics.bestExam.exam.name} icon={Trophy} accent="amber" />
          <StatCard label="Exams Published" value={results.length} sub={`Session ${school?.academic_year || '2026-27'}`} icon={Award} accent="emerald" />
          <StatCard label="Strongest Subject" value={`${analytics.topSub.pct}%`} sub={analytics.topSub.name} icon={Sparkles} accent="teal" />
        </div>
      )}

      {/* Visual Performance Trend Chart */}
      {analytics && analytics.trend.length >= 2 && (
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <div className="mb-3">
            <h3 className="font-bold text-stone-900 font-display text-sm sm:text-base">Performance Trend</h3>
            <p className="text-xs text-stone-500">Your overall percentage across published exams</p>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#24353e' : '#e7e5e4'} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: isDark ? '#9fb4bd' : '#57534e' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: isDark ? '#9fb4bd' : '#57534e' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(45,212,191,0.08)' : 'rgba(15,76,92,0.06)' }}
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: isDark ? '#314650' : '#e7e5e4',
                    backgroundColor: isDark ? '#121c21' : '#ffffff',
                    color: isDark ? '#edf3f5' : '#1c1917',
                    fontSize: 12,
                  }}
                  formatter={(v: any) => [`${v}%`, 'Score']}
                />
                <Bar dataKey="percentage" fill={isDark ? '#2dd4bf' : '#0f4c5c'} radius={[8, 8, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Smart Report Cards */}
      <div className="space-y-5">
        {results.map((r) => {
          const examMeta = subjectGrade(Number(r.percentage || 0));
          const passCount = r.marks.filter((m: any) => !m.is_absent && m.max_marks > 0 && (m.marks_obtained / m.max_marks) * 100 >= 33).length;
          return (
            <div key={r.exam.id} className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
              <div className="px-5 py-4 bg-gradient-to-r from-[#0c3945] via-[#0f4c5c] to-[#145b68] text-white flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold font-display text-lg leading-tight">{r.exam.name}</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 text-amber-200">
                      {r.exam.term}
                    </span>
                  </div>
                  <p className="text-xs text-teal-100/85 mt-1">
                    Session {r.exam.academic_year} • Total: <strong className="text-white">{r.obtained} / {r.maxTotal}</strong> • Passed {passCount}/{r.marks.length} subjects
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-2xl font-extrabold font-display text-amber-300 leading-none">{r.percentage}%</p>
                    <p className="text-[11px] font-semibold text-teal-100 mt-1">
                      Grade {r.grade} • {r.conduct || 'Good'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintExam(r)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold cursor-pointer no-print"
                  >
                    <Printer className="w-3.5 h-3.5" /> Report
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[540px]">
                  <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                    <tr>
                      <th className="py-2.5 px-5 text-left">Subject</th>
                      <th className="py-2.5 px-3 text-left w-44">Performance</th>
                      <th className="py-2.5 px-3 text-center">Obtained</th>
                      <th className="py-2.5 px-3 text-center">%</th>
                      <th className="py-2.5 px-5 text-right">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {r.marks.map((m: any) => {
                      const pct = !m.is_absent && m.max_marks > 0 ? Math.round((m.marks_obtained / m.max_marks) * 100) : 0;
                      const gm = m.is_absent ? { grade: 'AB', tone: 'rose' as const, bar: 'bg-rose-500' } : subjectGrade(pct);
                      return (
                        <tr key={m.id} className="hover:bg-stone-50/70 transition-colors">
                          <td className="py-3 px-5 font-semibold text-stone-900">{m.subject_name}</td>
                          <td className="py-3 px-3">
                            <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                              <div className={`h-full rounded-full transition-all ${gm.bar}`} style={{ width: `${m.is_absent ? 0 : pct}%` }} />
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-xs">
                            {m.is_absent ? (
                              <span className="text-rose-700 font-bold">Absent</span>
                            ) : (
                              <>
                                <strong className="text-stone-900 text-sm">{m.marks_obtained}</strong>
                                <span className="text-stone-400"> / {m.max_marks}</span>
                              </>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center text-xs font-bold text-[#0f4c5c]">
                            {m.is_absent ? '—' : `${pct}%`}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <Badge tone={gm.tone}>{gm.grade}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-5 py-3 bg-[#faf9f6] border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-stone-600">
                  {r.remark ? (
                    <>
                      <strong className="text-stone-800">Teacher’s Remark:</strong> <span className="italic">“{r.remark}”</span>
                    </>
                  ) : (
                    <span className="text-stone-400">Conduct: {r.conduct || 'Good'}</span>
                  )}
                </div>
                <Badge tone={examMeta.tone}>
                  {Number(r.percentage) >= 33 ? 'Passed' : 'Needs Improvement'} • {r.percentage}%
                </Badge>
              </div>
            </div>
          );
        })}
      </div>

      {/* Printable Report Card Modal */}
      <Modal
        open={Boolean(printExam)}
        onClose={() => setPrintExam(null)}
        title="Printable Report Card"
        subtitle={printExam ? `${printExam.exam.name} • ${student.full_name}` : ''}
        maxWidth="max-w-2xl"
        printable
      >
        {printExam && (
          <div className="space-y-4">
            <div className="print-sheet bg-white rounded-xl border-2 border-[#0f4c5c]/30 p-6 text-stone-900 space-y-4">
              <div className="text-center border-b-2 border-amber-500/60 pb-3">
                {school?.school_logo_data ? (
                  <img src={school.school_logo_data} alt="" className="w-12 h-12 object-contain mx-auto mb-1" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#0f4c5c] text-amber-300 flex items-center justify-center mx-auto mb-1">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                )}
                <h2 className="font-serif-doc text-xl font-bold text-[#0f4c5c] uppercase">{school?.school_name || 'SRM Public School'}</h2>
                <p className="text-[11px] text-stone-500">{school?.address}</p>
                <span className="inline-block mt-2 px-3 py-0.5 rounded-full bg-[#0f4c5c] text-amber-200 text-[10px] font-bold uppercase tracking-widest">
                  Student Progress Report — {printExam.exam.name}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs border-b border-stone-200 pb-3">
                <div><span className="text-stone-500">Student:</span> <strong>{student.full_name}</strong></div>
                <div><span className="text-stone-500">Adm No:</span> <strong className="font-mono">{student.admission_no}</strong></div>
                <div><span className="text-stone-500">Class:</span> <strong>{classRoman(student.class_num)}-{student.section} (#{student.roll_no})</strong></div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border border-stone-300">
                  <thead className="bg-[#0f4c5c] text-white">
                    <tr>
                      <th className="py-2 px-3 text-left">Subject</th>
                      <th className="py-2 px-2 text-center">Max</th>
                      <th className="py-2 px-2 text-center">Obtained</th>
                      <th className="py-2 px-2 text-center">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {printExam.marks.map((m: any) => {
                      const pct = !m.is_absent && m.max_marks > 0 ? Math.round((m.marks_obtained / m.max_marks) * 100) : 0;
                      return (
                        <tr key={m.id}>
                          <td className="py-2 px-3 font-medium">{m.subject_name}</td>
                          <td className="py-2 px-2 text-center">{m.max_marks}</td>
                          <td className="py-2 px-2 text-center font-bold">{m.is_absent ? 'AB' : m.marks_obtained}</td>
                          <td className="py-2 px-2 text-center font-bold text-[#0f4c5c]">{m.is_absent ? 'AB' : subjectGrade(pct).grade}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-amber-50 font-bold border-t border-[#0f4c5c]">
                    <tr>
                      <td className="py-2 px-3">TOTAL</td>
                      <td className="py-2 px-2 text-center">{printExam.maxTotal}</td>
                      <td className="py-2 px-2 text-center text-[#0f4c5c]">{printExam.obtained} ({printExam.percentage}%)</td>
                      <td className="py-2 px-2 text-center">{printExam.grade}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {printExam.remark && (
                <p className="text-xs italic text-stone-700 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2">
                  Remark: {printExam.remark}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer">
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* =====================================================================
   2. SMART INTERACTIVE ATTENDANCE CALENDAR
   ===================================================================== */
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SmartAttendanceView({ attData }: { attData: any }) {
  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const initialMonth = useMemo(() => {
    const latest = attData?.records?.[0]?.date;
    if (latest && /^\d{4}-\d{2}/.test(latest)) {
      const [y, m] = latest.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [attData]);

  const [cursor, setCursor] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState<string>(attData?.records?.[0]?.date || todayStr);
  const [view, setView] = useState<'calendar' | 'list'>('calendar');

  const recordMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of attData?.records || []) map.set(r.date, r);
    return map;
  }, [attData]);

  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;

  const monthRecords = useMemo(
    () => (attData?.records || []).filter((r: any) => String(r.date).startsWith(monthPrefix)),
    [attData, monthPrefix]
  );

  const monthStats = useMemo(() => {
    const p = monthRecords.filter((r: any) => r.status === 'present').length;
    const a = monthRecords.filter((r: any) => r.status === 'absent').length;
    const l = monthRecords.filter((r: any) => r.status === 'late').length;
    const e = monthRecords.filter((r: any) => r.status === 'excused').length;
    const total = monthRecords.length;
    const pct = total > 0 ? Math.round(((p + l) / total) * 100) : 0;
    return { p, a, l, e, total, pct };
  }, [monthRecords]);

  const cells = useMemo(() => {
    const firstDay = new Date(cursor.year, cursor.month, 1).getDay();
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const list: { date: string | null; day: number; isSun: boolean }[] = [];
    for (let i = 0; i < firstDay; i++) list.push({ date: null, day: 0, isSun: false });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(cursor.year, cursor.month, d).getDay();
      list.push({ date: dateStr, day: d, isSun: dow === 0 });
    }
    return list;
  }, [cursor]);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const selectedRecord = recordMap.get(selectedDate) || null;
  const overallPct = Number(attData?.summary?.percentage || 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Overall Rate" value={`${overallPct}%`} sub={overallPct >= 75 ? 'Above 75% target' : 'Below 75% target'} icon={CalendarCheck} accent={overallPct >= 75 ? 'teal' : 'rose'} />
        <StatCard label="Present" value={attData.summary.present} sub={`${monthStats.p} this month`} icon={CheckCircle2} accent="emerald" />
        <StatCard label="Absent" value={attData.summary.absent} sub={`${monthStats.a} this month`} icon={X} accent="rose" />
        <StatCard label="Late" value={attData.summary.late} sub={`${monthStats.l} this month`} icon={Clock} accent="amber" />
      </div>

      {/* Attendance Target Progress Strip */}
      <div className="bg-white rounded-2xl border border-stone-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-stone-800">Annual Attendance Standing</span>
            <span className={`font-bold ${overallPct >= 75 ? 'text-emerald-700' : 'text-rose-700'}`}>{overallPct}% / 75% req.</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden relative">
            <div className={`h-full rounded-full transition-all ${overallPct >= 75 ? 'bg-emerald-500' : overallPct >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${Math.min(100, overallPct)}%` }} />
            <div aria-hidden="true" className="absolute top-0 bottom-0 left-[75%] w-0.5 bg-stone-500/60" />
          </div>
        </div>
        <div className="inline-flex items-center p-1 rounded-xl bg-stone-100 border border-stone-200 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setView('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              view === 'calendar' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-500'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" /> Calendar
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              view === 'list' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-500'
            }`}
          >
            <List className="w-3.5 h-3.5" /> List
          </button>
        </div>
      </div>

      {/* Calendar / Month Header + Body */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-[#faf9f6] border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="w-8 h-8 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-stone-700 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h3 className="font-display font-bold text-stone-900 text-sm sm:text-base min-w-[140px] text-center">
                {MONTH_NAMES[cursor.month]} {cursor.year}
              </h3>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="w-8 h-8 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-stone-700 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-teal-50 text-[#0f4c5c] border border-teal-200">
                {monthStats.total > 0 ? `${monthStats.pct}% this month` : 'No records'}
              </span>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCursor({ year: now.getFullYear(), month: now.getMonth() });
                  setSelectedDate(todayStr);
                }}
                className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-[11px] font-semibold text-stone-600 cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>

          {view === 'calendar' ? (
            <div className="p-3 sm:p-5 space-y-4">
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center">
                {WEEKDAYS.map((w, idx) => (
                  <div key={w} className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider py-1 ${idx === 0 ? 'text-rose-600' : 'text-stone-400'}`}>
                    {w}
                  </div>
                ))}

                {cells.map((c, idx) => {
                  if (!c.date) return <div key={`blank-${idx}`} className="aspect-square" />;
                  const rec = recordMap.get(c.date);
                  const isToday = c.date === todayStr;
                  const isSelected = c.date === selectedDate;
                  const style = !rec
                    ? c.isSun
                      ? 'bg-stone-50/60 border-stone-100 text-stone-400 dark:bg-white/[0.02] dark:border-white/5 dark:text-stone-500'
                      : 'bg-white border-stone-200/80 text-stone-600 hover:border-[#0f4c5c]/40'
                    : rec.status === 'present'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-500/20 dark:border-emerald-400/35 dark:text-emerald-200'
                    : rec.status === 'absent'
                    ? 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-500/20 dark:border-rose-400/35 dark:text-rose-200'
                    : rec.status === 'late'
                    ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-500/20 dark:border-amber-400/35 dark:text-amber-200'
                    : 'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-500/20 dark:border-sky-400/35 dark:text-sky-200';

                  const dotColor = !rec
                    ? ''
                    : rec.status === 'present'
                    ? 'bg-emerald-500'
                    : rec.status === 'absent'
                    ? 'bg-rose-500'
                    : rec.status === 'late'
                    ? 'bg-amber-500'
                    : 'bg-sky-500';

                  return (
                    <button
                      key={c.date}
                      type="button"
                      onClick={() => setSelectedDate(c.date!)}
                      className={`relative aspect-square rounded-xl border flex flex-col items-center justify-center gap-0.5 text-xs sm:text-sm font-bold transition cursor-pointer ${style} ${
                        isToday ? 'ring-2 ring-[#0f4c5c] dark:ring-teal-400' : ''
                      } ${isSelected ? 'scale-[1.03] shadow-md ring-2 ring-amber-400' : ''}`}
                    >
                      <span>{c.day}</span>
                      {dotColor && <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-3 border-t border-stone-100 text-[11px] font-medium text-stone-500">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Present</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Absent</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Late</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Excused</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full border-2 border-[#0f4c5c] dark:border-teal-400" /> Today</span>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-stone-100 max-h-[420px] overflow-y-auto">
              {monthRecords.length === 0 ? (
                <div className="py-12 text-center text-xs text-stone-400">No attendance marked in {MONTH_NAMES[cursor.month]} {cursor.year}.</div>
              ) : (
                monthRecords.map((r: any) => (
                  <button
                    key={r.date}
                    type="button"
                    onClick={() => setSelectedDate(r.date)}
                    className={`w-full px-5 py-3 flex items-center justify-between text-left text-sm hover:bg-stone-50 cursor-pointer ${
                      selectedDate === r.date ? 'bg-teal-50/40' : ''
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-stone-900">{formatDate(r.date)}</p>
                      {r.note && <p className="text-[11px] text-stone-500">{r.note}</p>}
                    </div>
                    <Badge tone={r.status === 'present' ? 'emerald' : r.status === 'absent' ? 'rose' : r.status === 'excused' ? 'sky' : 'amber'}>
                      {r.status}
                    </Badge>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right Side: Selected Day Details + Monthly Summary */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">Selected Date</p>
            <div>
              <h4 className="font-display font-bold text-lg text-stone-900">{formatDate(selectedDate)}</h4>
              <p className="text-xs text-stone-500">
                {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long' })}
              </p>
            </div>
            {selectedRecord ? (
              <div className="pt-2 border-t border-stone-100 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-500">Status</span>
                  <Badge tone={selectedRecord.status === 'present' ? 'emerald' : selectedRecord.status === 'absent' ? 'rose' : selectedRecord.status === 'excused' ? 'sky' : 'amber'}>
                    {selectedRecord.status.toUpperCase()}
                  </Badge>
                </div>
                {selectedRecord.note && (
                  <div className="text-xs bg-[#faf9f6] rounded-xl p-3 border border-stone-200 text-stone-700">
                    <span className="text-[10px] font-bold uppercase text-stone-400 block mb-0.5">Note</span>
                    {selectedRecord.note}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-stone-400 pt-2 border-t border-stone-100">
                {new Date(`${selectedDate}T00:00:00`).getDay() === 0
                  ? 'Sunday — Weekly school holiday.'
                  : 'No attendance record logged for this day.'}
              </p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
            <p className="text-xs font-bold text-stone-900 font-display">{MONTH_NAMES[cursor.month]} Summary</p>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl p-3 bg-emerald-50 border border-emerald-200">
                <p className="text-emerald-800 font-semibold">Present</p>
                <p className="text-xl font-bold text-emerald-900 mt-0.5">{monthStats.p}</p>
              </div>
              <div className="rounded-xl p-3 bg-rose-50 border border-rose-200">
                <p className="text-rose-800 font-semibold">Absent</p>
                <p className="text-xl font-bold text-rose-900 mt-0.5">{monthStats.a}</p>
              </div>
              <div className="rounded-xl p-3 bg-amber-50 border border-amber-200">
                <p className="text-amber-800 font-semibold">Late</p>
                <p className="text-xl font-bold text-amber-900 mt-0.5">{monthStats.l}</p>
              </div>
              <div className="rounded-xl p-3 bg-sky-50 border border-sky-200">
                <p className="text-sky-800 font-semibold">Excused</p>
                <p className="text-xl font-bold text-sky-900 mt-0.5">{monthStats.e}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   3. SMART FEES & RECEIPTS CENTER
   ===================================================================== */
export function SmartFeesView({
  feeData,
  student,
  school,
  sym,
}: {
  feeData: any;
  student: Student;
  school: SchoolSettings | null;
  sym: string;
}) {
  const [receipt, setReceipt] = useState<any>(null);
  const billed = Number(feeData.totalBilled || 0);
  const paid = Number(feeData.totalPaid || 0);
  const balance = Number(feeData.balance || 0);
  const pctPaid = billed > 0 ? Math.min(100, Math.round((paid / billed) * 1000) / 10) : 100;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <StatCard label="Total Billed" value={formatCurrency(billed, sym)} sub={feeData.totalDiscounts > 0 ? `Includes ${formatCurrency(feeData.totalDiscounts, sym)} discount` : 'Net academic fee'} icon={Wallet} accent="teal" />
        <StatCard label="Total Paid" value={formatCurrency(paid, sym)} sub={`${feeData.payments?.length || 0} receipt${feeData.payments?.length === 1 ? '' : 's'}`} icon={CheckCircle2} accent="emerald" />
        <StatCard label="Balance Due" value={formatCurrency(balance, sym)} sub={balance > 0 ? 'Pending at school office' : 'All cleared!'} icon={Receipt} accent={balance > 0 ? 'rose' : 'emerald'} />
      </div>

      {/* Payment Progress Card */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-stone-900 font-display text-sm sm:text-base">Fee Clearance Progress</h3>
            <p className="text-xs text-stone-500">
              {formatCurrency(paid, sym)} paid of {formatCurrency(billed, sym)}
            </p>
          </div>
          <Badge tone={balance > 0 ? 'amber' : 'emerald'}>
            {balance > 0 ? `${pctPaid}% Paid • Due ${formatCurrency(balance, sym)}` : '100% Cleared'}
          </Badge>
        </div>
        <div className="h-3 w-full rounded-full bg-stone-100 overflow-hidden">
          <div className={`h-full rounded-full transition-all ${balance > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pctPaid}%` }} />
        </div>

        {(feeData.totalDiscounts > 0 || feeData.totalFines > 0) && (
          <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
            {feeData.totalDiscounts > 0 && <Badge tone="emerald">Concession / Discount: −{formatCurrency(feeData.totalDiscounts, sym)}</Badge>}
            {feeData.totalFines > 0 && <Badge tone="rose">Late Fine: +{formatCurrency(feeData.totalFines, sym)}</Badge>}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {/* Payment History */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <div className="px-5 py-3.5 bg-[#faf9f6] border-b border-stone-200 flex items-center justify-between">
            <h3 className="font-bold text-sm text-stone-900 font-display">Payment History & Receipts</h3>
            <span className="text-[11px] text-stone-500">{feeData.payments.length} transactions</span>
          </div>
          {feeData.payments.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400">No fee payments recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[460px]">
                <thead className="border-b border-stone-100 text-[11px] uppercase text-stone-400 text-left">
                  <tr>
                    <th className="py-2.5 px-5">Receipt No</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-5 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {feeData.payments.map((p: any) => (
                    <tr key={p.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-5 font-mono text-xs font-bold text-[#0f4c5c]">{p.receipt_no}</td>
                      <td className="py-3 px-3 text-xs text-stone-600">{formatDate(p.payment_date)}</td>
                      <td className="py-3 px-3"><Badge tone="stone">{p.payment_mode}</Badge></td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-700">{formatCurrency(p.amount_paid, sym)}</td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setReceipt(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:border-[#0f4c5c] text-xs font-semibold text-[#0f4c5c] cursor-pointer"
                        >
                          <Printer className="w-3 h-3" /> Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Invoices & Adjustments Sidebar */}
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <div className="px-5 py-3.5 bg-[#faf9f6] border-b border-stone-200 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#0f4c5c]" />
            <h3 className="font-bold text-sm text-stone-900 font-display">Fee Breakdown</h3>
          </div>
          <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
            {(feeData.invoices || []).length === 0 && (feeData.adjustments || []).length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-400 px-4">Fee invoices will appear here once generated by the office.</div>
            ) : (
              <>
                {(feeData.invoices || []).map((inv: any) => (
                  <div key={`inv-${inv.id}`} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-800 truncate">{inv.fee_head}</p>
                      <p className="text-[11px] text-stone-400">{inv.period_label || `Due ${formatDate(inv.due_date)}`}</p>
                    </div>
                    <strong className="text-stone-900 shrink-0">{formatCurrency(inv.amount, sym)}</strong>
                  </div>
                ))}
                {(feeData.adjustments || []).map((adj: any) => (
                  <div key={`adj-${adj.id}`} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-800 truncate">{adj.label}</p>
                      <p className="text-[11px] text-stone-400 capitalize">{adj.adj_type} • {formatDate(adj.adj_date)}</p>
                    </div>
                    <strong className={adj.adj_type === 'discount' ? 'text-emerald-700' : 'text-rose-700'}>
                      {adj.adj_type === 'discount' ? '−' : '+'}{formatCurrency(adj.amount, sym)}
                    </strong>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Printable Fee Receipt Modal */}
      <Modal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title="Official Fee Receipt"
        subtitle={receipt ? `${receipt.receipt_no} • ${formatDate(receipt.payment_date)}` : ''}
        maxWidth="max-w-xl"
        printable
      >
        {receipt && (
          <div className="space-y-4">
            <div className="print-sheet bg-white rounded-xl border-2 border-[#0f4c5c]/25 p-6 text-stone-900 space-y-4">
              <div className="flex items-start justify-between border-b-2 border-[#0f4c5c] pb-3 gap-2">
                <div>
                  <h2 className="font-serif-doc text-lg font-bold text-[#0f4c5c] uppercase">{school?.school_name || 'SRM Public School'}</h2>
                  <p className="text-[11px] text-stone-500">{school?.address}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-mono font-bold text-[#0f4c5c]">{receipt.receipt_no}</p>
                  <p className="text-stone-500">{formatDate(receipt.payment_date)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-stone-500">Student:</span> <strong>{student.full_name}</strong></div>
                <div><span className="text-stone-500">Adm No:</span> <strong className="font-mono">{student.admission_no}</strong></div>
                <div><span className="text-stone-500">Class:</span> <strong>{classRoman(student.class_num)}-{student.section}</strong></div>
                <div><span className="text-stone-500">Mode:</span> <strong>{receipt.payment_mode}</strong></div>
              </div>
              <div className="rounded-lg bg-stone-50 border border-stone-200 p-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-700">Amount Paid</span>
                <strong className="text-lg text-[#0f4c5c]">{formatCurrency(receipt.amount_paid, sym)}</strong>
              </div>
              <p className="text-[11px] text-stone-600 italic">In words: {amountToWords(receipt.amount_paid)}</p>
            </div>
            <div className="flex justify-end no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer">
                <Printer className="w-4 h-4" /> Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* =====================================================================
   4. SMART DIGITAL PROFILE & ID CARD
   ===================================================================== */
export function SmartProfileView({
  student,
  school,
  pwForm,
  setPwForm,
  pwMsg,
  onChangePassword,
}: {
  student: Student;
  school: SchoolSettings | null;
  pwForm: { currentPassword: string; newPassword: string };
  setPwForm: React.Dispatch<React.SetStateAction<{ currentPassword: string; newPassword: string }>>;
  pwMsg: { type: 'ok' | 'err'; text: string } | null;
  onChangePassword: (e: React.FormEvent) => void;
}) {
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const pwStrength = useMemo(() => {
    const p = pwForm.newPassword;
    if (!p) return { score: 0, label: '', color: '' };
    let score = 0;
    if (p.length >= 6) score++;
    if (p.length >= 10) score++;
    if (/[A-Z]/.test(p) && /[0-9]/.test(p)) score++;
    if (/[^A-Za-z0-9]/.test(p)) score++;
    if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
    if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
    if (score === 3) return { score: 3, label: 'Good', color: 'bg-teal-500' };
    return { score: 4, label: 'Strong', color: 'bg-emerald-500' };
  }, [pwForm.newPassword]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left: Digital Student ID Card + Full Details */}
      <div className="xl:col-span-7 space-y-4">
        <div className="print-sheet bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
          {/* Branded ID Header */}
          <div className="px-6 py-5 bg-gradient-to-r from-[#092f39] via-[#0f4c5c] to-[#15626e] text-white flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {(student as any).photo_data ? (
                <img src={(student as any).photo_data} alt={student.full_name} className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-amber-300/60 shadow-lg shrink-0" />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-amber-400/20 border-2 border-amber-300/45 text-amber-200 flex items-center justify-center text-2xl font-bold shrink-0">
                  {getInitials(student.full_name)}
                </div>
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold uppercase tracking-wider text-amber-200 mb-1">
                  <ShieldCheck className="w-3 h-3" /> Active Student ID
                </span>
                <h3 className="font-display font-extrabold text-xl sm:text-2xl truncate">{student.full_name}</h3>
                <p className="text-xs text-teal-100 font-mono mt-0.5">
                  {student.admission_no} • Class {classRoman(student.class_num)}-{student.section} (Roll #{student.roll_no})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold cursor-pointer no-print"
            >
              <Printer className="w-3.5 h-3.5" /> Print Card
            </button>
          </div>

          {/* Info Grid */}
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            {[
              { icon: CalendarDays, label: 'Date of Birth', value: formatDate(student.dob) },
              { icon: Droplets, label: 'Blood Group', value: student.blood_group || 'Not recorded' },
              { icon: GraduationCap, label: 'Stream / Group', value: student.stream || 'General' },
              { icon: UserCheck, label: 'Admission Date', value: formatDate(student.admission_date) },
              { icon: ShieldCheck, label: 'Guardian', value: `${student.guardian_name}${student.guardian_relation ? ` (${student.guardian_relation})` : ''}` },
              { icon: Phone, label: 'Guardian Phone', value: student.guardian_phone || 'Not recorded' },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-xl bg-[#faf9f6] border border-stone-200 p-3.5 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 text-[#0f4c5c] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-stone-400 font-medium">{label}</p>
                  <p className="text-sm font-bold text-stone-900 mt-0.5 truncate">{value}</p>
                </div>
              </div>
            ))}

            <div className="sm:col-span-2 rounded-xl bg-[#faf9f6] border border-stone-200 p-3.5 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-stone-400 font-medium">Home Address</p>
                <p className="text-sm font-bold text-stone-900 mt-0.5">{student.address || 'Not recorded'}</p>
              </div>
            </div>
          </div>

          <div className="px-5 py-3 bg-[#faf9f6] border-t border-stone-200 flex items-center justify-between text-[11px] text-stone-500">
            <span>{school?.school_name || 'SRM Public School'} • Session {school?.academic_year || '2026-27'}</span>
            <Badge tone="emerald">{student.status}</Badge>
          </div>
        </div>
      </div>

      {/* Right: Account Security Card (never printed with ID card) */}
      <div className="xl:col-span-5 space-y-4 no-print">
        <form onSubmit={onChangePassword} className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4 text-sm">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-[#0f4c5c] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-stone-900 font-display text-base">Change Portal Password</h3>
              <p className="text-xs text-stone-500 mt-0.5">Keep your student account secure with a strong password.</p>
            </div>
          </div>

          {pwMsg && (
            <div className={`flex items-center gap-2 text-xs font-semibold px-3.5 py-2.5 rounded-xl border ${pwMsg.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
              {pwMsg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>{pwMsg.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">Current Password</label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                placeholder="Default: student123"
                className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-stone-300 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">New Password</label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                placeholder="Min 6 characters"
                className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-stone-300 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {pwForm.newPassword && (
              <div className="mt-2 space-y-1">
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((lvl) => (
                    <div key={lvl} className={`h-1.5 rounded-full transition-colors ${pwStrength.score >= lvl ? pwStrength.color : 'bg-stone-200'}`} />
                  ))}
                </div>
                <p className="text-[11px] font-semibold text-stone-500">Strength: <span className="text-stone-800">{pwStrength.label}</span></p>
              </div>
            )}
          </div>

          <button type="submit" className="w-full h-11 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white font-bold text-xs cursor-pointer transition">
            Update Password
          </button>

          <div className="rounded-xl bg-[#faf9f6] border border-stone-200 p-3 text-[11px] text-stone-500 leading-relaxed">
            Need a profile correction (name, DOB, or phone)? Please contact the school office or your class teacher.
          </div>
        </form>
      </div>
    </div>
  );
}

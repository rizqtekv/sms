import React, { useEffect, useState, useCallback } from 'react';
import { CheckCheck, Save, Download, Calendar, Grid3X3, MessageCircle } from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, User } from '../types';
import { classRoman, exportToCsv, formatDate, openWhatsApp } from '../utils';
import { Badge, LoadingState } from '../components/ui';

type AttStatus = 'present' | 'absent' | 'late' | 'excused';

export function AttendancePage({
  school,
  user,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [tab, setTab] = useState<'daily' | 'monthly'>('daily');
  const [classNum, setClassNum] = useState(10);
  const [section, setSection] = useState('A');
  const [date, setDate] = useState('2026-12-26');
  const [month, setMonth] = useState('2026-12');

  const [rows, setRows] = useState<any[]>([]);
  const [monthly, setMonthly] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const sections = (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api(`/api/attendance?classNum=${classNum}&section=${section}&date=${date}`);
      setRows(res.students.map((s: any) => ({ ...s, status: s.status || 'present', note: s.note || '' })));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [classNum, section, date, notify]);

  const loadMonthly = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api(`/api/attendance/monthly?classNum=${classNum}&section=${section}&month=${month}`);
      setMonthly(res);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [classNum, section, month, notify]);

  useEffect(() => {
    if (tab === 'daily') loadDaily();
    else loadMonthly();
  }, [tab, loadDaily, loadMonthly]);

  const setStatus = (id: number, status: AttStatus) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const markAllPresent = () => {
    setRows((prev) => prev.map((r) => ({ ...r, status: 'present' })));
  };

  const saveDaily = async () => {
    setSaving(true);
    try {
      await api('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({
          date,
          records: rows.map((r) => ({ student_id: r.id, status: r.status, note: r.note })),
        }),
      });
      notify('success', `Saved attendance for Class ${classRoman(classNum)}-${section} (${formatDate(date)})`);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const counts = rows.reduce(
    (acc, r) => {
      acc[r.status as AttStatus] = (acc[r.status as AttStatus] || 0) + 1;
      return acc;
    },
    { present: 0, absent: 0, late: 0, excused: 0 }
  );

  const exportMonthly = () => {
    if (!monthly?.rows?.length) return;
    exportToCsv(
      `attendance-class-${classNum}-${section}-${month}.csv`,
      monthly.rows.map((r: any) => ({
        RollNo: r.roll_no,
        AdmissionNo: r.admission_no,
        Student: r.full_name,
        Present: r.present,
        Absent: r.absent,
        Late: r.late,
        Excused: r.excused,
        Percentage: `${r.percentage}%`,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Attendance Register</h1>
          <p className="text-sm text-stone-500">Quick daily roll call & monthly register summary</p>
        </div>
        <div className="inline-flex rounded-xl bg-stone-200/70 p-1">
          <button
            onClick={() => setTab('daily')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              tab === 'daily' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
            }`}
          >
            <Calendar className="w-4 h-4" /> Daily Sheet
          </button>
          <button
            onClick={() => setTab('monthly')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              tab === 'monthly' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
            }`}
          >
            <Grid3X3 className="w-4 h-4" /> Monthly Register
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
        <select value={classNum} onChange={(e) => setClassNum(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)} ({i + 1})</option>
          ))}
        </select>
        <select value={section} onChange={(e) => setSection(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
          {sections.map((s) => <option key={s} value={s}>Section {s}</option>)}
        </select>
        {tab === 'daily' ? (
          <>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm" />
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <Badge tone="emerald">P: {counts.present}</Badge>
              <Badge tone="rose">A: {counts.absent}</Badge>
              <Badge tone="amber">L: {counts.late}</Badge>
              {canEdit && (
                <>
                  <button
                    onClick={markAllPresent}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5 text-emerald-700" /> Mark All Present
                  </button>
                  <button
                    onClick={saveDaily}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Attendance'}
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm" />
            <button
              onClick={exportMonthly}
              className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-medium cursor-pointer"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </>
        )}
      </div>

      {tab === 'daily' ? (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          {loading ? (
            <LoadingState label="Loading roll call..." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="py-3 px-4 text-left w-16">Roll</th>
                    <th className="py-3 px-3 text-left">Student Name</th>
                    <th className="py-3 px-3 text-left">Admission No</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-left">Note (Optional)</th>
                    <th className="py-3 px-3 text-right w-28">Alert</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4 font-bold text-stone-500">#{r.roll_no}</td>
                      <td className="py-3 px-3 font-semibold text-stone-900">{r.full_name}</td>
                      <td className="py-3 px-3 font-mono text-xs text-stone-500">{r.admission_no}</td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1.5">
                          {(
                            [
                              ['present', 'P', 'bg-emerald-600 text-white border-emerald-600'],
                              ['absent', 'A', 'bg-rose-600 text-white border-rose-600'],
                              ['late', 'L', 'bg-amber-500 text-white border-amber-500'],
                              ['excused', 'E', 'bg-sky-600 text-white border-sky-600'],
                            ] as const
                          ).map(([val, lbl, activeCls]) => {
                            const active = r.status === val;
                            return (
                              <button
                                key={val}
                                disabled={!canEdit}
                                title={val}
                                onClick={() => setStatus(r.id, val)}
                                className={`w-9 h-8 rounded-lg text-xs font-bold border transition cursor-pointer disabled:cursor-default ${
                                  active ? activeCls : 'bg-white text-stone-500 border-stone-200 hover:bg-stone-100'
                                }`}
                              >
                                {lbl}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <input
                          disabled={!canEdit}
                          value={r.note}
                          onChange={(e) =>
                            setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, note: e.target.value } : x)))
                          }
                          placeholder="Reason / remark..."
                          className="w-full max-w-xs px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs focus:outline-none focus:border-[#0f4c5c]"
                        />
                      </td>
                      <td className="py-3 px-3 text-right">
                        {r.status === 'absent' && (
                          <button
                            type="button"
                            onClick={() =>
                              openWhatsApp(
                                r.guardian_phone,
                                `Dear Parent, this is to inform you that *${r.full_name}* (Class ${classRoman(classNum)}-${section}, Roll #${r.roll_no}) was marked *ABSENT* on ${formatDate(date)} at *${school.school_name}*.${r.note ? ` Note: ${r.note}` : ''}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold cursor-pointer"
                            title="Send WhatsApp absence alert to parent"
                          >
                            <MessageCircle className="w-3 h-3" /> Notify
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          {loading || !monthly ? (
            <LoadingState label="Building monthly register..." />
          ) : monthly.dates.length === 0 ? (
            <div className="py-16 text-center text-stone-500 text-sm">
              No attendance records recorded for Class {classRoman(classNum)}-{section} in {month}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#faf9f6] border-b border-stone-200 text-stone-500">
                  <tr>
                    <th className="py-3 px-3 text-left sticky left-0 bg-[#faf9f6] z-10 min-w-[160px]">Student</th>
                    {monthly.dates.map((d: string) => (
                      <th key={d} className="py-3 px-1.5 text-center font-mono">{d.slice(8)}</th>
                    ))}
                    <th className="py-3 px-2 text-center">P</th>
                    <th className="py-3 px-2 text-center">A</th>
                    <th className="py-3 px-3 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {monthly.rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-3 font-semibold text-stone-900 sticky left-0 bg-white z-10">
                        <span className="text-stone-400 mr-1.5">#{r.roll_no}</span>
                        {r.full_name}
                      </td>
                      {monthly.dates.map((d: string) => {
                        const st = r.days[d];
                        const cls =
                          st === 'present' ? 'bg-emerald-50 text-emerald-700' :
                          st === 'absent' ? 'bg-rose-100 text-rose-800 font-bold' :
                          st === 'late' ? 'bg-amber-100 text-amber-800 font-bold' :
                          st === 'excused' ? 'bg-sky-100 text-sky-800' : 'text-stone-300';
                        const ch = st === 'present' ? 'P' : st === 'absent' ? 'A' : st === 'late' ? 'L' : st === 'excused' ? 'E' : '·';
                        return (
                          <td key={d} className="py-2 px-1 text-center">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md ${cls}`}>{ch}</span>
                          </td>
                        );
                      })}
                      <td className="py-2 px-2 text-center font-semibold text-emerald-700">{r.present}</td>
                      <td className="py-2 px-2 text-center font-semibold text-rose-700">{r.absent}</td>
                      <td className="py-2 px-3 text-right font-bold text-[#0f4c5c]">{r.percentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

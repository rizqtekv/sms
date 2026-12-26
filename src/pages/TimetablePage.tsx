import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Printer,
  Plus,
  AlertTriangle,
  Sparkles,
  Copy,
  Trash2,
  CheckCircle2,
  Clock,
  GripVertical,
  Utensils,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, StaffMember, Subject, TimetableSlot, User } from '../types';
import { classRoman, DAYS, PERIODS } from '../utils';
import { Badge, ConfirmDialog, LoadingState, Modal } from '../components/ui';

function getSubjectTone(subject = ''): string {
  const s = subject.toLowerCase();
  if (s.includes('math')) return 'bg-indigo-50/90 border-indigo-200/80 text-indigo-950 dark:bg-indigo-500/20 dark:border-indigo-400/35 dark:text-indigo-100';
  if (s.includes('english')) return 'bg-amber-50/90 border-amber-200/80 text-amber-950 dark:bg-amber-500/20 dark:border-amber-400/35 dark:text-amber-100';
  if (s.includes('hindi') || s.includes('sanskrit')) return 'bg-rose-50/90 border-rose-200/80 text-rose-950 dark:bg-rose-500/20 dark:border-rose-400/35 dark:text-rose-100';
  if (s.includes('phys') && !s.includes('edu')) return 'bg-sky-50/90 border-sky-200/80 text-sky-950 dark:bg-sky-500/20 dark:border-sky-400/35 dark:text-sky-100';
  if (s.includes('chem') || s.includes('bio') || s.includes('science') || s.includes('evs') || s.includes('environ'))
    return 'bg-emerald-50/90 border-emerald-200/80 text-emerald-950 dark:bg-emerald-500/20 dark:border-emerald-400/35 dark:text-emerald-100';
  if (s.includes('social') || s.includes('hist') || s.includes('geo') || s.includes('polit'))
    return 'bg-purple-50/90 border-purple-200/80 text-purple-950 dark:bg-purple-500/20 dark:border-purple-400/35 dark:text-purple-100';
  if (s.includes('computer') || s.includes('info') || s.includes('it'))
    return 'bg-cyan-50/90 border-cyan-200/80 text-cyan-950 dark:bg-cyan-500/20 dark:border-cyan-400/35 dark:text-cyan-100';
  if (s.includes('account') || s.includes('business') || s.includes('econ'))
    return 'bg-teal-50/90 border-teal-200/80 text-teal-950 dark:bg-teal-500/20 dark:border-teal-400/35 dark:text-teal-100';
  if (s.includes('physical') || s.includes('sport') || s.includes('yoga'))
    return 'bg-orange-50/90 border-orange-200/80 text-orange-950 dark:bg-orange-500/20 dark:border-orange-400/35 dark:text-orange-100';
  return 'bg-stone-50 border-stone-200 text-stone-900 dark:bg-slate-700/40 dark:border-slate-600 dark:text-slate-100';
}

export function TimetablePage({
  school,
  user,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [mode, setMode] = useState<'class' | 'teacher'>('class');
  const [classNum, setClassNum] = useState(10);
  const [section, setSection] = useState('A');
  const [teacherId, setTeacherId] = useState<number>(2);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [classSubjects, setClassSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [conflicts, setConflicts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);

  // Drag & drop state
  const [dragFrom, setDragFrom] = useState<{ day: string; period: number } | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  // Edit period modal state
  const [editModal, setEditModal] = useState(false);
  const [slotForm, setSlotForm] = useState<{
    id?: number;
    day: string;
    period: number;
    subject_name: string;
    teacher_id: string;
  }>({ day: 'Mon', period: 1, subject_name: '', teacher_id: '' });
  const [busyMap, setBusyMap] = useState<Record<number, string>>({});
  const [warning, setWarning] = useState<string | null>(null);

  // Copy modal state
  const [copyModal, setCopyModal] = useState(false);
  const [copyMode, setCopyMode] = useState<'day' | 'class'>('day');
  const [copyFromDay, setCopyFromDay] = useState('Mon');
  const [copyToDay, setCopyToDay] = useState('Tue');
  const [copyToClass, setCopyToClass] = useState(10);
  const [copyToSection, setCopyToSection] = useState('B');

  // Editable period times (synced across all devices via SQLite settings)
  const [periodTimes, setPeriodTimes] = useState<Record<number, string>>(
    () => Object.fromEntries(PERIODS.map((p) => [p.no, p.time]))
  );
  useEffect(() => {
    api<{ period_times: Record<number, string> | null }>('/api/timetable/period-times')
      .then((res) => {
        if (res.period_times) setPeriodTimes((prev) => ({ ...prev, ...res.period_times }));
      })
      .catch(() => {});
  }, []);
  const [editingPeriodTime, setEditingPeriodTime] = useState<number | null>(null);
  const [conflictsModal, setConflictsModal] = useState(false);

  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const sections = (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean);

  useEffect(() => {
    api<StaffMember[]>('/api/staff?status=active').then(setStaff).catch(() => {});
  }, []);

  useEffect(() => {
    api<Subject[]>(`/api/subjects?classNum=${classNum}`).then(setClassSubjects).catch(() => {});
  }, [classNum]);

  const loadConflicts = useCallback(async () => {
    try {
      setConflicts(await api<any[]>('/api/timetable/conflicts'));
    } catch {}
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = mode === 'class' ? `classNum=${classNum}&section=${section}` : `teacherId=${teacherId}`;
      setSlots(await api<TimetableSlot[]>(`/api/timetable?${qs}`));
      loadConflicts();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [mode, classNum, section, teacherId, notify, loadConflicts]);

  useEffect(() => {
    load();
  }, [load]);

  const getSlot = (day: string, periodNo: number) =>
    slots.find((s) => s.day_of_week === day && s.period_no === periodNo);

  const openCell = async (day: string, periodNo: number) => {
    if (!canEdit || mode !== 'class') return;
    const existing = getSlot(day, periodNo);
    setWarning(null);
    setSlotForm({
      id: existing?.id,
      day,
      period: periodNo,
      subject_name: existing?.subject_name || '',
      teacher_id: existing?.teacher_id ? String(existing.teacher_id) : '',
    });
    setEditModal(true);
    try {
      const avail = await api<{ busyMap: Record<number, string> }>(
        `/api/timetable/availability?day=${day}&period=${periodNo}&classNum=${classNum}&section=${section}`
      );
      setBusyMap(avail.busyMap || {});
    } catch {
      setBusyMap({});
    }
  };

  const saveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api<{ warning?: string | null }>('/api/timetable', {
        method: 'POST',
        body: JSON.stringify({
          class_num: classNum,
          section,
          day_of_week: slotForm.day,
          period_no: slotForm.period,
          subject_name: slotForm.subject_name,
          teacher_id: slotForm.teacher_id ? Number(slotForm.teacher_id) : null,
        }),
      });
      if (res.warning) {
        setWarning(res.warning);
        notify('error', 'Saved — note teacher clash warning');
      } else {
        notify('success', `Updated ${slotForm.day} Period ${slotForm.period}`);
        setEditModal(false);
      }
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const clearSlot = async () => {
    if (!slotForm.id) return;
    try {
      await api(`/api/timetable/${slotForm.id}`, { method: 'DELETE' });
      notify('success', `Cleared ${slotForm.day} Period ${slotForm.period}`);
      setEditModal(false);
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDrop = async (targetDay: string, targetPeriod: number) => {
    setDragOver(null);
    if (!dragFrom || !canEdit || mode !== 'class') return;
    if (dragFrom.day === targetDay && dragFrom.period === targetPeriod) {
      setDragFrom(null);
      return;
    }
    try {
      await api('/api/timetable/swap', {
        method: 'POST',
        body: JSON.stringify({
          class_num: classNum,
          section,
          from: dragFrom,
          to: { day: targetDay, period: targetPeriod },
        }),
      });
      notify('success', `Swapped ${dragFrom.day} P${dragFrom.period} ↔ ${targetDay} P${targetPeriod}`);
      load();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setDragFrom(null);
    }
  };

  const handleAutoFill = async () => {
    const overwrite = slots.length > 0;
    const runFill = async () => {
      try {
        const res = await api<{ filled: number }>('/api/timetable/auto-fill', {
          method: 'POST',
          body: JSON.stringify({ class_num: classNum, section, overwrite }),
        });
        notify('success', `Auto-filled ${res.filled} periods for Class ${classRoman(classNum)}-${section}`);
        load();
      } catch (err: any) {
        notify('error', err.message);
      }
    };
    if (overwrite) {
      setConfirmState({
        title: `Replace Class ${classRoman(classNum)}-${section} Timetable?`,
        message: 'Replaces the current weekly schedule with a freshly generated conflict-free timetable.',
        confirmLabel: 'Replace & Auto-Fill',
        onConfirm: () => {
          setConfirmState(null);
          runFill();
        },
      });
      return;
    }
    runFill();
  };

  const handleCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api<{ copied: number }>('/api/timetable/copy', {
        method: 'POST',
        body: JSON.stringify({
          mode: copyMode,
          fromClass: classNum,
          fromSection: section,
          fromDay: copyFromDay,
          toDay: copyToDay,
          toClass: copyToClass,
          toSection: copyToSection,
        }),
      });
      notify(
        'success',
        copyMode === 'day'
          ? `Copied ${copyFromDay} → ${copyToDay} (${res.copied} periods)`
          : `Copied to Class ${classRoman(copyToClass)}-${copyToSection} (${res.copied} periods)`
      );
      setCopyModal(false);
      if (copyMode === 'class') {
        setClassNum(copyToClass);
        setSection(copyToSection);
      } else {
        load();
      }
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleClearClass = () => {
    setConfirmState({
      title: `Clear Class ${classRoman(classNum)}-${section} Timetable?`,
      message: 'Removes ALL scheduled periods for this class and section.',
      confirmLabel: 'Clear Timetable',
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api('/api/timetable/clear', {
            method: 'POST',
            body: JSON.stringify({ class_num: classNum, section }),
          });
          notify('success', `Cleared Class ${classRoman(classNum)}-${section} timetable`);
          load();
        } catch (err: any) {
          notify('error', err.message);
        }
      },
    });
  };

  const quickSubjectOptions = useMemo(() => {
    const names = [...classSubjects.map((s) => s.name), 'Physical Education', 'Library / Reading', 'Art & Craft', 'Assembly'];
    return [...new Set(names)];
  }, [classSubjects]);

  const suggestTeacherForSubject = (subjName: string) => {
    const token = subjName.toLowerCase().split(' ')[0];
    const match = staff.find(
      (st) => !busyMap[st.id] && (st.subjects_taught || '').toLowerCase().includes(token)
    );
    return match ? String(match.id) : slotForm.teacher_id;
  };

  const selectedTeacher = staff.find((s) => s.id === teacherId);
  const savePeriodTime = (no: number, val: string) => {
    const next = { ...periodTimes, [no]: val };
    setPeriodTimes(next);
    api('/api/timetable/period-times', {
      method: 'PUT',
      body: JSON.stringify({ period_times: next }),
    }).catch(() => {});
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Timetable</h1>
          <p className="text-sm text-stone-500">
            Click any cell to edit, or <strong>drag & drop</strong> periods to swap instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Clash status pill */}
          <button
            type="button"
            onClick={() => conflicts.length > 0 && setConflictsModal(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
              conflicts.length > 0
                ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 cursor-pointer'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 cursor-default'
            }`}
          >
            {conflicts.length > 0 ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                {conflicts.length} Clash{conflicts.length === 1 ? '' : 'es'}
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                No Clashes
              </>
            )}
          </button>

          <div className="inline-flex rounded-xl bg-stone-200/70 p-1">
            <button
              onClick={() => setMode('class')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                mode === 'class' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              By Class
            </button>
            <button
              onClick={() => setMode('teacher')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                mode === 'teacher' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              By Teacher
            </button>
          </div>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold hover:bg-stone-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      {/* Simple Action Toolbar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3.5 flex flex-wrap items-center gap-2.5 no-print">
        {mode === 'class' ? (
          <>
            <select
              value={classNum}
              onChange={(e) => setClassNum(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-semibold"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)} ({i + 1})</option>
              ))}
            </select>
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-medium"
            >
              {sections.map((s) => <option key={s} value={s}>Section {s}</option>)}
            </select>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  onClick={handleAutoFill}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-[#0f4c5c] text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> {slots.length ? 'Re-generate' : 'Auto-Fill Week'}
                </button>
                <button
                  onClick={() => {
                    setCopyToClass(classNum);
                    setCopyToSection(section === 'A' ? 'B' : 'A');
                    setCopyModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
                {user.role === 'admin' && slots.length > 0 && (
                  <button
                    onClick={handleClearClass}
                    title="Clear entire week"
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-medium min-w-[260px]"
            >
              {staff.map((m) => (
                <option key={m.id} value={m.id}>{m.full_name} — {m.designation}</option>
              ))}
            </select>
            <div className="flex items-center gap-2 text-xs">
              <Badge tone="teal">{slots.length} periods / week</Badge>
              <Badge tone="emerald">{Math.max(0, 40 - slots.length)} free periods</Badge>
            </div>
          </div>
        )}
      </div>

      {/* Color-Coded Weekly Grid with Drag & Drop + Lunch Break */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden print-sheet timetable-sheet shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
        <div className="px-5 py-3.5 bg-[#0d3b47] text-white flex items-center justify-between">
          <div>
            <h3 className="font-bold font-display text-base">
              {mode === 'class'
                ? `Class ${classRoman(classNum)}–${section} Weekly Timetable`
                : `${selectedTeacher?.full_name || 'Teacher'} — Weekly Schedule`}
            </h3>
            <p className="text-[11px] text-teal-200/85">
              {school.school_name} • Session {school.academic_year}
            </p>
          </div>
          {canEdit && mode === 'class' && (
            <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-amber-200/90 no-print">
              <Clock className="w-3.5 h-3.5" /> Click period time to edit bell timings
            </span>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading timetable..." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[860px]">
              <thead>
                <tr className="bg-[#faf9f6] border-b border-stone-200 text-stone-600">
                  <th className="py-3 px-3 text-left w-20 border-r border-stone-200 font-bold">Day</th>
                  {PERIODS.map((p) => (
                    <React.Fragment key={p.no}>
                      <th className="py-2.5 px-2 text-center border-r border-stone-200 last:border-r-0">
                        <span className="block font-bold text-stone-900">P{p.no}</span>
                        {editingPeriodTime === p.no ? (
                          <input
                            autoFocus
                            value={periodTimes[p.no] || p.time}
                            onChange={(e) => savePeriodTime(p.no, e.target.value)}
                            onBlur={() => setEditingPeriodTime(null)}
                            onKeyDown={(e) => e.key === 'Enter' && setEditingPeriodTime(null)}
                            className="w-24 text-center text-[10px] border border-[#0f4c5c] rounded px-1 py-0.5 mt-0.5 bg-white"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => canEdit && setEditingPeriodTime(p.no)}
                            className="text-[10px] text-stone-400 hover:text-[#0f4c5c] font-normal mt-0.5 cursor-pointer"
                            title="Click to change bell timing"
                          >
                            {periodTimes[p.no] || p.time}
                          </button>
                        )}
                      </th>
                      {p.no === 3 && (
                        <th className="w-10 bg-amber-50/80 dark:bg-amber-500/15 border-r border-amber-200/70 dark:border-amber-400/25 text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider px-1">
                          <Utensils className="w-3.5 h-3.5 mx-auto mb-0.5 text-amber-600 dark:text-amber-300" />
                          <span className="block text-[9px]">Break</span>
                        </th>
                      )}
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {DAYS.map((day) => (
                  <tr key={day}>
                    <td className="py-2 px-3 font-bold text-[#0f4c5c] bg-[#faf9f6] border-r border-stone-200 text-xs">
                      {day}
                    </td>
                    {PERIODS.map((p) => {
                      const slot = getSlot(day, p.no);
                      const cellKey = `${day}-${p.no}`;
                      const isOver = dragOver === cellKey;
                      return (
                        <React.Fragment key={cellKey}>
                          <td
                            onClick={() => openCell(day, p.no)}
                            onDragOver={(e) => {
                              if (!canEdit || mode !== 'class') return;
                              e.preventDefault();
                              setDragOver(cellKey);
                            }}
                            onDragLeave={() => setDragOver((k) => (k === cellKey ? null : k))}
                            onDrop={(e) => {
                              e.preventDefault();
                              handleDrop(day, p.no);
                            }}
                            className={`p-1.5 border-r border-stone-100 last:border-r-0 align-top transition ${
                              isOver ? 'bg-teal-100/70 ring-2 ring-inset ring-[#0f4c5c]' : ''
                            } ${canEdit && mode === 'class' ? 'cursor-pointer hover:bg-stone-50' : ''}`}
                          >
                            {slot ? (
                              <div
                                draggable={canEdit && mode === 'class'}
                                onDragStart={() => setDragFrom({ day, period: p.no })}
                                onDragEnd={() => {
                                  setDragFrom(null);
                                  setDragOver(null);
                                }}
                                className={`group/cell rounded-xl border p-2 h-[58px] flex flex-col justify-between transition hover:shadow-sm ${getSubjectTone(
                                  slot.subject_name
                                )} ${canEdit && mode === 'class' ? 'cursor-grab active:cursor-grabbing' : ''}`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <p className="font-bold leading-tight line-clamp-1">{slot.subject_name}</p>
                                  {canEdit && mode === 'class' && (
                                    <GripVertical className="w-3 h-3 opacity-0 group-hover/cell:opacity-45 shrink-0 no-print" />
                                  )}
                                </div>
                                <p className="text-[10px] opacity-75 truncate">
                                  {mode === 'class'
                                    ? slot.teacher_name || 'TBA'
                                    : `Class ${classRoman(slot.class_num)}-${slot.section}`}
                                </p>
                              </div>
                            ) : (
                              <div className="h-[58px] rounded-xl border border-dashed border-stone-200/90 flex items-center justify-center text-stone-300 hover:border-[#0f4c5c]/40 hover:text-[#0f4c5c] transition">
                                {canEdit && mode === 'class' ? <Plus className="w-3.5 h-3.5" /> : '—'}
                              </div>
                            )}
                          </td>
                          {p.no === 3 && (
                            <td className="bg-amber-50/45 dark:bg-amber-500/10 border-r border-amber-200/60 dark:border-amber-400/20 text-center align-middle">
                              <span className="text-[9px] font-semibold text-amber-700/70 dark:text-amber-300/80 [writing-mode:vertical-rl] rotate-180 select-none">
                                Lunch
                              </span>
                            </td>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Simple Edit Period Modal */}
      <Modal
        open={editModal}
        onClose={() => setEditModal(false)}
        title={`${slotForm.day} — Period ${slotForm.period}`}
        subtitle={`Class ${classRoman(classNum)}-${section} • ${periodTimes[slotForm.period] || ''}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveSlot} className="space-y-4 text-sm">
          {warning && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 p-3 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{warning}</span>
            </div>
          )}

          {/* One-click subject chips */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1.5">Pick a Subject (One-Click)</label>
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {quickSubjectOptions.map((subj) => {
                const active = slotForm.subject_name.toLowerCase() === subj.toLowerCase();
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      const suggested = suggestTeacherForSubject(subj);
                      setSlotForm({ ...slotForm, subject_name: subj, teacher_id: suggested });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-[#0f4c5c] text-white border-[#0f4c5c]'
                        : 'bg-[#faf9f6] text-stone-700 border-stone-200 hover:border-[#0f4c5c]'
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>
            <input
              required
              value={slotForm.subject_name}
              onChange={(e) => setSlotForm({ ...slotForm, subject_name: e.target.value })}
              placeholder="Or type custom subject name..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300"
            />
          </div>

          {/* Teacher dropdown with live Free/Busy availability */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Assign Teacher <span className="text-stone-400 font-normal">(shows live availability for {slotForm.day} P{slotForm.period})</span>
            </label>
            <select
              value={slotForm.teacher_id}
              onChange={(e) => setSlotForm({ ...slotForm, teacher_id: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-300 bg-white"
            >
              <option value="">— No teacher assigned (TBA) —</option>
              {staff.map((m) => {
                const busyIn = busyMap[m.id];
                return (
                  <option key={m.id} value={m.id}>
                    {m.full_name} — {busyIn ? `⚠ Busy: ${busyIn}` : '✓ Free'}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-stone-200">
            <div>
              {slotForm.id && (
                <button
                  type="button"
                  onClick={clearSlot}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Period
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer">
                Save Period
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Copy Day or Copy Class Modal */}
      <Modal
        open={copyModal}
        onClose={() => setCopyModal(false)}
        title="Copy Timetable"
        subtitle={`Copy from Class ${classRoman(classNum)}-${section}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCopy} className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 border border-stone-200">
            <button
              type="button"
              onClick={() => setCopyMode('day')}
              className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${copyMode === 'day' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'}`}
            >
              Copy One Day
            </button>
            <button
              type="button"
              onClick={() => setCopyMode('class')}
              className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${copyMode === 'class' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'}`}
            >
              Copy Full Week
            </button>
          </div>

          {copyMode === 'day' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">From Day</label>
                <select value={copyFromDay} onChange={(e) => setCopyFromDay(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                  {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">To Day</label>
                <select value={copyToDay} onChange={(e) => setCopyToDay(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                  {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Target Class</label>
                <select value={copyToClass} onChange={(e) => setCopyToClass(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Target Section</label>
                <select value={copyToSection} onChange={(e) => setCopyToSection(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                  {sections.map((s) => <option key={s} value={s}>Section {s}</option>)}
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCopyModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">
              Copy Now
            </button>
          </div>
        </form>
      </Modal>

      {/* Conflicts Details Modal */}
      <Modal
        open={conflictsModal}
        onClose={() => setConflictsModal(false)}
        title="Teacher Schedule Clashes"
        subtitle="Teachers assigned to more than one class in the same day & period."
        maxWidth="max-w-lg"
      >
        <div className="space-y-2.5 text-xs">
          {conflicts.map((c, idx) => (
            <div key={idx} className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-stone-900">{c.teacher_name}</p>
                <p className="text-amber-900 mt-0.5">{c.classes}</p>
              </div>
              <Badge tone="amber">{c.day_of_week} • P{c.period_no}</Badge>
            </div>
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        danger
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState?.onConfirm()}
      />
    </div>
  );
}

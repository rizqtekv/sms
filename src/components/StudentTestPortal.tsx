import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  GraduationCap,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Send,
  Printer,
  ShieldCheck,
  Award,
  Flag,
  RotateCcw,
  Maximize2,
  Minimize2,
  Cloud,
  Keyboard,
  Loader2,
  BookOpen,
} from 'lucide-react';
import { api } from '../api';
import { classRoman, getInitials } from '../utils';
import { ThemeToggle } from '../theme';

export function StudentTestPortal({
  initialCode = '',
  prefilledStudent = null,
  backLabel = 'Back to Student Login',
  onExit,
}: {
  initialCode?: string;
  prefilledStudent?: { id: number; full_name: string; roll_no: number } | null;
  backLabel?: string;
  onExit: () => void;
}) {
  const [codeInput, setCodeInput] = useState(initialCode.toUpperCase());
  const [school, setSchool] = useState({
    school_name: 'SRM Public School',
    address: '',
    phone: '',
    principal_name: 'Principal',
    academic_year: '2026-27',
  });
  const [test, setTest] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [classStudents, setClassStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Join form
  const [selectedStudentId, setSelectedStudentId] = useState(prefilledStudent ? String(prefilledStudent.id) : '');
  const [studentName, setStudentName] = useState(prefilledStudent ? prefilledStudent.full_name : '');
  const [rollNo, setRollNo] = useState(prefilledStudent ? String(prefilledStudent.roll_no) : '');

  // Active CBT exam state
  const [attempt, setAttempt] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);

  const submittedRef = useRef(false);

  const lookupTest = useCallback(async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) return;
    setError('');
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (prefilledStudent?.id) qs.set('studentId', String(prefilledStudent.id));
      if (prefilledStudent?.full_name) qs.set('studentName', prefilledStudent.full_name);
      if (prefilledStudent?.roll_no) qs.set('rollNo', String(prefilledStudent.roll_no));
      const data = await api(`/api/public/test/${clean}${qs.toString() ? `?${qs}` : ''}`);
      if (data.school) setSchool(data.school);
      setTest(data.test);
      setQuestions(data.questions);
      setClassStudents(data.classStudents || []);
      if (data.existingResult) {
        setResult(data.existingResult);
      }
    } catch (err: any) {
      setError(err.message);
      setTest(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode) lookupTest(initialCode);
  }, [initialCode, lookupTest]);

  // Track browser fullscreen state
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleSubmit = useCallback(async () => {
    if (!attempt || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setConfirmSubmitOpen(false);
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      const headers: Record<string, string> = {};
      if (attempt.attempt_token) headers['X-Attempt-Token'] = attempt.attempt_token;
      const res = await api(`/api/public/test/attempt/${attempt.id}/submit`, { method: 'POST', headers });
      setResult(res.result);
    } catch (err: any) {
      submittedRef.current = false;
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }, [attempt]);

  // Countdown timer
  useEffect(() => {
    if (!attempt || result) return;
    const t = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [attempt, result, handleSubmit]);

  // Anti-cheat tab switch detection
  useEffect(() => {
    if (!attempt || result) return;
    const onVis = () => {
      if (document.hidden) {
        setTabWarnings((w) => w + 1);
        const headers: Record<string, string> = {};
        if (attempt.attempt_token) headers['X-Attempt-Token'] = attempt.attempt_token;
        api(`/api/public/test/attempt/${attempt.id}/tab-switch`, { method: 'POST', headers }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [attempt, result]);

  const selectAnswer = useCallback(async (qId: number, opt: string | null) => {
    if (!attempt || result) return;
    setAnswers((prev) => {
      const next = { ...prev };
      if (opt) next[String(qId)] = opt;
      else delete next[String(qId)];
      return next;
    });
    setSaveState('saving');
    try {
      const headers: Record<string, string> = {};
      if (attempt.attempt_token) headers['X-Attempt-Token'] = attempt.attempt_token;
      await api(`/api/public/test/attempt/${attempt.id}/answer`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ question_id: qId, option: opt }),
      });
      setSaveState('saved');
    } catch (err: any) {
      setError(err.message);
      setSaveState('idle');
    }
  }, [attempt, result]);

  const toggleFlag = (qId: number) => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  // Keyboard shortcuts during active test (A/B/C/D or 1-4, Left/Right arrows)
  useEffect(() => {
    if (!attempt || result || confirmSubmitOpen) return;
    const q = questions[currentIdx];
    if (!q) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      const k = e.key.toUpperCase();
      if (['A', 'B', 'C', 'D'].includes(k)) selectAnswer(q.id, k);
      else if (k === '1') selectAnswer(q.id, 'A');
      else if (k === '2') selectAnswer(q.id, 'B');
      else if (k === '3') selectAnswer(q.id, 'C');
      else if (k === '4') selectAnswer(q.id, 'D');
      else if (e.key === 'ArrowRight' && currentIdx < questions.length - 1) setCurrentIdx((i) => i + 1);
      else if (e.key === 'ArrowLeft' && currentIdx > 0) setCurrentIdx((i) => i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [attempt, result, confirmSubmitOpen, questions, currentIdx, selectAnswer]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!test) return;
    setError('');
    try {
      const res = await fetch(`/api/public/test/${test.join_code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: selectedStudentId ? Number(selectedStudentId) : null,
          student_name: studentName.trim(),
          roll_no: rollNo.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.alreadySubmitted && data.result) {
        setResult(data.result);
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || 'Could not start exam.');
      }
      setAttempt(data.attempt);
      setAnswers(data.answers || {});
      setSecondsLeft(typeof data.remainingSeconds === 'number' ? data.remainingSeconds : (test.duration_minutes || 15) * 60);
      submittedRef.current = false;
    } catch (err: any) {
      setError(err.message);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const answeredCount = Object.keys(answers).length;
  const remainingCount = Math.max(0, questions.length - answeredCount);
  const flaggedCount = flagged.size;
  const pctDone = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;
  const activeQuestion = questions[currentIdx];

  return (
    <div className="min-h-screen bg-[#f4f3ee] flex flex-col">
      {/* Top CBT Exam Header */}
      <header className="h-16 bg-[#0c3945] text-white px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 border-b border-[#082831] shadow-sm no-print">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5 text-amber-300" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm truncate leading-tight">
              {test ? test.title : `${school.school_name} — Online Exam`}
            </p>
            <p className="text-[11px] text-teal-200/85 truncate leading-none mt-1">
              {test
                ? `${school.school_name} • ${test.subject_name} • Code ${test.join_code}`
                : 'Enter your 6-character exam join code'}
            </p>
          </div>
        </div>

        {/* Center Live Progress (only during active exam) */}
        {attempt && !result && (
          <div className="hidden md:flex flex-col items-center gap-1 w-64">
            <div className="w-full flex items-center justify-between text-[10px] font-semibold text-teal-100/85">
              <span>Progress</span>
              <span>{answeredCount}/{questions.length} ({pctDone}%)</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${pctDone}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {attempt && !result && (
            <>
              <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-emerald-300 bg-white/10 px-2.5 py-1 rounded-lg">
                {saveState === 'saving' ? (
                  <><Loader2 className="w-3 h-3 animate-spin" /> Saving</>
                ) : (
                  <><Cloud className="w-3.5 h-3.5" /> Saved</>
                )}
              </span>

              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-sm font-bold border ${
                  secondsLeft < 120
                    ? 'bg-rose-500/30 border-rose-300 text-rose-100 animate-pulse'
                    : secondsLeft < 300
                    ? 'bg-amber-500/25 border-amber-300 text-amber-100'
                    : 'bg-white/10 border-white/20 text-amber-200'
                }`}
              >
                <Clock className="w-4 h-4" />
                {mm}:{ss}
              </div>

              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                className="hidden sm:inline-flex p-2 rounded-xl bg-white/10 hover:bg-white/20 text-teal-100 cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </>
          )}

          {!attempt && (
            <button
              onClick={onExit}
              className="text-[11px] sm:text-xs font-semibold text-teal-100 hover:text-white px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              {backLabel}
            </button>
          )}
          <ThemeToggle variant="onDark" />
        </div>
      </header>

      {/* Mobile live progress bar during exam */}
      {attempt && !result && (
        <div className="md:hidden bg-[#0c3945] border-t border-white/10 px-4 py-2 no-print">
          <div className="flex items-center justify-between text-[11px] font-semibold text-teal-100 mb-1">
            <span>Progress: {answeredCount}/{questions.length} answered ({pctDone}%)</span>
            <span className="text-emerald-300">{saveState === 'saving' ? 'Saving...' : 'Saved'}</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${pctDone}%` }} />
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <main className={`flex-1 w-full ${attempt && !result ? 'p-4 sm:p-5 max-w-[1440px] mx-auto' : 'flex items-center justify-center p-4 sm:p-6'}`}>
        {/* STEP 1: Enter Join Code */}
        {!test && (
          <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-lg overflow-hidden">
            <div className="bg-gradient-to-r from-[#0c3945] to-[#135d66] text-white px-7 py-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center mx-auto mb-3">
                <BookOpen className="w-6 h-6 text-amber-300" />
              </div>
              <h1 className="font-display text-2xl font-bold">Join Online Exam</h1>
              <p className="text-xs text-teal-100/85 mt-1">{school.school_name} • Computer-Based Assessment</p>
            </div>
            <div className="p-7 space-y-4">
              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 text-xs font-medium">
                  {error}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  lookupTest(codeInput);
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 text-center">
                    6-Character Exam Join Code
                  </label>
                  <input
                    autoFocus
                    required
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="MATH10"
                    maxLength={10}
                    className="w-full text-center font-mono text-2xl font-extrabold tracking-[0.25em] uppercase py-3 rounded-xl border-2 border-stone-300 focus:border-[#0f4c5c] focus:outline-none bg-[#faf9f6]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Finding exam...' : 'Continue to Instructions'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* STEP 2: Instructions & Candidate Info */}
        {test && !attempt && !result && (
          <div className="w-full max-w-4xl bg-white rounded-2xl border border-stone-200 shadow-lg overflow-hidden grid grid-cols-1 md:grid-cols-5">
            {/* Exam Summary Left */}
            <div className="md:col-span-2 bg-gradient-to-br from-[#0c3945] to-[#135d66] text-white p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-400/20 border border-amber-300/35 text-amber-200">
                  {test.subject_name} • Class {classRoman(test.class_num)}
                  {test.section === 'all' ? '' : `-${test.section}`}
                </span>
                <h2 className="font-serif-doc text-2xl font-bold mt-3 leading-snug">{test.title}</h2>
                <p className="text-xs text-teal-100/80 mt-2">{school.school_name}</p>

                <div className="grid grid-cols-2 gap-2.5 mt-6 text-xs">
                  <div className="rounded-xl bg-white/10 p-3">
                    <span className="text-teal-200 text-[10px] uppercase block">Questions</span>
                    <strong className="text-lg font-display">{questions.length}</strong>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <span className="text-teal-200 text-[10px] uppercase block">Duration</span>
                    <strong className="text-lg font-display">{test.duration_minutes}m</strong>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <span className="text-teal-200 text-[10px] uppercase block">Total Marks</span>
                    <strong className="text-lg font-display">{test.total_marks}</strong>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <span className="text-teal-200 text-[10px] uppercase block">Join Code</span>
                    <strong className="text-sm font-mono text-amber-300">{test.join_code}</strong>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] text-teal-100/85 border-t border-white/15 pt-4">
                <p className="font-bold text-amber-200 uppercase tracking-wider text-[10px] mb-1">Instructions</p>
                <p>• Answers auto-save instantly on every click.</p>
                <p>• Switching tabs alerts your teacher live.</p>
                <p>• Use keys <kbd className="bg-white/20 px-1 rounded">A–D</kbd> & arrows for faster answering.</p>
                <p>• Test auto-submits when the timer hits <span className="font-mono">00:00</span>.</p>
              </div>
            </div>

            {/* Candidate Form Right */}
            <div className="md:col-span-3 p-6 sm:p-8 flex flex-col justify-center space-y-5">
              <div>
                <h3 className="text-xl font-bold text-stone-900 font-display">Candidate Check-In</h3>
                <p className="text-xs text-stone-500 mt-0.5">Verify your name and roll number before starting.</p>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 text-xs font-medium">
                  {error}
                </div>
              )}

              {test.status !== 'live' ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-4 text-sm font-medium">
                  {test.status === 'draft'
                    ? 'This exam has not started yet. Please wait for your teacher to click Start Live Test.'
                    : 'This exam has already ended.'}
                </div>
              ) : (
                <form onSubmit={handleJoin} className="space-y-4 text-sm">
                  {classStudents.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">Select from Class List (Optional)</label>
                      <select
                        value={selectedStudentId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedStudentId(id);
                          const stu = classStudents.find((s) => String(s.id) === id);
                          if (stu) {
                            setStudentName(stu.full_name);
                            setRollNo(String(stu.roll_no));
                          }
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-300 bg-white"
                      >
                        <option value="">— Pick your name —</option>
                        {classStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            #{s.roll_no} — {s.full_name} ({classRoman(s.class_num)}-{s.section})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-stone-600 mb-1">Full Name *</label>
                      <input
                        required
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">Roll No</label>
                      <input
                        value={rollNo}
                        onChange={(e) => setRollNo(e.target.value)}
                        placeholder="e.g. 12"
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>Start Exam Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: FULL-WIDTH PROFESSIONAL CBT EXAM SCREEN */}
        {attempt && !result && activeQuestion && (
          <div className="space-y-4">
            {tabWarnings > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 text-amber-900 px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 shadow-sm">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                  Tab switch detected ({tabWarnings}×). Your teacher has been notified live — please stay on this exam screen.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Spacious Question Canvas (8/12 cols) */}
              <div className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-stone-200 shadow-sm flex flex-col lg:min-h-[540px]">
                {/* Question Header Bar */}
                <div className="px-6 py-4 bg-[#faf9f6] border-b border-stone-200 rounded-t-2xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#0f4c5c] text-white text-xs font-bold">
                      Question {currentIdx + 1} of {questions.length}
                    </span>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                      +{activeQuestion.marks} Mark{activeQuestion.marks === 1 ? '' : 's'}
                    </span>
                    {flagged.has(activeQuestion.id) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 text-purple-800 text-xs font-bold">
                        <Flag className="w-3 h-3" /> Flagged
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFlag(activeQuestion.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        flagged.has(activeQuestion.id)
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white text-stone-600 border-stone-300 hover:border-purple-400 hover:text-purple-700'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      {flagged.has(activeQuestion.id) ? 'Unflag' : 'Mark for Review'}
                    </button>
                    {answers[String(activeQuestion.id)] && (
                      <button
                        type="button"
                        onClick={() => selectAnswer(activeQuestion.id, null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-stone-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Question Prompt & Options */}
                <div className="flex-1 p-6 sm:p-8 space-y-6">
                  <p className="text-lg sm:text-xl font-bold text-stone-900 leading-relaxed">
                    {activeQuestion.question_text}
                  </p>

                  <div className="space-y-3">
                    {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                      const picked = answers[String(activeQuestion.id)] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => selectAnswer(activeQuestion.id, opt)}
                          className={`group w-full text-left flex items-center gap-4 px-5 py-4 rounded-xl border-2 text-sm sm:text-base transition cursor-pointer ${
                            picked
                              ? 'border-[#0f4c5c] bg-teal-50/75 text-[#0c3945] font-semibold shadow-sm'
                              : 'border-stone-200 bg-white hover:border-[#0f4c5c]/45 hover:bg-stone-50/70 text-stone-800'
                          }`}
                        >
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 transition ${
                              picked
                                ? 'bg-[#0f4c5c] text-white'
                                : 'bg-stone-100 text-stone-600 group-hover:bg-teal-100 group-hover:text-[#0f4c5c]'
                            }`}
                          >
                            {opt}
                          </span>
                          <span className="flex-1 leading-snug">
                            {activeQuestion[`option_${opt.toLowerCase()}`]}
                          </span>
                          {picked && <CheckCircle2 className="w-5 h-5 text-[#0f4c5c] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Action Footer */}
                <div className="px-6 py-4 bg-[#faf9f6] border-t border-stone-200 rounded-b-2xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold text-stone-700 cursor-pointer disabled:opacity-40"
                    >
                      <ArrowLeft className="w-4 h-4" /> Previous
                    </button>
                    <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-stone-400">
                      <Keyboard className="w-3.5 h-3.5" /> Press A–D to answer • ← → to move
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {currentIdx < questions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer shadow-sm"
                      >
                        Save & Next <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setConfirmSubmitOpen(true)}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer shadow-sm disabled:opacity-60"
                      >
                        <Send className="w-4 h-4" /> Review & Submit
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT: Sticky Candidate & Question Palette Panel (4/12 cols) */}
              <aside className="lg:col-span-4 xl:col-span-3 space-y-4 lg:sticky lg:top-20">
                {/* Candidate Identity Card */}
                <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#0f4c5c] text-amber-300 font-bold text-sm flex items-center justify-center shrink-0">
                      {getInitials(studentName || 'Student')}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-stone-900 text-sm truncate">{studentName}</p>
                      <p className="text-[11px] text-stone-500">
                        Class {classRoman(test.class_num)}
                        {test.section === 'all' ? '' : `-${test.section}`}
                        {rollNo ? ` • Roll #${rollNo}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-stone-100 flex items-center justify-between text-[11px]">
                    <span className="text-stone-500 font-medium">Exam Integrity</span>
                    {tabWarnings === 0 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <ShieldCheck className="w-3.5 h-3.5" /> Clean
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-800 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5" /> {tabWarnings} alert{tabWarnings === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Question Palette */}
                <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-stone-600">Question Palette</h4>
                    <span className="text-[11px] font-semibold text-stone-400">{questions.length} total</span>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2">
                    {questions.map((q, i) => {
                      const isCurrent = i === currentIdx;
                      const isAnswered = Boolean(answers[String(q.id)]);
                      const isFlagged = flagged.has(q.id);
                      const style = isFlagged
                        ? 'bg-purple-600 text-white border-purple-700'
                        : isAnswered
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-[#faf9f6] text-stone-700 border-stone-300 hover:border-[#0f4c5c]';
                      return (
                        <button
                          key={q.id}
                          onClick={() => setCurrentIdx(i)}
                          className={`h-10 rounded-xl text-xs font-bold border transition cursor-pointer ${style} ${
                            isCurrent ? 'ring-2 ring-offset-2 ring-[#0f4c5c]' : ''
                          }`}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>

                  {/* Color Legend & Counters */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-3 border-t border-stone-100">
                    <div className="flex items-center gap-2 text-stone-600">
                      <span className="w-3 h-3 rounded bg-emerald-600 shrink-0" />
                      <span>Answered: <strong>{answeredCount}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 text-stone-600">
                      <span className="w-3 h-3 rounded bg-stone-200 border border-stone-300 shrink-0" />
                      <span>Left: <strong>{remainingCount}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 text-stone-600 col-span-2">
                      <span className="w-3 h-3 rounded bg-purple-600 shrink-0" />
                      <span>Marked for Review: <strong>{flaggedCount}</strong></span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirmSubmitOpen(true)}
                    className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submitting ? 'Submitting...' : 'Submit Exam'}
                  </button>
                </div>
              </aside>
            </div>

            {/* Custom Submit Confirmation Modal */}
            {confirmSubmitOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/55 backdrop-blur-[2px]">
                <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-stone-200 p-6 space-y-5">
                  <div>
                    <h3 className="text-lg font-bold text-stone-900 font-display">Submit Your Exam?</h3>
                    <p className="text-xs text-stone-500 mt-1">Once submitted, you cannot change your answers.</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                      <p className="text-xl font-extrabold text-emerald-700">{answeredCount}</p>
                      <p className="text-[10px] font-bold text-emerald-800 uppercase">Answered</p>
                    </div>
                    <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
                      <p className="text-xl font-extrabold text-stone-700">{remainingCount}</p>
                      <p className="text-[10px] font-bold text-stone-500 uppercase">Skipped</p>
                    </div>
                    <div className="rounded-xl bg-purple-50 border border-purple-200 p-3">
                      <p className="text-xl font-extrabold text-purple-700">{flaggedCount}</p>
                      <p className="text-[10px] font-bold text-purple-800 uppercase">Flagged</p>
                    </div>
                  </div>
                  {remainingCount > 0 && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      You still have <strong>{remainingCount}</strong> unanswered question{remainingCount === 1 ? '' : 's'}.
                    </p>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSubmitOpen(false)}
                      className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
                    >
                      Go Back
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm & Submit
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: Branded, Personalized Official Result / Confirmation Slip */}
        {result && (
          <div className="w-full max-w-3xl space-y-5">
            <div className="bg-white rounded-2xl border-2 border-[#0f4c5c]/20 shadow-sm overflow-hidden print-sheet">
              <div className="bg-gradient-to-r from-[#0c3945] via-[#0f4c5c] to-[#135d66] text-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-6 h-6 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-serif-doc text-xl font-bold leading-tight">{school.school_name}</h2>
                    <p className="text-[11px] text-teal-100/85 mt-0.5">
                      {school.address || `Academic Session ${school.academic_year}`}
                    </p>
                  </div>
                </div>
                <div className="sm:text-right">
                  <span className="inline-block px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-bold uppercase tracking-widest">
                    {result.result_visibility === 'hidden' ? 'Submission Receipt' : 'Official Scorecard'}
                  </span>
                  <p className="font-mono text-xs text-teal-100 mt-1">Ref: {result.ref_id}</p>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                      {result.result_visibility === 'hidden' ? (
                        <><ShieldCheck className="w-3.5 h-3.5" /> Response Securely Recorded</>
                      ) : (
                        <><CheckCircle2 className="w-3.5 h-3.5" /> Test Submitted Successfully</>
                      )}
                    </div>
                    <h3 className="text-2xl font-bold text-stone-900 font-display">{test?.title}</h3>
                    <p className="text-sm text-stone-600 max-w-xl leading-relaxed font-serif-doc italic">
                      “{result.message}”
                    </p>
                  </div>
                  {result.result_visibility !== 'hidden' && (
                    <div className="shrink-0 w-24 h-24 rounded-2xl bg-[#faf9f6] border-2 border-[#0f4c5c]/25 flex flex-col items-center justify-center">
                      <Award className="w-4 h-4 text-amber-600 mb-0.5" />
                      <span className="text-2xl font-extrabold text-[#0f4c5c] font-display leading-none">{result.grade}</span>
                      <span className="text-[10px] font-semibold text-stone-500 mt-1 text-center px-1">{result.grade_label}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#faf9f6] border border-stone-200 rounded-xl p-4">
                  <div>
                    <span className="text-stone-400 block">Student</span>
                    <strong className="text-stone-900">{result.student_name || studentName}</strong>
                  </div>
                  <div>
                    <span className="text-stone-400 block">Class / Roll</span>
                    <strong className="text-stone-900">
                      {result.class_label || `Class ${classRoman(test?.class_num || 10)}`}
                      {result.roll_no ? ` • #${result.roll_no}` : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="text-stone-400 block">Time Taken</span>
                    <strong className="text-stone-900">
                      {Math.floor((result.time_taken_seconds || 0) / 60)}m {(result.time_taken_seconds || 0) % 60}s
                    </strong>
                  </div>
                  <div>
                    <span className="text-stone-400 block">Submitted On</span>
                    <strong className="text-stone-900">
                      {new Date(result.submitted_at || Date.now()).toLocaleString('en-IN', {
                        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
                      })}
                    </strong>
                  </div>
                </div>

                {result.result_visibility !== 'hidden' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                      <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3">
                        <p className="text-[10px] uppercase font-bold text-teal-700">Score</p>
                        <p className="text-xl font-extrabold text-[#0f4c5c] mt-0.5">{result.score}/{result.max_score}</p>
                      </div>
                      <div className="rounded-xl border border-stone-200 bg-white p-3">
                        <p className="text-[10px] uppercase font-bold text-stone-500">Percent</p>
                        <p className="text-xl font-extrabold text-stone-900 mt-0.5">{result.percentage}%</p>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                        <p className="text-[10px] uppercase font-bold text-emerald-700">Correct</p>
                        <p className="text-xl font-extrabold text-emerald-800 mt-0.5">{result.correct_count}</p>
                      </div>
                      <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                        <p className="text-[10px] uppercase font-bold text-rose-700">Wrong</p>
                        <p className="text-xl font-extrabold text-rose-800 mt-0.5">{result.wrong_count}</p>
                      </div>
                      <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 col-span-2 sm:col-span-1">
                        <p className="text-[10px] uppercase font-bold text-stone-500">Skipped</p>
                        <p className="text-xl font-extrabold text-stone-700 mt-0.5">{result.skipped_count}</p>
                      </div>
                    </div>

                    {result.result_visibility === 'score_only' && (
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                        Your teacher has enabled <strong>Score Only</strong> mode — individual answer explanations are hidden for now.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0" />
                    <span>
                      You answered <strong>{result.answered} out of {result.total_questions}</strong> questions. Scores and answer reviews are currently held by your teacher and will be shared separately.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-200 no-print">
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                  </button>
                  <button
                    onClick={onExit}
                    className="px-5 py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>

            {result.review && (
              <div className="space-y-3">
                <h3 className="font-bold text-stone-800 font-display text-sm px-1">Detailed Answer Review</h3>
                {result.review.map((r: any, idx: number) => (
                  <div
                    key={r.id}
                    className={`bg-white rounded-2xl border p-4 space-y-2 text-xs ${
                      r.is_correct ? 'border-emerald-200' : 'border-rose-200/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-stone-900 text-sm flex items-start gap-2">
                        {r.is_correct ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <span>Q{idx + 1}. {r.question_text}</span>
                      </p>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.is_correct ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
                        }`}
                      >
                        {r.is_correct ? `+${r.marks}` : '0'} / {r.marks}
                      </span>
                    </div>
                    <p className="pl-6 text-stone-600">
                      Your answer: <strong>{r.selected ? `${r.selected}. ${r.options[r.selected]}` : 'Skipped'}</strong>
                      {!r.is_correct && (
                        <> • Correct: <strong className="text-emerald-700">{r.correct_option}. {r.options[r.correct_option]}</strong></>
                      )}
                    </p>
                    {r.explanation && <p className="pl-6 text-stone-500 italic bg-stone-50 rounded-lg py-1.5 px-2.5">{r.explanation}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

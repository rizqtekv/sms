import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Plus,
  Radio,
  Copy,
  ExternalLink,
  Play,
  Square,
  Trash2,
  ArrowLeft,
  Download,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileQuestion,
  Users,
  Sparkles,
  Eye,
  EyeOff,
  ScrollText,
  Upload,
  RotateCcw,
  CalendarClock,
  MessageCircle,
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
import { api } from '../api';
import { SchoolSettings, User } from '../types';
import { classRoman, exportToCsv } from '../utils';
import { Badge, ConfirmDialog, LoadingState, Modal, StatCard } from '../components/ui';
import { ImportQuestionsModal } from '../components/ImportQuestionsModal';

function parseBulkQuestions(raw: string) {
  // Format: Question | A | B | C | D | Answer(A-D) | Marks(optional)
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|'))
    .map((line) => {
      const parts = line.split('|').map((p) => p.trim());
      return {
        question_text: parts[0] || '',
        option_a: parts[1] || '',
        option_b: parts[2] || '',
        option_c: parts[3] || '—',
        option_d: parts[4] || '—',
        correct_option: (parts[5] || 'A').toUpperCase().slice(0, 1),
        marks: Number(parts[6]) || 1,
      };
    })
    .filter((q) => q.question_text && q.option_a && q.option_b);
}

export function OnlineTestsPage({
  school,
  user,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [tests, setTests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [tab, setTab] = useState<'monitor' | 'questions' | 'logs'>('monitor');
  const [sseConnected, setSseConnected] = useState(false);
  const [lastEventMsg, setLastEventMsg] = useState('');

  // Create test modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    subject_name: 'Mathematics',
    class_num: 10,
    section: 'all',
    duration_minutes: 15,
    result_visibility: 'full' as 'full' | 'score_only',
    scheduled_start: '',
    scheduled_end: '',
  });
  const [schedModal, setSchedModal] = useState(false);
  const [schedForm, setSchedForm] = useState({ scheduled_start: '', scheduled_end: '' });

  // Add question form
  const [qForm, setQForm] = useState({
    question_text: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_option: 'A',
    marks: 1,
    explanation: '',
  });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const esRef = useRef<EventSource | null>(null);
  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const sections = (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      setTests(await api<any[]>('/api/live-tests'));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const loadDetail = useCallback(async (id: number) => {
    try {
      setDetail(await api(`/api/live-tests/${id}`));
    } catch (err: any) {
      notify('error', err.message);
    }
  }, [notify]);

  // Real-time SSE connection when monitoring a test
  useEffect(() => {
    if (!selectedId) {
      esRef.current?.close();
      setSseConnected(false);
      return;
    }
    loadDetail(selectedId);

    const es = new EventSource(`/api/live-tests/${selectedId}/stream`, { withCredentials: true });
    esRef.current = es;
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'snapshot' || data.type === 'update') {
          setDetail((prev: any) =>
            prev
              ? { ...prev, summary: data.summary, attempts: data.attempts, questionStats: data.questionStats, events: data.events || prev.events }
              : prev
          );
          if (data.event === 'joined') setLastEventMsg(`${data.student_name} joined the test`);
          if (data.event === 'answer') setLastEventMsg(`${data.student_name} answered a question`);
          if (data.event === 'submitted') setLastEventMsg(`${data.student_name} submitted their test!`);
          if (data.event === 'tab_switch') setLastEventMsg(`⚠ ${data.student_name} switched tabs`);
        } else if (data.type === 'status') {
          setDetail((prev: any) =>
            prev ? { ...prev, test: data.test, events: data.events || prev.events } : prev
          );
          loadList();
        }
      } catch {}
    };

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [selectedId, loadDetail, loadList]);

  const studentUrl = (code: string) => `${window.location.origin}/test/${code}`;

  const copyLink = (code: string) => {
    navigator.clipboard?.writeText(studentUrl(code));
    notify('success', `Copied student link for code ${code}`);
  };

  const createTest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api<any>('/api/live-tests', {
        method: 'POST',
        body: JSON.stringify(createForm),
      });
      notify('success', `Created test! Join code: ${created.join_code}`);
      setCreateOpen(false);
      setCreateForm({ title: '', subject_name: 'Mathematics', class_num: 10, section: 'all', duration_minutes: 15, result_visibility: 'full', scheduled_start: '', scheduled_end: '' });
      await loadList();
      setSelectedId(created.id);
      setTab('questions');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const setStatus = async (id: number, status: 'draft' | 'live' | 'ended') => {
    try {
      const updated = await api<any>(`/api/live-tests/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      notify('success', status === 'live' ? `Test is now LIVE! Code: ${updated.join_code}` : status === 'ended' ? 'Test ended.' : 'Moved back to Draft.');
      loadList();
      if (selectedId === id) loadDetail(id);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const updateResultSharing = async (id: number, visibility: 'full' | 'score_only' | 'hidden') => {
    try {
      const updated = await api<any>(`/api/live-tests/${id}/result-sharing`, {
        method: 'POST',
        body: JSON.stringify({ result_visibility: visibility }),
      });
      setDetail((prev: any) => (prev ? { ...prev, test: updated } : prev));
      const labels = { full: 'Score + Answer Review', score_only: 'Score Only', hidden: 'Hidden (Held)' };
      notify('success', `Result sharing set to: ${labels[visibility]}`);
      loadList();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const publishResults = async (id: number, published: boolean, vis?: 'full' | 'score_only') => {
    try {
      const updated = await api<any>(`/api/live-tests/${id}/publish-results`, {
        method: 'POST',
        body: JSON.stringify({ published, result_visibility: vis }),
      });
      setDetail((prev: any) => (prev ? { ...prev, test: updated } : prev));
      notify('success', published ? 'Results published to students!' : 'Results held back from students.');
      loadList();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const toIsoOrEmpty = (val: string) => {
    if (!val) return '';
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? val : d.toISOString();
  };

  const toLocalInput = (val?: string | null) => {
    if (!val) return '';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return val;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const saveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    try {
      const updated = await api<any>(`/api/live-tests/${selectedId}/schedule`, {
        method: 'POST',
        body: JSON.stringify({
          scheduled_start: toIsoOrEmpty(schedForm.scheduled_start),
          scheduled_end: toIsoOrEmpty(schedForm.scheduled_end),
        }),
      });
      setDetail((prev: any) => (prev ? { ...prev, test: updated } : prev));
      notify('success', schedForm.scheduled_start ? 'Test schedule saved — will auto-start/end on time!' : 'Schedule cleared.');
      setSchedModal(false);
      loadList();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const resetAttempt = (testId: number, attemptId: number, stuName: string) => {
    setConfirmState({
      title: `Allow ${stuName} to Retake?`,
      message: `Resets ${stuName}'s submitted attempt so they can retake this online test fresh.`,
      confirmLabel: 'Reset Attempt',
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api(`/api/live-tests/${testId}/attempts/${attemptId}`, { method: 'DELETE' });
          notify('success', `Attempt reset — ${stuName} may now retake the test.`);
          loadDetail(testId);
        } catch (err: any) {
          notify('error', err.message);
        }
      },
    });
  };

  const deleteTest = (id: number, title: string) => {
    setConfirmState({
      title: `Delete "${title}"?`,
      message: 'Permanently deletes this test along with all its questions and student attempts.',
      confirmLabel: 'Delete Test',
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api(`/api/live-tests/${id}`, { method: 'DELETE' });
          notify('success', 'Test deleted');
          if (selectedId === id) setSelectedId(null);
          loadList();
        } catch (err: any) {
          notify('error', err.message);
        }
      },
    });
  };

  const addQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    try {
      await api(`/api/live-tests/${selectedId}/questions`, {
        method: 'POST',
        body: JSON.stringify(qForm),
      });
      setQForm({ question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', marks: 1, explanation: '' });
      notify('success', 'Question added');
      loadDetail(selectedId);
      loadList();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const addBulkQuestions = async () => {
    if (!selectedId) return;
    const parsed = parseBulkQuestions(bulkText);
    if (!parsed.length) {
      notify('error', 'No valid lines found. Use format: Question | Opt A | Opt B | Opt C | Opt D | Answer');
      return;
    }
    try {
      const res = await api<{ added: number }>(`/api/live-tests/${selectedId}/questions/bulk`, {
        method: 'POST',
        body: JSON.stringify({ questions: parsed }),
      });
      notify('success', `Added ${res.added} questions`);
      setBulkOpen(false);
      setBulkText('');
      loadDetail(selectedId);
      loadList();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const deleteQuestion = async (qId: number) => {
    if (!selectedId) return;
    try {
      await api(`/api/live-tests/questions/${qId}`, { method: 'DELETE' });
      notify('success', 'Question removed');
      loadDetail(selectedId);
      loadList();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const exportResults = () => {
    if (!detail?.attempts?.length) return;
    exportToCsv(
      `test-results-${detail.test.join_code}.csv`,
      detail.attempts.map((a: any, i: number) => ({
        Rank: i + 1,
        Student: a.student_name,
        RollNo: a.roll_no,
        Class: a.class_label,
        Status: a.status,
        Answered: `${a.answered_count}/${a.total_questions}`,
        Score: `${a.score}/${a.max_score}`,
        Percentage: `${a.percentage}%`,
        TabSwitches: a.tab_switches || 0,
      }))
    );
  };

  // ---------------- LIST VIEW ----------------
  if (!selectedId) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-stone-900 font-display flex items-center gap-2.5">
              Online & Real-Time Tests
            </h1>
            <p className="text-sm text-stone-500">
              Create MCQ tests, share a 6-character join code, and watch students answer & submit live.
            </p>
          </div>
          {canEdit && (
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Online Test
            </button>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading online tests..." />
        ) : tests.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center text-stone-500 text-sm">
            No online tests created yet. Click <strong>Create Online Test</strong> to get started.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {tests.map((t) => (
              <div
                key={t.id}
                className={`bg-white rounded-2xl border p-5 flex flex-col justify-between gap-4 transition hover:shadow-md ${
                  t.status === 'live' ? 'border-emerald-300 ring-1 ring-emerald-200/70' : 'border-stone-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        t.status === 'live'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : t.status === 'ended'
                          ? 'bg-stone-100 text-stone-600 border-stone-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {t.status === 'live' && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      )}
                      {t.status === 'live' ? 'LIVE NOW' : t.status === 'ended' ? 'Ended' : 'Draft'}
                    </span>

                    <button
                      onClick={() => copyLink(t.join_code)}
                      title="Copy student join link"
                      className="inline-flex items-center gap-1 font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#f6f5f1] hover:bg-teal-50 border border-stone-200 text-[#0f4c5c] cursor-pointer"
                    >
                      {t.join_code} <Copy className="w-3 h-3" />
                    </button>
                  </div>

                  <h3 className="text-lg font-bold text-stone-900 font-display mt-3 leading-snug">{t.title}</h3>
                  <p className="text-xs text-stone-500 mt-1">
                    {t.subject_name} • Class {classRoman(t.class_num)}
                    {t.section === 'all' ? ' (All Sections)' : `-${t.section}`}
                  </p>
                  {t.scheduled_start && (
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f4c5c] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg">
                      <CalendarClock className="w-3 h-3" />
                      {new Date(t.scheduled_start).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 mt-4 text-center text-xs bg-[#faf9f6] rounded-xl p-2.5 border border-stone-200/70">
                    <div>
                      <span className="text-stone-400 block text-[10px]">Questions</span>
                      <strong className="text-stone-900">{t.question_count}</strong>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[10px]">Duration</span>
                      <strong className="text-stone-900">{t.duration_minutes}m</strong>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[10px]">Joined</span>
                      <strong className={t.active_count > 0 ? 'text-emerald-700' : 'text-stone-900'}>
                        {t.attempt_count}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
                  <button
                    onClick={() => {
                      setSelectedId(t.id);
                      setTab(t.question_count > 0 ? 'monitor' : 'questions');
                    }}
                    className="flex-1 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
                  >
                    {t.status === 'live' ? 'Open Live Monitor' : 'Manage Test'}
                  </button>
                  {canEdit && t.status !== 'live' && (
                    <button
                      onClick={() => setStatus(t.id, 'live')}
                      title="Go Live"
                      className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                    </button>
                  )}
                  {canEdit && t.status === 'live' && (
                    <a
                      href={`/test/${t.join_code}`}
                      target="_blank"
                      rel="noreferrer"
                      title="Open Student Test View"
                      className="p-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {canEdit && (
                    <button
                      onClick={() => deleteTest(t.id, t.title)}
                      title="Delete test"
                      className="p-2 rounded-xl border border-stone-200 text-stone-400 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create Test Modal */}
        <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Online Test" maxWidth="max-w-md">
          <form onSubmit={createTest} className="space-y-3.5 text-sm">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Test Title *</label>
              <input
                required
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                placeholder="e.g. Chapter 4 Algebra Live Quiz"
                className="w-full px-3 py-2 rounded-xl border border-stone-300"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Subject *</label>
                <input
                  required
                  value={createForm.subject_name}
                  onChange={(e) => setCreateForm({ ...createForm, subject_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Duration (mins)</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={createForm.duration_minutes}
                  onChange={(e) => setCreateForm({ ...createForm, duration_minutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Class</label>
                <select
                  value={createForm.class_num}
                  onChange={(e) => setCreateForm({ ...createForm, class_num: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Section</label>
                <select
                  value={createForm.section}
                  onChange={(e) => setCreateForm({ ...createForm, section: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white"
                >
                  <option value="all">All Sections</option>
                  {sections.map((s) => <option key={s} value={s}>Section {s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Result Format (once published)</label>
              <select
                value={createForm.result_visibility}
                onChange={(e) => setCreateForm({ ...createForm, result_visibility: e.target.value as 'full' | 'score_only' })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-medium"
              >
                <option value="full">Score + Questions & Answer Review</option>
                <option value="score_only">Score Only (hide correct answers & explanations)</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Schedule Start (Optional)</label>
                <input
                  type="datetime-local"
                  value={createForm.scheduled_start}
                  onChange={(e) => setCreateForm({ ...createForm, scheduled_start: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Schedule End (Optional)</label>
                <input
                  type="datetime-local"
                  value={createForm.scheduled_end}
                  onChange={(e) => setCreateForm({ ...createForm, scheduled_end: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">
                Create & Add Questions
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // ---------------- TEST DETAIL & REAL-TIME MONITOR ----------------
  if (!detail) return <LoadingState label="Connecting to live test room..." />;
  const { test, questions, summary, attempts, questionStats, events = [] } = detail;
  const visibility: 'full' | 'score_only' | 'hidden' =
    test.result_visibility || (test.show_result_immediately ? 'full' : 'hidden');

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            onClick={() => {
              setSelectedId(null);
              loadList();
            }}
            className="mt-0.5 p-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-stone-900 font-display">{test.title}</h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  test.status === 'live'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : test.status === 'ended'
                    ? 'bg-stone-100 text-stone-600 border-stone-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {test.status === 'live' && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
                {test.status === 'live' ? 'LIVE' : test.status === 'ended' ? 'Ended' : 'Draft'}
              </span>
              {sseConnected && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <Radio className="w-3.5 h-3.5" /> Real-time connected
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              {test.subject_name} • Class {classRoman(test.class_num)}
              {test.section === 'all' ? ' (All)' : `-${test.section}`} • {questions.length} Qs • {test.duration_minutes} mins
              {test.scheduled_start && (
                <span className="ml-2 font-semibold text-[#0f4c5c]">
                  • Scheduled: {new Date(test.scheduled_start).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  {test.scheduled_end ? ` → ${new Date(test.scheduled_end).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-stone-200/70 p-1">
            <button
              onClick={() => setTab('monitor')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'monitor' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              Live Monitor ({attempts.length})
            </button>
            <button
              onClick={() => setTab('questions')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'questions' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              Questions ({questions.length})
            </button>
            <button
              onClick={() => setTab('logs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'logs' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              Event Log ({events.length})
            </button>
          </div>

          {canEdit && (
            <button
              onClick={() => {
                setSchedForm({
                  scheduled_start: toLocalInput(test.scheduled_start),
                  scheduled_end: toLocalInput(test.scheduled_end),
                });
                setSchedModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5 text-[#0f4c5c]" />
              {test.scheduled_start ? 'Edit Schedule' : 'Schedule'}
            </button>
          )}
          {canEdit && test.status !== 'live' && (
            <button
              onClick={() => setStatus(test.id, 'live')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Start Live Test
            </button>
          )}
          {canEdit && test.status === 'live' && (
            <button
              onClick={() => setStatus(test.id, 'ended')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" /> End Test
            </button>
          )}
        </div>
      </div>

      {/* Shareable Join Code Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0c3945] to-[#135d66] text-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-amber-300 font-bold">
            Student Join Code — No Login Needed
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-1.5">
            <span className="font-mono text-3xl sm:text-4xl font-extrabold tracking-[0.2em] text-white">
              {test.join_code}
            </span>
            <button
              onClick={() => copyLink(test.join_code)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Student Link
            </button>
            <button
              onClick={() => {
                const msg = `*${school.school_name}* — Online Test\n\n*${test.title}*\nSubject: ${test.subject_name}\nClass: ${classRoman(test.class_num)}${test.section === 'all' ? '' : `-${test.section}`}\nDuration: ${test.duration_minutes} mins\nJoin Code: *${test.join_code}*\n\nJoin Link: ${studentUrl(test.join_code)}`;
                window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
            </button>
            <a
              href={`/test/${test.join_code}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Try Student View
            </a>
          </div>
          <p className="text-xs text-teal-100/85 mt-1.5 font-mono truncate max-w-xl">
            {studentUrl(test.join_code)}
          </p>
        </div>

        {lastEventMsg && (
          <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs max-w-xs">
            <p className="text-[10px] uppercase tracking-wider text-amber-200 font-semibold">Latest Live Activity</p>
            <p className="font-semibold text-white mt-0.5">{lastEventMsg}</p>
          </div>
        )}
      </div>

      {/* Separate Exam Status vs Results Published Control Bar */}
      {canEdit && (
        <div className="bg-white rounded-2xl border border-stone-200 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {Number(test.results_published) === 1 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                <Eye className="w-3.5 h-3.5" /> Results Published
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                <EyeOff className="w-3.5 h-3.5" /> Results Not Published (Held)
              </span>
            )}
            <span className="text-stone-500 hidden sm:inline">
              {Number(test.results_published) === 1
                ? 'Students can view their published scores.'
                : 'Ending the test only closes submissions — scores stay hidden until you click Publish.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={test.result_visibility === 'score_only' ? 'score_only' : 'full'}
              onChange={(e) => publishResults(test.id, Number(test.results_published) === 1, e.target.value as 'full' | 'score_only')}
              className="px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold"
              title="What students see once published"
            >
              <option value="full">Format: Score + Answer Review</option>
              <option value="score_only">Format: Score Only</option>
            </select>

            {Number(test.results_published) === 1 ? (
              <button
                onClick={() => publishResults(test.id, false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" /> Hold / Unpublish
              </button>
            ) : (
              <button
                onClick={() => publishResults(test.id, true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" /> Publish Results
              </button>
            )}
          </div>
        </div>
      )}

      {/* LIVE MONITOR TAB */}
      {tab === 'monitor' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <StatCard label="Joined" value={summary.totalJoined} sub={`${summary.inProgress} taking now`} icon={Users} accent="teal" />
            <StatCard label="Submitted" value={summary.submitted} sub={`${summary.totalJoined - summary.submitted} pending`} icon={CheckCircle2} accent="emerald" />
            <StatCard label="Average Score" value={`${summary.avgPercent}%`} sub={`${summary.avgScore} / ${summary.maxScore} marks`} icon={Clock} accent="amber" />
            <StatCard label="Tab Alerts" value={summary.tabAlerts} sub="Anti-cheat focus switches" icon={AlertTriangle} accent={summary.tabAlerts > 0 ? 'rose' : 'emerald'} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            {/* Live Leaderboard & Progress Table */}
            <div className="xl:col-span-2 bg-white rounded-2xl border border-stone-200 overflow-hidden">
              <div className="px-5 py-3.5 bg-[#faf9f6] border-b border-stone-200 flex items-center justify-between">
                <h3 className="font-bold text-stone-900 font-display text-sm">Live Student Progress & Leaderboard</h3>
                <button
                  onClick={exportResults}
                  disabled={!attempts.length}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold hover:bg-stone-50 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
              {attempts.length === 0 ? (
                <div className="py-14 text-center text-stone-500 text-sm">
                  Waiting for students to join with code <strong className="font-mono text-[#0f4c5c]">{test.join_code}</strong>…
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                      <tr>
                        <th className="py-2.5 px-4 text-left w-12">#</th>
                        <th className="py-2.5 px-3 text-left">Student</th>
                        <th className="py-2.5 px-3 text-left">Progress</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-center">Alerts</th>
                        <th className="py-2.5 px-4 text-right">Score</th>
                        {canEdit && <th className="py-2.5 px-3 text-center w-16">Retake</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {attempts.map((a: any, i: number) => {
                        const pctDone = a.total_questions > 0 ? Math.round((a.answered_count / a.total_questions) * 100) : 0;
                        return (
                          <tr key={a.id} className="hover:bg-stone-50/70">
                            <td className="py-3 px-4 font-bold text-stone-400">{i + 1}</td>
                            <td className="py-3 px-3">
                              <p className="font-semibold text-stone-900">{a.student_name}</p>
                              <p className="text-[11px] text-stone-500">{a.class_label} {a.roll_no ? `• Roll #${a.roll_no}` : ''}</p>
                            </td>
                            <td className="py-3 px-3 min-w-[140px]">
                              <div className="flex items-center justify-between text-[11px] text-stone-500 mb-1">
                                <span>{a.answered_count}/{a.total_questions} answered</span>
                                <span>{pctDone}%</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
                                <div
                                  className={`h-full transition-all duration-300 ${a.status === 'submitted' ? 'bg-emerald-600' : 'bg-[#0f4c5c]'}`}
                                  style={{ width: `${pctDone}%` }}
                                />
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <Badge tone={a.status === 'submitted' ? 'emerald' : 'amber'}>
                                {a.status === 'submitted' ? 'Submitted' : 'Taking'}
                              </Badge>
                            </td>
                            <td className="py-3 px-3 text-center">
                              {a.tab_switches > 0 ? (
                                <Badge tone="rose">⚠ {a.tab_switches}</Badge>
                              ) : (
                                <span className="text-xs text-stone-300">—</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-[#0f4c5c]">
                              {a.score} / {a.max_score}
                              <span className="block text-[10px] font-medium text-stone-400">{a.percentage}%</span>
                            </td>
                            {canEdit && (
                              <td className="py-3 px-3 text-center">
                                <button
                                  type="button"
                                  title={`Allow ${a.student_name} to retake`}
                                  onClick={() => resetAttempt(test.id, a.id, a.student_name)}
                                  className="p-1.5 rounded-lg text-stone-400 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Question-wise Accuracy Chart */}
            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <h3 className="font-bold text-stone-900 font-display text-sm">Question-wise Accuracy (%)</h3>
              <p className="text-xs text-stone-500 mb-4">Quickly spot topics students struggled with</p>
              {questionStats.length === 0 ? (
                <div className="py-12 text-center text-xs text-stone-400">Add questions to view accuracy.</div>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={questionStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#57534e' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#57534e' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ borderRadius: 10, borderColor: '#e7e5e4', fontSize: 12 }}
                        formatter={(v: any) => [`${v}%`, 'Correct']}
                      />
                      <Bar dataKey="accuracy" fill="#0f4c5c" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QUESTIONS BUILDER TAB */}
      {tab === 'questions' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
          {/* Add Question Form */}
          {canEdit && (
            <form onSubmit={addQuestion} className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-stone-900 font-display flex items-center gap-1.5">
                  <FileQuestion className="w-4 h-4 text-[#0f4c5c]" /> Add MCQ Question
                </h3>
                <button
                  type="button"
                  onClick={() => setBulkOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0f4c5c] bg-teal-50 border border-teal-300 px-2.5 py-1 rounded-lg hover:bg-teal-100 cursor-pointer"
                >
                  <Upload className="w-3 h-3" /> Bulk Upload (Excel / Image)
                </button>
              </div>
              <textarea
                required
                rows={2}
                value={qForm.question_text}
                onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })}
                placeholder="Write your question here..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300"
              />
              {(['a', 'b', 'c', 'd'] as const).map((k) => {
                const opt = k.toUpperCase();
                return (
                  <div key={k} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correct"
                      checked={qForm.correct_option === opt}
                      onChange={() => setQForm({ ...qForm, correct_option: opt })}
                      title={`Mark Option ${opt} as correct`}
                      className="accent-emerald-600 w-4 h-4 cursor-pointer"
                    />
                    <span className="font-bold text-xs w-5 text-stone-500">{opt}.</span>
                    <input
                      required
                      value={(qForm as any)[`option_${k}`]}
                      onChange={(e) => setQForm({ ...qForm, [`option_${k}`]: e.target.value })}
                      placeholder={`Option ${opt}`}
                      className={`flex-1 px-3 py-1.5 rounded-lg border text-xs ${
                        qForm.correct_option === opt ? 'border-emerald-400 bg-emerald-50/40' : 'border-stone-300'
                      }`}
                    />
                  </div>
                );
              })}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-stone-500 block">Marks</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={qForm.marks}
                    onChange={(e) => setQForm({ ...qForm, marks: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] font-semibold text-stone-500 block">Explanation (Optional)</label>
                  <input
                    value={qForm.explanation}
                    onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })}
                    placeholder="Shown in answer review"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs"
                  />
                </div>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white font-bold text-xs cursor-pointer">
                + Add Question
              </button>
            </form>
          )}

          {/* Question List */}
          <div className={`${canEdit ? 'lg:col-span-3' : 'lg:col-span-5'} space-y-3`}>
            {questions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-200 py-14 px-6 text-center space-y-3">
                <FileQuestion className="w-9 h-9 text-stone-300 mx-auto" />
                <p className="text-sm font-semibold text-stone-700">No questions added yet</p>
                <p className="text-xs text-stone-400">Add one on the left, or upload a whole question paper via Excel / Image OCR.</p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setBulkOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Excel / Image / Paste
                  </button>
                )}
              </div>
            ) : (
              questions.map((q: any, idx: number) => (
                <div key={q.id} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-stone-900 text-sm">
                      <span className="text-[#0f4c5c] mr-1.5">Q{idx + 1}.</span>
                      {q.question_text}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge tone="teal">{q.marks}m</Badge>
                      {canEdit && (
                        <button
                          onClick={() => deleteQuestion(q.id)}
                          className="p-1 rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                      const isCorrect = q.correct_option === opt;
                      return (
                        <div
                          key={opt}
                          className={`px-3 py-1.5 rounded-lg border ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                              : 'bg-stone-50 border-stone-200 text-stone-700'
                          }`}
                        >
                          <span className="font-bold mr-1">{opt}.</span> {q[`option_${opt.toLowerCase()}`]}
                        </div>
                      );
                    })}
                  </div>
                  {q.explanation && (
                    <p className="text-[11px] text-stone-500 italic">Explanation: {q.explanation}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* EVENT LOG TAB */}
      {tab === 'logs' && (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <div className="px-5 py-3.5 bg-[#faf9f6] border-b border-stone-200 flex items-center justify-between">
            <h3 className="font-bold text-stone-900 font-display text-sm flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-[#0f4c5c]" /> Real-Time Test Event Log
            </h3>
            <Badge tone={sseConnected ? 'emerald' : 'stone'}>{sseConnected ? 'Live Stream Active' : 'Snapshot'}</Badge>
          </div>
          {events.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-500">
              No events logged for this test yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 max-h-[460px] overflow-y-auto">
              {events.map((ev: any) => (
                <div key={ev.id} className="px-5 py-3 flex items-start justify-between gap-3 text-xs hover:bg-stone-50/70">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                        ev.severity === 'warning' ? 'bg-amber-500' :
                        ev.severity === 'danger' ? 'bg-rose-600' :
                        ev.severity === 'success' ? 'bg-emerald-600' : 'bg-[#0f4c5c]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900">{ev.title}</p>
                      {ev.message && <p className="text-stone-500 mt-0.5">{ev.message}</p>}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-stone-400 shrink-0">
                    {new Date((ev.created_at || '').replace(' ', 'T') + 'Z').toLocaleTimeString('en-IN', {
                      hour: '2-digit', minute: '2-digit', second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Schedule Modal */}
      <Modal
        open={schedModal}
        onClose={() => setSchedModal(false)}
        title="Schedule Online Test"
        subtitle="Automatically starts the test at Start Time and closes submissions at End Time (results stay held until you publish)."
        maxWidth="max-w-md"
      >
        <form onSubmit={saveSchedule} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Auto-Start Date & Time</label>
            <input
              type="datetime-local"
              value={schedForm.scheduled_start}
              onChange={(e) => setSchedForm({ ...schedForm, scheduled_start: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-stone-300"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Auto-End Date & Time</label>
            <input
              type="datetime-local"
              value={schedForm.scheduled_end}
              onChange={(e) => setSchedForm({ ...schedForm, scheduled_end: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-stone-300"
            />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={() => setSchedForm({ scheduled_start: '', scheduled_end: '' })}
              className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
            >
              Clear Schedule
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSchedModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">
                Save Schedule
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Bulk Import Questions Modal (Excel / Image OCR / Paste) */}
      <ImportQuestionsModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        testId={test.id}
        testTitle={test.title}
        notify={notify}
        onImported={() => {
          loadDetail(test.id);
          loadList();
        }}
      />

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

import React, { useEffect, useState, useCallback } from 'react';
import {
  GraduationCap,
  LayoutDashboard,
  Radio,
  Award,
  CalendarCheck,
  Wallet,
  Clock,
  UserCircle,
  LogOut,
  Lock,
  ArrowRight,
  Play,
  CheckCircle2,
  Menu,
  X,
  KeyRound,
  Sparkles,
  CalendarDays,
  Printer,
  Utensils,
  BookOpen,
  Phone,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Bell,
  CheckCheck,
  FileSearch,
  XCircle,
  CalendarClock,
  Megaphone,
  Pin,
  Eye,
  EyeOff,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, Student } from '../types';
import { classRoman, DAYS, formatCurrency, formatDate, getInitials, PERIODS } from '../utils';
import { Badge, LoadingState, Modal, StatCard } from '../components/ui';
import { ThemeToggle } from '../theme';

export type StudentSection = 'dashboard' | 'tests' | 'notices' | 'results' | 'attendance' | 'fees' | 'timetable' | 'profile';

interface NavGroup {
  label: string;
  items: { id: StudentSection; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Learning',
    items: [
      { id: 'tests', label: 'Online Tests', icon: Radio },
      { id: 'notices', label: 'Notices & Homework', icon: Megaphone },
      { id: 'timetable', label: 'Timetable', icon: Clock },
      { id: 'results', label: 'Exam Results', icon: Award },
      { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    ],
  },
  {
    label: 'Account',
    items: [
      { id: 'fees', label: 'Fees & Receipts', icon: Wallet },
      { id: 'profile', label: 'My Profile', icon: UserCircle },
    ],
  },
];

const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);

function getSubjectTone(subject = ''): string {
  const s = subject.toLowerCase();
  if (s.includes('math')) return 'bg-indigo-50/90 border-indigo-200/85 text-indigo-950';
  if (s.includes('english')) return 'bg-amber-50/90 border-amber-200/85 text-amber-950';
  if (s.includes('hindi') || s.includes('sanskrit')) return 'bg-rose-50/90 border-rose-200/85 text-rose-950';
  if (s.includes('phys') && !s.includes('edu')) return 'bg-sky-50/90 border-sky-200/85 text-sky-950';
  if (s.includes('chem') || s.includes('bio') || s.includes('science') || s.includes('evs') || s.includes('environ'))
    return 'bg-emerald-50/90 border-emerald-200/85 text-emerald-950';
  if (s.includes('social') || s.includes('hist') || s.includes('geo') || s.includes('polit') || s.includes('general'))
    return 'bg-purple-50/90 border-purple-200/85 text-purple-950';
  if (s.includes('computer') || s.includes('info') || s.includes('it'))
    return 'bg-cyan-50/90 border-cyan-200/85 text-cyan-950';
  if (s.includes('account') || s.includes('business') || s.includes('econ'))
    return 'bg-teal-50/90 border-teal-200/85 text-teal-950';
  if (s.includes('physical') || s.includes('sport') || s.includes('yoga'))
    return 'bg-orange-50/90 border-orange-200/85 text-orange-950';
  return 'bg-stone-50 border-stone-200 text-stone-900';
}

export function StudentPortalApp({
  section,
  onNavigate,
  onOpenTest,
  onGoStaffLogin,
}: {
  section: StudentSection | 'login';
  onNavigate: (path: string) => void;
  onOpenTest: (code: string, student?: Student | null) => void;
  onGoStaffLogin: () => void;
}) {
  const [student, setStudent] = useState<Student | null>(null);
  const [school, setSchool] = useState<SchoolSettings | null>(null);
  const [booting, setBooting] = useState(true);

  // Login form state
  const [admInput, setAdmInput] = useState('');
  const [pwInput, setPwInput] = useState('');
  const [showStuPw, setShowStuPw] = useState(false);
  const [loginErr, setLoginErr] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [demoHint, setDemoHint] = useState<{ student: any; defaultPassword: string } | null>(null);
  const [quickCode, setQuickCode] = useState('');
  const [stuForgotOpen, setStuForgotOpen] = useState(false);
  const [stuFpAdm, setStuFpAdm] = useState('');
  const [stuFpNote, setStuFpNote] = useState('');
  const [stuFpBusy, setStuFpBusy] = useState(false);
  const [stuFpMsg, setStuFpMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Portal state
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [overview, setOverview] = useState<any>(null);
  const [tests, setTests] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [attData, setAttData] = useState<any>(null);
  const [feeData, setFeeData] = useState<any>(null);
  const [timetable, setTimetable] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Real-time Student Notifications & Live Sync
  const [sseLive, setSseLive] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [lastSeenId, setLastSeenId] = useState<number>(0);
  const [liveToast, setLiveToast] = useState<{ title: string; message?: string } | null>(null);
  const [reviewModal, setReviewModal] = useState<any>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const notifRef = React.useRef<HTMLDivElement>(null);

  const openTestReview = async (testId: number) => {
    setReviewLoading(true);
    setReviewModal({ loading: true });
    try {
      const data = await api(`/api/student/tests/${testId}/review`);
      setReviewModal(data);
    } catch (err: any) {
      setReviewModal(null);
      setLiveToast({ title: 'Review unavailable', message: err.message });
    } finally {
      setReviewLoading(false);
    }
  };

  const todayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const hydrate = useCallback(async () => {
    try {
      const res = await api<{ student: Student; school: SchoolSettings }>('/api/student-auth/me');
      setStudent(res.student);
      setSchool(res.school);
      if (section === 'login') onNavigate('/student/dashboard');
    } catch {
      setStudent(null);
      api('/api/public/school-info').then((s) => setSchool(s)).catch(() => {});
      api('/api/student-auth/demo-hint').then(setDemoHint).catch(() => {});
    } finally {
      setBooting(false);
    }
  }, [section, onNavigate]);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!student || section === 'login') return;
    if (section === 'dashboard') api('/api/student/overview').then(setOverview).catch(() => {});
    if (section === 'tests') api('/api/student/tests').then(setTests).catch(() => {});
    if (section === 'results') api('/api/student/results').then(setResults).catch(() => {});
    if (section === 'attendance') api('/api/student/attendance').then(setAttData).catch(() => {});
    if (section === 'fees') api('/api/student/fees').then(setFeeData).catch(() => {});
    if (section === 'timetable') api('/api/student/timetable').then(setTimetable).catch(() => {});
    if (section === 'notices') api('/api/student/notices').then(setNotices).catch(() => {});
  }, [student, section]);

  // Outside click closes notification popover
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Load DB-synced read cursor per student
  useEffect(() => {
    if (!student) return;
    setLastSeenId(Number((student as any).last_notif_seen_id || 0));
  }, [student]);

  // Auto-hide toast
  useEffect(() => {
    if (!liveToast) return;
    const t = setTimeout(() => setLiveToast(null), 4500);
    return () => clearTimeout(t);
  }, [liveToast]);

  // Real-time SSE connection for student notifications + live auto-refresh
  useEffect(() => {
    if (!student) {
      setSseLive(false);
      return;
    }
    const es = new EventSource('/api/student/stream', { withCredentials: true });
    es.onopen = () => setSseLive(true);
    es.onerror = () => setSseLive(false);
    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'init') {
          setNotifs(data.items || []);
        } else if (data.type === 'notification' && data.item) {
          setNotifs((prev) => [data.item, ...prev].slice(0, 25));
          setLiveToast({ title: data.item.title, message: data.item.message });
          const topic = data.refreshTopic;
          // Auto-refresh matching data live with ZERO manual reload!
          api('/api/student/overview').then(setOverview).catch(() => {});
          if (topic === 'timetable') api('/api/student/timetable').then(setTimetable).catch(() => {});
          if (topic === 'tests') api('/api/student/tests').then(setTests).catch(() => {});
          if (topic === 'attendance') api('/api/student/attendance').then(setAttData).catch(() => {});
          if (topic === 'fees') api('/api/student/fees').then(setFeeData).catch(() => {});
          if (topic === 'results') api('/api/student/results').then(setResults).catch(() => {});
          if (topic === 'notices') api('/api/student/notices').then(setNotices).catch(() => {});
        }
      } catch {}
    };
    return () => {
      es.close();
      setSseLive(false);
    };
  }, [student]);

  const unreadCount = notifs.filter((n) => Number(n.id) > lastSeenId).length;
  const markAllStudentNotifsRead = async () => {
    if (!student) return;
    try {
      const res = await api<{ lastSeenId: number }>('/api/student/notifications/read-all', { method: 'POST' });
      setLastSeenId(res.lastSeenId);
    } catch {}
  };

  const doLogin = async (adm: string, pw: string) => {
    setLoginErr('');
    setLoggingIn(true);
    try {
      const res = await api<{ student: Student; school: SchoolSettings }>('/api/student-auth/login', {
        method: 'POST',
        body: JSON.stringify({ admission_no: adm, password: pw }),
      });
      setStudent(res.student);
      setSchool(res.school);
      onNavigate('/student/dashboard');
    } catch (err: any) {
      setLoginErr(err.message);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await api('/api/student-auth/logout', { method: 'POST' }).catch(() => {});
    setStudent(null);
    onNavigate('/student/login');
  };

  const sym = school?.currency_symbol || '₹';

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#faf9f6]">
        <LoadingState label="Opening student portal..." />
      </div>
    );
  }

  // ---------------- STUDENT LOGIN ----------------
  if (!student || section === 'login') {
    return (
      <div className="min-h-screen flex flex-col lg:flex-row bg-[#faf9f6]">
        <div className="relative lg:w-[46%] bg-gradient-to-br from-[#0c3945] via-[#0f4c5c] to-[#135d66] text-white p-6 sm:p-8 lg:p-14 flex flex-col justify-between overflow-hidden">
          <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6 text-amber-300" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.2em] text-amber-200 font-bold">Student Portal</p>
                <p className="text-sm font-semibold truncate">{school?.school_name || 'SRMS College'}</p>
              </div>
            </div>
            <ThemeToggle variant="onDark" className="lg:hidden" />
          </div>

          <div className="relative z-10 my-7 sm:my-10 lg:my-0">
            <h1 className="font-serif-doc text-3xl lg:text-4xl font-bold leading-tight">
              Your Learning Hub for Classes I – XII
            </h1>
            <p className="text-teal-100/90 mt-3 text-sm lg:text-base max-w-md leading-relaxed">
              Sign in with your Admission Number to join live online tests, view exam report cards, check attendance, fee receipts, and your weekly timetable.
            </p>
          </div>

          <div className="relative z-10 border-t border-white/15 pt-5 flex items-center justify-between text-xs text-teal-100/80">
            <span>Session {school?.academic_year || '2026-27'}</span>
            <button onClick={onGoStaffLogin} className="underline hover:text-white cursor-pointer">
              Staff / Principal Login →
            </button>
          </div>
        </div>

        <div className="relative flex-1 flex items-center justify-center p-5 sm:p-10">
          <div className="hidden lg:block absolute top-6 right-6">
            <ThemeToggle variant="pill" showLabel />
          </div>
          <div className="w-full max-w-[420px] space-y-5">
            {/* Matching Portal Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-stone-100 border border-stone-200">
              <button
                type="button"
                onClick={onGoStaffLogin}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-stone-500 hover:text-stone-900 text-xs font-semibold transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Staff & Admin
              </button>
              <div className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white text-[#0f4c5c] text-xs font-bold shadow-sm">
                <GraduationCap className="w-3.5 h-3.5" /> Student Portal
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-stone-200 shadow-[0_12px_40px_-12px_rgba(12,57,69,0.12)] p-6 sm:p-8 space-y-5">
              <div>
                <h2 className="text-2xl font-extrabold text-stone-900 font-display tracking-tight">Student Sign In</h2>
                <p className="text-sm text-stone-500 mt-1">
                  Default password is <code className="bg-stone-200/70 px-1.5 py-0.5 rounded text-xs">student123</code> (or your DOB as DDMMYYYY).
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  doLogin(admInput, pwInput);
                }}
                className="space-y-4"
              >
                {loginErr && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 text-xs font-medium">
                    {loginErr}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Admission Number
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      value={admInput}
                      onChange={(e) => setAdmInput(e.target.value.toUpperCase())}
                      placeholder="e.g. SRMS-2026-1001"
                      className="w-full h-11 pl-10 pr-4 rounded-xl border border-stone-300 bg-[#faf9f6] font-mono text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c5c]/20 focus:border-[#0f4c5c]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-stone-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setStuFpAdm(admInput);
                        setStuFpNote('');
                        setStuFpMsg(null);
                        setStuForgotOpen(true);
                      }}
                      className="text-xs font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showStuPw ? 'text' : 'password'}
                      required
                      value={pwInput}
                      onChange={(e) => setPwInput(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-11 pl-10 pr-11 rounded-xl border border-stone-300 bg-[#faf9f6] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c5c]/20 focus:border-[#0f4c5c]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowStuPw((v) => !v)}
                      aria-label={showStuPw ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      {showStuPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full h-11 flex items-center justify-center gap-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  <span>{loggingIn ? 'Signing in...' : 'Sign In to Student Portal'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {demoHint?.student && (
                <button
                  type="button"
                  onClick={() => {
                    setAdmInput(demoHint.student.admission_no);
                    setPwInput(demoHint.defaultPassword);
                    doLogin(demoHint.student.admission_no, demoHint.defaultPassword);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-teal-200 bg-teal-50/60 hover:bg-teal-50 text-left transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0f4c5c] flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-600" /> Quick Demo Student
                    </p>
                    <p className="text-xs text-stone-700 mt-0.5 font-semibold truncate">
                      {demoHint.student.full_name} • Class {classRoman(demoHint.student.class_num)}-{demoHint.student.section} ({demoHint.student.admission_no})
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#0f4c5c] shrink-0" />
                </button>
              )}

              <div className="pt-4 border-t border-stone-200">
                <p className="text-xs font-bold text-stone-700 mb-2 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-emerald-600" /> Join a Live Online Test Directly
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (quickCode.trim()) onOpenTest(quickCode.trim().toUpperCase(), null);
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                    placeholder="Enter code (e.g. MATH10)"
                    className="flex-1 h-10 px-3 rounded-xl border border-stone-300 bg-[#faf9f6] font-mono text-xs uppercase tracking-wider"
                  />
                  <button
                    type="submit"
                    className="px-4 h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Join
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>

        {/* Student Forgot Password Modal */}
        <Modal
          open={stuForgotOpen}
          onClose={() => !stuFpBusy && setStuForgotOpen(false)}
          title="Student Password Help"
          subtitle="Request a password reset from your school office"
          maxWidth="max-w-md"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setStuFpMsg(null);
              setStuFpBusy(true);
              try {
                const res = await api<{ message: string }>('/api/student-auth/forgot-password', {
                  method: 'POST',
                  body: JSON.stringify({ admission_no: stuFpAdm.trim(), note: stuFpNote.trim() }),
                });
                setStuFpMsg({ type: 'ok', text: res.message });
                setStuFpNote('');
              } catch (err: any) {
                setStuFpMsg({ type: 'err', text: err.message });
              } finally {
                setStuFpBusy(false);
              }
            }}
            className="space-y-4 text-sm"
          >
            <p className="text-xs text-stone-500 leading-relaxed">
              Try your date of birth in <strong className="font-mono">DDMMYYYY</strong> format or default <strong className="font-mono">student123</strong>. If you still can&apos;t sign in, send a reset request to your school office below.
            </p>
            {stuFpMsg && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                  stuFpMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {stuFpMsg.text}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Admission Number *</label>
              <input
                required
                value={stuFpAdm}
                onChange={(e) => setStuFpAdm(e.target.value.toUpperCase())}
                placeholder="e.g. SRMS-2026-1001"
                className="w-full h-10 px-3 rounded-xl border border-stone-300 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Message / Parent Phone (Optional)</label>
              <input
                value={stuFpNote}
                onChange={(e) => setStuFpNote(e.target.value)}
                placeholder="e.g. Class 10-A, call guardian"
                className="w-full h-10 px-3 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={stuFpBusy}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {stuFpBusy ? 'Sending...' : 'Request Password Reset'}
            </button>
          </form>
        </Modal>
      </div>
    );
  }

  // ---------------- AUTHENTICATED STUDENT PORTAL ----------------
  const activeSection = section;
  const activeMeta = ALL_NAV.find((n) => n.id === activeSection) || ALL_NAV[0];

  const renderRail = (isCollapsed: boolean) => (
    <div
      className={`flex flex-col h-full bg-gradient-to-b from-[#0c3945] via-[#0d3b47] to-[#082c35] text-white select-none transition-[width] duration-200 border-r border-[#082831] ${
        isCollapsed ? 'w-[76px]' : 'w-64'
      }`}
    >
      {/* Aligned h-16 brand header */}
      <div
        className={`h-16 border-b border-white/10 flex items-center shrink-0 ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <button
          onClick={() => onNavigate('/student/dashboard')}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          title={school?.school_name || 'SRMS College'}
        >
          {school?.school_logo_data ? (
            <img src={school.school_logo_data} alt="" className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 shrink-0" />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300/25 to-amber-500/15 border border-amber-300/40 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-amber-300" />
            </div>
          )}
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="font-display font-bold text-sm truncate tracking-tight">{school?.school_name || 'SRMS College'}</p>
              <p className="text-[11px] text-amber-200/85 font-medium leading-none mt-0.5">Student Portal</p>
            </div>
          )}
        </button>
        {!isCollapsed && (
          <button onClick={() => setMobileOpen(false)} className="lg:hidden p-1 text-teal-200 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className={`flex-1 py-4 overflow-y-auto space-y-5 ${isCollapsed ? 'px-2.5' : 'px-3'}`}>
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!isCollapsed ? (
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-teal-300/55">
                {group.label}
              </p>
            ) : (
              <div className="mx-3 mb-2 h-px bg-white/10" />
            )}
            <div className="space-y-1">
              {group.items.map(({ id, label, icon: Icon }) => {
                const active = activeSection === id;
                return (
                  <button
                    key={id}
                    title={isCollapsed ? label : undefined}
                    onClick={() => {
                      onNavigate(`/student/${id}`);
                      setMobileOpen(false);
                    }}
                    className={`relative w-full flex items-center rounded-xl text-sm transition cursor-pointer group ${
                      isCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'
                    } ${
                      active
                        ? 'bg-white text-[#0c3945] font-semibold shadow-[0_4px_14px_rgba(0,0,0,0.18)]'
                        : 'text-teal-100/80 hover:bg-white/10 hover:text-white font-medium'
                    }`}
                  >
                    {active && !isCollapsed && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-amber-500" />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        active ? 'text-amber-600' : 'text-teal-300/75 group-hover:text-amber-200'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate">{label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={`border-t border-white/10 shrink-0 ${isCollapsed ? 'p-2.5' : 'p-3'}`}>
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-xs font-bold text-amber-200">
              {getInitials(student.full_name)}
            </div>
            <button onClick={handleLogout} title="Sign out" className="w-10 h-9 rounded-xl flex items-center justify-center text-teal-200 hover:bg-rose-500/20 hover:text-rose-200 cursor-pointer">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.07] border border-white/10">
              <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-xs font-bold text-amber-200 shrink-0">
                {getInitials(student.full_name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{student.full_name}</p>
                <p className="text-[11px] text-teal-200/75 truncate">
                  Class {classRoman(student.class_num)}-{student.section} • Roll #{student.roll_no}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-teal-100/90 hover:bg-rose-500/20 hover:text-rose-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#faf9f6]">
      <aside className="hidden lg:flex shrink-0 h-screen sticky top-0 z-40 group/sidebar no-print">
        {renderRail(collapsed)}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute top-16 -right-3 -translate-y-1/2 z-40 w-6 h-6 rounded-full bg-white border border-stone-300 text-stone-600 hover:text-[#0f4c5c] hover:border-[#0f4c5c] shadow-md flex items-center justify-center opacity-0 pointer-events-none group-hover/sidebar:opacity-100 group-hover/sidebar:pointer-events-auto transition-all duration-150 cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-stone-900/55 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full shadow-2xl">{renderRail(false)}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Aligned h-16 Top Bar */}
        <header className="h-16 bg-white/95 backdrop-blur-md border-b border-stone-200/90 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-2 -ml-2 rounded-xl text-stone-600 hover:bg-stone-100 cursor-pointer">
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-400 leading-none">
                <span>Student Portal</span>
                <span>/</span>
                <span className="text-[#0f4c5c] font-semibold font-mono truncate">{student.admission_no}</span>
              </div>
              <h2 className="font-display font-bold text-base text-stone-900 leading-tight mt-0.5 truncate">
                {activeMeta.label}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                sseLive
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-stone-100 text-stone-500 border-stone-200'
              }`}
              title={sseLive ? 'Real-time updates connected' : 'Reconnecting...'}
            >
              <span className={`w-2 h-2 rounded-full ${sseLive ? 'bg-emerald-500 animate-pulse' : 'bg-stone-400'}`} />
              {sseLive ? 'Live' : 'Offline'}
            </span>

            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f6f5f1] border border-stone-200 text-xs font-medium text-stone-600">
              <CalendarDays className="w-3.5 h-3.5 text-[#0f4c5c]" />
              <span>{todayLabel}</span>
            </div>

            <ThemeToggle />

            {/* Live Student Notification Bell */}
            <div ref={notifRef} className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Student notifications"
                className="relative w-9 h-9 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-stone-600 hover:text-[#0f4c5c] transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-[68px] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3 bg-[#faf9f6] border-b border-stone-200 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-stone-900">Updates & Alerts</p>
                      <p className="text-[10px] text-stone-500">Live updates for Class {classRoman(student.class_num)}-{student.section}</p>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllStudentNotifsRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
                    {notifs.length === 0 ? (
                      <div className="py-10 text-center text-xs text-stone-400">
                        No updates yet — changes from your teachers will appear here live!
                      </div>
                    ) : (
                      notifs.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            const topic = n.refresh_topic;
                            if (topic === 'timetable') onNavigate('/student/timetable');
                            else if (topic === 'tests') onNavigate('/student/tests');
                            else if (topic === 'attendance') onNavigate('/student/attendance');
                            else if (topic === 'fees') onNavigate('/student/fees');
                            else if (topic === 'results') onNavigate('/student/results');
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2.5 hover:bg-stone-50 transition cursor-pointer ${
                            Number(n.id) > lastSeenId ? 'bg-teal-50/45' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-stone-900 leading-snug">{n.title}</p>
                            <span className="text-[9px] uppercase font-bold text-[#0f4c5c] bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded shrink-0">
                              {n.category}
                            </span>
                          </div>
                          {n.message && <p className="text-[11px] text-stone-500 mt-0.5">{n.message}</p>}
                          <p className="text-[10px] text-stone-400 mt-1">
                            {new Date((n.created_at || '').replace(' ', 'T') + 'Z').toLocaleString('en-IN', {
                              day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
                            })}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => onNavigate('/student/tests')}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" /> Online Tests
            </button>
            <span className="px-2.5 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-[#0f4c5c] text-xs font-bold">
              Class {classRoman(student.class_num)}-{student.section}
            </span>
          </div>
        </header>

        {/* Full-width balanced content canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto space-y-5">
          {/* ---------------- MY DASHBOARD ---------------- */}
          {activeSection === 'dashboard' && overview && (
            <>
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0c3945] via-[#0f4c5c] to-[#1a6570] text-white p-6 sm:p-7 shadow-sm">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-amber-300 font-bold">
                      Academic Session {school?.academic_year || '2026-27'} • Class {classRoman(student.class_num)}-{student.section} (Roll #{student.roll_no})
                    </p>
                    <h1 className="font-serif-doc text-2xl sm:text-3xl font-bold mt-1">
                      Welcome back, {student.full_name}
                    </h1>
                    <p className="text-xs sm:text-sm text-teal-100/90 mt-1.5">
                      {school?.school_name || 'SRMS College'}
                      {overview.classTeacher ? ` • Class Teacher: ${overview.classTeacher.full_name}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => onNavigate('/student/timetable')}
                      className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold cursor-pointer"
                    >
                      View Timetable
                    </button>
                    <button
                      onClick={() => onNavigate('/student/tests')}
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-bold cursor-pointer"
                    >
                      Online Tests ({overview.liveTests.length} Live)
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 KPI cards matching Admin Portal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard
                  label="Attendance"
                  value={`${overview.attendance.percentage}%`}
                  sub={
                    overview.attendance.total > 0
                      ? `${overview.attendance.present}/${overview.attendance.total} days present`
                      : 'No attendance marked yet'
                  }
                  icon={CalendarCheck}
                  accent="emerald"
                />
                <StatCard
                  label="Fee Balance"
                  value={overview.fees.due > 0 ? formatCurrency(overview.fees.due, sym) : 'All Cleared'}
                  sub={`Paid ${formatCurrency(overview.fees.paid, sym)} of ${formatCurrency(overview.fees.billed, sym)}`}
                  icon={Wallet}
                  accent={overview.fees.due > 0 ? 'rose' : 'emerald'}
                />
                <StatCard
                  label="Live Online Tests"
                  value={overview.liveTests.length}
                  sub={`Available for Class ${classRoman(student.class_num)}`}
                  icon={Radio}
                  accent="teal"
                />
                <StatCard
                  label="Today's Periods"
                  value={overview.todaySchedule?.length || 0}
                  sub={overview.isSunday ? 'Sunday (showing Monday)' : `Schedule for ${overview.todayDay}`}
                  icon={Clock}
                  accent="amber"
                />
              </div>

              {/* Main 2-column full-page grid */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
                <div className="xl:col-span-2 space-y-5">
                  {/* Live Tests Alert Card */}
                  {overview.liveTests.length > 0 && (
                    <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-3">
                      <h3 className="font-bold text-stone-900 font-display text-sm flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        Live Tests Ready to Attempt
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {overview.liveTests.map((t: any) => (
                          <div key={t.id} className="p-4 rounded-xl bg-emerald-50/55 border border-emerald-200 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-bold text-stone-900 text-sm truncate">{t.title}</p>
                              <p className="text-xs text-stone-600 mt-0.5">{t.subject_name} • {t.question_count} Qs • {t.duration_minutes} mins</p>
                            </div>
                            <button
                              onClick={() => onOpenTest(t.join_code, student)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              <Play className="w-3.5 h-3.5" /> Start
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Today's Class Schedule */}
                  <div className="bg-white rounded-2xl border border-stone-200/90 p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="font-bold text-stone-900 font-display">
                          {overview.isSunday ? 'Monday Preview Schedule' : `Today's Schedule (${overview.todayDay})`}
                        </h3>
                        <p className="text-xs text-stone-500">
                          Class {classRoman(student.class_num)}-{student.section} periods & teachers
                        </p>
                      </div>
                      <button
                        onClick={() => onNavigate('/student/timetable')}
                        className="text-xs font-semibold text-[#0f4c5c] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        Full week <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {!overview.todaySchedule?.length ? (
                      <div className="py-10 text-center text-xs text-stone-400 bg-[#faf9f6] rounded-xl border border-dashed border-stone-200">
                        No periods scheduled for Class {classRoman(student.class_num)}-{student.section} yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {overview.todaySchedule.map((p: any) => {
                          const meta = PERIODS.find((x) => x.no === p.period_no);
                          return (
                            <div key={p.period_no} className={`rounded-xl border p-3 ${getSubjectTone(p.subject_name)}`}>
                              <div className="flex items-center justify-between text-[10px] font-bold opacity-70 mb-1">
                                <span>Period {p.period_no}</span>
                                <span>{meta?.time || ''}</span>
                              </div>
                              <p className="font-bold text-sm leading-tight truncate">{p.subject_name}</p>
                              <p className="text-[11px] opacity-75 mt-1 truncate">{p.teacher_name || 'TBA'}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Recent Exam Results */}
                  <div className="bg-white rounded-2xl border border-stone-200/90 p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-bold text-stone-900 font-display">Recent Exam Results</h3>
                      <button
                        onClick={() => onNavigate('/student/results')}
                        className="text-xs font-semibold text-[#0f4c5c] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        All results <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {overview.recentResults.length === 0 ? (
                      <div className="py-8 px-4 rounded-xl bg-[#faf9f6] border border-dashed border-stone-200 flex items-center gap-3 text-xs text-stone-500">
                        <BookOpen className="w-5 h-5 text-stone-400 shrink-0" />
                        <span>Your school exam marks will appear here once published by your teacher.</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {overview.recentResults.map((r: any) => (
                          <div key={r.exam_id} className="p-3.5 rounded-xl bg-[#faf9f6] border border-stone-200 flex items-center justify-between">
                            <div>
                              <p className="font-bold text-stone-900 text-sm">{r.exam_name}</p>
                              <p className="text-xs text-stone-500">{r.obtained}/{r.max_total}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-[#0f4c5c]">{r.percentage}%</p>
                              <Badge tone="teal">Grade {r.grade}</Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Sidebar Panel */}
                <div className="space-y-5">
                  {/* Join Online Test by Code */}
                  <div className="bg-white rounded-2xl border border-stone-200/90 p-5 space-y-3">
                    <h3 className="font-bold text-stone-900 font-display text-sm flex items-center gap-2">
                      <Radio className="w-4 h-4 text-emerald-600" /> Quick Join Live Test
                    </h3>
                    <p className="text-xs text-stone-500">Have a 6-character code from your teacher? Launch it right here.</p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (quickCode.trim()) onOpenTest(quickCode.trim().toUpperCase(), student);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={quickCode}
                        onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                        placeholder="e.g. MATH10"
                        className="flex-1 px-3 py-2 rounded-xl border border-stone-300 font-mono text-xs uppercase tracking-wider"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer">
                        Join
                      </button>
                    </form>
                  </div>

                  {/* Quick Links */}
                  <div className="bg-white rounded-2xl border border-stone-200/90 p-5 space-y-2.5">
                    <h3 className="font-bold text-stone-900 font-display text-sm mb-2">Quick Shortcuts</h3>
                    {[
                      { label: 'Weekly Timetable', sub: `Class ${classRoman(student.class_num)}-${student.section}`, icon: Clock, path: '/student/timetable' },
                      { label: 'Exam Results', sub: 'Report cards & grades', icon: Award, path: '/student/results' },
                      { label: 'Attendance Record', sub: 'Daily presence history', icon: CalendarCheck, path: '/student/attendance' },
                      { label: 'Fees & Receipts', sub: 'Payment status & history', icon: Wallet, path: '/student/fees' },
                    ].map((it) => (
                      <button
                        key={it.path}
                        onClick={() => onNavigate(it.path)}
                        className="w-full flex items-center justify-between p-3 rounded-xl bg-[#faf9f6] hover:bg-teal-50/70 border border-stone-200/80 transition cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-3">
                          <it.icon className="w-4 h-4 text-[#0f4c5c]" />
                          <div>
                            <p className="text-xs font-bold text-stone-900">{it.label}</p>
                            <p className="text-[10px] text-stone-500">{it.sub}</p>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                      </button>
                    ))}
                  </div>

                  {/* Class Teacher & School Card */}
                  <div className="bg-white rounded-2xl border border-stone-200/90 p-5 space-y-2 text-xs">
                    <h3 className="font-bold text-stone-900 font-display text-sm">School Support</h3>
                    {overview.classTeacher ? (
                      <div className="p-3 rounded-xl bg-[#faf9f6] border border-stone-200">
                        <p className="text-[10px] uppercase text-stone-400 font-bold">Class Teacher</p>
                        <p className="font-bold text-stone-900 mt-0.5">{overview.classTeacher.full_name}</p>
                        {overview.classTeacher.phone && (
                          <p className="text-stone-500 mt-0.5 flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {overview.classTeacher.phone}
                          </p>
                        )}
                      </div>
                    ) : null}
                    <p className="text-stone-500 pt-1">
                      <strong>{school?.school_name || 'SRMS College'}</strong>
                      {school?.phone ? ` • ${school.phone}` : ''}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ---------------- ONLINE TESTS ---------------- */}
          {activeSection === 'tests' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-stone-900 text-sm">Online Tests for Class {classRoman(student.class_num)}</h3>
                  <p className="text-xs text-stone-500">Join any live quiz with a code or launch from the list below.</p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (quickCode.trim()) onOpenTest(quickCode.trim().toUpperCase(), student);
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                    placeholder="Join code (e.g. MATH10)"
                    className="w-48 px-3 py-2 rounded-xl border border-stone-300 font-mono text-xs uppercase"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">
                    Open Test
                  </button>
                </form>
              </div>

              {tests.length === 0 ? (
                <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center text-sm text-stone-500">
                  No online tests assigned to Class {classRoman(student.class_num)} yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {tests.map((t) => (
                    <div key={t.id} className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col justify-between gap-3 hover:shadow-md transition">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={t.status === 'live' ? 'emerald' : t.status === 'ended' ? 'stone' : 'amber'}>
                            {t.status === 'live' ? 'LIVE NOW' : t.status}
                          </Badge>
                          <span className="font-mono text-xs font-bold text-[#0f4c5c] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg">
                            {t.join_code}
                          </span>
                        </div>
                        <h3 className="font-bold text-stone-900 text-lg mt-3 font-display">{t.title}</h3>
                        <p className="text-xs text-stone-500 mt-1">{t.subject_name} • {t.question_count} Qs • {t.duration_minutes} mins</p>
                        {t.scheduled_start && t.status === 'draft' && (
                          <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f4c5c] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg">
                            <CalendarClock className="w-3 h-3" />
                            Starts {new Date(t.scheduled_start).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </p>
                        )}
                      </div>

                      {t.myAttempt?.status === 'submitted' ? (
                        <div className="space-y-2">
                          <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-3 flex items-center justify-between text-xs">
                            <span className="font-semibold text-teal-900 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Already Submitted
                            </span>
                            {t.results_published && t.myAttempt.score !== null ? (
                              <strong className="text-[#0f4c5c]">
                                {t.myAttempt.score}/{t.myAttempt.max_score} ({t.myAttempt.percentage}%)
                              </strong>
                            ) : (
                              <span className="text-amber-800 font-semibold">Result pending</span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {t.results_published && t.result_visibility === 'full' && (
                              <button
                                onClick={() => openTestReview(t.id)}
                                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
                              >
                                <FileSearch className="w-3.5 h-3.5" /> Questions & Answers
                              </button>
                            )}
                            <button
                              onClick={() => onOpenTest(t.join_code, student)}
                              className={`py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold cursor-pointer ${
                                !(t.results_published && t.result_visibility === 'full') ? 'sm:col-span-2' : ''
                              }`}
                            >
                              {t.results_published ? 'Full Scorecard' : 'View Receipt'}
                            </button>
                          </div>
                        </div>
                      ) : t.status === 'live' ? (
                        <button
                          onClick={() => onOpenTest(t.join_code, student)}
                          className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" /> Start Online Test
                        </button>
                      ) : (
                        <p className="text-xs text-stone-400">Waiting for teacher to start.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---------------- NOTICES & HOMEWORK ---------------- */}
          {activeSection === 'notices' && (
            <div className="space-y-4">
              {notices.length === 0 ? (
                <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center space-y-2">
                  <Megaphone className="w-9 h-9 text-stone-300 mx-auto" />
                  <p className="text-sm font-semibold text-stone-700">No notices or homework yet</p>
                  <p className="text-xs text-stone-400">New school circulars and daily homework will appear here live.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {notices.map((n) => (
                    <div
                      key={n.id}
                      className={`bg-white rounded-2xl border p-5 space-y-2.5 ${
                        n.pinned ? 'border-amber-300 ring-1 ring-amber-200/60' : 'border-stone-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={n.kind === 'homework' ? 'teal' : 'amber'}>
                          {n.kind === 'homework' ? 'Homework' : 'Notice'}
                        </Badge>
                        {n.subject_name && <Badge tone="stone">{n.subject_name}</Badge>}
                        {n.pinned === 1 && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            <Pin className="w-2.5 h-2.5" /> Pinned
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-stone-900 font-display text-base">{n.title}</h3>
                      <p className="text-sm text-stone-600 whitespace-pre-line leading-relaxed">{n.body}</p>
                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-400">
                        <span>By {n.posted_by} • {formatDate(n.created_at)}</span>
                        {n.due_date && <strong className="text-rose-700">Due: {formatDate(n.due_date)}</strong>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---------------- EXAM RESULTS ---------------- */}
          {activeSection === 'results' && (
            <div className="space-y-4">
              {results.length === 0 ? (
                <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center space-y-2">
                  <Award className="w-9 h-9 text-stone-300 mx-auto" />
                  <p className="text-sm font-semibold text-stone-700">No exam results published yet</p>
                  <p className="text-xs text-stone-400">Once your teacher enters exam marks, your report cards will appear here.</p>
                </div>
              ) : (
                results.map((r) => (
                  <div key={r.exam.id} className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                    <div className="px-5 py-3.5 bg-[#0f4c5c] text-white flex items-center justify-between">
                      <div>
                        <h3 className="font-bold font-display">{r.exam.name}</h3>
                        <p className="text-[11px] text-teal-200">{r.exam.term} • Session {r.exam.academic_year}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-bold text-amber-300">{r.percentage}%</span>
                        <span className="block text-[10px]">Grade {r.grade}</span>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase text-stone-500">
                        <tr>
                          <th className="py-2.5 px-4 sm:px-5 text-left">Subject</th>
                          <th className="py-2.5 px-3 text-center">Max</th>
                          <th className="py-2.5 px-4 sm:px-5 text-right">Obtained</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {r.marks.map((m: any) => (
                          <tr key={m.id}>
                            <td className="py-2.5 px-4 sm:px-5 font-medium">{m.subject_name}</td>
                            <td className="py-2.5 px-3 text-center text-stone-500">{m.max_marks}</td>
                            <td className="py-2.5 px-5 text-right font-bold text-[#0f4c5c]">
                              {m.is_absent ? <span className="text-rose-700">AB</span> : m.marks_obtained}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                    {r.remark && (
                      <div className="px-5 py-3 bg-amber-50/60 border-t border-amber-200/60 text-xs text-stone-700">
                        <strong>Teacher’s Remark:</strong> <span className="italic">{r.remark}</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* ---------------- ATTENDANCE ---------------- */}
          {activeSection === 'attendance' && attData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label="Overall Rate" value={`${attData.summary.percentage}%`} icon={CalendarCheck} accent="teal" />
                <StatCard label="Present" value={attData.summary.present} icon={CheckCircle2} accent="emerald" />
                <StatCard label="Absent" value={attData.summary.absent} icon={X} accent="rose" />
                <StatCard label="Late" value={attData.summary.late} icon={Clock} accent="amber" />
              </div>
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                {attData.records.length === 0 ? (
                  <div className="py-14 text-center text-sm text-stone-400">No attendance entries recorded yet.</div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {attData.records.map((r: any) => (
                      <div key={r.date} className="px-5 py-3 flex items-center justify-between text-sm">
                        <span className="font-medium text-stone-800">{formatDate(r.date)}</span>
                        <Badge tone={r.status === 'present' ? 'emerald' : r.status === 'absent' ? 'rose' : 'amber'}>
                          {r.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------------- FEES ---------------- */}
          {activeSection === 'fees' && feeData && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard label="Total Billed" value={formatCurrency(feeData.totalBilled, sym)} icon={Wallet} accent="teal" />
                <StatCard label="Total Paid" value={formatCurrency(feeData.totalPaid, sym)} icon={CheckCircle2} accent="emerald" />
                <StatCard label="Balance Due" value={formatCurrency(feeData.balance, sym)} icon={Wallet} accent={feeData.balance > 0 ? 'rose' : 'emerald'} />
              </div>
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3 bg-[#faf9f6] border-b border-stone-200 font-bold text-sm">Payment History</div>
                {feeData.payments.length === 0 ? (
                  <div className="py-12 text-center text-sm text-stone-400">No fee payments recorded yet.</div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {feeData.payments.map((p: any) => (
                      <div key={p.id} className="px-5 py-3 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-mono text-xs font-bold text-[#0f4c5c]">{p.receipt_no}</p>
                          <p className="text-xs text-stone-500">{formatDate(p.payment_date)} • {p.payment_mode}</p>
                        </div>
                        <strong className="text-emerald-700">{formatCurrency(p.amount_paid, sym)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------------- COLOR-CODED FULL-WIDTH TIMETABLE ---------------- */}
          {activeSection === 'timetable' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 no-print">
                <div>
                  <h3 className="font-bold text-stone-900 font-display text-lg">
                    Class {classRoman(student.class_num)}–{student.section} Weekly Timetable
                  </h3>
                  <p className="text-xs text-stone-500">Color-coded periods with bell timings and lunch break.</p>
                </div>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Print Timetable
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden print-sheet shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <div className="px-5 py-3.5 bg-[#0d3b47] text-white flex items-center justify-between">
                  <div>
                    <h3 className="font-bold font-display text-base">
                      Class {classRoman(student.class_num)}–{student.section} Weekly Timetable
                    </h3>
                    <p className="text-[11px] text-teal-200/85">
                      {school?.school_name || 'SRMS College'} • Session {school?.academic_year || '2026-27'}
                    </p>
                  </div>
                  <Badge tone="amber">Today: {todayShort}</Badge>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse min-w-[880px]">
                    <thead>
                      <tr className="bg-[#faf9f6] border-b border-stone-200 text-stone-600">
                        <th className="py-3 px-3 text-left w-20 border-r border-stone-200 font-bold">Day</th>
                        {PERIODS.map((p) => (
                          <React.Fragment key={p.no}>
                            <th className="py-2.5 px-2 text-center border-r border-stone-200 last:border-r-0">
                              <span className="block font-bold text-stone-900">P{p.no}</span>
                              <span className="text-[10px] text-stone-400 font-normal">{p.time}</span>
                            </th>
                            {p.no === 3 && (
                              <th className="w-10 bg-amber-50/80 border-r border-amber-200/70 text-[10px] font-bold text-amber-800 uppercase px-1">
                                <Utensils className="w-3.5 h-3.5 mx-auto mb-0.5 text-amber-600" />
                                <span className="block text-[9px]">Break</span>
                              </th>
                            )}
                          </React.Fragment>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {DAYS.map((d) => {
                        const isToday = d === todayShort;
                        return (
                          <tr key={d} className={isToday ? 'bg-teal-50/35' : ''}>
                            <td
                              className={`py-2 px-3 font-bold border-r border-stone-200 text-xs ${
                                isToday ? 'bg-[#0f4c5c] text-amber-200' : 'bg-[#faf9f6] text-[#0f4c5c]'
                              }`}
                            >
                              {d}
                              {isToday && <span className="block text-[9px] font-semibold opacity-85">Today</span>}
                            </td>
                            {PERIODS.map((p) => {
                              const slot = timetable.find((s) => s.day_of_week === d && s.period_no === p.no);
                              return (
                                <React.Fragment key={`${d}-${p.no}`}>
                                  <td className="p-1.5 border-r border-stone-100 last:border-r-0 align-top">
                                    {slot ? (
                                      <div className={`rounded-xl border p-2.5 h-[62px] flex flex-col justify-between ${getSubjectTone(slot.subject_name)}`}>
                                        <p className="font-bold leading-tight line-clamp-2">{slot.subject_name}</p>
                                        <p className="text-[10px] opacity-75 truncate">{slot.teacher_name || 'TBA'}</p>
                                      </div>
                                    ) : (
                                      <div className="h-[62px] rounded-xl border border-dashed border-stone-200/80 flex items-center justify-center text-stone-300">
                                        —
                                      </div>
                                    )}
                                  </td>
                                  {p.no === 3 && (
                                    <td className="bg-amber-50/45 border-r border-amber-200/60 text-center align-middle">
                                      <span className="text-[9px] font-semibold text-amber-700/70 [writing-mode:vertical-rl] rotate-180 select-none">
                                        Lunch
                                      </span>
                                    </td>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ---------------- PROFILE & PASSWORD ---------------- */}
          {activeSection === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
                <div className="flex items-center gap-4 pb-4 border-b border-stone-100">
                  {(student as any).photo_data ? (
                    <img src={(student as any).photo_data} alt={student.full_name} className="w-16 h-16 rounded-2xl object-cover border-2 border-[#0f4c5c]/25" />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-[#0f4c5c] text-amber-300 flex items-center justify-center text-xl font-bold">
                      {getInitials(student.full_name)}
                    </div>
                  )}
                  <div>
                    <h3 className="font-bold text-stone-900 text-lg font-display">{student.full_name}</h3>
                    <p className="text-xs text-stone-500 font-mono">{student.admission_no} • Class {classRoman(student.class_num)}-{student.section} (Roll #{student.roll_no})</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div><span className="text-stone-400 block">Date of Birth</span><strong className="text-stone-900">{formatDate(student.dob)}</strong></div>
                  <div><span className="text-stone-400 block">Blood Group</span><strong className="text-stone-900">{student.blood_group || '—'}</strong></div>
                  <div><span className="text-stone-400 block">Guardian</span><strong className="text-stone-900">{student.guardian_name}</strong></div>
                  <div><span className="text-stone-400 block">Phone</span><strong className="text-stone-900">{student.guardian_phone || '—'}</strong></div>
                  <div className="col-span-2"><span className="text-stone-400 block">Home Address</span><strong className="text-stone-900">{student.address || '—'}</strong></div>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPwMsg(null);
                  try {
                    await api('/api/student-auth/change-password', {
                      method: 'POST',
                      body: JSON.stringify(pwForm),
                    });
                    setPwForm({ currentPassword: '', newPassword: '' });
                    setPwMsg({ type: 'ok', text: 'Password updated successfully!' });
                  } catch (err: any) {
                    setPwMsg({ type: 'err', text: err.message });
                  }
                }}
                className="bg-white rounded-2xl border border-stone-200 p-6 space-y-3.5 text-sm"
              >
                <h3 className="font-bold text-stone-900 font-display flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#0f4c5c]" /> Change Portal Password
                </h3>
                {pwMsg && (
                  <p className={`text-xs font-semibold px-3 py-2 rounded-lg ${pwMsg.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
                    {pwMsg.text}
                  </p>
                )}
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  placeholder="Current password (default: student123)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  placeholder="New password (min 6 chars)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white font-bold text-xs cursor-pointer">
                  Update Password
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Student Questions & Answers Review Modal */}
      <Modal
        open={Boolean(reviewModal)}
        onClose={() => setReviewModal(null)}
        title={reviewModal?.test ? `${reviewModal.test.title} — Answer Review` : 'Loading Review...'}
        subtitle={
          reviewModal?.test
            ? `Score: ${reviewModal.score}/${reviewModal.max_score} (${reviewModal.percentage}%) • Grade ${reviewModal.grade}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {reviewLoading || !reviewModal?.test ? (
          <LoadingState label="Loading questions & answers..." />
        ) : reviewModal.review ? (
          <div className="space-y-3">
            {reviewModal.review.map((q: any, idx: number) => (
              <div
                key={q.id}
                className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
                  q.is_correct ? 'border-emerald-200 bg-emerald-50/25' : 'border-rose-200 bg-rose-50/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-stone-900 text-sm flex items-start gap-2">
                    {q.is_correct ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <span>Q{idx + 1}. {q.question_text}</span>
                  </p>
                  <Badge tone={q.is_correct ? 'emerald' : 'rose'}>
                    {q.is_correct ? `+${q.marks}` : '0'} / {q.marks}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-6">
                  {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                    const isCorrect = q.correct_option === opt;
                    const isPicked = q.selected === opt;
                    return (
                      <div
                        key={opt}
                        className={`px-3 py-1.5 rounded-lg border ${
                          isCorrect
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                            : isPicked && !isCorrect
                            ? 'bg-rose-50 border-rose-300 text-rose-800 font-semibold'
                            : 'bg-white border-stone-200 text-stone-600'
                        }`}
                      >
                        <strong>{opt}.</strong> {q.options[opt]}
                        {isCorrect && <span className="ml-1 text-[10px] text-emerald-700">(Correct)</span>}
                        {isPicked && !isCorrect && <span className="ml-1 text-[10px] text-rose-700">(Your answer)</span>}
                      </div>
                    );
                  })}
                </div>
                {q.explanation && (
                  <p className="pl-6 text-stone-600 italic bg-white/80 border border-stone-200 rounded-lg py-1.5 px-3">
                    Explanation: {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-sm text-stone-600">
            Your teacher enabled <strong>Score Only</strong> mode — individual answers are hidden.
          </div>
        )}
      </Modal>

      {/* Live Toast Popup for Instant Student Updates */}
      {liveToast && (
        <div className="fixed bottom-5 right-5 z-[100] max-w-sm no-print">
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-xl bg-[#0f4c5c] text-white border border-teal-900">
            <Bell className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs flex-1 min-w-0">
              <p className="font-bold">{liveToast.title}</p>
              {liveToast.message && <p className="text-teal-100 mt-0.5">{liveToast.message}</p>}
            </div>
            <button onClick={() => setLiveToast(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

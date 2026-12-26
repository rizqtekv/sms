import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Lock,
  User as UserIcon,
  ArrowRight,
  Sparkles,
  Radio,
  Eye,
  EyeOff,
  ShieldCheck,
  BookOpen,
  FileCheck2,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Send,
  X,
} from 'lucide-react';
import { api } from '../api';
import { User } from '../types';
import { ThemeToggle } from '../theme';

const REMEMBER_KEY = 'srms_remember_username';

export function LoginPage({
  onLogin,
  onOpenStudentTest,
}: {
  onLogin: (user: User) => void;
  onOpenStudentTest: () => void;
}) {
  const [school, setSchool] = useState({
    school_name: 'SRM Public School',
    tagline: 'Nurturing Knowledge, Character & Excellence (Classes I – XII)',
    academic_year: '2026-27',
    principal_name: '',
    address: '',
    phone: '',
    school_logo_data: '',
  });
  const [username, setUsername] = useState(() => {
    try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch { return ''; }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try { return Boolean(localStorage.getItem(REMEMBER_KEY)); } catch { return false; }
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  // Forgot Password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotTab, setForgotTab] = useState<'request' | 'code'>('request');
  const [fpUser, setFpUser] = useState('');
  const [fpNote, setFpNote] = useState('');
  const [fpCode, setFpCode] = useState('');
  const [fpNewPw, setFpNewPw] = useState('');
  const [fpConfirmPw, setFpConfirmPw] = useState('');
  const [fpShowPw, setFpShowPw] = useState(false);
  const [fpBusy, setFpBusy] = useState(false);
  const [fpMsg, setFpMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    api('/api/public/school-info')
      .then((info) => setSchool((prev) => ({ ...prev, ...info })))
      .catch(() => {});
  }, []);

  const submit = async (u: string, p: string, persistUser = rememberMe) => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: u.trim(), password: p }),
      });
      try {
        if (persistUser && u.trim()) localStorage.setItem(REMEMBER_KEY, u.trim());
        else if (!persistUser) localStorage.removeItem(REMEMBER_KEY);
      } catch {}
      onLogin(res.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit(username, password);
  };

  const openForgot = (tab: 'request' | 'code' = 'request') => {
    setForgotTab(tab);
    setFpUser(username.trim());
    setFpMsg(null);
    setFpCode('');
    setFpNewPw('');
    setFpConfirmPw('');
    setForgotOpen(true);
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpMsg(null);
    setFpBusy(true);
    try {
      const res = await api<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ username: fpUser.trim(), note: fpNote.trim() }),
      });
      setFpMsg({ type: 'ok', text: res.message });
      setFpNote('');
    } catch (err: any) {
      setFpMsg({ type: 'err', text: err.message });
    } finally {
      setFpBusy(false);
    }
  };

  const handleVerifyReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpMsg(null);
    if (fpNewPw.length < 6) {
      setFpMsg({ type: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (fpNewPw !== fpConfirmPw) {
      setFpMsg({ type: 'err', text: 'Passwords do not match.' });
      return;
    }
    setFpBusy(true);
    try {
      const res = await api<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          username: fpUser.trim(),
          code: fpCode.trim(),
          newPassword: fpNewPw,
        }),
      });
      setForgotOpen(false);
      setUsername(fpUser.trim());
      setPassword('');
      setError('');
      setNotice(res.message);
    } catch (err: any) {
      setFpMsg({ type: 'err', text: err.message });
    } finally {
      setFpBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#faf9f6]">
      {/* Left Institutional Brand Showcase */}
      <div className="relative lg:w-[50%] xl:w-[52%] bg-gradient-to-br from-[#07262f] via-[#0c3c48] to-[#0f525d] text-white p-6 sm:p-10 lg:p-14 flex flex-col justify-between overflow-hidden">
        {/* Subtle architectural grid overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <div className="absolute -top-28 -right-28 w-[420px] h-[420px] rounded-full bg-teal-300/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-24 w-[380px] h-[380px] rounded-full bg-amber-400/12 blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {school.school_logo_data ? (
              <img
                src={school.school_logo_data}
                alt={school.school_name}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-contain bg-white p-1 shrink-0 shadow-lg"
              />
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-amber-300/30 to-amber-500/15 border border-amber-300/40 flex items-center justify-center shrink-0 shadow-lg">
                <GraduationCap className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display font-bold text-base sm:text-lg leading-tight truncate text-white">
                {school.school_name}
              </p>
              <p className="text-[11px] uppercase tracking-[0.18em] text-teal-200/80 font-semibold truncate">
                Session {school.academic_year}
              </p>
            </div>
          </div>
          <ThemeToggle variant="onDark" className="lg:hidden" />
        </div>

        {/* Core Hero Copy */}
        <div className="relative z-10 my-8 lg:my-0 max-w-xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold tracking-wider uppercase text-amber-200 mb-5">
            <ShieldCheck className="w-3.5 h-3.5" /> Institutional Management Suite
          </span>

          <h1 className="font-display text-3xl sm:text-4xl xl:text-[2.75rem] font-extrabold leading-[1.12] tracking-tight text-white">
            Modern Academics & Administration, Unified.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-teal-100/85 leading-relaxed max-w-lg">
            {school.tagline || 'A complete digital campus platform managing admissions, attendance, timetables, examinations, live online assessments, and fee accounting across Classes I–XII.'}
          </p>

          {/* Institutional Pillars */}
          <div className="mt-8 hidden sm:grid grid-cols-3 gap-3">
            {[
              { icon: BookOpen, title: 'Classes I–XII', desc: 'Streams & schedules' },
              { icon: Radio, title: 'Live CBT Exams', desc: 'Real-time grading' },
              { icon: FileCheck2, title: 'Verified Records', desc: 'Reports, IDs & fees' },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl bg-white/[0.07] border border-white/12 p-3.5 backdrop-blur-sm"
              >
                <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-300/25 flex items-center justify-center mb-2.5">
                  <Icon className="w-4 h-4 text-amber-300" />
                </div>
                <p className="text-xs font-bold text-white leading-snug">{title}</p>
                <p className="text-[11px] text-teal-200/75 mt-0.5">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer trust bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-5 text-[11px] text-teal-200/80">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
            <span>Encrypted Session • Role-Based Access Control</span>
          </div>
          {school.address && <span className="hidden sm:inline truncate max-w-[260px]">{school.address}</span>}
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="relative flex-1 flex flex-col justify-center items-center p-5 sm:p-10 lg:p-14">
        <div className="hidden lg:flex absolute top-6 right-6 items-center gap-2">
          <ThemeToggle variant="pill" showLabel />
        </div>

        <div className="w-full max-w-[420px] space-y-6">
          {/* Portal Switcher Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-stone-100 border border-stone-200">
            <div className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white text-[#0f4c5c] text-xs font-bold shadow-sm">
              <ShieldCheck className="w-3.5 h-3.5" /> Staff & Admin
            </div>
            <button
              type="button"
              onClick={onOpenStudentTest}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-stone-500 hover:text-stone-900 text-xs font-semibold transition cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" /> Student Portal
            </button>
          </div>

          {/* Card */}
          <div className="bg-white rounded-3xl border border-stone-200 shadow-[0_12px_40px_-12px_rgba(12,57,69,0.12)] p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-extrabold text-stone-900 font-display tracking-tight">
                Sign in to your account
              </h2>
              <p className="text-sm text-stone-500 mt-1">
                Enter your staff credentials to access {school.school_name}.
              </p>
            </div>

            {notice && (
              <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-2.5 text-xs font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-stone-700 mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    required
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-stone-300 bg-[#faf9f6] text-sm text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c5c]/20 focus:border-[#0f4c5c] transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => openForgot('request')}
                    className="text-xs font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="w-full h-11 pl-10 pr-11 rounded-xl border border-stone-300 bg-[#faf9f6] text-sm text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c5c]/20 focus:border-[#0f4c5c] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-stone-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#0f4c5c] cursor-pointer"
                  />
                  <span>Remember username</span>
                </label>
                <button
                  type="button"
                  onClick={() => openForgot('code')}
                  className="text-[11px] font-medium text-stone-500 hover:text-[#0f4c5c] cursor-pointer"
                >
                  Have a reset code?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 flex items-center justify-center gap-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0b3e4c] active:scale-[0.99] text-white font-bold text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Collapsible Quick Demo Access */}
            <div className="mt-6 pt-5 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setShowDemo((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  Demo access (for testing)
                </span>
                <span className="text-[11px] text-[#0f4c5c] font-bold">{showDemo ? 'Hide' : 'Show'}</span>
              </button>

              {showDemo && (
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {[
                    { label: 'Admin', role: 'Full', u: 'admin', p: 'admin123' },
                    { label: 'Teacher', role: 'Academic', u: 'teacher', p: 'teacher123' },
                    { label: 'Accounts', role: 'Fees', u: 'accountant', p: 'accounts123' },
                  ].map((acc) => (
                    <button
                      key={acc.u}
                      type="button"
                      onClick={() => {
                        setUsername(acc.u);
                        setPassword(acc.p);
                        submit(acc.u, acc.p, false);
                      }}
                      className="text-center py-2.5 px-2 rounded-xl border border-stone-200 bg-[#faf9f6] hover:border-[#0f4c5c] hover:bg-teal-50/50 transition cursor-pointer"
                    >
                      <p className="text-xs font-bold text-stone-900">{acc.label}</p>
                      <p className="text-[10px] text-stone-500 mt-0.5">{acc.role}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <p className="text-center text-[11px] text-stone-400">
            © {new Date().getFullYear()} {school.school_name} • Academic Session {school.academic_year}
          </p>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div
            className="fixed inset-0 bg-stone-900/55 backdrop-blur-[2px]"
            onClick={() => !fpBusy && setForgotOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#faf9f6] border-b border-stone-200 flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-[#0f4c5c] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-stone-900">Account Recovery</h3>
                  <p className="text-[11px] text-stone-500">Reset your staff password securely</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Step Tabs */}
              <div className="grid grid-cols-2 p-1 rounded-xl bg-stone-100 border border-stone-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => { setForgotTab('request'); setFpMsg(null); }}
                  className={`py-2 rounded-lg transition cursor-pointer ${
                    forgotTab === 'request' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  1. Request Reset
                </button>
                <button
                  type="button"
                  onClick={() => { setForgotTab('code'); setFpMsg(null); }}
                  className={`py-2 rounded-lg transition cursor-pointer ${
                    forgotTab === 'code' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  2. Enter Reset Code
                </button>
              </div>

              {fpMsg && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border flex items-start gap-2 ${
                    fpMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {fpMsg.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{fpMsg.text}</span>
                </div>
              )}

              {forgotTab === 'request' ? (
                <form onSubmit={handleRequestReset} className="space-y-3.5 text-sm">
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Notify your Principal or Admin office to issue a one-time <strong>6-digit reset code</strong> valid for 15 minutes.
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Username or Staff Email *</label>
                    <input
                      required
                      value={fpUser}
                      onChange={(e) => setFpUser(e.target.value)}
                      placeholder="e.g. teacher or name@school.edu.in"
                      className="w-full h-10 px-3 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Note for Admin (Optional)</label>
                    <input
                      value={fpNote}
                      onChange={(e) => setFpNote(e.target.value)}
                      placeholder="e.g. Phone number or reason"
                      className="w-full h-10 px-3 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={fpBusy}
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {fpBusy ? 'Sending request...' : 'Send Reset Request to Admin'}
                  </button>
                  {fpMsg?.type === 'ok' && (
                    <button
                      type="button"
                      onClick={() => setForgotTab('code')}
                      className="w-full text-center text-xs font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                    >
                      Already received your 6-digit code? Enter it →
                    </button>
                  )}
                </form>
              ) : (
                <form onSubmit={handleVerifyReset} className="space-y-3.5 text-sm">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Username *</label>
                    <input
                      required
                      value={fpUser}
                      onChange={(e) => setFpUser(e.target.value)}
                      placeholder="e.g. teacher"
                      className="w-full h-10 px-3 rounded-xl border border-stone-300 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">6-Digit Reset Code *</label>
                    <input
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={fpCode}
                      onChange={(e) => setFpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full h-11 px-3 rounded-xl border border-stone-300 text-center text-lg font-mono font-bold tracking-[0.35em]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">New Password *</label>
                      <div className="relative">
                        <input
                          required
                          minLength={6}
                          type={fpShowPw ? 'text' : 'password'}
                          value={fpNewPw}
                          onChange={(e) => setFpNewPw(e.target.value)}
                          placeholder="Min 6 chars"
                          className="w-full h-10 pl-3 pr-9 rounded-xl border border-stone-300 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setFpShowPw((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 cursor-pointer"
                        >
                          {fpShowPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">Confirm Password *</label>
                      <input
                        required
                        minLength={6}
                        type={fpShowPw ? 'text' : 'password'}
                        value={fpConfirmPw}
                        onChange={(e) => setFpConfirmPw(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full h-10 px-3 rounded-xl border border-stone-300 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={fpBusy}
                    className="w-full h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {fpBusy ? 'Updating password...' : 'Verify Code & Set New Password'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

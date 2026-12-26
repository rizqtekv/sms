import React, { useState, useEffect } from 'react';
import { GraduationCap, Heart, Lock, User as UserIcon, ArrowRight, Sparkles, Radio } from 'lucide-react';
import { api } from '../api';
import { User } from '../types';
import { ThemeToggle } from '../theme';

export function LoginPage({
  onLogin,
  onOpenStudentTest,
}: {
  onLogin: (user: User) => void;
  onOpenStudentTest: () => void;
}) {
  const [school, setSchool] = useState({
    school_name: 'SRMS College',
    tagline: 'Nurturing Knowledge, Character & Excellence (Classes I – XII)',
    dedication_note: 'A token of gratitude for our very first mentor — shaping young minds from Class 1 to 12.',
    academic_year: '2026-27',
    principal_name: 'Shri Rajeshwar Sharma',
    school_logo_data: '',
  });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api('/api/public/school-info')
      .then((info) => setSchool((prev) => ({ ...prev, ...info })))
      .catch(() => {});
  }, []);

  const submit = async (u: string, p: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await api<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: u, password: p }),
      });
      onLogin(res.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit(username, password);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#faf9f6]">
      {/* Left academic hero */}
      <div className="relative lg:w-[52%] bg-gradient-to-br from-[#0c3f4d] via-[#0f4c5c] to-[#135d66] text-white p-6 sm:p-8 lg:p-14 flex flex-col justify-between overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-24 w-96 h-96 rounded-full bg-teal-300/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {school.school_logo_data ? (
              <img src={school.school_logo_data} alt={school.school_name} className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-contain bg-white p-1 shrink-0" />
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs uppercase tracking-[0.2em] text-teal-200 font-semibold truncate">
                Academic Session {school.academic_year}
              </p>
              <p className="text-xs sm:text-sm font-medium text-white/90 truncate">School Record Management System</p>
            </div>
          </div>
          <ThemeToggle variant="onDark" className="lg:hidden" />
        </div>

        <div className="relative z-10 my-7 sm:my-10 lg:my-0">
          <h1 className="font-serif-doc text-3xl lg:text-5xl font-bold leading-tight text-white">
            {school.school_name}
          </h1>
          <p className="mt-4 text-teal-100/90 text-base lg:text-lg max-w-lg leading-relaxed">
            {school.tagline}
          </p>

          {school.dedication_note && (
            <div className="mt-8 inline-flex items-start gap-3 max-w-lg rounded-2xl bg-white/10 border border-white/15 px-5 py-4 backdrop-blur-sm">
              <Heart className="w-5 h-5 text-amber-300 shrink-0 mt-0.5 fill-amber-300/30" />
              <div>
                <p className="text-[11px] uppercase tracking-widest text-amber-200 font-semibold mb-1">
                  Dedicated with Respect
                </p>
                <p className="text-sm text-white/90 leading-relaxed italic font-serif-doc">
                  “{school.dedication_note}”
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-2.5 sm:gap-4 border-t border-white/15 pt-5 sm:pt-6">
          <div>
            <p className="text-lg sm:text-2xl font-bold font-display text-amber-300">I – XII</p>
            <p className="text-[11px] sm:text-xs text-teal-200 mt-0.5">All Classes & Streams</p>
          </div>
          <div>
            <p className="text-lg sm:text-2xl font-bold font-display text-amber-300">PDF Ready</p>
            <p className="text-[11px] sm:text-xs text-teal-200 mt-0.5">Report Cards & Receipts</p>
          </div>
          <div>
            <p className="text-lg sm:text-2xl font-bold font-display text-amber-300">Offline OK</p>
            <p className="text-[11px] sm:text-xs text-teal-200 mt-0.5">Local SQLite Backup</p>
          </div>
        </div>
      </div>

      {/* Right login card */}
      <div className="relative flex-1 flex items-center justify-center p-5 sm:p-10 lg:p-14">
        <div className="hidden lg:block absolute top-6 right-6">
          <ThemeToggle variant="pill" showLabel />
        </div>
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-stone-900 font-display">Welcome back</h2>
            <p className="text-sm text-stone-500 mt-1">Sign in to manage students, attendance, marks, fees & schedules.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 text-sm font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0f4c5c]/25 focus:border-[#0f4c5c]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0f4c5c]/25 focus:border-[#0f4c5c]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white font-semibold text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? 'Signing in...' : 'Sign in to Portal'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* One-click Demo Access */}
          <div className="mt-8 pt-6 border-t border-stone-200">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Quick Demo Accounts (One-Click)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { label: 'Principal', role: 'Full Access', u: 'admin', p: 'admin123' },
                { label: 'Teacher', role: 'Marks & Att.', u: 'teacher', p: 'teacher123' },
                { label: 'Accountant', role: 'Fees & Rcpts', u: 'accountant', p: 'accounts123' },
              ].map((acc) => (
                <button
                  key={acc.u}
                  type="button"
                  onClick={() => {
                    setUsername(acc.u);
                    setPassword(acc.p);
                    submit(acc.u, acc.p);
                  }}
                  className="text-left p-3 rounded-xl border border-stone-200 bg-white hover:border-[#0f4c5c] hover:bg-teal-50/40 transition cursor-pointer"
                >
                  <p className="text-sm font-bold text-stone-900">{acc.label}</p>
                  <p className="text-[11px] text-stone-500">{acc.role}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-5 border-t border-stone-200">
            <button
              type="button"
              onClick={onOpenStudentTest}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold transition cursor-pointer"
            >
              <Radio className="w-4 h-4 text-emerald-600" />
              <span>Student Portal — Sign In or Join Online Test</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

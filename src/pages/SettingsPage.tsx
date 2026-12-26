import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Save, Download, RotateCcw, Lock, Upload, Users, UserPlus, Trash2, KeyRound, GraduationCap, Sun, Moon, Copy, ShieldAlert, X, BookOpen, Edit3, Plus, Database } from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, Subject, User } from '../types';
import { Badge, ConfirmDialog, Modal } from '../components/ui';
import { useTheme } from '../theme';

export function SettingsPage({
  school,
  user,
  onSchoolUpdated,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  onSchoolUpdated: (next: SchoolSettings) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [form, setForm] = useState<SchoolSettings>(school);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const logoInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const { theme, setTheme } = useTheme();

  // Subjects & Curriculum Manager
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subGroup, setSubGroup] = useState('all');
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subject | null>(null);
  const [subForm, setSubForm] = useState({ name: '', code: '', class_group: 'primary', max_marks: 100, pass_marks: 33, is_optional: false });

  // Custom Confirm & Prompt Dialogs (zero window.confirm / window.prompt)
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void } | null>(null);
  const [pwResetTarget, setPwResetTarget] = useState<any>(null);
  const [pwResetValue, setPwResetValue] = useState('');
  const [restoring, setRestoring] = useState(false);

  // Staff User Accounts & Password Reset Queue
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accForm, setAccForm] = useState({ username: '', password: '', full_name: '', role: 'teacher' });
  const [resetRequests, setResetRequests] = useState<any[]>([]);
  const [issuedCode, setIssuedCode] = useState<{ code: string; username: string; fullName: string; expiresAt: string } | null>(null);

  const isAdmin = user.role === 'admin';

  const loadAccounts = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [u, r, s] = await Promise.all([
        api('/api/users'),
        api('/api/password-resets'),
        api<Subject[]>('/api/subjects'),
      ]);
      setAccounts(u);
      setResetRequests(r);
      setSubjects(s);
    } catch {}
  }, [isAdmin]);

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingSub) {
        await api(`/api/subjects/${editingSub.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...subForm, is_optional: subForm.is_optional ? 1 : 0 }),
        });
        notify('success', `Updated subject ${subForm.name}`);
      } else {
        await api('/api/subjects', {
          method: 'POST',
          body: JSON.stringify({ ...subForm, is_optional: subForm.is_optional ? 1 : 0 }),
        });
        notify('success', `Added subject ${subForm.name}`);
      }
      setSubModalOpen(false);
      loadAccounts();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleRestoreFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.db')) {
      notify('error', 'Please select a valid SQLite backup file ending in .db');
      return;
    }
    setConfirmState({
      title: 'Restore Database from Backup?',
      message: `This will replace live school records using "${file.name}" (${Math.round(file.size / 1024)} KB). An automatic safety snapshot is taken first.`,
      confirmLabel: 'Restore Now',
      danger: true,
      onConfirm: async () => {
        setConfirmState(null);
        setRestoring(true);
        try {
          const buf = await file.arrayBuffer();
          const resp = await fetch('/api/backup/restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            credentials: 'include',
            body: buf,
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Restore failed');
          const fresh = await api<SchoolSettings>('/api/settings');
          onSchoolUpdated(fresh);
          notify('success', `Restored ${data.restoredTables} tables (${data.counts.students} students, ${data.counts.staff} staff).`);
          loadAccounts();
        } catch (err: any) {
          notify('error', err.message);
        } finally {
          setRestoring(false);
          if (restoreInputRef.current) restoreInputRef.current.value = '';
        }
      },
    });
  };

  const issueResetCode = async (userId: number) => {
    try {
      const res = await api<{ code: string; username: string; fullName: string; expiresAt: string }>(
        `/api/users/${userId}/issue-reset-code`,
        { method: 'POST' }
      );
      setIssuedCode(res);
      notify('success', `Generated 6-digit reset code for @${res.username} (valid 15 mins)`);
      loadAccounts();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    setForm(school);
  }, [school]);

  const handleLogoFile = (file: File) => {
    if (file.size > 800_000) {
      notify('error', 'Please choose a logo image under 800 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, school_logo_data: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/users', { method: 'POST', body: JSON.stringify(accForm) });
      setAccForm({ username: '', password: '', full_name: '', role: 'teacher' });
      notify('success', `Account "${accForm.username}" created`);
      loadAccounts();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api<SchoolSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      onSchoolUpdated(updated);
      notify('success', 'School profile updated across all report cards & receipts!');
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/auth/change-password', { method: 'POST', body: JSON.stringify(pw) });
      setPw({ currentPassword: '', newPassword: '' });
      notify('success', 'Password updated successfully');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const resetDemo = () => {
    setConfirmState({
      title: 'Reset All Sample Demo Data?',
      message: 'This resets ALL students, staff, marks, attendance, and fees back to fresh Class 1–12 sample demo data. Download a backup first if needed.',
      confirmLabel: 'Reset Data',
      danger: true,
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api('/api/demo/reset', { method: 'POST' });
          const fresh = await api<SchoolSettings>('/api/settings');
          onSchoolUpdated(fresh);
          notify('success', 'Fresh sample school data restored.');
          loadAccounts();
        } catch (err: any) {
          notify('error', err.message);
        }
      },
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-stone-900 font-display">School Settings & Branding</h1>
        <p className="text-sm text-stone-500">
          Customize your teacher’s school name, dedication note, principal, address & receipt prefixes. Changes immediately update every report card and receipt.
        </p>
      </div>

      {/* Appearance / Dark Mode Card */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-stone-900 font-display text-base">Appearance & Theme</h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Switch between warm Light mode and eye-friendly Dark mode. Printed report cards and receipts always stay crisp white.
          </p>
        </div>
        <div className="inline-flex items-center p-1 rounded-xl bg-stone-100 border border-stone-200 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              theme === 'light' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              theme === 'dark' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark
          </button>
        </div>
      </div>

      <form onSubmit={saveSettings} className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5">
        {/* School Logo Upload */}
        <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-stone-200">
          {form.school_logo_data ? (
            <img src={form.school_logo_data} alt="School Logo" className="w-16 h-16 rounded-2xl object-contain border border-stone-200 bg-white p-1" />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#0f4c5c] text-amber-300 flex items-center justify-center shrink-0">
              <GraduationCap className="w-8 h-8" />
            </div>
          )}
          <div className="flex-1 min-w-[200px]">
            <p className="font-bold text-stone-900 text-sm">School Crest / Logo</p>
            <p className="text-xs text-stone-500">Shown automatically on Sidebar, Report Cards, Receipts, Certificates & ID Cards.</p>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLogoFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-[#0f4c5c] text-xs font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Upload Logo
              </button>
              {form.school_logo_data && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, school_logo_data: '' })}
                  className="px-3 py-2 rounded-xl border border-stone-200 text-xs text-stone-500 hover:text-rose-700 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">School Name</label>
            <input disabled={!isAdmin} value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-semibold disabled:bg-stone-50" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Tagline / Motto</label>
            <input disabled={!isAdmin} value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Institution Subtitle / Mission (Optional)
            </label>
            <textarea disabled={!isAdmin} rows={2} value={form.dedication_note} onChange={(e) => setForm({ ...form, dedication_note: e.target.value })} placeholder="Optional short motto or mission statement" className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Principal Name</label>
            <input disabled={!isAdmin} value={form.principal_name} onChange={(e) => setForm({ ...form, principal_name: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Academic Session</label>
            <input disabled={!isAdmin} value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">School Address</label>
            <input disabled={!isAdmin} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Phone</label>
            <input disabled={!isAdmin} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Email</label>
            <input disabled={!isAdmin} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Board / Affiliation Code</label>
            <input disabled={!isAdmin} value={form.affiliation_code} onChange={(e) => setForm({ ...form, affiliation_code: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Receipt Prefix</label>
            <input disabled={!isAdmin} value={form.receipt_prefix} onChange={(e) => setForm({ ...form, receipt_prefix: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Admission No Prefix</label>
            <input disabled={!isAdmin} value={form.admission_prefix} onChange={(e) => setForm({ ...form, admission_prefix: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1">Passing Percentage (%)</label>
            <input type="number" disabled={!isAdmin} value={form.passing_percent} onChange={(e) => setForm({ ...form, passing_percent: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-stone-300 disabled:bg-stone-50" />
          </div>
        </div>

        {isAdmin && (
          <div className="pt-4 border-t border-stone-200 flex justify-end">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
              <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save School Profile'}
            </button>
          </div>
        )}
      </form>

      {/* Staff Login Accounts Management (Admin only) */}
      {isAdmin && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4 text-sm">
          <div>
            <h3 className="font-bold text-stone-900 font-display flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0f4c5c]" /> Staff Login Accounts
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Create individual logins for teachers, accountants, or co-admins.
            </p>
          </div>

          <form onSubmit={createAccount} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input required value={accForm.full_name} onChange={(e) => setAccForm({ ...accForm, full_name: e.target.value })} placeholder="Full name" className="px-3 py-2 rounded-xl border border-stone-300 text-xs" />
            <input required value={accForm.username} onChange={(e) => setAccForm({ ...accForm, username: e.target.value })} placeholder="Username" className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-mono" />
            <input required minLength={6} type="password" value={accForm.password} onChange={(e) => setAccForm({ ...accForm, password: e.target.value })} placeholder="Password (6+ chars)" className="px-3 py-2 rounded-xl border border-stone-300 text-xs" />
            <select value={accForm.role} onChange={(e) => setAccForm({ ...accForm, role: e.target.value })} className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold">
              <option value="teacher">Teacher</option>
              <option value="accountant">Accountant</option>
              <option value="admin">Admin / Principal</option>
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer">
              <UserPlus className="w-3.5 h-3.5" /> Add
            </button>
          </form>

          <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
            {accounts.map((a) => (
              <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-stone-900">{a.full_name}</p>
                  <p className="text-stone-500 font-mono">@{a.username}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <Badge tone={a.role === 'admin' ? 'amber' : a.role === 'teacher' ? 'teal' : 'emerald'}>{a.role}</Badge>
                  <button
                    type="button"
                    title="Generate 6-digit Forgot Password reset code"
                    onClick={() => issueResetCode(a.id)}
                    className="px-2 py-1 rounded-lg border border-stone-200 text-[11px] font-semibold text-[#0f4c5c] hover:bg-teal-50 cursor-pointer"
                  >
                    Issue Code
                  </button>
                  <button
                    type="button"
                    title="Reset password directly"
                    onClick={() => {
                      setPwResetTarget(a);
                      setPwResetValue('');
                    }}
                    className="p-1.5 rounded-lg text-stone-400 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                  {a.id !== user.id && (
                    <button
                      type="button"
                      title="Delete account"
                      onClick={() =>
                        setConfirmState({
                          title: `Delete Staff Account @${a.username}?`,
                          message: `Remove login access for ${a.full_name}. Their staff directory record will remain intact.`,
                          confirmLabel: 'Delete Account',
                          danger: true,
                          onConfirm: async () => {
                            setConfirmState(null);
                            try {
                              await api(`/api/users/${a.id}`, { method: 'DELETE' });
                              notify('success', `Removed @${a.username}`);
                              loadAccounts();
                            } catch (err: any) {
                              notify('error', err.message);
                            }
                          },
                        })
                      }
                      className="p-1.5 rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Newly Generated 6-Digit Reset Code Banner */}
          {issuedCode && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-emerald-900">
                  One-time reset code for {issuedCode.fullName} (@{issuedCode.username})
                </p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  Share this code privately — valid for 15 minutes until used.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xl font-extrabold tracking-[0.25em] px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-900">
                  {issuedCode.code}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(issuedCode.code).catch(() => {});
                    notify('success', `Copied code ${issuedCode.code}`);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
                <button
                  type="button"
                  onClick={() => setIssuedCode(null)}
                  className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Pending Forgot Password Requests Queue */}
          {resetRequests.length > 0 && (
            <div className="pt-2 space-y-2">
              <p className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Pending Password Reset Requests ({resetRequests.length})
              </p>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 divide-y divide-amber-200/60 overflow-hidden">
                {resetRequests.map((r) => (
                  <div key={r.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-stone-900">
                        {r.full_name || r.identifier}{' '}
                        <span className="font-mono font-normal text-stone-500">({r.identifier})</span>
                      </p>
                      <p className="text-[11px] text-stone-600">
                        {r.account_type === 'student' ? 'Student' : 'Staff'} • {r.role_or_class}
                        {r.note ? ` • “${r.note}”` : ''} • {r.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {r.account_type === 'staff' && r.user_id && (
                        <button
                          type="button"
                          onClick={() => issueResetCode(r.user_id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Generate Code
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await api(`/api/password-resets/${r.id}/dismiss`, { method: 'POST' });
                          loadAccounts();
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-600 text-[11px] font-semibold cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Subjects & Curriculum Manager (Admin only) */}
      {isAdmin && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-stone-900 font-display flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0f4c5c]" /> Subjects & Curriculum ({subjects.length})
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Add, edit, or remove subjects for each wing & stream (e.g., Urdu, Sanskrit, Computer, Drawing).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={subGroup}
                onChange={(e) => setSubGroup(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold"
              >
                <option value="all">All Wings</option>
                <option value="primary">Primary (I–V)</option>
                <option value="middle">Middle (VI–VIII)</option>
                <option value="secondary">Secondary (IX–X)</option>
                <option value="science">XI–XII Science</option>
                <option value="commerce">XI–XII Commerce</option>
                <option value="arts">XI–XII Arts</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setEditingSub(null);
                  setSubForm({ name: '', code: '', class_group: subGroup === 'all' ? 'primary' : subGroup, max_marks: 100, pass_marks: 33, is_optional: false });
                  setSubModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Subject
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-stone-200 rounded-xl">
            <table className="w-full text-xs min-w-[480px]">
              <thead className="bg-[#faf9f6] border-b border-stone-200 text-left text-[10px] uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="py-2.5 px-4">Subject</th>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Wing / Stream</th>
                  <th className="py-2.5 px-3 text-center">Max / Pass</th>
                  <th className="py-2.5 px-3 text-center">Type</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {subjects
                  .filter((s) => subGroup === 'all' || s.class_group === subGroup)
                  .map((s) => (
                    <tr key={s.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-4 font-semibold text-stone-900">{s.name}</td>
                      <td className="py-2.5 px-3 font-mono text-stone-500">{s.code}</td>
                      <td className="py-2.5 px-3 capitalize"><Badge tone="teal">{s.class_group}</Badge></td>
                      <td className="py-2.5 px-3 text-center font-mono">{s.max_marks} / {s.pass_marks}</td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge tone={s.is_optional ? 'amber' : 'stone'}>{s.is_optional ? 'Optional' : 'Core'}</Badge>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSub(s);
                              setSubForm({
                                name: s.name,
                                code: s.code,
                                class_group: s.class_group,
                                max_marks: s.max_marks,
                                pass_marks: s.pass_marks,
                                is_optional: Boolean(s.is_optional),
                              });
                              setSubModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-stone-400 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: `Delete Subject "${s.name}"?`,
                                message: `Removes ${s.name} (${s.code}) from ${s.class_group}. Any existing marks linked to this subject will also be removed.`,
                                confirmLabel: 'Delete Subject',
                                danger: true,
                                onConfirm: async () => {
                                  setConfirmState(null);
                                  try {
                                    await api(`/api/subjects/${s.id}`, { method: 'DELETE' });
                                    notify('success', `Deleted subject ${s.name}`);
                                    loadAccounts();
                                  } catch (err: any) {
                                    notify('error', err.message);
                                  }
                                },
                              })
                            }
                            className="p-1.5 rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Change Password */}
        <form onSubmit={changePassword} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 text-sm">
          <h3 className="font-bold text-stone-900 flex items-center gap-2 font-display">
            <Lock className="w-4 h-4 text-[#0f4c5c]" /> Change Password
          </h3>
          <input type="password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} placeholder="Current password" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          <input type="password" required minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} placeholder="New password (min 6 chars)" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          <button type="submit" className="w-full py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer">
            Update Password
          </button>
        </form>

        {/* Backup & Maintenance */}
        {isAdmin && (
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 text-sm">
            <h3 className="font-bold text-stone-900 font-display flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0f4c5c]" /> Data Backup & Restore
            </h3>
            <p className="text-xs text-stone-500">
              Your entire school database lives in one SQLite file (<code className="font-mono">school.db</code>). Download backups or restore a saved <code className="font-mono">.db</code> snapshot live.
            </p>
            <a
              href="/api/backup/download"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
            >
              <Download className="w-4 h-4" /> Download Database Backup (.db)
            </a>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".db"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleRestoreFile(f);
              }}
            />
            <button
              type="button"
              disabled={restoring}
              onClick={() => restoreInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#0f4c5c]/40 bg-teal-50 hover:bg-teal-100 text-[#0f4c5c] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4" /> {restoring ? 'Restoring database...' : 'Upload & Restore Backup (.db)'}
            </button>
            <button
              type="button"
              onClick={resetDemo}
              className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Sample Demo Data
            </button>
          </div>
        )}
      </div>

      {/* Add / Edit Subject Modal */}
      <Modal
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        title={editingSub ? `Edit Subject — ${editingSub.name}` : 'Add New Subject'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveSubject} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Subject Name *</label>
            <input required value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} placeholder="e.g. Urdu / Sanskrit / Computer" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Code *</label>
              <input required value={subForm.code} onChange={(e) => setSubForm({ ...subForm, code: e.target.value.toUpperCase() })} placeholder="e.g. URD" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono uppercase" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Wing / Stream</label>
              <select value={subForm.class_group} onChange={(e) => setSubForm({ ...subForm, class_group: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option value="primary">Primary (I–V)</option>
                <option value="middle">Middle (VI–VIII)</option>
                <option value="secondary">Secondary (IX–X)</option>
                <option value="science">XI–XII Science</option>
                <option value="commerce">XI–XII Commerce</option>
                <option value="arts">XI–XII Arts</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Max Marks</label>
              <input type="number" min={10} value={subForm.max_marks} onChange={(e) => setSubForm({ ...subForm, max_marks: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Pass Marks</label>
              <input type="number" min={1} value={subForm.pass_marks} onChange={(e) => setSubForm({ ...subForm, pass_marks: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input type="checkbox" checked={subForm.is_optional} onChange={(e) => setSubForm({ ...subForm, is_optional: e.target.checked })} className="w-4 h-4 rounded accent-[#0f4c5c]" />
            <span>Optional / Additional subject</span>
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
            <button type="button" onClick={() => setSubModalOpen(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">Save Subject</button>
          </div>
        </form>
      </Modal>

      {/* Direct Admin Password Reset Modal */}
      <Modal
        open={Boolean(pwResetTarget)}
        onClose={() => setPwResetTarget(null)}
        title={pwResetTarget ? `Reset Password — @${pwResetTarget.username}` : ''}
        maxWidth="max-w-sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pwResetTarget || pwResetValue.length < 6) return;
            try {
              await api(`/api/users/${pwResetTarget.id}/reset-password`, {
                method: 'POST',
                body: JSON.stringify({ newPassword: pwResetValue }),
              });
              notify('success', `Password updated for @${pwResetTarget.username}`);
              setPwResetTarget(null);
            } catch (err: any) {
              notify('error', err.message);
            }
          }}
          className="space-y-3 text-sm"
        >
          <label className="block text-xs font-semibold text-stone-600">New Password (min 6 chars)</label>
          <input
            type="password"
            required
            minLength={6}
            autoFocus
            value={pwResetValue}
            onChange={(e) => setPwResetValue(e.target.value)}
            placeholder="Enter new password"
            className="w-full px-3 py-2 rounded-xl border border-stone-300"
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
            <button type="button" onClick={() => setPwResetTarget(null)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">Update Password</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        danger={confirmState?.danger}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState?.onConfirm()}
      />
    </div>
  );
}

import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Search,
  Plus,
  CalendarDays,
  ChevronDown,
  UserPlus,
  CalendarCheck,
  Wallet,
  Award,
  Radio,
  Settings,
  LogOut,
  GraduationCap,
  Users,
  X,
  Bell,
  CheckCheck,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { api } from '../api';
import { PageId, SchoolSettings, Student, StaffMember, User } from '../types';
import { classRoman, getInitials } from '../utils';
import { ThemeToggle } from '../theme';

const PAGE_META: Record<PageId, { title: string; group: string }> = {
  dashboard: { title: 'Dashboard', group: 'Overview' },
  students: { title: 'Students (I–XII)', group: 'Academics' },
  attendance: { title: 'Attendance', group: 'Academics' },
  exams: { title: 'Exams & Reports', group: 'Academics' },
  tests: { title: 'Online & Live Tests', group: 'Academics' },
  notices: { title: 'Notices & Homework', group: 'Academics' },
  timetable: { title: 'Timetable', group: 'Academics' },
  fees: { title: 'Fees & Receipts', group: 'Office & Admin' },
  documents: { title: 'Certificates & ID Cards', group: 'Office & Admin' },
  staff: { title: 'Teachers & Staff', group: 'Office & Admin' },
  logs: { title: 'Activity & Audit Logs', group: 'Office & Admin' },
  settings: { title: 'School Settings', group: 'Office & Admin' },
};

export function TopBar({
  active,
  onSelect,
  school,
  user,
  onOpenMobile,
  onLogout,
  notify,
  externalUnread,
}: {
  active: PageId;
  onSelect: (p: PageId) => void;
  school: SchoolSettings;
  user: User;
  onOpenMobile: () => void;
  onLogout: () => void;
  notify?: (type: 'success' | 'error', msg: string) => void;
  externalUnread?: number;
}) {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [results, setResults] = useState<{ students: Student[]; staff: StaffMember[] }>({ students: [], staff: [] });
  const [searching, setSearching] = useState(false);

  const [quickOpen, setQuickOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof externalUnread === 'number') setUnreadCount(externalUnread);
  }, [externalUnread]);

  // Global real-time SSE notifications stream
  useEffect(() => {
    const es = new EventSource('/api/notifications/stream', { withCredentials: true });
    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'init') {
          setNotifs(data.items || []);
          setUnreadCount(data.unreadCount || 0);
        } else if (data.type === 'notification' && data.item) {
          setNotifs((prev) => [data.item, ...prev].slice(0, 12));
          setUnreadCount(data.unreadCount || 0);
          if (data.item.severity === 'warning' || data.item.severity === 'danger') {
            notify?.('error', data.item.title);
          } else if (data.item.category === 'test' && data.item.title.includes('submitted')) {
            notify?.('success', data.item.title);
          }
        } else if (data.type === 'read_all') {
          setUnreadCount(0);
          setNotifs((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
        }
      } catch {}
    };
    return () => es.close();
  }, [notify]);

  const meta = PAGE_META[active];
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const roleLabel =
    user.role === 'admin' ? 'Principal / Admin' : user.role === 'teacher' ? 'Faculty' : 'Accounts Office';

  // Ctrl+K shortcut for global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setQuickOpen(false);
        setProfileOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Outside click closes popovers
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (quickRef.current && !quickRef.current.contains(target)) setQuickOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Debounced live search across students & staff
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults({ students: [], staff: [] });
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const [students, staff] = await Promise.all([
          api<Student[]>(`/api/students?search=${encodeURIComponent(q)}&status=all`),
          api<StaffMember[]>(`/api/staff?search=${encodeURIComponent(q)}`),
        ]);
        setResults({ students: students.slice(0, 5), staff: staff.slice(0, 3) });
      } catch {
        setResults({ students: [], staff: [] });
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [query]);

  const totalHits = results.students.length + results.staff.length;

  return (
    <>
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-stone-200/90 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 no-print shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      {/* Left: mobile menu + breadcrumb/title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobile}
          aria-label="Open menu"
          className="lg:hidden p-2 -ml-2 rounded-xl text-stone-600 hover:bg-stone-100 hover:text-stone-900 transition cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-400 leading-none">
            <span className="truncate">{meta.group}</span>
            <span>/</span>
            <span className="text-[#0f4c5c] font-semibold truncate">{school.school_name}</span>
          </div>
          <h2 className="font-display font-bold text-base text-stone-900 truncate leading-tight mt-0.5">
            {meta.title}
          </h2>
        </div>
      </div>

      {/* Center: Global search */}
      <div ref={searchRef} className="hidden md:block relative flex-1 max-w-md mx-2">
        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          value={query}
          onFocus={() => setSearchOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setSearchOpen(true);
          }}
          placeholder="Search students, admission no., teachers..."
          className="w-full h-9.5 pl-10 pr-16 rounded-xl bg-[#f6f5f1] border border-stone-200 text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#0f4c5c] focus:ring-2 focus:ring-[#0f4c5c]/15 transition"
        />
        {query ? (
          <button
            onClick={() => {
              setQuery('');
              setResults({ students: [], staff: [] });
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-stone-400 hover:text-stone-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold text-stone-400 font-sans">
            Ctrl K
          </kbd>
        )}

        {/* Search Dropdown */}
        {searchOpen && query.trim().length > 0 && (
          <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-white border border-stone-200 shadow-xl overflow-hidden z-50">
            {searching ? (
              <div className="px-4 py-5 text-xs text-stone-500 text-center">Searching records...</div>
            ) : totalHits === 0 ? (
              <div className="px-4 py-5 text-xs text-stone-500 text-center">
                No matches for “<span className="font-semibold text-stone-700">{query}</span>”
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
                {results.students.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                      <Users className="w-3 h-3" /> Students
                    </p>
                    {results.students.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          onSelect('students');
                          setSearchOpen(false);
                          setQuery('');
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-teal-50/70 text-left transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-900 truncate">{s.full_name}</p>
                          <p className="text-[11px] text-stone-500 font-mono truncate">{s.admission_no} • {s.guardian_name}</p>
                        </div>
                        <span className="text-xs font-bold text-[#0f4c5c] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full shrink-0">
                          {classRoman(s.class_num)}-{s.section}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {results.staff.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                      <GraduationCap className="w-3 h-3" /> Teachers & Staff
                    </p>
                    {results.staff.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          onSelect('staff');
                          setSearchOpen(false);
                          setQuery('');
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-amber-50/70 text-left transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-900 truncate">{m.full_name}</p>
                          <p className="text-[11px] text-stone-500 truncate">{m.designation} • {m.subjects_taught || m.department}</p>
                        </div>
                        <span className="text-[10px] font-mono font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
                          {m.employee_code}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Date chip, Search (mobile), Theme, Bell, Quick Action (+), User menu */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f6f5f1] border border-stone-200/80 text-xs font-medium text-stone-600">
          <CalendarDays className="w-3.5 h-3.5 text-[#0f4c5c]" />
          <span>{todayLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileSearchOpen((v) => !v);
            setNotifOpen(false);
            setQuickOpen(false);
            setProfileOpen(false);
          }}
          aria-label="Search"
          className="md:hidden w-9 h-9 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-stone-600 transition cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </button>

        <ThemeToggle />

        {/* Live Notification Bell */}
        <div ref={notifRef} className="relative">
          <button
            onClick={() => {
              setNotifOpen((v) => !v);
              setQuickOpen(false);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            title="Live Notifications"
            className="relative w-9 h-9 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-stone-600 hover:text-[#0f4c5c] transition cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="fixed inset-x-3 top-[68px] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden z-50">
              <div className="px-4 py-3 bg-[#faf9f6] border-b border-stone-200 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-stone-900">Live Notifications</p>
                  <p className="text-[10px] text-stone-500">{unreadCount} unread real-time events</p>
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={async () => {
                      await api('/api/logs/read-all', { method: 'POST' });
                      setUnreadCount(0);
                      setNotifs((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
                {notifs.length === 0 ? (
                  <div className="py-10 text-center text-xs text-stone-400">No notifications yet.</div>
                ) : (
                  notifs.map((n) => (
                    <div
                      key={n.id}
                      className={`px-4 py-2.5 flex items-start gap-2.5 text-xs ${n.is_read === 0 ? 'bg-teal-50/40' : ''}`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {n.severity === 'warning' || n.severity === 'danger' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        ) : n.severity === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Info className="w-3.5 h-3.5 text-[#0f4c5c]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-stone-900 leading-snug">{n.title}</p>
                        {n.message && <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">{n.message}</p>}
                        <p className="text-[10px] text-stone-400 mt-1">
                          {new Date((n.created_at || '').replace(' ', 'T') + 'Z').toLocaleTimeString('en-IN', {
                            hour: '2-digit', minute: '2-digit',
                          })} • {n.category}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <button
                onClick={() => {
                  onSelect('logs');
                  setNotifOpen(false);
                }}
                className="w-full py-2.5 text-center text-xs font-bold text-[#0f4c5c] bg-[#faf9f6] border-t border-stone-200 hover:bg-teal-50 cursor-pointer"
              >
                View Full Activity & Audit Log →
              </button>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div ref={quickRef} className="relative">
          <button
            onClick={() => {
              setQuickOpen((v) => !v);
              setProfileOpen(false);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Quick Action</span>
          </button>

          {quickOpen && (
            <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-stone-200 shadow-xl p-1.5 z-50">
              {[
                { label: 'Students / Admission', icon: UserPlus, page: 'students' as PageId, roles: ['admin', 'teacher', 'accountant'] },
                { label: 'Mark Attendance', icon: CalendarCheck, page: 'attendance' as PageId, roles: ['admin', 'teacher'] },
                { label: 'Collect Fee / Receipt', icon: Wallet, page: 'fees' as PageId, roles: ['admin', 'accountant'] },
                { label: 'Print Report Card', icon: Award, page: 'exams' as PageId, roles: ['admin', 'teacher'] },
                { label: 'Start Live Test', icon: Radio, page: 'tests' as PageId, roles: ['admin', 'teacher'] },
              ]
                .filter((item) => item.roles.includes(user.role))
                .map((item) => (
                <button
                  key={item.label}
                  onClick={() => {
                    onSelect(item.page);
                    setQuickOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-teal-50 hover:text-[#0f4c5c] transition cursor-pointer"
                >
                  <item.icon className="w-4 h-4 text-[#0f4c5c]" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            onClick={() => {
              setProfileOpen((v) => !v);
              setQuickOpen(false);
            }}
            className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 transition cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg bg-[#0f4c5c] text-amber-300 text-[11px] font-bold flex items-center justify-center">
              {getInitials(user.full_name)}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-xs font-bold text-stone-900 max-w-[120px] truncate">
                {user.full_name.replace(/^(Shri|Mrs\.|Mr\.|Ms\.|Dr\.)\s+/i, '')}
              </p>
              <p className="text-[10px] text-stone-500 capitalize">{user.role}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-stone-400 hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-stone-200 shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 bg-[#faf9f6] border-b border-stone-200">
                <p className="text-xs font-bold text-stone-900 truncate">{user.full_name}</p>
                <p className="text-[11px] text-stone-500">{roleLabel} • Session {school.academic_year}</p>
              </div>
              <div className="p-1.5">
                {user.role === 'admin' && (
                  <button
                    onClick={() => {
                      onSelect('settings');
                      setProfileOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-stone-500" />
                    <span>School Settings</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>

    {/* Mobile Search Drawer */}
    {mobileSearchOpen && (
      <div className="md:hidden sticky top-16 z-20 bg-white border-b border-stone-200 px-3 py-2.5 shadow-sm no-print">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search students, admission no., teachers..."
            className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#f6f5f1] border border-stone-200 text-sm text-stone-800 focus:outline-none focus:border-[#0f4c5c]"
          />
          <button
            type="button"
            onClick={() => {
              if (query) setQuery('');
              else setMobileSearchOpen(false);
            }}
            aria-label="Close search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {query.trim().length > 0 && (
          <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-stone-200 divide-y divide-stone-100 bg-white">
            {searching ? (
              <p className="px-3 py-3 text-xs text-stone-500 text-center">Searching...</p>
            ) : totalHits === 0 ? (
              <p className="px-3 py-3 text-xs text-stone-500 text-center">No matches found</p>
            ) : (
              <>
                {results.students.map((s) => (
                  <button
                    key={`ms-${s.id}`}
                    onClick={() => {
                      onSelect('students');
                      setMobileSearchOpen(false);
                      setQuery('');
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left text-xs hover:bg-stone-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">{s.full_name}</p>
                      <p className="text-[11px] text-stone-500 font-mono truncate">{s.admission_no}</p>
                    </div>
                    <span className="text-[11px] font-bold text-[#0f4c5c] shrink-0">{classRoman(s.class_num)}-{s.section}</span>
                  </button>
                ))}
                {results.staff.map((m) => (
                  <button
                    key={`mt-${m.id}`}
                    onClick={() => {
                      onSelect('staff');
                      setMobileSearchOpen(false);
                      setQuery('');
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left text-xs hover:bg-stone-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">{m.full_name}</p>
                      <p className="text-[11px] text-stone-500 truncate">{m.designation}</p>
                    </div>
                    <span className="text-[10px] font-mono text-amber-800 shrink-0">{m.employee_code}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    )}
    </>
  );
}

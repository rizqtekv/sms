import React, { useEffect, useState, useCallback } from 'react';
import { api } from './api';
import { PageId, SchoolSettings, Student, User } from './types';
import { LoginPage } from './components/LoginPage';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { StudentTestPortal } from './components/StudentTestPortal';
import { StudentPortalApp, StudentSection } from './pages/StudentPortalApp';
import { LoadingState, Toast } from './components/ui';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { AttendancePage } from './pages/AttendancePage';
import { ExamsPage } from './pages/ExamsPage';
import { OnlineTestsPage } from './pages/OnlineTestsPage';
import { NoticesPage } from './pages/NoticesPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { FeesPage } from './pages/FeesPage';
import { StaffPage } from './pages/StaffPage';
import { TimetablePage } from './pages/TimetablePage';
import { LogsPage } from './pages/LogsPage';
import { SettingsPage } from './pages/SettingsPage';

const DEFAULT_SCHOOL: SchoolSettings = {
  school_name: 'SRM Public School',
  tagline: 'Nurturing Knowledge, Character & Excellence (Classes I – XII)',
  dedication_note: '',
  principal_name: 'Principal',
  address: '',
  phone: '',
  email: '',
  website: '',
  affiliation_code: '',
  academic_year: '2026-27',
  currency_symbol: '₹',
  receipt_prefix: 'SRMS-RCP',
  admission_prefix: 'SRMS',
  passing_percent: '33',
  sections: 'A,B',
};

const STAFF_PAGES: PageId[] = [
  'dashboard', 'students', 'attendance', 'exams', 'tests',
  'notices', 'documents', 'fees', 'staff', 'timetable', 'logs', 'settings',
];

const STUDENT_SECTIONS: StudentSection[] = [
  'dashboard', 'tests', 'notices', 'results', 'attendance', 'fees', 'timetable', 'profile',
];

function parseRoute(pathname: string, search: string) {
  // Support legacy /?test=CODE links by redirecting cleanly
  const qs = new URLSearchParams(search);
  const legacyCode = qs.get('test');
  if (legacyCode) {
    return { kind: 'test' as const, code: legacyCode.toUpperCase() };
  }

  const clean = pathname.replace(/\/+$/, '') || '/';

  const testMatch = clean.match(/^\/test\/([A-Za-z0-9_-]+)$/i);
  if (testMatch) {
    return { kind: 'test' as const, code: testMatch[1].toUpperCase() };
  }
  if (clean === '/test') {
    return { kind: 'test' as const, code: '' };
  }

  if (clean === '/student' || clean === '/student/login') {
    return { kind: 'student' as const, section: 'login' as const };
  }
  const stuMatch = clean.match(/^\/student\/([a-z]+)$/i);
  if (stuMatch && STUDENT_SECTIONS.includes(stuMatch[1].toLowerCase() as StudentSection)) {
    return { kind: 'student' as const, section: stuMatch[1].toLowerCase() as StudentSection };
  }

  if (clean === '/login') {
    return { kind: 'staff' as const, page: 'dashboard' as PageId, explicitLogin: true };
  }
  const staffSeg = clean.slice(1).toLowerCase() as PageId;
  if (STAFF_PAGES.includes(staffSeg)) {
    return { kind: 'staff' as const, page: staffSeg, explicitLogin: false };
  }

  return { kind: 'staff' as const, page: 'dashboard' as PageId, explicitLogin: false };
}

export function App() {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname, window.location.search));
  const [activeTestStudent, setActiveTestStudent] = useState<{ id: number; full_name: string; roll_no: number } | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [school, setSchool] = useState<SchoolSettings>(DEFAULT_SCHOOL);
  const [studentCount, setStudentCount] = useState<number>(0);
  const [booting, setBooting] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const navigate = useCallback((path: string, replace = false) => {
    if (replace) {
      window.history.replaceState({}, '', path);
    } else if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(parseRoute(window.location.pathname, window.location.search));
  }, []);

  // Normalize legacy /?test=CODE URL into real /test/CODE URL
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const legacy = qs.get('test');
    if (legacy) {
      window.history.replaceState({}, '', `/test/${legacy.toUpperCase()}`);
    }
    const onPop = () => setRoute(parseRoute(window.location.pathname, window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  const loadStudentCount = useCallback(async () => {
    try {
      const dash = await api<{ kpis: { totalStudents: number } }>('/api/dashboard');
      setStudentCount(dash.kpis.totalStudents);
    } catch {}
  }, []);

  const hydrate = useCallback(async () => {
    try {
      const res = await api<{ user: User; settings: SchoolSettings }>('/api/auth/me');
      setUser(res.user);
      setSchool({ ...DEFAULT_SCHOOL, ...res.settings });
      loadStudentCount();
    } catch {
      setUser(null);
    } finally {
      setBooting(false);
    }
  }, [loadStudentCount]);

  useEffect(() => {
    if (route.kind === 'staff') {
      hydrate();
    } else {
      setBooting(false);
    }
  }, [route.kind, hydrate]);

  const handleStaffSelect = useCallback((p: PageId) => {
    navigate(`/${p}`);
  }, [navigate]);

  const handleLogin = async (loggedIn: User) => {
    setUser(loggedIn);
    try {
      const settings = await api<SchoolSettings>('/api/settings');
      setSchool({ ...DEFAULT_SCHOOL, ...settings });
      loadStudentCount();
    } catch {}
    navigate('/dashboard');
  };

  const handleLogout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    navigate('/login');
  };

  // ---------------- REAL ROUTE: /test/:code ----------------
  if (route.kind === 'test') {
    return (
      <StudentTestPortal
        initialCode={route.code}
        prefilledStudent={activeTestStudent}
        backLabel={activeTestStudent ? 'Back to Student Portal' : 'Back to Student Login'}
        onExit={() => {
          if (activeTestStudent) {
            navigate('/student/tests');
          } else {
            navigate('/student/login');
          }
        }}
      />
    );
  }

  // ---------------- REAL ROUTE: /student/* ----------------
  if (route.kind === 'student') {
    return (
      <StudentPortalApp
        section={route.section}
        onNavigate={(path) => navigate(path)}
        onOpenTest={(code, stu) => {
          setActiveTestStudent(stu ? { id: stu.id, full_name: stu.full_name, roll_no: stu.roll_no } : null);
          navigate(`/test/${code}`);
        }}
        onGoStaffLogin={() => navigate('/login')}
      />
    );
  }

  // ---------------- REAL ROUTE: STAFF / ADMIN PORTAL ----------------
  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#faf9f6]">
        <LoadingState label="Opening school portal..." />
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLogin={handleLogin}
        onOpenStudentTest={() => navigate('/student/login')}
      />
    );
  }

  const page = route.page;

  const ROLE_ACCESS: Record<PageId, ('admin' | 'teacher' | 'accountant')[]> = {
    dashboard: ['admin', 'teacher', 'accountant'],
    students: ['admin', 'teacher', 'accountant'],
    attendance: ['admin', 'teacher'],
    exams: ['admin', 'teacher'],
    tests: ['admin', 'teacher'],
    notices: ['admin', 'teacher'],
    timetable: ['admin', 'teacher'],
    fees: ['admin', 'accountant'],
    documents: ['admin', 'teacher', 'accountant'],
    staff: ['admin', 'teacher', 'accountant'],
    logs: ['admin', 'teacher', 'accountant'],
    settings: ['admin'],
  };
  const allowedHere = ROLE_ACCESS[page].includes(user.role);

  return (
    <div className="min-h-screen flex bg-[#faf9f6]">
      <Sidebar
        active={page}
        onSelect={handleStaffSelect}
        school={school}
        user={user}
        studentCount={studentCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          active={page}
          onSelect={handleStaffSelect}
          school={school}
          user={user}
          onOpenMobile={() => setMobileOpen(true)}
          onLogout={handleLogout}
          notify={notify}
          externalUnread={unreadCount}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          {!allowedHere ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center max-w-lg mx-auto mt-10 space-y-3">
              <p className="text-lg font-bold font-display text-stone-900">Access Restricted</p>
              <p className="text-sm text-stone-500">
                Your <strong className="capitalize">{user.role}</strong> account does not have permission to open this module. Contact the Principal / Admin if you need access.
              </p>
              <button
                type="button"
                onClick={() => handleStaffSelect('dashboard')}
                className="px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          ) : (
            <>
              {page === 'dashboard' && <DashboardPage school={school} onNavigate={handleStaffSelect} />}
              {page === 'students' && (
                <StudentsPage school={school} user={user} notify={notify} onCountChanged={loadStudentCount} />
              )}
              {page === 'attendance' && <AttendancePage school={school} user={user} notify={notify} />}
              {page === 'exams' && <ExamsPage school={school} user={user} notify={notify} />}
              {page === 'tests' && <OnlineTestsPage school={school} user={user} notify={notify} />}
              {page === 'notices' && <NoticesPage school={school} user={user} notify={notify} />}
              {page === 'documents' && <DocumentsPage school={school} notify={notify} />}
              {page === 'fees' && <FeesPage school={school} user={user} notify={notify} />}
              {page === 'staff' && <StaffPage school={school} user={user} notify={notify} />}
              {page === 'timetable' && <TimetablePage school={school} user={user} notify={notify} />}
              {page === 'logs' && <LogsPage user={user} notify={notify} onUnreadChange={setUnreadCount} />}
              {page === 'settings' && (
                <SettingsPage school={school} user={user} onSchoolUpdated={setSchool} notify={notify} />
              )}
            </>
          )}
        </main>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export default App;

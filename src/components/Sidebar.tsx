import React from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  Award,
  Wallet,
  GraduationCap,
  Clock,
  Settings,
  X,
  ChevronLeft,
  ChevronRight,
  Radio,
  ScrollText,
  Megaphone,
  FileBadge,
} from 'lucide-react';
import { PageId, SchoolSettings, User } from '../types';

interface NavGroup {
  label: string;
  items: {
    id: PageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    roles?: ('admin' | 'teacher' | 'accountant')[];
  }[];
}

export function Sidebar({
  active,
  onSelect,
  school,
  user,
  studentCount,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  active: PageId;
  onSelect: (p: PageId) => void;
  school: SchoolSettings;
  user: User;
  studentCount?: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {

  const allGroups: NavGroup[] = [
    {
      label: 'Overview',
      items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      label: 'Academics',
      items: [
        {
          id: 'students',
          label: 'Students (I–XII)',
          icon: Users,
          badge: studentCount ? String(studentCount) : undefined,
        },
        { id: 'attendance', label: 'Attendance', icon: CalendarCheck, roles: ['admin', 'teacher'] },
        { id: 'exams', label: 'Exams & Reports', icon: Award, roles: ['admin', 'teacher'] },
        { id: 'tests', label: 'Online Tests', icon: Radio, roles: ['admin', 'teacher'] },
        { id: 'notices', label: 'Notices & Homework', icon: Megaphone, roles: ['admin', 'teacher'] },
        { id: 'timetable', label: 'Timetable', icon: Clock, roles: ['admin', 'teacher'] },
      ],
    },
    {
      label: 'Office & Admin',
      items: [
        { id: 'fees', label: 'Fees & Receipts', icon: Wallet, roles: ['admin', 'accountant'] },
        { id: 'documents', label: 'Certificates & IDs', icon: FileBadge, roles: ['admin', 'teacher', 'accountant'] },
        { id: 'staff', label: 'Teachers & Staff', icon: GraduationCap, roles: ['admin', 'teacher', 'accountant'] },
        { id: 'logs', label: 'Activity Logs', icon: ScrollText, roles: ['admin', 'teacher', 'accountant'] },
        { id: 'settings', label: 'School Settings', icon: Settings, roles: ['admin'] },
      ],
    },
  ];

  const groups = allGroups
    .map((g) => ({
      ...g,
      items: g.items.filter((it) => !it.roles || it.roles.includes(user.role)),
    }))
    .filter((g) => g.items.length > 0);

  const renderRail = (isCollapsed: boolean) => (
    <div
      className={`flex flex-col h-full bg-gradient-to-b from-[#0c3945] via-[#0d3b47] to-[#082c35] text-white select-none transition-[width] duration-200 border-r border-[#082831] ${
        isCollapsed ? 'w-[76px]' : 'w-64'
      }`}
    >
      {/* Brand header — exact h-16 match with TopBar */}
      <div
        className={`h-16 border-b border-white/10 flex items-center shrink-0 ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <button
          onClick={() => onSelect('dashboard')}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
          title={school.school_name}
        >
          {school.school_logo_data ? (
            <img
              src={school.school_logo_data}
              alt={school.school_name}
              className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300/25 to-amber-500/15 border border-amber-300/40 flex items-center justify-center shrink-0 shadow-inner group-hover:border-amber-300/70 transition">
              <GraduationCap className="w-5 h-5 text-amber-300" />
            </div>
          )}
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="font-display font-bold text-sm leading-tight truncate text-white tracking-tight">
                {school.school_name}
              </p>
              <p className="text-[11px] text-amber-200/85 font-medium mt-0.5 leading-none">
                Classes I–XII • {school.academic_year}
              </p>
            </div>
          )}
        </button>

        {!isCollapsed && (
          <button
            onClick={onCloseMobile}
            aria-label="Close menu"
            className="lg:hidden p-1.5 rounded-lg text-teal-200 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className={`flex-1 py-4 overflow-y-auto space-y-5 ${isCollapsed ? 'px-2.5' : 'px-3'}`}>
        {groups.map((group) => (
          <div key={group.label}>
            {!isCollapsed ? (
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-teal-300/55">
                {group.label}
              </p>
            ) : (
              <div className="mx-3 mb-2 h-px bg-white/10" />
            )}

            <div className="space-y-1">
              {group.items.map(({ id, label, icon: Icon, badge }) => {
                const isActive = active === id;
                return (
                  <button
                    key={id}
                    title={isCollapsed ? label : undefined}
                    onClick={() => {
                      onSelect(id);
                      onCloseMobile();
                    }}
                    className={`relative w-full flex items-center rounded-xl text-sm transition cursor-pointer group ${
                      isCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'
                    } ${
                      isActive
                        ? 'bg-white text-[#0c3945] shadow-[0_4px_14px_rgba(0,0,0,0.18)] font-semibold'
                        : 'text-teal-100/80 hover:bg-white/10 hover:text-white font-medium'
                    }`}
                  >
                    {isActive && !isCollapsed && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-amber-500" />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition ${
                        isActive ? 'text-amber-600' : 'text-teal-300/75 group-hover:text-amber-200'
                      }`}
                    />
                    {!isCollapsed && (
                      <>
                        <span className="truncate flex-1 text-left">{label}</span>
                        {badge && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isActive
                                ? 'bg-teal-50 text-[#0f4c5c] border border-teal-200'
                                : 'bg-white/10 text-teal-100'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:flex shrink-0 h-screen sticky top-0 z-40 group/sidebar no-print">
        {renderRail(collapsed)}

        {/* Invisible hover hit-zone along right border + hover-only collapse handle */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 -right-2 w-4 z-30 pointer-events-none"
        />
        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute top-16 -right-3 -translate-y-1/2 z-40 w-6 h-6 rounded-full bg-white border border-stone-300 text-stone-600 hover:text-[#0f4c5c] hover:border-[#0f4c5c] shadow-md flex items-center justify-center opacity-0 pointer-events-none group-hover/sidebar:opacity-100 group-hover/sidebar:pointer-events-auto focus:opacity-100 focus:pointer-events-auto transition-all duration-150 cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </aside>

      {/* Mobile drawer (always expanded) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-stone-900/55 backdrop-blur-[2px]" onClick={onCloseMobile} />
          <div className="relative z-10 h-full shadow-2xl">{renderRail(false)}</div>
        </div>
      )}
    </>
  );
}

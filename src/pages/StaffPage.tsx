import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search, UserPlus, Phone, Mail, Edit3, Trash2, BookOpen,
  LayoutGrid, List, AlertTriangle, CheckCircle2, Clock, UserX, Download,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, StaffMember, User } from '../types';
import { formatCurrency, getInitials, exportToCsv } from '../utils';
import { Badge, ConfirmDialog, LoadingState, Modal } from '../components/ui';

const EMPTY_STAFF = {
  full_name: '',
  designation: 'TGT',
  department: 'Academics',
  qualification: '',
  subjects_taught: '',
  phone: '',
  email: '',
  joining_date: new Date().toISOString().slice(0, 10),
  monthly_salary: 0,
  class_teacher_of: '',
  status: 'active',
  address: '',
};

const STATUS_META: Record<string, { label: string; tone: 'emerald' | 'amber' | 'rose' }> = {
  active: { label: 'Active', tone: 'emerald' },
  on_leave: { label: 'On Leave', tone: 'amber' },
  inactive: { label: 'Inactive', tone: 'rose' },
};

export function StaffPage({
  school,
  user,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState<any>(EMPTY_STAFF);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>(() => {
    try {
      const saved = localStorage.getItem('srms_staff_view');
      return saved === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const headerCheckRef = useRef<HTMLInputElement | null>(null);

  const sym = school.currency_symbol || '₹';
  const isAdmin = user.role === 'admin';

  const changeView = (mode: 'grid' | 'table') => {
    setViewMode(mode);
    try {
      localStorage.setItem('srms_staff_view', mode);
    } catch {}
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, status: statusFilter });
      const rows = await api<StaffMember[]>(`/api/staff?${qs}`);
      setStaff(rows);
      setSelectedIds(new Set());
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, notify]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const allVisibleSelected = staff.length > 0 && staff.every((m) => selectedIds.has(m.id));
  const someVisibleSelected = staff.some((m) => selectedIds.has(m.id));
  const selectedMembers = staff.filter((m) => selectedIds.has(m.id));

  useEffect(() => {
    if (headerCheckRef.current) {
      headerCheckRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(staff.map((m) => m.id)));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api(`/api/staff/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        notify('success', `Updated ${form.full_name}`);
      } else {
        await api('/api/staff', { method: 'POST', body: JSON.stringify(form) });
        notify('success', `Added ${form.full_name} to faculty directory`);
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDelete = (m: StaffMember) => {
    setConfirmState({
      title: `Remove ${m.full_name}?`,
      message: `Removes ${m.full_name} (${m.employee_code}) from staff records. Linked timetable slots will show TBA.`,
      confirmLabel: 'Remove Staff',
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api(`/api/staff/${m.id}`, { method: 'DELETE' });
          notify('success', `Removed ${m.full_name}`);
          load();
        } catch (err: any) {
          notify('error', err.message);
        }
      },
    });
  };

  const handleBulkStatus = async (status: 'active' | 'on_leave' | 'inactive') => {
    if (!selectedIds.size) return;
    setBulkBusy(true);
    try {
      const res = await api<{ updated: number }>('/api/staff/bulk-status', {
        method: 'POST',
        body: JSON.stringify({ staffIds: Array.from(selectedIds), status }),
      });
      notify('success', `Updated ${res.updated} staff member${res.updated === 1 ? '' : 's'} to ${STATUS_META[status].label}.`);
      load();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.size) return;
    setBulkBusy(true);
    try {
      const res = await api<{ deleted: number }>('/api/staff/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ staffIds: Array.from(selectedIds) }),
      });
      notify('success', `Removed ${res.deleted} staff member${res.deleted === 1 ? '' : 's'}.`);
      setBulkDeleteOpen(false);
      load();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCSV = (rows: StaffMember[], label: string) => {
    if (!rows.length) {
      notify('error', 'No staff records to export.');
      return;
    }
    const data = rows.map((m) => ({
      EmployeeCode: m.employee_code,
      FullName: m.full_name,
      Designation: m.designation,
      Department: m.department,
      Qualification: m.qualification,
      Subjects: m.subjects_taught,
      ClassTeacherOf: m.class_teacher_of,
      Phone: m.phone,
      Email: m.email,
      JoiningDate: m.joining_date,
      MonthlySalary: isAdmin ? m.monthly_salary : '',
      Status: m.status,
    }));
    exportToCsv(label, data);
    notify('success', `Exported ${rows.length} staff record${rows.length === 1 ? '' : 's'} to CSV.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Teachers & Staff</h1>
          <p className="text-sm text-stone-500">Faculty directory, subject assignments & class-teacher roles</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportCSV(selectedIds.size ? selectedMembers : staff, 'srms-staff.csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-sm font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          {isAdmin && (
            <button
              onClick={() => { setEditing(null); setForm(EMPTY_STAFF); setModalOpen(true); }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold cursor-pointer"
            >
              <UserPlus className="w-4 h-4" /> Add Staff Member
            </button>
          )}
        </div>
      </div>

      {/* Filter & View Toggle Toolbar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teacher, designation or subject..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white text-stone-700"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="on_leave">On Leave</option>
          <option value="inactive">Inactive</option>
        </select>

        <div className="flex items-center gap-3 ml-auto">
          {isAdmin && staff.length > 0 && viewMode === 'grid' && (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600 cursor-pointer select-none px-2.5 py-1.5 rounded-lg hover:bg-stone-50 border border-stone-200">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleAllVisible}
                className="w-4 h-4 rounded accent-[#0f4c5c] cursor-pointer"
              />
              <span>Select all</span>
            </label>
          )}

          <span className="text-xs font-semibold text-stone-500 hidden sm:inline">
            {staff.length} member{staff.length === 1 ? '' : 's'}
          </span>

          <div className="inline-flex items-center p-1 rounded-xl bg-stone-100 border border-stone-200">
            <button
              type="button"
              onClick={() => changeView('grid')}
              title="Card View"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-[#0f4c5c] shadow-sm'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => changeView('table')}
              title="Table View"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-[#0f4c5c] shadow-sm'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {isAdmin && selectedIds.size > 0 && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-[#0f4c5c] text-white text-xs font-bold">
              {selectedIds.size} selected
            </span>
            <span className="text-stone-800 font-medium text-xs sm:text-sm">
              Ready for bulk action
            </span>
            {!allVisibleSelected && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(staff.map((m) => m.id)))}
                className="text-xs font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
              >
                Select all {staff.length} shown
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus('active')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-xs font-semibold text-emerald-700 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Active
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus('on_leave')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-200 bg-white hover:bg-amber-50 text-xs font-semibold text-amber-700 cursor-pointer disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5" /> On Leave
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus('inactive')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer disabled:opacity-50"
            >
              <UserX className="w-3.5 h-3.5" /> Inactive
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleExportCSV(selectedMembers, 'srms-staff-selected.csv')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-600 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setBulkDeleteOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading faculty directory..." />
      ) : staff.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center">
          <p className="text-sm font-semibold text-stone-700">No staff members found</p>
          <p className="text-xs text-stone-500 mt-1">Try adjusting your search or status filter.</p>
        </div>
      ) : viewMode === 'table' ? (
        /* Table View */
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-50/90 border-b border-stone-200 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  {isAdmin && (
                    <th className="py-3 pl-4 pr-1 w-10 text-center">
                      <input
                        ref={headerCheckRef}
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleAllVisible}
                        aria-label="Select all staff"
                        className="w-4 h-4 rounded accent-[#0f4c5c] cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-3">Emp. Code</th>
                  <th className="py-3 px-3">Subjects & Dept</th>
                  <th className="py-3 px-3">Contact</th>
                  <th className="py-3 px-3">Class Teacher</th>
                  {isAdmin && <th className="py-3 px-3 text-right">Salary</th>}
                  <th className="py-3 px-3 text-center">Status</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {staff.map((m) => {
                  const isChecked = selectedIds.has(m.id);
                  const meta = STATUS_META[m.status] || STATUS_META.active;
                  return (
                    <tr
                      key={m.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-teal-50/50 hover:bg-teal-50/80' : 'hover:bg-stone-50/80'
                      }`}
                    >
                      {isAdmin && (
                        <td className="py-3 pl-4 pr-1 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleOne(m.id)}
                            aria-label={`Select ${m.full_name}`}
                            className="w-4 h-4 rounded accent-[#0f4c5c] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-9 h-9 rounded-xl bg-[#0f4c5c] text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(m.full_name)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-stone-900 truncate">{m.full_name}</p>
                            <p className="text-xs text-stone-500 truncate">
                              {m.designation}{m.qualification ? ` • ${m.qualification}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-stone-700">{m.employee_code}</span>
                      </td>
                      <td className="py-3 px-3 max-w-[220px]">
                        <p className="text-xs font-medium text-stone-800 truncate">{m.subjects_taught || 'Administration'}</p>
                        <p className="text-[11px] text-stone-400 truncate">{m.department || 'Academics'}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs text-stone-600">
                        <p>{m.phone || '—'}</p>
                        <p className="text-[11px] text-stone-400 max-w-[180px] truncate">{m.email || '—'}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {m.class_teacher_of ? (
                          <Badge tone="teal">{m.class_teacher_of}</Badge>
                        ) : (
                          <span className="text-xs text-stone-400">—</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-3 whitespace-nowrap text-right text-xs font-semibold text-stone-800">
                          {m.monthly_salary > 0 ? `${formatCurrency(m.monthly_salary, sym)}/mo` : '—'}
                        </td>
                      )}
                      <td className="py-3 px-3 whitespace-nowrap text-center">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => { setEditing(m); setForm(m); setModalOpen(true); }}
                              title="Edit"
                              className="p-1.5 rounded-lg text-stone-500 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(m)}
                              title="Delete"
                              className="p-1.5 rounded-lg text-stone-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Card / Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {staff.map((m) => {
            const isChecked = selectedIds.has(m.id);
            const meta = STATUS_META[m.status] || STATUS_META.active;
            return (
              <div
                key={m.id}
                className={`bg-white rounded-2xl border p-5 transition-all flex flex-col justify-between gap-3 ${
                  isChecked
                    ? 'border-[#0f4c5c] ring-2 ring-[#0f4c5c]/15 bg-teal-50/20 shadow-sm'
                    : 'border-stone-200 hover:shadow-md'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {isAdmin && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleOne(m.id)}
                          aria-label={`Select ${m.full_name}`}
                          className="w-4 h-4 rounded accent-[#0f4c5c] cursor-pointer shrink-0"
                        />
                      )}
                      <div className="w-11 h-11 rounded-xl bg-[#0f4c5c] text-amber-300 font-bold text-sm flex items-center justify-center shrink-0">
                        {getInitials(m.full_name)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-stone-900 truncate">{m.full_name}</h3>
                        <p className="text-xs text-stone-500 truncate">{m.designation}</p>
                      </div>
                    </div>
                    <Badge tone={meta.tone}>{m.employee_code}</Badge>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-stone-600">
                    <p className="flex items-center gap-2"><BookOpen className="w-3.5 h-3.5 text-[#0f4c5c] shrink-0" /> <span className="truncate">{m.subjects_taught || 'Administration'}</span></p>
                    <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" /> {m.phone || '—'}</p>
                    <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-stone-400 shrink-0" /> <span className="truncate">{m.email || '—'}</span></p>
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {m.status !== 'active' && <Badge tone={meta.tone}>{meta.label}</Badge>}
                    {m.class_teacher_of && <Badge tone="teal">Class Teacher {m.class_teacher_of}</Badge>}
                    {isAdmin && m.monthly_salary > 0 && (
                      <Badge tone="amber">{formatCurrency(m.monthly_salary, sym)}/mo</Badge>
                    )}
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1">
                      <button
                        onClick={() => { setEditing(m); setForm(m); setModalOpen(true); }}
                        className="p-1.5 rounded-lg text-stone-500 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(m)}
                        className="p-1.5 rounded-lg text-stone-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit — ${editing.full_name}` : 'Add Staff Member'}>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Full Name *</label>
            <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Designation *</label>
            <input required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Department</label>
            <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Qualification</label>
            <input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} placeholder="M.Sc., B.Ed." className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Class Teacher Of</label>
            <input value={form.class_teacher_of} onChange={(e) => setForm({ ...form, class_teacher_of: e.target.value })} placeholder="e.g. 10-A" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Subjects Taught</label>
            <input value={form.subjects_taught} onChange={(e) => setForm({ ...form, subjects_taught: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Monthly Salary ({sym})</label>
            <input type="number" value={form.monthly_salary} onChange={(e) => setForm({ ...form, monthly_salary: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
              <option value="active">Active</option><option value="on_leave">On Leave</option><option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-stone-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-stone-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white font-semibold cursor-pointer">Save</button>
          </div>
        </form>
      </Modal>

      {/* Bulk Delete Confirmation Modal */}
      <Modal
        open={bulkDeleteOpen}
        onClose={() => !bulkBusy && setBulkDeleteOpen(false)}
        title={`Remove ${selectedIds.size} Selected Staff Member${selectedIds.size === 1 ? '' : 's'}?`}
        subtitle="Selected staff members will be removed from the faculty directory. Linked timetable slots will show TBA."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
            <p>This action cannot be undone. Consider marking staff as <strong>Inactive</strong> or <strong>On Leave</strong> if you want to keep their records.</p>
          </div>

          <div className="max-h-40 overflow-y-auto rounded-xl border border-stone-200 divide-y divide-stone-100">
            {selectedMembers.map((m) => (
              <div key={m.id} className="px-3 py-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-800 truncate">{m.full_name}</span>
                <span className="font-mono text-stone-500 ml-2 shrink-0">{m.employee_code}</span>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setBulkDeleteOpen(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {bulkBusy ? 'Removing...' : `Delete ${selectedIds.size} Member${selectedIds.size === 1 ? '' : 's'}`}
            </button>
          </div>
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

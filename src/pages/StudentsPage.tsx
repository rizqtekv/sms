import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  UserPlus,
  Download,
  Eye,
  Edit3,
  Trash2,
  ArrowUpCircle,
  Printer,
  Phone,
  MapPin,
  Calendar,
  Upload,
  AlertTriangle,
  KeyRound,
  Copy,
  ShieldCheck,
  MessageCircle,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, Student, User } from '../types';
import { classRoman, exportToCsv, formatCurrency, formatDate, getInitials, openWhatsApp } from '../utils';
import { Badge, ConfirmDialog, LoadingState, Modal } from '../components/ui';
import { ImportStudentsModal } from '../components/ImportStudentsModal';

const EMPTY_STUDENT = {
  full_name: '',
  admission_no: '',
  roll_no: '',
  class_num: 1,
  section: 'A',
  stream: 'General',
  gender: 'Male',
  dob: '',
  blood_group: 'O+',
  guardian_name: '',
  guardian_relation: 'Father',
  guardian_phone: '',
  guardian_email: '',
  address: '',
  admission_date: new Date().toISOString().slice(0, 10),
  status: 'active',
  notes: '',
};

export function StudentsPage({
  school,
  user,
  notify,
  onCountChanged,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
  onCountChanged?: () => void;
}) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [search, setSearch] = useState('');
  const [classNum, setClassNum] = useState('all');
  const [section, setSection] = useState('all');
  const [status, setStatus] = useState('active');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<any>(EMPTY_STUDENT);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteFrom, setPromoteFrom] = useState(1);
  const [importOpen, setImportOpen] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const sym = school.currency_symbol || '₹';
  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const sections = (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, classNum, section, status });
      const rows = await api<Student[]>(`/api/students?${qs}`);
      setStudents(rows);
      setSelectedIds(new Set());
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [search, classNum, section, status, notify]);

  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_STUDENT, class_num: classNum !== 'all' ? Number(classNum) : 1, section: section !== 'all' ? section : 'A' });
    setFormOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setForm({ ...s, roll_no: String(s.roll_no) });
    setFormOpen(true);
  };

  const openProfile = async (s: Student) => {
    setProfileOpen(true);
    setProfileLoading(true);
    try {
      const data = await api(`/api/students/${s.id}`);
      setProfile(data);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api(`/api/students/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        notify('success', `Updated record for ${form.full_name}`);
      } else {
        await api('/api/students', { method: 'POST', body: JSON.stringify(form) });
        notify('success', `Admitted ${form.full_name} to Class ${form.class_num}-${form.section}`);
      }
      setFormOpen(false);
      load();
      onCountChanged?.();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDelete = (s: Student) => {
    setConfirmState({
      title: `Delete ${s.full_name}?`,
      message: `Removes ${s.full_name} (${s.admission_no}) and all linked attendance, marks, and fee records.`,
      confirmLabel: 'Delete Student',
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await api(`/api/students/${s.id}`, { method: 'DELETE' });
          notify('success', `Deleted ${s.full_name}`);
          load();
          onCountChanged?.();
        } catch (err: any) {
          notify('error', err.message);
        }
      },
    });
  };

  const handlePromote = async () => {
    try {
      const res = await api<{ promoted: number; graduated: number }>('/api/students/promote', {
        method: 'POST',
        body: JSON.stringify({ fromClass: promoteFrom }),
      });
      notify(
        'success',
        promoteFrom === 12
          ? `Marked ${res.graduated} Class XII students as Alumni.`
          : `Promoted ${res.promoted} students from Class ${promoteFrom} to Class ${promoteFrom + 1}.`
      );
      setPromoteOpen(false);
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const isAdmin = user.role === 'admin';
  const allVisibleSelected = students.length > 0 && students.every((s) => selectedIds.has(s.id));
  const someVisibleSelected = students.some((s) => selectedIds.has(s.id));
  const selectedStudents = students.filter((s) => selectedIds.has(s.id));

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
      setSelectedIds(new Set(students.map((s) => s.id)));
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.size) return;
    setBulkDeleting(true);
    try {
      const res = await api<{ deleted: number }>('/api/students/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ studentIds: Array.from(selectedIds) }),
      });
      notify('success', `Deleted ${res.deleted} student${res.deleted === 1 ? '' : 's'}.`);
      setBulkDeleteOpen(false);
      setSelectedIds(new Set());
      load();
      onCountChanged?.();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `students-${classNum === 'all' ? 'all' : `class-${classNum}`}.csv`,
      students.map((s) => ({
        AdmissionNo: s.admission_no,
        RollNo: s.roll_no,
        Name: s.full_name,
        Class: s.class_num,
        Section: s.section,
        Stream: s.stream,
        Gender: s.gender,
        DOB: s.dob,
        Guardian: s.guardian_name,
        Phone: s.guardian_phone,
        AttendancePct: `${s.attendance_pct ?? 0}%`,
        FeeDue: s.fee_due ?? 0,
        Status: s.status,
      }))
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Students Directory</h1>
          <p className="text-sm text-stone-500">Admissions, records, profiles & promotions across Classes I–XII</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-medium text-stone-700 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          {user.role === 'admin' && (
            <button
              onClick={() => setPromoteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-sm font-semibold text-amber-900 cursor-pointer"
            >
              <ArrowUpCircle className="w-4 h-4" /> Promote Class
            </button>
          )}
          {canEdit && (
            <>
              <button
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-sm font-semibold text-[#0f4c5c] cursor-pointer"
              >
                <Upload className="w-4 h-4" /> Import Excel / Image
              </button>
              <button
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold shadow-sm cursor-pointer"
              >
                <UserPlus className="w-4 h-4" /> New Admission
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, admission no., guardian or phone..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f4c5c]/20 focus:border-[#0f4c5c]"
          />
        </div>
        <select
          value={classNum}
          onChange={(e) => setClassNum(e.target.value)}
          className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
        >
          <option value="all">All Classes (I–XII)</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Class {classRoman(i + 1)} ({i + 1})
            </option>
          ))}
        </select>
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
        >
          <option value="all">All Sections</option>
          {sections.map((s) => (
            <option key={s} value={s}>Section {s}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
        >
          <option value="active">Active</option>
          <option value="alumni">Alumni</option>
          <option value="transferred">Transferred</option>
          <option value="all">All Status</option>
        </select>
        <span className="text-xs font-semibold text-stone-500 ml-auto">{students.length} students</span>
      </div>

      {/* Bulk Action Bar (appears when students are selected) */}
      {isAdmin && selectedIds.size > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-rose-700 text-white text-xs font-bold">
              {selectedIds.size} selected
            </span>
            <span className="text-rose-950 font-medium text-xs sm:text-sm">
              Ready for bulk action
            </span>
            {!allVisibleSelected && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(students.map((s) => s.id)))}
                className="text-xs font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
              >
                Select all {students.length} shown
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        {loading ? (
          <LoadingState label="Loading student records..." />
        ) : students.length === 0 ? (
          <div className="py-16 text-center text-stone-500 text-sm">
            No students match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                <tr>
                  {isAdmin && (
                    <th className="py-3 pl-4 pr-1 text-center w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all students"
                        checked={allVisibleSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someVisibleSelected && !allVisibleSelected;
                        }}
                        onChange={toggleAllVisible}
                        className="w-4 h-4 accent-[#0f4c5c] cursor-pointer rounded"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4 text-left">Student</th>
                  <th className="py-3 px-3 text-left">Adm. No</th>
                  <th className="py-3 px-3 text-left">Class</th>
                  <th className="py-3 px-3 text-left">Guardian</th>
                  <th className="py-3 px-3 text-center">Attendance</th>
                  <th className="py-3 px-3 text-right">Fee Due</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {students.map((s) => {
                  const isChecked = selectedIds.has(s.id);
                  return (
                  <tr key={s.id} className={isChecked ? 'bg-teal-50/50 hover:bg-teal-50/70' : 'hover:bg-stone-50/70'}>
                    {isAdmin && (
                      <td className="py-3 pl-4 pr-1 text-center w-10">
                        <input
                          type="checkbox"
                          aria-label={`Select ${s.full_name}`}
                          checked={isChecked}
                          onChange={() => toggleOne(s.id)}
                          className="w-4 h-4 accent-[#0f4c5c] cursor-pointer rounded"
                        />
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {s.photo_data ? (
                          <img src={s.photo_data} alt={s.full_name} className="w-9 h-9 rounded-full object-cover border border-teal-200 shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-teal-50 border border-teal-200 text-[#0f4c5c] text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(s.full_name)}
                          </div>
                        )}
                        <div>
                          <button
                            onClick={() => openProfile(s)}
                            className="font-semibold text-stone-900 hover:text-[#0f4c5c] hover:underline text-left cursor-pointer"
                          >
                            {s.full_name}
                          </button>
                          <p className="text-[11px] text-stone-500">
                            Roll #{s.roll_no} • {s.gender} {s.class_num >= 11 ? `• ${s.stream}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-stone-600">{s.admission_no}</td>
                    <td className="py-3 px-3 font-semibold text-stone-800">
                      {classRoman(s.class_num)}-{s.section}
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-stone-800">{s.guardian_name}</p>
                      <p className="text-[11px] text-stone-500">{s.guardian_phone || '—'}</p>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <Badge tone={(s.attendance_pct ?? 0) >= 85 ? 'emerald' : (s.attendance_pct ?? 0) >= 70 ? 'amber' : 'rose'}>
                        {s.attendance_pct ?? 0}%
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">
                      {(s.fee_due ?? 0) > 0 ? (
                        <span className="text-rose-700">{formatCurrency(s.fee_due || 0, sym)}</span>
                      ) : (
                        <span className="text-emerald-700 text-xs">Cleared</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <Badge tone={s.status === 'active' ? 'teal' : s.status === 'alumni' ? 'amber' : 'stone'}>
                        {s.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          title="View Profile"
                          onClick={() => openProfile(s)}
                          className="p-1.5 rounded-lg text-stone-500 hover:bg-teal-50 hover:text-[#0f4c5c] cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <button
                            title="Edit Student"
                            onClick={() => openEdit(s)}
                            className="p-1.5 rounded-lg text-stone-500 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {user.role === 'admin' && (
                          <button
                            title="Delete"
                            onClick={() => handleDelete(s)}
                            className="p-1.5 rounded-lg text-stone-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Student Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Student — ${editing.full_name}` : 'New Student Admission'}
        subtitle="Admission number and roll number are auto-assigned if left blank."
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Full Name *</label>
            <input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-stone-300"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Class *</label>
            <select
              value={form.class_num}
              onChange={(e) => setForm({ ...form, class_num: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)} ({i + 1})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Section</label>
            <select
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white"
            >
              {sections.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          {Number(form.class_num) >= 11 && (
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Stream (Class XI–XII)</label>
              <select
                value={form.stream}
                onChange={(e) => setForm({ ...form, stream: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white"
              >
                <option value="Science">Science</option>
                <option value="Commerce">Commerce</option>
                <option value="Arts">Arts / Humanities</option>
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Gender</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Date of Birth</label>
            <input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Blood Group</label>
            <input value={form.blood_group} onChange={(e) => setForm({ ...form, blood_group: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Admission No (Optional)</label>
            <input value={form.admission_no} onChange={(e) => setForm({ ...form, admission_no: e.target.value })} placeholder="Auto-generated" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Roll No (Optional)</label>
            <input type="number" value={form.roll_no} onChange={(e) => setForm({ ...form, roll_no: e.target.value })} placeholder="Auto-assigned" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Guardian Name *</label>
            <input required value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Guardian Phone</label>
            <input value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Admission Date</label>
            <input type="date" value={form.admission_date} onChange={(e) => setForm({ ...form, admission_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
              <option value="active">Active</option>
              <option value="alumni">Alumni</option>
              <option value="transferred">Transferred</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Home Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-stone-200">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white font-semibold cursor-pointer">
              {editing ? 'Save Changes' : 'Admit Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Promote Class Modal */}
      <Modal
        open={promoteOpen}
        onClose={() => setPromoteOpen(false)}
        title="Bulk Class Promotion"
        subtitle="Promote active students to the next class at the end of the academic session."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1.5">Select Class to Promote</label>
            <select
              value={promoteFrom}
              onChange={(e) => setPromoteFrom(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-300 bg-white"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  Class {classRoman(i + 1)} → {i + 1 === 12 ? 'Graduate (Alumni)' : `Class ${classRoman(i + 2)}`}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-stone-500 bg-amber-50 border border-amber-200 rounded-xl p-3">
            Tip: Download a database backup from <strong>School Settings</strong> before running end-of-year promotion.
          </p>
          <div className="flex justify-end gap-2">
            <button onClick={() => setPromoteOpen(false)} className="px-4 py-2 rounded-xl border border-stone-300 cursor-pointer">Cancel</button>
            <button onClick={handlePromote} className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer">
              Confirm Promotion
            </button>
          </div>
        </div>
      </Modal>

      {/* Student Profile Modal */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title={profile?.student?.full_name || 'Student Profile'}
        subtitle={profile?.student ? `Admission No: ${profile.student.admission_no} • Class ${classRoman(profile.student.class_num)}-${profile.student.section}` : ''}
        maxWidth="max-w-3xl"
      >
        {profileLoading || !profile ? (
          <LoadingState label="Loading profile..." />
        ) : (
          <div className="space-y-5 text-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#faf9f6] border border-stone-200">
              <div className="flex items-center gap-4">
                <div className="relative group shrink-0">
                  {profile.student.photo_data ? (
                    <img src={profile.student.photo_data} alt={profile.student.full_name} className="w-14 h-14 rounded-2xl object-cover border-2 border-[#0f4c5c]/25" />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-[#0f4c5c] text-amber-300 flex items-center justify-center text-xl font-bold">
                      {getInitials(profile.student.full_name)}
                    </div>
                  )}
                  {canEdit && (
                    <label
                      title="Upload student photo"
                      className="absolute inset-0 rounded-2xl bg-black/50 text-white text-[9px] font-bold flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                    >
                      Photo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (f.size > 800_000) {
                            notify('error', 'Choose a photo under 800 KB.');
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = async () => {
                            const dataUrl = String(reader.result);
                            await api(`/api/students/${profile.student.id}/photo`, {
                              method: 'POST',
                              body: JSON.stringify({ photo_data: dataUrl }),
                            });
                            setProfile((prev: any) =>
                              prev ? { ...prev, student: { ...prev.student, photo_data: dataUrl } } : prev
                            );
                            notify('success', 'Student photo updated');
                            load();
                          };
                          reader.readAsDataURL(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                <div>
                  <h4 className="text-lg font-bold text-stone-900">{profile.student.full_name}</h4>
                  <p className="text-xs text-stone-600">
                    Class {classRoman(profile.student.class_num)}-{profile.student.section} • Roll #{profile.student.roll_no} • {profile.student.stream}
                  </p>
                  <p className="text-xs text-stone-500 mt-1 flex flex-wrap gap-3">
                    <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" /> {profile.student.guardian_phone || '—'}</span>
                    <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> DOB: {formatDate(profile.student.dob)}</span>
                    <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {profile.student.address || '—'}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold hover:bg-stone-50 cursor-pointer shrink-0"
              >
                <Printer className="w-3.5 h-3.5" /> Print Summary
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-stone-200 bg-white">
                <p className="text-xs text-stone-500">Attendance</p>
                <p className="text-xl font-bold text-emerald-700 mt-0.5">{profile.attendance.percentage}%</p>
                <p className="text-[11px] text-stone-400">{profile.attendance.present}/{profile.attendance.total_days} days present</p>
              </div>
              <div className="p-3.5 rounded-xl border border-stone-200 bg-white">
                <p className="text-xs text-stone-500">Fees Paid</p>
                <p className="text-xl font-bold text-[#0f4c5c] mt-0.5">{formatCurrency(profile.fees.paid, sym)}</p>
                <p className="text-[11px] text-stone-400">of {formatCurrency(profile.fees.billed, sym)} billed</p>
              </div>
              <div className="p-3.5 rounded-xl border border-stone-200 bg-white">
                <p className="text-xs text-stone-500">Balance Due</p>
                <p className={`text-xl font-bold mt-0.5 ${profile.fees.due > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {formatCurrency(profile.fees.due, sym)}
                </p>
                <p className="text-[11px] text-stone-400">{profile.fees.payments.length} receipts</p>
              </div>
            </div>

            <div>
              <h5 className="font-bold text-stone-800 mb-2">Examination Performance</h5>
              {profile.examResults.length === 0 ? (
                <p className="text-xs text-stone-400">No marks entered yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {profile.examResults.map((er: any) => (
                    <div key={er.exam_id} className="p-3 rounded-xl border border-stone-200 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-stone-900">{er.exam_name}</p>
                        <p className="text-xs text-stone-500">{er.obtained} / {er.max_total} ({er.subjects_count} subjects)</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-[#0f4c5c]">{er.percentage}%</p>
                        <Badge tone={er.percentage >= 70 ? 'emerald' : er.percentage >= 45 ? 'amber' : 'rose'}>Grade {er.grade}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border-t border-stone-200 pt-4">
              <div><span className="text-stone-400 block">Guardian</span><strong>{profile.student.guardian_name}</strong> ({profile.student.guardian_relation})</div>
              <div><span className="text-stone-400 block">Blood Group</span><strong>{profile.student.blood_group || '—'}</strong></div>
              <div><span className="text-stone-400 block">Admission Date</span><strong>{formatDate(profile.student.admission_date)}</strong></div>
            </div>

            {/* Student Portal Account Management */}
            {isAdmin && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h5 className="font-bold text-stone-900 text-sm flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-[#0f4c5c]" /> Student Portal Login Account
                    </h5>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      URL: <span className="font-mono">/student/login</span> • Username: <strong className="font-mono">{profile.student.admission_no}</strong>
                      {profile.student.last_login_at && ` • Last login: ${formatDate(profile.student.last_login_at)}`}
                    </p>
                  </div>
                  <Badge tone={profile.student.login_enabled !== 0 ? 'emerald' : 'rose'}>
                    {profile.student.login_enabled !== 0 ? 'Login Enabled' : 'Disabled'}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api<{ password: string }>(`/api/students/${profile.student.id}/reset-password`, {
                        method: 'POST',
                        body: JSON.stringify({ password: 'student123' }),
                      });
                      notify('success', `Password reset to "${res.password}" for ${profile.student.admission_no}`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f4c5c] text-white text-xs font-semibold hover:bg-[#0c3f4d] cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Reset Password (student123)
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api<{ login_enabled: number }>(`/api/students/${profile.student.id}/toggle-login`, {
                        method: 'POST',
                      });
                      setProfile((prev: any) =>
                        prev ? { ...prev, student: { ...prev.student, login_enabled: res.login_enabled } } : prev
                      );
                      notify('success', res.login_enabled ? 'Student portal enabled' : 'Student portal disabled');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold hover:bg-stone-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0f4c5c]" />
                    {profile.student.login_enabled !== 0 ? 'Disable Login' : 'Enable Login'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `${school.school_name} Student Portal\nLink: ${window.location.origin}/student/login\nAdmission No: ${profile.student.admission_no}\nDefault Password: student123`;
                      navigator.clipboard?.writeText(msg);
                      notify('success', 'Copied student login details to clipboard!');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-300 bg-white text-xs font-semibold text-[#0f4c5c] hover:bg-teal-50 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Login Info
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `*${school.school_name} — Student Portal*\nHello ${profile.student.full_name}!\n\nLogin Link: ${window.location.origin}/student/login\nAdmission No: *${profile.student.admission_no}*\nDefault Password: *student123*\n\n(Please change your password after signing in.)`;
                      openWhatsApp(profile.student.guardian_phone, msg);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Share on WhatsApp
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
      <ImportStudentsModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        school={school}
        notify={notify}
        onImported={() => {
          load();
          onCountChanged?.();
        }}
      />

      {/* Bulk Delete Confirmation Modal */}
      <Modal
        open={bulkDeleteOpen}
        onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
        title={`Delete ${selectedIds.size} Selected Student${selectedIds.size === 1 ? '' : 's'}?`}
        subtitle="This action permanently removes the selected students and all linked attendance, marks, and fee records."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
            <div>
              <p className="font-bold">Cannot be undone</p>
              <p className="mt-0.5">Consider downloading a database backup from <strong>School Settings</strong> before bulk deleting.</p>
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-[#faf9f6] p-3 max-h-40 overflow-y-auto">
            <ul className="space-y-1 text-xs text-stone-700">
              {selectedStudents.slice(0, 8).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{s.full_name}</span>
                  <span className="text-stone-400 font-mono shrink-0">{classRoman(s.class_num)}-{s.section} • {s.admission_no}</span>
                </li>
              ))}
              {selectedStudents.length > 8 && (
                <li className="text-stone-500 italic pt-1">
                  …and {selectedStudents.length - 8} more student{selectedStudents.length - 8 === 1 ? '' : 's'}
                </li>
              )}
            </ul>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={() => setBulkDeleteOpen(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {bulkDeleting ? 'Deleting...' : `Delete ${selectedIds.size} Student${selectedIds.size === 1 ? '' : 's'}`}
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

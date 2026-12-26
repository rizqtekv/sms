import React, { useEffect, useState, useCallback } from 'react';
import { Search, UserPlus, Phone, Mail, Edit3, Trash2, BookOpen } from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, StaffMember, User } from '../types';
import { formatCurrency, getInitials } from '../utils';
import { Badge, LoadingState, Modal } from '../components/ui';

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
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState<any>(EMPTY_STAFF);
  const sym = school.currency_symbol || '₹';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search });
      setStaff(await api<StaffMember[]>(`/api/staff?${qs}`));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [search, notify]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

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

  const handleDelete = async (m: StaffMember) => {
    if (!window.confirm(`Remove ${m.full_name} from staff records?`)) return;
    try {
      await api(`/api/staff/${m.id}`, { method: 'DELETE' });
      notify('success', `Removed ${m.full_name}`);
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Teachers & Staff</h1>
          <p className="text-sm text-stone-500">Faculty directory, subject assignments & class-teacher roles</p>
        </div>
        {user.role === 'admin' && (
          <button
            onClick={() => { setEditing(null); setForm(EMPTY_STAFF); setModalOpen(true); }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-sm font-semibold cursor-pointer"
          >
            <UserPlus className="w-4 h-4" /> Add Staff Member
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teacher, designation or subject..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm"
          />
        </div>
        <span className="text-xs font-semibold text-stone-500 ml-auto">{staff.length} members</span>
      </div>

      {loading ? (
        <LoadingState label="Loading faculty directory..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {staff.map((m) => (
            <div key={m.id} className="bg-white rounded-2xl border border-stone-200 p-5 hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#0f4c5c] text-amber-300 font-bold text-sm flex items-center justify-center shrink-0">
                      {getInitials(m.full_name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-stone-900 truncate">{m.full_name}</h3>
                      <p className="text-xs text-stone-500 truncate">{m.designation}</p>
                    </div>
                  </div>
                  <Badge tone={m.status === 'active' ? 'emerald' : 'amber'}>{m.employee_code}</Badge>
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-stone-600">
                  <p className="flex items-center gap-2"><BookOpen className="w-3.5 h-3.5 text-[#0f4c5c] shrink-0" /> <span className="truncate">{m.subjects_taught || 'Administration'}</span></p>
                  <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" /> {m.phone || '—'}</p>
                  <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-stone-400 shrink-0" /> <span className="truncate">{m.email || '—'}</span></p>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {m.class_teacher_of && <Badge tone="teal">Class Teacher {m.class_teacher_of}</Badge>}
                  {user.role === 'admin' && m.monthly_salary > 0 && (
                    <Badge tone="amber">{formatCurrency(m.monthly_salary, sym)}/mo</Badge>
                  )}
                </div>
                {user.role === 'admin' && (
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
          ))}
        </div>
      )}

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
    </div>
  );
}

import React, { useEffect, useState, useCallback } from 'react';
import {
  Megaphone,
  BookOpen,
  Plus,
  Trash2,
  Pin,
  Calendar,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, User } from '../types';
import { classRoman, formatDate } from '../utils';
import { Badge, LoadingState, Modal } from '../components/ui';

export function NoticesPage({
  school,
  user,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    kind: 'notice' as 'notice' | 'homework',
    title: '',
    body: '',
    subject_name: '',
    target_class: 0,
    target_section: 'all',
    due_date: '',
    pinned: false,
  });

  const canPost = user.role === 'admin' || user.role === 'teacher';
  const sections = (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await api(`/api/notices?kind=${filterKind}`));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [filterKind, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/notices', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      notify(
        'success',
        `${form.kind === 'homework' ? 'Homework' : 'Notice'} posted — students notified live!`
      );
      setModalOpen(false);
      setForm({ kind: 'notice', title: '', body: '', subject_name: '', target_class: 0, target_section: 'all', due_date: '', pinned: false });
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api(`/api/notices/${id}`, { method: 'DELETE' });
      notify('success', 'Removed item');
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Notices & Daily Homework</h1>
          <p className="text-sm text-stone-500">
            Post school circulars or class homework — pushed live to students’ Notification Bells.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-stone-200/70 p-1">
            {[
              ['all', 'All'],
              ['notice', 'Notices'],
              ['homework', 'Homework'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                onClick={() => setFilterKind(val)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  filterKind === val ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          {canPost && (
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" /> Post Notice / Homework
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading notices..." />
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center text-sm text-stone-500">
          No notices or homework posted yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((n) => (
            <div
              key={n.id}
              className={`bg-white rounded-2xl border p-5 space-y-3 ${
                n.pinned ? 'border-amber-300 ring-1 ring-amber-200/60' : 'border-stone-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={n.kind === 'homework' ? 'teal' : 'amber'}>
                    {n.kind === 'homework' ? (
                      <span className="inline-flex items-center gap-1"><BookOpen className="w-3 h-3" /> Homework</span>
                    ) : (
                      <span className="inline-flex items-center gap-1"><Megaphone className="w-3 h-3" /> Notice</span>
                    )}
                  </Badge>
                  <Badge tone="stone">
                    {n.target_class === 0 ? 'All School' : `Class ${classRoman(n.target_class)}${n.target_section === 'all' ? '' : `-${n.target_section}`}`}
                  </Badge>
                  {n.pinned === 1 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      <Pin className="w-2.5 h-2.5" /> Pinned
                    </span>
                  )}
                </div>
                {canPost && (
                  <button
                    onClick={() => handleDelete(n.id)}
                    className="p-1.5 rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div>
                <h3 className="font-bold text-stone-900 font-display text-base">{n.title}</h3>
                {n.subject_name && <p className="text-xs font-semibold text-[#0f4c5c] mt-0.5">{n.subject_name}</p>}
                <p className="text-sm text-stone-600 mt-1.5 whitespace-pre-line leading-relaxed">{n.body}</p>
              </div>

              <div className="pt-2.5 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
                <span>Posted by <strong className="text-stone-600">{n.posted_by}</strong> • {formatDate(n.created_at)}</span>
                {n.due_date && (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                    <Calendar className="w-3 h-3" /> Due: {formatDate(n.due_date)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Post Notice or Homework" maxWidth="max-w-lg">
        <form onSubmit={handleSave} className="space-y-3.5 text-sm">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 border border-stone-200">
            <button
              type="button"
              onClick={() => setForm({ ...form, kind: 'notice' })}
              className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${form.kind === 'notice' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'}`}
            >
              School Notice
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, kind: 'homework' })}
              className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${form.kind === 'homework' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'}`}
            >
              Daily Homework
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={form.kind === 'homework' ? 'e.g. Chapter 3 Exercise 3.2' : 'e.g. Winter Vacation Notice'} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Target Class</label>
              <select value={form.target_class} onChange={(e) => setForm({ ...form, target_class: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option value={0}>All Classes (Entire School)</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)} ({i + 1})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Section</label>
              <select value={form.target_section} onChange={(e) => setForm({ ...form, target_section: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option value="all">All Sections</option>
                {sections.map((s) => <option key={s} value={s}>Section {s}</option>)}
              </select>
            </div>
          </div>

          {form.kind === 'homework' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Subject</label>
                <input value={form.subject_name} onChange={(e) => setForm({ ...form, subject_name: e.target.value })} placeholder="e.g. Mathematics" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Due Date</label>
                <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Message / Instructions *</label>
            <textarea required rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>

          <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} className="accent-amber-600" />
            Pin to top of notice board
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">Publish & Notify Live</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

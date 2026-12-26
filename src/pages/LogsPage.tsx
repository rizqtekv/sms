import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search,
  CheckCheck,
  Download,
  Trash2,
  Radio,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api';
import { User } from '../types';
import { exportToCsv } from '../utils';
import { Badge, ConfirmDialog, LoadingState } from '../components/ui';

export function LogsPage({
  user,
  notify,
  onUnreadChange,
}: {
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
  onUnreadChange?: (count: number) => void;
}) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [search, setSearch] = useState('');
  const [live, setLive] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ category, severity, search, limit: '250' });
      const res = await api<{ logs: any[]; unreadCount: number }>(`/api/logs?${qs}`);
      setLogs(res.logs);
      onUnreadChange?.(res.unreadCount);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [category, severity, search, notify, onUnreadChange]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  // Live SSE feed for new log entries
  useEffect(() => {
    const es = new EventSource('/api/notifications/stream', { withCredentials: true });
    esRef.current = es;
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);
    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === 'notification' && data.item) {
          onUnreadChange?.(data.unreadCount);
          const item = data.item;
          if (
            (category === 'all' || item.category === category) &&
            (severity === 'all' || item.severity === severity) &&
            (!search.trim() || `${item.title} ${item.message} ${item.actor}`.toLowerCase().includes(search.toLowerCase()))
          ) {
            setLogs((prev) => [item, ...prev].slice(0, 250));
          }
        }
      } catch {}
    };
    return () => {
      es.close();
      setLive(false);
    };
  }, [category, severity, search, onUnreadChange]);

  const markAllRead = async () => {
    await api('/api/logs/read-all', { method: 'POST' });
    setLogs((prev) => prev.map((l) => ({ ...l, is_read: 1 })));
    onUnreadChange?.(0);
    notify('success', 'All notifications marked as read');
  };

  const clearLogs = () => {
    setConfirmState({
      title: 'Clear All Activity Logs?',
      message: 'This permanently deletes all recorded event and audit log history.',
      confirmLabel: 'Clear Logs',
      onConfirm: async () => {
        setConfirmState(null);
        await api('/api/logs/clear', { method: 'DELETE' });
        notify('success', 'Activity logs cleared');
        load();
      },
    });
  };

  const exportLogs = () => {
    exportToCsv(
      'srms-activity-logs.csv',
      logs.map((l) => ({
        Time: l.created_at,
        Category: l.category,
        Severity: l.severity,
        Title: l.title,
        Message: l.message,
        Actor: l.actor,
      }))
    );
  };

  const iconFor = (sev: string) => {
    if (sev === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-600" />;
    if (sev === 'danger') return <ShieldAlert className="w-4 h-4 text-rose-600" />;
    if (sev === 'success') return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    return <Info className="w-4 h-4 text-[#0f4c5c]" />;
  };

  const toneForCat = (cat: string) => {
    if (cat === 'test') return 'emerald';
    if (cat === 'fee') return 'amber';
    if (cat === 'student') return 'teal';
    if (cat === 'attendance') return 'sky';
    return 'stone';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-stone-900 font-display">Activity & Audit Logs</h1>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                live ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-stone-100 text-stone-500 border-stone-200'
              }`}
            >
              <Radio className={`w-3 h-3 ${live ? 'animate-pulse' : ''}`} />
              {live ? 'LIVE' : 'Offline'}
            </span>
          </div>
          <p className="text-sm text-stone-500">
            Real-time stream of test attempts, tab alerts, student admissions, fee collections & attendance updates.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-emerald-700" /> Mark All Read
          </button>
          <button
            onClick={exportLogs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          {user.role === 'admin' && (
            <button
              onClick={clearLogs}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> Clear
            </button>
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
            placeholder="Search event, student name, fee receipt..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
          <option value="all">All Categories</option>
          <option value="test">Online Tests</option>
          <option value="student">Students</option>
          <option value="fee">Fees & Receipts</option>
          <option value="attendance">Attendance</option>
          <option value="system">System</option>
        </select>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
          <option value="all">All Severities</option>
          <option value="success">Success</option>
          <option value="info">Info</option>
          <option value="warning">Warning / Alerts</option>
          <option value="danger">Critical</option>
        </select>
        <span className="text-xs font-semibold text-stone-500 ml-auto">{logs.length} events</span>
      </div>

      {/* Stream Table */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        {loading ? (
          <LoadingState label="Loading activity logs..." />
        ) : logs.length === 0 ? (
          <div className="py-16 text-center text-sm text-stone-500">No activity logs match your filter.</div>
        ) : (
          <div className="divide-y divide-stone-100">
            {logs.map((l) => (
              <div
                key={l.id}
                className={`px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-stone-50/80 transition ${
                  l.is_read === 0 ? 'bg-teal-50/40' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 shrink-0">{iconFor(l.severity)}</div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-stone-900 text-sm">{l.title}</p>
                      <Badge tone={toneForCat(l.category) as any}>{l.category}</Badge>
                      {l.is_read === 0 && (
                        <span className="w-2 h-2 rounded-full bg-[#0f4c5c]" title="Unread" />
                      )}
                    </div>
                    {l.message && <p className="text-xs text-stone-500 mt-0.5">{l.message}</p>}
                    <p className="text-[11px] text-stone-400 mt-1">Actor: <strong className="text-stone-600">{l.actor}</strong></p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-stone-400 shrink-0 text-right">
                  {new Date((l.created_at || '').replace(' ', 'T') + 'Z').toLocaleString('en-IN', {
                    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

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

import React, { useEffect, useState } from 'react';
import {
  Users,
  GraduationCap,
  CalendarCheck,
  Wallet,
  ArrowUpRight,
  Award,
  Heart,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { api } from '../api';
import { PageId, SchoolSettings } from '../types';
import { formatCurrency, formatDate } from '../utils';
import { Badge, LoadingState, StatCard } from '../components/ui';
import { useTheme } from '../theme';

export function DashboardPage({
  school,
  onNavigate,
}: {
  school: SchoolSettings;
  onNavigate: (page: PageId) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { isDark } = useTheme();
  const sym = school.currency_symbol || '₹';

  const gridColor = isDark ? '#24353e' : '#e7e5e4';
  const tickColor = isDark ? '#9fb4bd' : '#57534e';
  const barColor = isDark ? '#2dd4bf' : '#0f4c5c';
  const areaColor = isDark ? '#34d399' : '#15803d';
  const tooltipStyle = {
    borderRadius: 12,
    borderColor: isDark ? '#314650' : '#e7e5e4',
    backgroundColor: isDark ? '#121c21' : '#ffffff',
    color: isDark ? '#edf3f5' : '#1c1917',
    fontSize: 12,
  };

  useEffect(() => {
    api('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <LoadingState label="Preparing school overview..." />;

  const { kpis, tiers, enrollmentByClass, attendanceTrend, feeCollectionTrend, recentPayments, exams } = data;

  return (
    <div className="space-y-6">
      {/* Welcome & Dedication banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0d3b47] via-[#0f4c5c] to-[#1a6570] text-white p-6 shadow-sm">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              Academic Session {school.academic_year} • Classes I to XII
            </p>
            <h1 className="font-serif-doc text-2xl sm:text-3xl font-bold mt-1">
              {school.school_name}
            </h1>
            {school.dedication_note && (
              <p className="mt-2 text-sm text-teal-100/90 flex items-center gap-2 max-w-2xl">
                <Heart className="w-4 h-4 text-amber-300 shrink-0 fill-amber-300/30" />
                <span className="italic">{school.dedication_note}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate('attendance')}
              className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-sm font-semibold transition cursor-pointer"
            >
              Mark Attendance
            </button>
            <button
              onClick={() => onNavigate('exams')}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-sm font-bold transition cursor-pointer"
            >
              Report Cards
            </button>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active Students"
          value={kpis.totalStudents}
          sub={`${kpis.maleCount} Boys • ${kpis.femaleCount} Girls`}
          icon={Users}
          accent="teal"
        />
        <StatCard
          label="Attendance Rate"
          value={`${kpis.attendanceRate}%`}
          sub={`${kpis.presentCount} present, ${kpis.absentCount} absent (${formatDate(kpis.latestAttDate)})`}
          icon={CalendarCheck}
          accent="emerald"
        />
        <StatCard
          label="Fees Collected"
          value={formatCurrency(kpis.totalCollected, sym)}
          sub={`${kpis.collectionRate}% of ${formatCurrency(kpis.totalBilled, sym)} • Pending ${formatCurrency(kpis.totalPending, sym)}`}
          icon={Wallet}
          accent="amber"
        />
        <StatCard
          label="Teachers & Staff"
          value={kpis.totalStaff}
          sub="Covering Primary to Senior Secondary"
          icon={GraduationCap}
          accent="teal"
        />
      </div>

      {/* Wing summary pills */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Primary (I–V)', count: tiers.primary, note: 'Foundation Wing' },
          { label: 'Middle (VI–VIII)', count: tiers.middle, note: 'Preparatory Wing' },
          { label: 'Secondary (IX–X)', count: tiers.secondary, note: 'Board Track' },
          { label: 'Senior Sec. (XI–XII)', count: tiers.senior, note: 'Sci / Com / Arts' },
        ].map((w) => (
          <div key={w.label} className="bg-white rounded-xl border border-stone-200 px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-stone-700">{w.label}</p>
              <p className="text-[11px] text-stone-400">{w.note}</p>
            </div>
            <span className="text-xl font-bold font-display text-[#0f4c5c]">{w.count}</span>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-stone-900 font-display">Enrollment by Class (I–XII)</h3>
              <p className="text-xs text-stone-500">Active students distributed across all 12 classes</p>
            </div>
            <button onClick={() => onNavigate('students')} className="text-xs font-semibold text-[#0f4c5c] hover:underline flex items-center gap-0.5 cursor-pointer">
              View directory <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={enrollmentByClass}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: isDark ? 'rgba(45,212,191,0.08)' : 'rgba(15,76,92,0.06)' }}
                  formatter={(v: any) => [`${v} students`, 'Enrolled']}
                />
                <Bar dataKey="count" fill={barColor} radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/80 p-5">
          <div className="mb-4">
            <h3 className="font-bold text-stone-900 font-display">Attendance Trend</h3>
            <p className="text-xs text-stone-500">Last 7 recorded school days (%)</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={attendanceTrend}>
                <defs>
                  <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={areaColor} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={areaColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: any) => [`${v}%`, 'Present']}
                />
                <Area type="monotone" dataKey="rate" stroke={areaColor} strokeWidth={2.5} fill="url(#attGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Fee trend + Recent payments + Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-stone-900 font-display">Recent Fee Receipts</h3>
              <p className="text-xs text-stone-500">Latest payments collected by the office</p>
            </div>
            <button onClick={() => onNavigate('fees')} className="text-xs font-semibold text-[#0f4c5c] hover:underline flex items-center gap-0.5 cursor-pointer">
              Open fee register <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                  <th className="py-2.5 pr-3">Receipt</th>
                  <th className="py-2.5 pr-3">Student</th>
                  <th className="py-2.5 pr-3">Class</th>
                  <th className="py-2.5 pr-3">Mode</th>
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {recentPayments.map((p: any) => (
                  <tr key={p.id} className="hover:bg-stone-50/70">
                    <td className="py-2.5 pr-3 font-mono text-xs text-stone-600">{p.receipt_no}</td>
                    <td className="py-2.5 pr-3 font-medium text-stone-900">{p.student_name}</td>
                    <td className="py-2.5 pr-3 text-stone-600">{p.class_num}-{p.section}</td>
                    <td className="py-2.5 pr-3"><Badge tone="stone">{p.payment_mode}</Badge></td>
                    <td className="py-2.5 pr-3 text-stone-500 text-xs">{formatDate(p.payment_date)}</td>
                    <td className="py-2.5 text-right font-semibold text-emerald-700">
                      {formatCurrency(p.amount_paid, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-stone-200/80 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-stone-900 font-display">Examinations</h3>
              <Award className="w-4 h-4 text-amber-600" />
            </div>
            <div className="space-y-2.5">
              {exams.map((ex: any) => (
                <div key={ex.id} className="p-3 rounded-xl bg-[#faf9f6] border border-stone-200/70 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-900 truncate">{ex.name}</p>
                    <p className="text-[11px] text-stone-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> {formatDate(ex.start_date)}
                    </p>
                  </div>
                  <Badge tone={ex.status === 'published' ? 'emerald' : ex.status === 'ongoing' ? 'amber' : 'sky'}>
                    {ex.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200/80 p-5">
            <h3 className="font-bold text-stone-900 font-display text-sm mb-2">Monthly Collections</h3>
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={feeCollectionTrend.slice(-6)}>
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    cursor={{ fill: isDark ? 'rgba(251,191,36,0.10)' : 'rgba(217,119,6,0.08)' }}
                    formatter={(v: any) => [formatCurrency(v, sym), 'Collected']}
                  />
                  <Bar dataKey="collected" fill={isDark ? '#f59e0b' : '#d97706'} radius={[5, 5, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

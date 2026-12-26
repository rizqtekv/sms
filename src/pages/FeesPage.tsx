import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  IndianRupee,
  Printer,
  Download,
  Receipt,
  PlusCircle,
  Wallet,
  Layers,
  GraduationCap,
  BookOpenCheck,
  MessageCircle,
  Percent,
  Trash2,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, User } from '../types';
import { amountToWords, classRoman, exportToCsv, formatCurrency, formatDate, openWhatsApp } from '../utils';
import { Badge, LoadingState, Modal } from '../components/ui';

export function FeesPage({
  school,
  user,
  notify,
}: {
  school: SchoolSettings;
  user: User;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [tab, setTab] = useState<'ledger' | 'receipts' | 'cashbook' | 'structure'>('ledger');
  const [classNum, setClassNum] = useState('all');
  const [search, setSearch] = useState('');
  const [dueOnly, setDueOnly] = useState(false);

  const [ledger, setLedger] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [structures, setStructures] = useState<any[]>([]);
  const [cashbook, setCashbook] = useState<any>(null);
  const [cbMonth, setCbMonth] = useState('');
  const [cbType, setCbType] = useState<'all' | 'income' | 'expense'>('all');
  const [loading, setLoading] = useState(true);
  const [editFeeHead, setEditFeeHead] = useState<{ class_group: string; fee_head: string; amount: string; frequency: string; tier: string } | null>(null);

  // Payment modal
  const [payModal, setPayModal] = useState(false);
  const [payTarget, setPayTarget] = useState<any>(null);
  const [payForm, setPayForm] = useState({
    amount_paid: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'Cash',
    reference_no: '',
    notes: '',
  });

  // Concession / Fine modal
  const [adjModal, setAdjModal] = useState(false);
  const [adjTarget, setAdjTarget] = useState<any>(null);
  const [adjForm, setAdjForm] = useState({
    adj_type: 'discount' as 'discount' | 'fine',
    label: 'Scholarship / Concession',
    amount: '',
    adj_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  // Cashbook add entry modal
  const [cbModal, setCbModal] = useState(false);
  const [cbForm, setCbForm] = useState({
    entry_type: 'expense' as 'income' | 'expense',
    category: 'Utilities',
    title: '',
    amount: '',
    entry_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'Cash',
    notes: '',
  });

  // Printable Receipt modal
  const [receipt, setReceipt] = useState<any>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  // Bulk invoice modal
  const [invModal, setInvModal] = useState(false);
  const [invForm, setInvForm] = useState({ fee_head: 'Tuition Fee', period_label: 'Q4 (Jan–Mar 2027)', due_date: '2027-01-20', classNum: 'all' });

  const sym = school.currency_symbol || '₹';
  const canCollect = user.role === 'admin' || user.role === 'accountant';
  const logo = school.school_logo_data;

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ classNum, search, dueOnly: String(dueOnly) });
      setLedger(await api(`/api/fees/ledger?${qs}`));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [classNum, search, dueOnly, notify]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      setPayments(await api('/api/fees/payments?limit=80'));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadStructures = useCallback(async () => {
    setLoading(true);
    try {
      setStructures(await api('/api/fees/structures'));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadCashbook = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ month: cbMonth, entryType: cbType });
      setCashbook(await api(`/api/cashbook?${qs}`));
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [cbMonth, cbType, notify]);

  useEffect(() => {
    if (tab === 'ledger') {
      const t = setTimeout(loadLedger, 150);
      return () => clearTimeout(t);
    }
    if (tab === 'receipts') loadPayments();
    if (tab === 'structure') loadStructures();
    if (tab === 'cashbook') loadCashbook();
  }, [tab, loadLedger, loadPayments, loadStructures, loadCashbook]);

  const openPay = (row: any) => {
    setPayTarget(row);
    setPayForm({
      amount_paid: String(row.balance > 0 ? row.balance : ''),
      payment_date: new Date().toISOString().slice(0, 10),
      payment_mode: 'UPI',
      reference_no: '',
      notes: '',
    });
    setPayModal(true);
  };

  const openAdj = (row: any) => {
    setAdjTarget(row);
    setAdjForm({
      adj_type: 'discount',
      label: 'Scholarship / Concession',
      amount: '',
      adj_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setAdjModal(true);
  };

  const viewReceipt = async (paymentId: number) => {
    try {
      const data = await api(`/api/fees/receipts/${paymentId}`);
      setReceipt(data);
      setReceiptOpen(true);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api('/api/fees/payments', {
        method: 'POST',
        body: JSON.stringify({
          student_id: payTarget.id,
          amount_paid: Number(payForm.amount_paid),
          payment_date: payForm.payment_date,
          payment_mode: payForm.payment_mode,
          reference_no: payForm.reference_no,
          notes: payForm.notes,
        }),
      });
      notify('success', `Payment recorded — Receipt ${created.receipt_no}`);
      setPayModal(false);
      loadLedger();
      viewReceipt(created.id);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/fees/adjustments', {
        method: 'POST',
        body: JSON.stringify({
          student_id: adjTarget.id,
          ...adjForm,
          amount: Number(adjForm.amount),
        }),
      });
      notify('success', `${adjForm.adj_type === 'discount' ? 'Discount' : 'Fine'} applied to ${adjTarget.full_name}`);
      setAdjModal(false);
      loadLedger();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const submitCashbook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/cashbook', {
        method: 'POST',
        body: JSON.stringify({ ...cbForm, amount: Number(cbForm.amount) }),
      });
      notify('success', `Cashbook ${cbForm.entry_type} saved`);
      setCbModal(false);
      setCbForm({ entry_type: 'expense', category: 'Utilities', title: '', amount: '', entry_date: new Date().toISOString().slice(0, 10), payment_mode: 'Cash', notes: '' });
      loadCashbook();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const generateInvoices = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api<{ created: number }>('/api/fees/generate-invoices', {
        method: 'POST',
        body: JSON.stringify(invForm),
      });
      notify('success', `Generated ${res.created} fee invoices for ${invForm.period_label}`);
      setInvModal(false);
      loadLedger();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const totals = ledger.reduce(
    (a, r) => ({
      billed: a.billed + (r.net_billed ?? r.total_billed),
      paid: a.paid + r.total_paid,
      due: a.due + r.balance,
    }),
    { billed: 0, paid: 0, due: 0 }
  );

  const exportDues = () => {
    exportToCsv(
      `fee-ledger-${classNum === 'all' ? 'all' : `class-${classNum}`}.csv`,
      ledger.map((r) => ({
        AdmissionNo: r.admission_no,
        Student: r.full_name,
        Class: `${r.class_num}-${r.section}`,
        Guardian: r.guardian_name,
        Phone: r.guardian_phone,
        Billed: r.total_billed,
        Discounts: r.total_discounts || 0,
        Fines: r.total_fines || 0,
        Paid: r.total_paid,
        BalanceDue: r.balance,
        Status: r.status,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Fees, Cashbook & Receipts</h1>
          <p className="text-sm text-stone-500">Collect fees, manage concessions/fines, track school cashbook & send WhatsApp reminders</p>
        </div>
        <div className="inline-flex rounded-xl bg-stone-200/70 p-1 flex-wrap">
          {[
            ['ledger', 'Ledger', Wallet],
            ['receipts', 'Receipts', Receipt],
            ...(canCollect ? [['cashbook', 'Cashbook', BookOpenCheck]] : []),
            ['structure', 'Structure', Layers],
          ].map(([id, label, Icon]: any) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                tab === id ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* LEDGER TAB */}
      {tab === 'ledger' && (
        <div className="space-y-4 no-print">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-stone-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Net Billed (after disc/fines)</p>
              <p className="text-xl font-bold text-stone-900 mt-1 font-display">{formatCurrency(totals.billed, sym)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-stone-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Total Collected</p>
              <p className="text-xl font-bold text-emerald-700 mt-1 font-display">{formatCurrency(totals.paid, sym)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-stone-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Pending Dues</p>
              <p className="text-xl font-bold text-rose-700 mt-1 font-display">{formatCurrency(totals.due, sym)}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search student or admission no..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm" />
            </div>
            <select value={classNum} onChange={(e) => setClassNum(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
              <option value="all">All Classes (I–XII)</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)}</option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
              <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} className="accent-[#0f4c5c]" />
              Pending Dues Only
            </label>
            <div className="flex gap-2 ml-auto">
              <button onClick={exportDues} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold hover:bg-stone-50 cursor-pointer">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              {canCollect && (
                <button onClick={() => setInvModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer">
                  <PlusCircle className="w-3.5 h-3.5" /> Generate Term Bills
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            {loading ? (
              <LoadingState label="Loading fee ledger..." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                    <tr>
                      <th className="py-3 px-4 text-left">Student</th>
                      <th className="py-3 px-3 text-left">Class</th>
                      <th className="py-3 px-3 text-right">Billed</th>
                      <th className="py-3 px-3 text-right">Disc / Fine</th>
                      <th className="py-3 px-3 text-right">Paid</th>
                      <th className="py-3 px-3 text-right">Balance</th>
                      <th className="py-3 px-3 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {ledger.map((r) => (
                      <tr key={r.id} className="hover:bg-stone-50/70">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-stone-900">{r.full_name}</p>
                          <p className="text-[11px] text-stone-500 font-mono">{r.admission_no} • {r.guardian_phone}</p>
                        </td>
                        <td className="py-3 px-3 font-medium">{classRoman(r.class_num)}-{r.section}</td>
                        <td className="py-3 px-3 text-right text-stone-600">{formatCurrency(r.total_billed, sym)}</td>
                        <td className="py-3 px-3 text-right text-xs">
                          {(r.total_discounts || 0) > 0 && <span className="text-emerald-700 font-semibold block">-{formatCurrency(r.total_discounts, sym)}</span>}
                          {(r.total_fines || 0) > 0 && <span className="text-amber-700 font-semibold block">+{formatCurrency(r.total_fines, sym)}</span>}
                          {!(r.total_discounts || r.total_fines) && <span className="text-stone-300">—</span>}
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-700 font-semibold">{formatCurrency(r.total_paid, sym)}</td>
                        <td className={`py-3 px-3 text-right font-bold ${r.balance > 0 ? 'text-rose-700' : 'text-stone-400'}`}>
                          {formatCurrency(r.balance, sym)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <Badge tone={r.status === 'Paid' ? 'emerald' : r.status === 'Partial' ? 'amber' : r.status === 'No Dues' ? 'stone' : 'rose'}>
                            {r.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {r.balance > 0 && (
                              <button
                                onClick={() =>
                                  openWhatsApp(
                                    r.guardian_phone,
                                    `Dear Parent, gentle fee reminder from *${school.school_name}*.\n\nStudent: *${r.full_name}* (Class ${classRoman(r.class_num)}-${r.section})\nPending Fee Due: *${formatCurrency(r.balance, sym)}*\n\nKindly clear the dues at the school office at your earliest convenience. Thank you!`
                                  )
                                }
                                title="Send WhatsApp Fee Reminder"
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canCollect && (
                              <>
                                <button
                                  onClick={() => openAdj(r)}
                                  title="Add Concession / Discount / Fine"
                                  className="p-1.5 rounded-lg border border-stone-200 hover:bg-amber-50 hover:border-amber-300 text-amber-700 cursor-pointer"
                                >
                                  <Percent className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => openPay(r)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-semibold cursor-pointer"
                                >
                                  <IndianRupee className="w-3 h-3" /> Collect
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CASHBOOK TAB */}
      {tab === 'cashbook' && canCollect && (
        <div className="space-y-4 no-print">
          {cashbook && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-emerald-200 p-4">
                <p className="text-[11px] font-bold uppercase text-emerald-700 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5" /> Total Inflow</p>
                <p className="text-xl font-bold text-emerald-800 mt-1 font-display">{formatCurrency(cashbook.summary.totalIncome, sym)}</p>
                <p className="text-[10px] text-stone-400">Fees: {formatCurrency(cashbook.summary.totalFees, sym)}</p>
              </div>
              <div className="bg-white rounded-2xl border border-rose-200 p-4">
                <p className="text-[11px] font-bold uppercase text-rose-700 flex items-center gap-1"><TrendingDown className="w-3.5 h-3.5" /> Expenses</p>
                <p className="text-xl font-bold text-rose-800 mt-1 font-display">{formatCurrency(cashbook.summary.totalExpense, sym)}</p>
              </div>
              <div className="bg-white rounded-2xl border border-teal-200 p-4 sm:col-span-2">
                <p className="text-[11px] font-bold uppercase text-[#0f4c5c]">Net Cash Balance</p>
                <p className={`text-2xl font-extrabold mt-0.5 font-display ${cashbook.summary.netBalance >= 0 ? 'text-[#0f4c5c]' : 'text-rose-700'}`}>
                  {formatCurrency(cashbook.summary.netBalance, sym)}
                </p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
            <input type="month" value={cbMonth} onChange={(e) => setCbMonth(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm" />
            <select value={cbType} onChange={(e) => setCbType(e.target.value as any)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white">
              <option value="all">All Entries</option>
              <option value="income">Income Only</option>
              <option value="expense">Expenses Only</option>
            </select>
            <div className="flex gap-2 ml-auto">
              <button
                onClick={() =>
                  cashbook?.entries?.length &&
                  exportToCsv(
                    `srms-cashbook-${cbMonth || 'all'}.csv`,
                    cashbook.entries.map((e: any) => ({
                      Date: e.entry_date,
                      Type: e.entry_type,
                      Category: e.category,
                      Title: e.title,
                      Mode: e.payment_mode,
                      Amount: e.amount,
                      By: e.created_by,
                    }))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold hover:bg-stone-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                onClick={() => setCbModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Add Income / Expense
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
            {loading || !cashbook ? (
              <LoadingState label="Loading cashbook..." />
            ) : cashbook.entries.length === 0 ? (
              <div className="py-14 text-center text-sm text-stone-500">No cashbook entries yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase text-stone-500">
                    <tr>
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-3 text-left">Particulars</th>
                      <th className="py-3 px-3 text-left">Category</th>
                      <th className="py-3 px-3 text-left">Mode</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                      <th className="py-3 px-4 text-right w-16">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {cashbook.entries.map((e: any) => (
                      <tr key={`${e.source}-${e.id}`} className="hover:bg-stone-50/70">
                        <td className="py-3 px-4 text-xs text-stone-500">{formatDate(e.entry_date)}</td>
                        <td className="py-3 px-3 font-medium text-stone-900">
                          {e.title}
                          {e.notes && <p className="text-[11px] text-stone-400">{e.notes}</p>}
                        </td>
                        <td className="py-3 px-3"><Badge tone={e.entry_type === 'income' ? 'emerald' : 'rose'}>{e.category}</Badge></td>
                        <td className="py-3 px-3 text-xs text-stone-500">{e.payment_mode}</td>
                        <td className={`py-3 px-3 text-right font-bold ${e.entry_type === 'income' ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {e.entry_type === 'income' ? '+' : '-'}{formatCurrency(e.amount, sym)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {e.source === 'manual' && user.role === 'admin' && (
                            <button
                              onClick={async () => {
                                await api(`/api/cashbook/${e.id}`, { method: 'DELETE' });
                                notify('success', 'Entry deleted');
                                loadCashbook();
                              }}
                              className="p-1.5 rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* RECEIPTS TAB */}
      {tab === 'receipts' && (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden no-print">
          {loading ? (
            <LoadingState label="Loading receipts..." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="py-3 px-4 text-left">Receipt No</th>
                    <th className="py-3 px-3 text-left">Student</th>
                    <th className="py-3 px-3 text-left">Date</th>
                    <th className="py-3 px-3 text-left">Mode</th>
                    <th className="py-3 px-3 text-left">Reference</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0f4c5c]">{p.receipt_no}</td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-stone-900">{p.student_name}</p>
                        <p className="text-[11px] text-stone-500">Class {classRoman(p.class_num)}-{p.section}</p>
                      </td>
                      <td className="py-3 px-3 text-stone-600 text-xs">{formatDate(p.payment_date)}</td>
                      <td className="py-3 px-3"><Badge tone="stone">{p.payment_mode}</Badge></td>
                      <td className="py-3 px-3 text-xs text-stone-500 font-mono">{p.reference_no || '—'}</td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-700">{formatCurrency(p.amount_paid, sym)}</td>
                      <td className="py-3 px-4 text-right">
                        <button onClick={() => viewReceipt(p.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold hover:bg-stone-50 cursor-pointer">
                          <Printer className="w-3.5 h-3.5" /> Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* FEE STRUCTURE TAB */}
      {tab === 'structure' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
          {[
            { tier: 'primary', title: 'Primary Wing (Classes I – V)' },
            { tier: 'middle', title: 'Middle Wing (Classes VI – VIII)' },
            { tier: 'secondary', title: 'Secondary Wing (Classes IX – X)' },
            { tier: 'senior', title: 'Senior Secondary (Classes XI – XII)' },
          ].map(({ tier, title }) => {
            const items = structures.filter((s) => s.class_group === tier);
            return (
              <div key={tier} className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3.5 bg-[#0f4c5c] text-white font-bold text-sm font-display">{title}</div>
                <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-stone-100">
                    {items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-3 px-5 font-medium text-stone-800">{it.fee_head}</td>
                        <td className="py-3 px-3 text-xs text-stone-500 capitalize">{it.frequency}</td>
                        <td className="py-3 px-5 text-right font-bold text-[#0f4c5c]">
                          <div className="inline-flex items-center gap-2">
                            <span>{formatCurrency(it.amount, sym)}</span>
                            {user.role === 'admin' && (
                              <button
                                onClick={() =>
                                  setEditFeeHead({
                                    class_group: it.class_group,
                                    fee_head: it.fee_head,
                                    amount: String(it.amount),
                                    frequency: it.frequency,
                                    tier,
                                  })
                                }
                                className="text-[10px] font-semibold text-stone-400 hover:text-[#0f4c5c] underline cursor-pointer"
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal open={payModal} onClose={() => setPayModal(false)} title="Record Fee Payment" subtitle={payTarget ? `${payTarget.full_name} • Class ${classRoman(payTarget.class_num)}-${payTarget.section} • Due: ${formatCurrency(payTarget.balance, sym)}` : ''} maxWidth="max-w-md">
        <form onSubmit={submitPayment} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Amount Received ({sym}) *</label>
            <input type="number" min={1} required value={payForm.amount_paid} onChange={(e) => setPayForm({ ...payForm, amount_paid: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-stone-300 font-bold text-base" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Payment Date</label>
              <input type="date" required value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Mode</label>
              <select value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Cheque</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">UTR / Cheque / Reference No</label>
            <input value={payForm.reference_no} onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })} placeholder="Optional" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Remarks / Period</label>
            <input value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} placeholder="e.g. Q3 Tuition Fee" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
            <button type="button" onClick={() => setPayModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer">Save & Print Receipt</button>
          </div>
        </form>
      </Modal>

      {/* Concession / Discount / Fine Modal */}
      <Modal open={adjModal} onClose={() => setAdjModal(false)} title="Fee Concession or Late Fine" subtitle={adjTarget ? `${adjTarget.full_name} • Class ${classRoman(adjTarget.class_num)}-${adjTarget.section}` : ''} maxWidth="max-w-md">
        <form onSubmit={submitAdjustment} className="space-y-3.5 text-sm">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 border border-stone-200">
            <button type="button" onClick={() => setAdjForm({ ...adjForm, adj_type: 'discount', label: 'Scholarship / Concession' })} className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${adjForm.adj_type === 'discount' ? 'bg-white text-emerald-700 shadow-sm' : 'text-stone-600'}`}>
              Discount / Waiver
            </button>
            <button type="button" onClick={() => setAdjForm({ ...adjForm, adj_type: 'fine', label: 'Late Fee Fine' })} className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${adjForm.adj_type === 'fine' ? 'bg-white text-amber-800 shadow-sm' : 'text-stone-600'}`}>
              Late Fine / Charge
            </button>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Reason / Label *</label>
            <input required value={adjForm.label} onChange={(e) => setAdjForm({ ...adjForm, label: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Amount ({sym}) *</label>
              <input type="number" min={1} required value={adjForm.amount} onChange={(e) => setAdjForm({ ...adjForm, amount: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Date</label>
              <input type="date" value={adjForm.adj_date} onChange={(e) => setAdjForm({ ...adjForm, adj_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
          </div>
          <input value={adjForm.notes} onChange={(e) => setAdjForm({ ...adjForm, notes: e.target.value })} placeholder="Optional note" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAdjModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 cursor-pointer">Cancel</button>
            <button type="submit" className={`px-5 py-2 rounded-xl text-white font-semibold cursor-pointer ${adjForm.adj_type === 'discount' ? 'bg-emerald-700' : 'bg-amber-600'}`}>
              Apply {adjForm.adj_type === 'discount' ? 'Discount' : 'Fine'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cashbook Add Entry Modal */}
      <Modal open={cbModal} onClose={() => setCbModal(false)} title="Add Cashbook Entry" maxWidth="max-w-md">
        <form onSubmit={submitCashbook} className="space-y-3.5 text-sm">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 border border-stone-200">
            <button type="button" onClick={() => setCbForm({ ...cbForm, entry_type: 'expense', category: 'Utilities' })} className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${cbForm.entry_type === 'expense' ? 'bg-white text-rose-700 shadow-sm' : 'text-stone-600'}`}>Expense</button>
            <button type="button" onClick={() => setCbForm({ ...cbForm, entry_type: 'income', category: 'Other Income' })} className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${cbForm.entry_type === 'income' ? 'bg-white text-emerald-700 shadow-sm' : 'text-stone-600'}`}>Other Income</button>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Category</label>
            <select value={cbForm.category} onChange={(e) => setCbForm({ ...cbForm, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
              {cbForm.entry_type === 'expense' ? (
                <>
                  <option>Staff Salaries</option><option>Utilities</option><option>Maintenance</option><option>Books & Supplies</option><option>Transport</option><option>Events</option><option>Misc Expense</option>
                </>
              ) : (
                <>
                  <option>Other Income</option><option>Donation / Grant</option><option>Uniform / Books Sale</option><option>Admission Form</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Title / Particulars *</label>
            <input required value={cbForm.title} onChange={(e) => setCbForm({ ...cbForm, title: e.target.value })} placeholder="e.g. Electricity Bill Dec 2026" className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Amount ({sym}) *</label>
              <input type="number" min={1} required value={cbForm.amount} onChange={(e) => setCbForm({ ...cbForm, amount: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Date</label>
              <input type="date" value={cbForm.entry_date} onChange={(e) => setCbForm({ ...cbForm, entry_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
          </div>
          <select value={cbForm.payment_mode} onChange={(e) => setCbForm({ ...cbForm, payment_mode: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
            <option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Cheque</option>
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCbModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0f4c5c] text-white font-semibold cursor-pointer">Save Entry</button>
          </div>
        </form>
      </Modal>

      {/* Bulk Generate Invoices Modal */}
      <Modal open={invModal} onClose={() => setInvModal(false)} title="Generate Term Fee Invoices" subtitle="Automatically bills active students using the configured fee structure." maxWidth="max-w-md">
        <form onSubmit={generateInvoices} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Fee Head</label>
            <select value={invForm.fee_head} onChange={(e) => setInvForm({ ...invForm, fee_head: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
              <option>Tuition Fee</option><option>Annual Charges</option><option>Exam Fee</option><option>Lab & Library Fee</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Period Label *</label>
            <input required value={invForm.period_label} onChange={(e) => setInvForm({ ...invForm, period_label: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Due Date</label>
              <input type="date" required value={invForm.due_date} onChange={(e) => setInvForm({ ...invForm, due_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Apply To</label>
              <select value={invForm.classNum} onChange={(e) => setInvForm({ ...invForm, classNum: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option value="all">All Classes (I–XII)</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setInvModal(false)} className="px-4 py-2 rounded-xl border border-stone-300 cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer">Generate Bills</button>
          </div>
        </form>
      </Modal>

      {/* Printable Official Fee Receipt */}
      {receiptOpen && receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/55 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden print-sheet">
            <div className="flex items-center justify-between px-6 py-3 bg-[#faf9f6] border-b border-stone-200 no-print">
              <span className="text-sm font-bold text-stone-800">Official Fee Receipt</span>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0f4c5c] text-white text-xs font-semibold cursor-pointer">
                  <Printer className="w-3.5 h-3.5" /> Print / PDF
                </button>
                <button onClick={() => setReceiptOpen(false)} className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold cursor-pointer">
                  Close
                </button>
              </div>
            </div>

            <div className="p-8">
              <div className="border-2 border-[#0f4c5c] rounded-lg p-6">
                <div className="flex items-start justify-between border-b-2 border-amber-600/50 pb-4">
                  <div className="flex items-center gap-3">
                    {logo ? (
                      <img src={logo} alt="" className="w-12 h-12 rounded-full object-contain bg-white border border-stone-200 shrink-0" />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#0f4c5c] text-amber-300 flex items-center justify-center shrink-0">
                        <GraduationCap className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <h2 className="font-serif-doc text-xl font-bold text-[#0f4c5c] uppercase">{receipt.school.school_name}</h2>
                      <p className="text-[11px] text-stone-500">{receipt.school.address}</p>
                      <p className="text-[11px] text-stone-500">Ph: {receipt.school.phone}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-3 py-1 bg-[#0f4c5c] text-amber-200 text-[10px] font-bold uppercase tracking-widest rounded">
                      Fee Receipt
                    </span>
                    <p className="font-mono text-xs font-bold text-stone-900 mt-1.5">{receipt.payment.receipt_no}</p>
                    <p className="text-[11px] text-stone-500">Date: {formatDate(receipt.payment.payment_date)}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 py-4 text-xs sm:text-sm border-b border-stone-200">
                  <div><span className="text-stone-500">Received From:</span> <strong>{receipt.student.full_name}</strong></div>
                  <div><span className="text-stone-500">Admission No:</span> <strong className="font-mono">{receipt.student.admission_no}</strong></div>
                  <div><span className="text-stone-500">Class / Sec:</span> <strong>{classRoman(receipt.student.class_num)}-{receipt.student.section} (Roll #{receipt.student.roll_no})</strong></div>
                  <div><span className="text-stone-500">Guardian:</span> <strong>{receipt.student.guardian_name}</strong></div>
                </div>

                <div className="overflow-x-auto my-4">
                <table className="w-full text-sm border border-stone-300 min-w-[340px]">
                  <thead className="bg-stone-100">
                    <tr>
                      <th className="py-2 px-3 text-left">Description</th>
                      <th className="py-2 px-3 text-center">Mode</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-3 px-3">
                        <strong>{receipt.payment.fee_head || 'School Fee Payment'}</strong>
                        <p className="text-xs text-stone-500">{receipt.payment.period_label || receipt.payment.notes || 'Academic Fee'}</p>
                        {receipt.payment.reference_no && <p className="text-[11px] font-mono text-stone-400">Ref: {receipt.payment.reference_no}</p>}
                      </td>
                      <td className="py-3 px-3 text-center text-xs">{receipt.payment.payment_mode}</td>
                      <td className="py-3 px-3 text-right font-bold text-[#0f4c5c]">{formatCurrency(receipt.payment.amount_paid, sym)}</td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-amber-50 border-t border-stone-300">
                    <tr>
                      <td colSpan={2} className="py-2 px-3 font-bold text-right">TOTAL RECEIVED</td>
                      <td className="py-2 px-3 font-bold text-right text-emerald-800">{formatCurrency(receipt.payment.amount_paid, sym)}</td>
                    </tr>
                  </tfoot>
                </table>
                </div>

                <p className="text-xs text-stone-700 bg-[#faf9f6] border border-stone-200 rounded-lg px-3 py-2 mb-5">
                  <strong>Amount in words:</strong> <span className="italic font-serif-doc">{amountToWords(receipt.payment.amount_paid)}</span>
                </p>

                <div className="flex items-end justify-between pt-4 text-xs">
                  <div className="text-stone-500 space-y-0.5">
                    {(receipt.accountSummary.totalDiscounts || 0) > 0 && (
                      <p>Concessions Applied: <strong className="text-emerald-700">-{formatCurrency(receipt.accountSummary.totalDiscounts, sym)}</strong></p>
                    )}
                    <p>Remaining Account Balance: <strong className={receipt.accountSummary.balanceRemaining > 0 ? 'text-rose-700' : 'text-emerald-700'}>{formatCurrency(receipt.accountSummary.balanceRemaining, sym)}</strong></p>
                    <p className="text-[10px]">Computer-generated receipt • Session {receipt.school.academic_year}</p>
                  </div>
                  <div className="text-center min-w-[160px]">
                    <div className="border-t border-stone-400 pt-1 font-semibold text-stone-800">{receipt.payment.received_by}</div>
                    <p className="text-[10px] text-stone-500">Authorized Signatory</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Fee Structure Edit Modal */}
      <Modal
        open={Boolean(editFeeHead)}
        onClose={() => setEditFeeHead(null)}
        title={editFeeHead ? `Update ${editFeeHead.fee_head} (${editFeeHead.tier})` : ''}
        maxWidth="max-w-sm"
      >
        {editFeeHead && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const amt = Number(editFeeHead.amount);
              if (!Number.isFinite(amt) || amt < 0) {
                notify('error', 'Please enter a valid non-negative amount.');
                return;
              }
              try {
                await api('/api/fees/structures', {
                  method: 'POST',
                  body: JSON.stringify({
                    class_group: editFeeHead.class_group,
                    fee_head: editFeeHead.fee_head,
                    amount: amt,
                    frequency: editFeeHead.frequency,
                  }),
                });
                notify('success', `Updated ${editFeeHead.fee_head} to ${formatCurrency(amt, sym)}`);
                setEditFeeHead(null);
                loadStructures();
              } catch (err: any) {
                notify('error', err.message);
              }
            }}
            className="space-y-3 text-sm"
          >
            <label className="block text-xs font-semibold text-stone-600">Fee Amount ({sym})</label>
            <input
              type="number"
              min={0}
              required
              autoFocus
              value={editFeeHead.amount}
              onChange={(e) => setEditFeeHead({ ...editFeeHead, amount: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-stone-300"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
              <button type="button" onClick={() => setEditFeeHead(null)} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer">Save Amount</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
  printable = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
  printable?: boolean;
}) {
  useEffect(() => {
    if (!open || !printable) return;
    document.body.classList.add('has-printable-modal');
    return () => {
      document.body.classList.remove('has-printable-modal');
    };
  }, [open, printable]);

  if (!open) return null;

  const content = (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 ${
        printable ? 'modal-printable-root' : 'no-print'
      }`}
    >
      <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-[2px] no-print" onClick={onClose} />
      <div
        className={`modal-dialog relative z-10 w-full ${maxWidth} max-h-[92dvh] flex flex-col rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-stone-200 bg-[#faf9f6] shrink-0 no-print">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-stone-900 font-display leading-snug">{title}</h3>
            {subtitle && <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="modal-body overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 sm:py-5">{children}</div>
      </div>
    </div>
  );

  return printable && typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function Badge({
  children,
  tone = 'stone',
}: {
  children: React.ReactNode;
  tone?: 'teal' | 'emerald' | 'amber' | 'rose' | 'stone' | 'sky';
}) {
  const styles = {
    teal: 'bg-teal-50 text-teal-800 border-teal-200',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-rose-50 text-rose-800 border-rose-200',
    sky: 'bg-sky-50 text-sky-800 border-sky-200',
    stone: 'bg-stone-100 text-stone-700 border-stone-200',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[tone]}`}>
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent = 'teal',
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'teal' | 'amber' | 'emerald' | 'rose';
}) {
  const iconBg = {
    teal: 'bg-teal-50 text-[#0f4c5c]',
    amber: 'bg-amber-50 text-amber-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
  };
  return (
    <div className="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">{label}</p>
          <p className="text-xl sm:text-[22px] xl:text-2xl font-bold text-stone-900 mt-1 sm:mt-1.5 font-display tracking-tight whitespace-nowrap">{value}</p>
          {sub && <p className="text-[11px] sm:text-xs text-stone-500 mt-1 leading-snug">{sub}</p>}
        </div>
        <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg[accent]}`}>
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-stone-500 gap-3">
      <Loader2 className="w-7 h-7 animate-spin text-[#0f4c5c]" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 no-print">
      <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-[2px]" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-md rounded-2xl bg-white shadow-2xl border border-stone-200 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${danger ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-stone-900 font-display">{title}</h3>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
              danger ? 'bg-rose-700 hover:bg-rose-800' : 'bg-[#0f4c5c] hover:bg-[#0c3f4d]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toast({
  toast,
  onClose,
}: {
  toast: { type: 'success' | 'error'; message: string } | null;
  onClose: () => void;
}) {
  if (!toast) return null;
  const ok = toast.type === 'success';
  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-[100] no-print animate-[fadeIn_0.2s_ease-out] flex justify-end pointer-events-none">
      <div
        className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium max-w-full sm:max-w-sm ${
          ok
            ? 'bg-[#0f4c5c] text-white border-teal-900'
            : 'bg-rose-700 text-white border-rose-800'
        }`}
      >
        {ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
        <span className="flex-1 min-w-0 break-words">{toast.message}</span>
        <button onClick={onClose} className="ml-2 opacity-75 hover:opacity-100 cursor-pointer shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

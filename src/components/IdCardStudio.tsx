import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Check,
  GraduationCap,
  IdCard,
  Printer,
  Search,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import { SchoolSettings, Student } from '../types';
import { classRoman, getInitials } from '../utils';
import { Badge, LoadingState, Modal } from './ui';

export type IdTemplateId =
  | 'classic-crest'
  | 'modern-diagonal'
  | 'executive-cr80'
  | 'royal-maroon'
  | 'emerald-minimal'
  | 'sky-lanyard';

interface TemplateMeta {
  id: IdTemplateId;
  name: string;
  orientation: 'portrait' | 'landscape';
  tag: string;
}

export const ID_TEMPLATES: TemplateMeta[] = [
  { id: 'classic-crest', name: 'Classic Teal Crest', orientation: 'portrait', tag: 'Institutional' },
  { id: 'modern-diagonal', name: 'Modern Indigo Ribbon', orientation: 'portrait', tag: 'Contemporary' },
  { id: 'executive-cr80', name: 'Executive CR80', orientation: 'landscape', tag: 'Landscape' },
  { id: 'royal-maroon', name: 'Royal Maroon Heritage', orientation: 'portrait', tag: 'Traditional' },
  { id: 'emerald-minimal', name: 'Fresh Emerald Studio', orientation: 'portrait', tag: 'Minimal' },
  { id: 'sky-lanyard', name: 'Sky Lanyard Pro', orientation: 'portrait', tag: 'Lanyard Slot' },
];

const TEAM_PHOTOS = ['/team/team-1.jpg', '/team/team-2.jpg', '/team/team-3.jpg'];

function PseudoBarcode({ value }: { value: string }) {
  const bars = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < Math.max(18, value.length * 2); i++) {
      const code = value.charCodeAt(i % value.length);
      out.push(((code + i * 7) % 3) + 1);
    }
    return out;
  }, [value]);
  return (
    <div className="flex items-stretch justify-center gap-[1px] h-5" aria-hidden="true">
      {bars.map((w, i) => (
        <span
          key={i}
          className="bg-stone-900"
          style={{ width: `${w}px`, opacity: i % 4 === 0 ? 0.95 : 0.72 }}
        />
      ))}
    </div>
  );
}

function CardPhoto({
  src,
  name,
  className = '',
  fallbackClass = 'bg-teal-50 text-[#0f4c5c] border-teal-200',
}: {
  src?: string;
  name: string;
  className?: string;
  fallbackClass?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`object-cover object-top ${className}`}
      />
    );
  }
  return (
    <div className={`flex items-center justify-center font-bold border ${fallbackClass} ${className}`}>
      {getInitials(name)}
    </div>
  );
}

export function IdCardRenderer({
  templateId,
  student,
  school,
  photoSrc,
}: {
  templateId: IdTemplateId;
  student: Pick<Student, 'full_name' | 'admission_no' | 'class_num' | 'section' | 'roll_no' | 'guardian_name' | 'guardian_phone' | 'blood_group' | 'dob' | 'stream'>;
  school: SchoolSettings;
  photoSrc?: string;
}) {
  const logo = school.school_logo_data;
  const cls = `Class ${classRoman(student.class_num)}–${student.section}`;
  const schoolAddr = school.phone || school.address || 'Authorized Student ID';

  // 1. Classic Teal Crest
  if (templateId === 'classic-crest') {
    return (
      <div className="bg-white text-stone-900 rounded-xl border-2 border-[#0f4c5c] overflow-hidden flex flex-col justify-between h-full break-inside-avoid shadow-xs">
        <div className="bg-[#0f4c5c] text-white px-3 py-2.5 flex items-center gap-2 border-b-[3px] border-amber-400">
          {logo ? (
            <img src={logo} alt="" className="w-7 h-7 rounded bg-white p-0.5 object-contain shrink-0" />
          ) : (
            <div className="w-7 h-7 rounded bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0 leading-tight">
            <p className="font-bold text-[11px] truncate">{school.school_name}</p>
            <p className="text-[8.5px] text-amber-200 uppercase tracking-wider">Identity Card • {school.academic_year}</p>
          </div>
        </div>
        <div className="p-3.5 text-center space-y-2 flex-1">
          <CardPhoto
            src={photoSrc}
            name={student.full_name}
            className="w-[74px] h-[86px] rounded-lg mx-auto border-2 border-[#0f4c5c]/25 shadow-sm text-lg"
          />
          <div>
            <p className="font-bold text-stone-900 text-[13px] leading-tight truncate">{student.full_name}</p>
            <p className="text-[10.5px] font-bold text-[#0f4c5c]">{cls} • Roll #{student.roll_no}</p>
          </div>
          <div className="text-[9.5px] text-left bg-[#faf9f6] border border-stone-200 rounded-lg p-2 space-y-0.5 text-stone-700">
            <p><span className="text-stone-400">Adm No:</span> <strong className="font-mono">{student.admission_no}</strong></p>
            <p className="truncate"><span className="text-stone-400">Guardian:</span> <strong>{student.guardian_name}</strong></p>
            <p><span className="text-stone-400">Phone:</span> <strong>{student.guardian_phone || '—'}</strong></p>
            <p><span className="text-stone-400">Blood Grp:</span> <strong className="text-rose-700">{student.blood_group || '—'}</strong></p>
          </div>
        </div>
        <div className="bg-amber-50 border-t border-amber-200 px-3 py-1.5 text-center text-[8.5px] text-amber-900 font-semibold truncate">
          {schoolAddr}
        </div>
      </div>
    );
  }

  // 2. Modern Indigo Ribbon
  if (templateId === 'modern-diagonal') {
    return (
      <div className="bg-white text-stone-900 rounded-xl border border-indigo-200 overflow-hidden flex flex-col justify-between h-full break-inside-avoid shadow-xs relative">
        <div className="relative h-24 bg-gradient-to-br from-indigo-900 via-indigo-700 to-blue-600 text-white px-3 pt-2.5 overflow-hidden">
          <div className="absolute -bottom-8 -right-6 w-28 h-28 bg-white/15 rounded-full" />
          <div className="relative z-10 flex items-center gap-2">
            {logo ? (
              <img src={logo} alt="" className="w-6 h-6 rounded-full bg-white p-0.5 object-contain shrink-0" />
            ) : (
              <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <GraduationCap className="w-3.5 h-3.5 text-amber-300" />
              </div>
            )}
            <div className="min-w-0 leading-tight">
              <p className="font-extrabold text-[10.5px] truncate">{school.school_name}</p>
              <p className="text-[8px] text-indigo-100 uppercase tracking-widest">Student ID • {school.academic_year}</p>
            </div>
          </div>
        </div>
        <div className="-mt-11 relative z-10 px-3.5 pb-3 text-center space-y-2 flex-1">
          <CardPhoto
            src={photoSrc}
            name={student.full_name}
            fallbackClass="bg-indigo-50 text-indigo-800 border-white"
            className="w-[78px] h-[78px] rounded-full mx-auto border-[3px] border-white shadow-md text-lg ring-2 ring-indigo-500/40"
          />
          <div>
            <p className="font-extrabold text-stone-900 text-[13px] leading-tight truncate">{student.full_name}</p>
            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[9.5px] font-bold">
              {cls} • #{student.roll_no}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[9px] text-left bg-slate-50 border border-slate-200 rounded-lg p-2">
            <div><span className="text-slate-400 block">Adm No</span><strong className="font-mono">{student.admission_no}</strong></div>
            <div><span className="text-slate-400 block">Blood</span><strong className="text-rose-700">{student.blood_group || '—'}</strong></div>
            <div className="col-span-2 truncate"><span className="text-slate-400">Guardian: </span><strong>{student.guardian_name}</strong></div>
            <div className="col-span-2"><span className="text-slate-400">Contact: </span><strong>{student.guardian_phone || '—'}</strong></div>
          </div>
        </div>
        <div className="bg-indigo-950 text-indigo-100 px-3 py-1.5 text-center text-[8.5px] font-medium truncate">
          {schoolAddr}
        </div>
      </div>
    );
  }

  // 3. Executive Horizontal (CR80 Landscape)
  if (templateId === 'executive-cr80') {
    return (
      <div className="bg-white text-stone-900 rounded-xl border border-slate-300 overflow-hidden flex flex-col justify-between h-full break-inside-avoid shadow-xs">
        <div className="bg-gradient-to-r from-slate-900 via-[#0d3b47] to-slate-800 text-white px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {logo ? (
              <img src={logo} alt="" className="w-6 h-6 rounded bg-white p-0.5 object-contain shrink-0" />
            ) : (
              <div className="w-6 h-6 rounded bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                <GraduationCap className="w-3.5 h-3.5" />
              </div>
            )}
            <div className="min-w-0 leading-tight">
              <p className="font-bold text-[10.5px] truncate">{school.school_name}</p>
              <p className="text-[7.5px] text-amber-200 uppercase tracking-wider truncate">{school.address || `Session ${school.academic_year}`}</p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[8px] font-extrabold uppercase shrink-0">
            {school.academic_year}
          </span>
        </div>

        <div className="p-3 flex items-center gap-3 flex-1">
          <CardPhoto
            src={photoSrc}
            name={student.full_name}
            fallbackClass="bg-slate-100 text-slate-700 border-slate-300"
            className="w-[72px] h-[88px] rounded-lg border border-slate-300 shadow-xs shrink-0 text-base"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div>
              <p className="font-extrabold text-[13px] text-slate-900 leading-tight truncate">{student.full_name}</p>
              <p className="text-[10px] font-bold text-[#0f4c5c]">{cls} • Roll #{student.roll_no}</p>
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px] text-slate-700 border-t border-slate-200 pt-1.5">
              <p className="col-span-2"><span className="text-slate-400">Adm No:</span> <strong className="font-mono">{student.admission_no}</strong></p>
              <p className="col-span-2 truncate"><span className="text-slate-400">Guardian:</span> <strong>{student.guardian_name}</strong></p>
              <p><span className="text-slate-400">Phone:</span> <strong>{student.guardian_phone || '—'}</strong></p>
              <p><span className="text-slate-400">Blood:</span> <strong className="text-rose-700">{student.blood_group || '—'}</strong></p>
            </div>
          </div>
        </div>

        <div className="bg-slate-50 border-t border-slate-200 px-3.5 py-1 flex items-center justify-between text-[8px] font-semibold text-slate-500">
          <span className="truncate">{school.phone || 'Official ID Card'}</span>
          <span className="text-[#0f4c5c] font-bold uppercase shrink-0">Principal Sign</span>
        </div>
      </div>
    );
  }

  // 4. Royal Maroon Heritage
  if (templateId === 'royal-maroon') {
    return (
      <div className="bg-[#fffdf9] text-stone-900 rounded-xl border-2 border-[#6b1d2f] p-1.5 flex flex-col h-full break-inside-avoid shadow-xs">
        <div className="border border-amber-500/80 rounded-lg overflow-hidden flex flex-col justify-between flex-1">
          <div className="bg-gradient-to-b from-[#6b1d2f] to-[#4f1321] text-amber-100 px-3 py-2.5 text-center border-b-2 border-amber-400">
            {logo ? (
              <img src={logo} alt="" className="w-7 h-7 rounded-full bg-white p-0.5 object-contain mx-auto mb-1" />
            ) : (
              <GraduationCap className="w-5 h-5 text-amber-300 mx-auto mb-0.5" />
            )}
            <p className="font-serif-doc font-bold text-[10.5px] uppercase tracking-wide text-white truncate">{school.school_name}</p>
            <p className="text-[8px] text-amber-200/90 uppercase tracking-widest">Student Identity • {school.academic_year}</p>
          </div>

          <div className="p-3 text-center space-y-2 flex-1">
            <CardPhoto
              src={photoSrc}
              name={student.full_name}
              fallbackClass="bg-amber-50 text-[#6b1d2f] border-amber-300"
              className="w-[72px] h-[84px] rounded-md mx-auto border-2 border-amber-500/70 shadow-sm text-lg"
            />
            <div>
              <p className="font-serif-doc font-bold text-[12.5px] text-[#4f1321] leading-tight truncate">{student.full_name}</p>
              <p className="text-[10px] font-semibold text-amber-800">{cls} • Roll #{student.roll_no}</p>
            </div>
            <div className="text-[9px] text-left border-t border-amber-200 pt-1.5 space-y-0.5 text-stone-700">
              <p><span className="text-stone-400">ID:</span> <strong className="font-mono">{student.admission_no}</strong></p>
              <p className="truncate"><span className="text-stone-400">S/O D/O:</span> <strong>{student.guardian_name}</strong></p>
              <p><span className="text-stone-400">Mob:</span> <strong>{student.guardian_phone || '—'}</strong></p>
              <p><span className="text-stone-400">Blood:</span> <strong className="text-[#6b1d2f]">{student.blood_group || '—'}</strong></p>
            </div>
          </div>

          <div className="bg-[#6b1d2f] text-amber-200 px-2 py-1 text-center text-[8px] font-semibold tracking-wider uppercase truncate">
            {school.phone || 'Valid For Academic Session'}
          </div>
        </div>
      </div>
    );
  }

  // 5. Fresh Emerald Studio (Minimal + Barcode)
  if (templateId === 'emerald-minimal') {
    return (
      <div className="bg-white text-stone-900 rounded-xl border border-stone-200 overflow-hidden flex h-full break-inside-avoid shadow-xs">
        <div className="w-2.5 bg-gradient-to-b from-emerald-600 to-teal-700 shrink-0" />
        <div className="flex-1 flex flex-col justify-between p-3 min-w-0">
          <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
            <div className="min-w-0">
              <p className="font-extrabold text-[10.5px] text-emerald-900 truncate">{school.school_name}</p>
              <p className="text-[8px] text-stone-400 uppercase tracking-wider">Session {school.academic_year}</p>
            </div>
            {logo ? (
              <img src={logo} alt="" className="w-6 h-6 rounded object-contain shrink-0" />
            ) : (
              <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <GraduationCap className="w-3.5 h-3.5" />
              </div>
            )}
          </div>

          <div className="py-2.5 text-center space-y-1.5 flex-1">
            <CardPhoto
              src={photoSrc}
              name={student.full_name}
              fallbackClass="bg-emerald-50 text-emerald-800 border-emerald-200"
              className="w-[74px] h-[74px] rounded-2xl mx-auto border border-emerald-200 shadow-xs text-lg"
            />
            <div>
              <p className="font-extrabold text-[13px] text-stone-900 leading-tight truncate">{student.full_name}</p>
              <p className="text-[10px] font-bold text-emerald-700">{cls} • #{student.roll_no}</p>
            </div>
            <div className="text-[9px] text-left bg-emerald-50/50 border border-emerald-100 rounded-lg p-2 space-y-0.5 text-stone-700">
              <p className="truncate"><span className="text-stone-400">Parent:</span> <strong>{student.guardian_name}</strong></p>
              <p><span className="text-stone-400">Phone:</span> <strong>{student.guardian_phone || '—'}</strong></p>
              <p><span className="text-stone-400">Blood:</span> <strong>{student.blood_group || '—'}</strong></p>
            </div>
          </div>

          <div className="pt-1 border-t border-stone-100 text-center space-y-0.5">
            <PseudoBarcode value={student.admission_no} />
            <p className="font-mono text-[8.5px] font-bold text-stone-600 tracking-wider">{student.admission_no}</p>
          </div>
        </div>
      </div>
    );
  }

  // 6. Sky Lanyard Pro
  return (
    <div className="bg-white text-stone-900 rounded-xl border border-sky-200 overflow-hidden flex flex-col justify-between h-full break-inside-avoid shadow-xs">
      <div className="bg-gradient-to-br from-sky-600 via-blue-700 to-slate-900 text-white px-3 pt-2 pb-3 text-center">
        {/* Lanyard slot visual */}
        <div className="w-10 h-2 rounded-full bg-white/85 mx-auto mb-2 shadow-inner" />
        <p className="font-extrabold text-[10.5px] truncate">{school.school_name}</p>
        <p className="text-[8px] text-sky-100 uppercase tracking-widest">Student Pass • {school.academic_year}</p>
      </div>
      <div className="p-3 text-center space-y-2 flex-1">
        <CardPhoto
          src={photoSrc}
          name={student.full_name}
          fallbackClass="bg-sky-50 text-sky-800 border-sky-200"
          className="w-[74px] h-[84px] rounded-xl mx-auto border-2 border-sky-500/40 shadow-sm text-lg"
        />
        <div>
          <p className="font-extrabold text-[13px] text-slate-900 leading-tight truncate">{student.full_name}</p>
          <span className="inline-block mt-1 px-2.5 py-0.5 rounded-md bg-sky-600 text-white text-[9.5px] font-bold">
            {cls} | Roll #{student.roll_no}
          </span>
        </div>
        <div className="text-[9px] text-left bg-sky-50/60 border border-sky-100 rounded-lg p-2 space-y-0.5 text-slate-700">
          <p><span className="text-slate-400">Adm No:</span> <strong className="font-mono">{student.admission_no}</strong></p>
          <p className="truncate"><span className="text-slate-400">Guardian:</span> <strong>{student.guardian_name}</strong></p>
          <p><span className="text-slate-400">Emergency:</span> <strong>{student.guardian_phone || '—'}</strong></p>
        </div>
      </div>
      <div className="bg-slate-900 text-sky-200 px-3 py-1.5 flex items-center justify-between text-[8px] font-semibold">
        <span>Blood: <strong className="text-white">{student.blood_group || '—'}</strong></span>
        <span className="truncate ml-2">{school.phone || 'School ID'}</span>
      </div>
    </div>
  );
}

export function IdCardStudio({
  school,
  students,
  loading,
  notify,
}: {
  school: SchoolSettings;
  students: Student[];
  loading: boolean;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [templateId, setTemplateId] = useState<IdTemplateId>(() => {
    try {
      const saved = localStorage.getItem('srms_id_template') as IdTemplateId;
      return ID_TEMPLATES.some((t) => t.id === saved) ? saved : 'classic-crest';
    } catch {
      return 'classic-crest';
    }
  });
  const [previewPhotoIdx, setPreviewPhotoIdx] = useState(0);
  const [useTeamFallback, setUseTeamFallback] = useState(false);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [printOpen, setPrintOpen] = useState(false);
  const headerCheckRef = useRef<HTMLInputElement | null>(null);

  const selectTemplate = (id: IdTemplateId) => {
    setTemplateId(id);
    try { localStorage.setItem('srms_id_template', id); } catch {}
  };

  const sections = useMemo(
    () => (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean),
    [school.sections]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && String(s.class_num) !== classFilter) return false;
      if (sectionFilter !== 'all' && s.section !== sectionFilter) return false;
      if (!q) return true;
      return `${s.full_name} ${s.admission_no} ${s.guardian_name} ${s.guardian_phone}`
        .toLowerCase()
        .includes(q);
    });
  }, [students, search, classFilter, sectionFilter]);

  const allVisibleSelected = filtered.length > 0 && filtered.every((s) => selectedIds.has(s.id));
  const someVisibleSelected = filtered.some((s) => selectedIds.has(s.id));
  const selectedStudents = useMemo(
    () => students.filter((s) => selectedIds.has(s.id)),
    [students, selectedIds]
  );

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
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filtered.forEach((s) => next.delete(s.id));
      } else {
        filtered.forEach((s) => next.add(s.id));
      }
      return next;
    });
  };

  const sampleStudent: Pick<
    Student,
    'full_name' | 'admission_no' | 'class_num' | 'section' | 'roll_no' | 'guardian_name' | 'guardian_phone' | 'blood_group' | 'dob' | 'stream'
  > = {
    full_name: 'Aarav Sharma',
    admission_no: `${school.admission_prefix || 'SRMS'}-2026-1001`,
    class_num: 10,
    section: 'A',
    roll_no: 1,
    guardian_name: 'Rajesh Sharma',
    guardian_phone: school.phone || '+91 98765 43210',
    blood_group: 'O+',
    dob: '2011-08-14',
    stream: 'Science',
  };

  const activeMeta = ID_TEMPLATES.find((t) => t.id === templateId) || ID_TEMPLATES[0];

  const openPrintPreview = (ids?: number[]) => {
    if (ids) setSelectedIds(new Set(ids));
    const count = ids ? ids.length : selectedStudents.length;
    if (!count) {
      notify('error', 'Select at least one student to print ID cards.');
      return;
    }
    setPrintOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* STEP 1: 6 ID CARD TEMPLATES GALLERY (uses uploaded team photos!) */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-stone-900 font-display text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" /> 1. Choose ID Card Design (6 Templates)
            </h2>
            <p className="text-xs text-stone-500">
              Click any template below to select it for printing. All previews use your uploaded team photo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-stone-500 inline-flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5" /> Preview Photo:
            </span>
            {TEAM_PHOTOS.map((src, i) => (
              <button
                key={src}
                type="button"
                onClick={() => setPreviewPhotoIdx(i)}
                title={`Preview with team photo ${i + 1}`}
                className={`w-8 h-8 rounded-full overflow-hidden border-2 transition cursor-pointer ${
                  previewPhotoIdx === i ? 'border-[#0f4c5c] ring-2 ring-[#0f4c5c]/25 scale-105' : 'border-stone-200 opacity-75 hover:opacity-100'
                }`}
              >
                <img src={src} alt={`Team ${i + 1}`} className="w-full h-full object-cover object-top" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ID_TEMPLATES.map((tpl) => {
            const active = templateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => selectTemplate(tpl.id)}
                className={`group text-left rounded-2xl border-2 p-3.5 transition-all cursor-pointer flex flex-col gap-3 ${
                  active
                    ? 'border-[#0f4c5c] bg-teal-50/40 ring-2 ring-[#0f4c5c]/15 shadow-sm'
                    : 'border-stone-200 bg-[#faf9f6] hover:border-[#0f4c5c]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 truncate">{tpl.name}</p>
                    <p className="text-[10px] text-stone-500">{tpl.tag} • {tpl.orientation === 'landscape' ? 'Horizontal CR80' : 'Vertical'}</p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition ${
                      active ? 'bg-[#0f4c5c] text-white' : 'bg-white border border-stone-300 text-transparent group-hover:border-[#0f4c5c]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className={`mx-auto w-full ${tpl.orientation === 'landscape' ? 'max-w-[290px]' : 'max-w-[215px]'}`}>
                  <IdCardRenderer
                    templateId={tpl.id}
                    student={sampleStudent}
                    school={school}
                    photoSrc={TEAM_PHOTOS[previewPhotoIdx]}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 2: FULL STUDENT LIST WITH BULK SELECT */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-stone-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-stone-900 font-display text-base flex items-center gap-2">
                <IdCard className="w-4 h-4 text-[#0f4c5c]" /> 2. Select Students & Issue ID Cards
              </h2>
              <p className="text-xs text-stone-500">
                Selected template: <strong className="text-[#0f4c5c]">{activeMeta.name}</strong> • Pick one, several, or a whole class to print.
              </p>
            </div>
            <button
              type="button"
              disabled={!selectedIds.size}
              onClick={() => openPrintPreview()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer disabled:opacity-45 shrink-0"
            >
              <Printer className="w-4 h-4" /> Print Selected ID Cards ({selectedIds.size})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name, admission no., guardian or phone..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-stone-300 text-xs"
              />
            </div>
            <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="h-9 px-3 rounded-xl border border-stone-300 bg-white text-xs font-semibold">
              <option value="all">All Classes (I–XII)</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={String(i + 1)}>Class {classRoman(i + 1)}</option>
              ))}
            </select>
            <select value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)} className="h-9 px-3 rounded-xl border border-stone-300 bg-white text-xs font-semibold">
              <option value="all">All Sections</option>
              {sections.map((sec) => (
                <option key={sec} value={sec}>Section {sec}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleAllVisible}
                className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 font-semibold text-stone-700 cursor-pointer"
              >
                {allVisibleSelected ? 'Deselect Shown' : `Select All Shown (${filtered.length})`}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(students.filter((s) => Boolean((s as any).photo_data)).map((s) => s.id)))}
                className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 font-semibold text-stone-700 cursor-pointer"
              >
                With Photos Only
              </button>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="px-2.5 py-1 rounded-lg text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
                >
                  Clear ({selectedIds.size})
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useTeamFallback}
                onChange={(e) => setUseTeamFallback(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-[#0f4c5c]"
              />
              <span>Use sample team photo for testing when photo is missing</span>
            </label>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading student list..." />
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-500">No students match your filter.</div>
        ) : (
          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            <table className="w-full text-xs sm:text-sm min-w-[640px]">
              <thead className="bg-[#faf9f6] border-b border-stone-200 text-left text-[11px] uppercase tracking-wider text-stone-500 sticky top-0 z-10">
                <tr>
                  <th className="py-3 pl-4 pr-1 w-10 text-center">
                    <input
                      ref={headerCheckRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      className="w-4 h-4 rounded accent-[#0f4c5c] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">Student</th>
                  <th className="py-3 px-3">Adm. No</th>
                  <th className="py-3 px-3">Class / Roll</th>
                  <th className="py-3 px-3">Guardian & Phone</th>
                  <th className="py-3 px-3 text-center">Blood</th>
                  <th className="py-3 px-3 text-center">Photo</th>
                  <th className="py-3 px-4 text-right">Issue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.map((s) => {
                  const checked = selectedIds.has(s.id);
                  const hasPhoto = Boolean((s as any).photo_data);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => toggleOne(s.id)}
                      className={`cursor-pointer transition-colors ${
                        checked ? 'bg-teal-50/50 hover:bg-teal-50/80' : 'hover:bg-stone-50/80'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-1 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOne(s.id)}
                          className="w-4 h-4 rounded accent-[#0f4c5c] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <CardPhoto
                            src={(s as any).photo_data || (useTeamFallback ? TEAM_PHOTOS[previewPhotoIdx] : undefined)}
                            name={s.full_name}
                            className="w-8 h-8 rounded-lg shrink-0 text-[11px]"
                          />
                          <span className="font-bold text-stone-900 truncate max-w-[180px]">{s.full_name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-stone-600 whitespace-nowrap">{s.admission_no}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-semibold text-[#0f4c5c]">{classRoman(s.class_num)}–{s.section}</span>
                        <span className="text-stone-400 text-xs"> #{s.roll_no}</span>
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <p className="font-medium text-stone-800 truncate max-w-[160px]">{s.guardian_name}</p>
                        <p className="text-stone-400">{s.guardian_phone || '—'}</p>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge tone="rose">{s.blood_group || '—'}</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge tone={hasPhoto ? 'emerald' : 'stone'}>{hasPhoto ? 'Uploaded' : 'Initials'}</Badge>
                      </td>
                      <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openPrintPreview([s.id])}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:border-[#0f4c5c] hover:text-[#0f4c5c] text-xs font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> Issue
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PRINT-ISOLATED A4 ID CARD SHEET MODAL */}
      <Modal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={`Print ${selectedStudents.length} Student ID Card${selectedStudents.length === 1 ? '' : 's'}`}
        subtitle={`Template: ${activeMeta.name} (${activeMeta.orientation})`}
        maxWidth="max-w-5xl"
        printable
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print pb-2 border-b border-stone-200">
            <p className="text-xs text-stone-500">
              Tip: Turn on <strong>Background graphics</strong> in Chrome Print dialog for crisp colored headers.
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print / Save PDF ({selectedStudents.length})
            </button>
          </div>

          <div
            className={`grid gap-4 ${
              activeMeta.orientation === 'landscape'
                ? 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3'
            }`}
          >
            {selectedStudents.map((s) => (
              <div key={s.id} className="break-inside-avoid">
                <IdCardRenderer
                  templateId={templateId}
                  student={s}
                  school={school}
                  photoSrc={(s as any).photo_data || (useTeamFallback ? TEAM_PHOTOS[previewPhotoIdx] : undefined)}
                />
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}

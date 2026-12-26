import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Image as ImageIcon,
  Upload,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Plus,
  RefreshCw,
  FileText,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings } from '../types';
import { classRoman } from '../utils';
import { Modal, Badge } from './ui';

export interface ParsedStudentRow {
  _id: string;
  selected: boolean;
  full_name: string;
  class_num: number;
  section: string;
  stream: string;
  gender: string;
  dob: string;
  blood_group: string;
  guardian_name: string;
  guardian_phone: string;
  address: string;
  admission_no: string;
  roll_no: string;
}

type FieldKey =
  | 'full_name'
  | 'class_num'
  | 'section'
  | 'stream'
  | 'gender'
  | 'dob'
  | 'blood_group'
  | 'guardian_name'
  | 'guardian_phone'
  | 'address'
  | 'admission_no'
  | 'roll_no';

const FIELD_DEFS: { key: FieldKey; label: string; aliases: string[] }[] = [
  { key: 'full_name', label: 'Full Name *', aliases: ['full name', 'student name', 'name', 'pupil name', 'student', 'candidate'] },
  { key: 'class_num', label: 'Class (1–12)', aliases: ['class', 'std', 'standard', 'grade', 'cls'] },
  { key: 'section', label: 'Section', aliases: ['section', 'sec', 'div', 'division'] },
  { key: 'roll_no', label: 'Roll No', aliases: ['roll no', 'roll', 'sr no', 's no', 'serial'] },
  { key: 'admission_no', label: 'Admission No', aliases: ['admission no', 'adm no', 'admn no', 'reg no', 'id', 'enrollment'] },
  { key: 'guardian_name', label: 'Guardian / Father', aliases: ['guardian name', 'guardian', 'father name', 'father', 'parent name', 'parent', 'mother name'] },
  { key: 'guardian_phone', label: 'Phone / Mobile', aliases: ['phone', 'mobile', 'contact', 'guardian phone', 'mobile no', 'tel', 'number'] },
  { key: 'gender', label: 'Gender', aliases: ['gender', 'sex'] },
  { key: 'dob', label: 'Date of Birth', aliases: ['dob', 'date of birth', 'birth date', 'birthday'] },
  { key: 'stream', label: 'Stream (11–12)', aliases: ['stream', 'group', 'faculty'] },
  { key: 'blood_group', label: 'Blood Group', aliases: ['blood group', 'blood', 'bg'] },
  { key: 'address', label: 'Address', aliases: ['address', 'city', 'location', 'residence'] },
];

const ROMAN_MAP: Record<string, number> = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12,
};

function parseClassValue(raw: any, fallback: number): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const s = String(raw).trim().toLowerCase().replace(/^(class|std|grade|cls)\s*/i, '');
  if (ROMAN_MAP[s]) return ROMAN_MAP[s];
  const m = s.match(/(\d{1,2})/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) return n;
  }
  return fallback;
}

function parseGenderValue(raw: any): string {
  const s = String(raw || '').trim().toLowerCase();
  if (s.startsWith('f') || s === 'girl') return 'Female';
  if (s.startsWith('o')) return 'Other';
  return 'Male';
}

function parseDobValue(raw: any): string {
  if (!raw) return '';
  if (typeof raw === 'number' && raw > 10000 && raw < 60000) {
    // Excel serial date
    const dt = new Date(Math.round((raw - 25569) * 86400 * 1000));
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yr}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

function autoMapHeaders(headers: string[]): Record<FieldKey, string> {
  const mapping = {} as Record<FieldKey, string>;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normHeaders = headers.map((h) => ({ raw: h, key: norm(h) }));

  for (const field of FIELD_DEFS) {
    let match = normHeaders.find((h) => field.aliases.includes(h.key));
    if (!match) {
      match = normHeaders.find((h) => field.aliases.some((a) => h.key.includes(a)));
    }
    mapping[field.key] = match ? match.raw : '';
  }
  return mapping;
}

function parseOcrTextToRows(text: string, defaultClass: number, defaultSection: string): ParsedStudentRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const skipPattern = /^(sr\.?\s*no|s\.?\s*no|roll\s*no|student\s*name|admission|page\s*\d|total|school|college|register|attendance|signature|date\s*:)/i;
  const out: ParsedStudentRow[] = [];

  lines.forEach((rawLine, idx) => {
    const cleaned = rawLine.replace(/[“”"'`]/g, '').replace(/[—–]+/g, '-').trim();
    if (skipPattern.test(cleaned)) return;

    // Extract phone number (10+ digits with optional +91 / spaces)
    let phone = '';
    const phoneMatch = cleaned.match(/(?:\+91[\s-]?)?([6-9]\d{4}[\s-]?\d{5}|\d{10})/);
    if (phoneMatch) {
      phone = phoneMatch[0].replace(/\s+/g, ' ').trim();
    }
    let work = phoneMatch ? cleaned.replace(phoneMatch[0], '  ') : cleaned;

    // Extract leading roll number
    let rollNo = '';
    const rollMatch = work.match(/^(\d{1,3})[.)\s|,-]+/);
    if (rollMatch) {
      rollNo = rollMatch[1];
      work = work.slice(rollMatch[0].length).trim();
    }

    // Extract gender token
    let gender = 'Male';
    const genderMatch = work.match(/\b(female|male|girl|boy)\b/i);
    if (genderMatch) {
      gender = parseGenderValue(genderMatch[1]);
      work = work.replace(genderMatch[0], '  ');
    }

    // Extract inline class/section like "10-A" or "Class 8 B"
    let classNum = defaultClass;
    let section = defaultSection;
    const csMatch = work.match(/\b(?:class\s*)?(\d{1,2})\s*[-/]\s*([A-D])\b/i);
    if (csMatch && Number(csMatch[1]) >= 1 && Number(csMatch[1]) <= 12) {
      classNum = Number(csMatch[1]);
      section = csMatch[2].toUpperCase();
      work = work.replace(csMatch[0], '  ');
    }

    // Split remaining chunks by pipe, comma, tab, or 2+ spaces
    const chunks = work
      .split(/\s*\|\s*|\t+|,\s*|\s{2,}/)
      .map((c) => c.replace(/^[-:.\s]+|[-:.\s]+$/g, '').trim())
      .filter((c) => /[a-zA-Z]{2,}/.test(c));

    if (!chunks.length) return;
    const fullName = chunks[0];
    if (fullName.length < 2 || fullName.split(/\s+/).length > 5) return;
    const guardianName = chunks[1] || '';
    const address = chunks[2] || '';

    out.push({
      _id: `ocr-${idx}-${Date.now()}`,
      selected: true,
      full_name: fullName,
      class_num: classNum,
      section,
      stream: classNum >= 11 ? 'Science' : 'General',
      gender,
      dob: '',
      blood_group: '',
      guardian_name: guardianName,
      guardian_phone: phone,
      address,
      admission_no: '',
      roll_no: rollNo,
    });
  });

  return out;
}

export function ImportStudentsModal({
  open,
  onClose,
  school,
  onImported,
  notify,
}: {
  open: boolean;
  onClose: () => void;
  school: SchoolSettings;
  onImported: () => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [mode, setMode] = useState<'excel' | 'image'>('excel');
  const [defaultClass, setDefaultClass] = useState(1);
  const [defaultSection, setDefaultSection] = useState('A');

  // Excel state
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawExcelRows, setRawExcelRows] = useState<Record<string, any>[]>([]);
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({} as Record<FieldKey, string>);
  const [fileName, setFileName] = useState('');

  // Image OCR state
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [showRawText, setShowRawText] = useState(false);

  // Shared preview rows & import state
  const [rows, setRows] = useState<ParsedStudentRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const sections = (school.sections || 'A,B').split(',').map((s) => s.trim()).filter(Boolean);

  const resetAll = () => {
    setRows([]);
    setFileName('');
    setHeaders([]);
    setRawExcelRows([]);
    setWorkbook(null);
    setSheetNames([]);
    setImgPreview(null);
    setOcrText('');
    setOcrStatus('');
    setOcrProgress(0);
    setImportSummary(null);
  };

  const applyExcelMapping = (
    data: Record<string, any>[],
    map: Record<FieldKey, string>,
    defClass: number,
    defSec: string
  ) => {
    const mapped: ParsedStudentRow[] = data
      .map((r, i) => {
        const name = String(map.full_name ? r[map.full_name] ?? '' : '').trim();
        const cls = parseClassValue(map.class_num ? r[map.class_num] : '', defClass);
        const secRaw = String(map.section ? r[map.section] ?? '' : defSec).trim().toUpperCase();
        const streamRaw = String(map.stream ? r[map.stream] ?? '' : '').trim();
        return {
          _id: `xls-${i}-${Date.now()}`,
          selected: Boolean(name),
          full_name: name,
          class_num: cls,
          section: secRaw.slice(0, 2) || defSec,
          stream: cls >= 11 ? (streamRaw || 'Science') : 'General',
          gender: parseGenderValue(map.gender ? r[map.gender] : 'Male'),
          dob: parseDobValue(map.dob ? r[map.dob] : ''),
          blood_group: String(map.blood_group ? r[map.blood_group] ?? '' : '').trim(),
          guardian_name: String(map.guardian_name ? r[map.guardian_name] ?? '' : '').trim(),
          guardian_phone: String(map.guardian_phone ? r[map.guardian_phone] ?? '' : '').trim(),
          address: String(map.address ? r[map.address] ?? '' : '').trim(),
          admission_no: String(map.admission_no ? r[map.admission_no] ?? '' : '').trim(),
          roll_no: String(map.roll_no ? r[map.roll_no] ?? '' : '').trim(),
        };
      })
      .filter((r) => r.full_name || r.guardian_name || r.guardian_phone);
    setRows(mapped);
  };

  const loadWorkbookSheet = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    const json = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
    if (!json.length) {
      notify('error', `Sheet "${sheetName}" has no rows.`);
      return;
    }
    const cols = Object.keys(json[0]);
    const auto = autoMapHeaders(cols);
    setActiveSheet(sheetName);
    setHeaders(cols);
    setRawExcelRows(json);
    setMapping(auto);
    applyExcelMapping(json, auto, defaultClass, defaultSection);
  };

  const handleExcelFile = async (file: File) => {
    setImportSummary(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      loadWorkbookSheet(wb, wb.SheetNames[0]);
    } catch (err: any) {
      notify('error', `Could not read file: ${err.message}`);
    }
  };

  const downloadTemplate = () => {
    const sample = [
      {
        'Full Name': 'Aarav Sharma',
        Class: 5,
        Section: 'A',
        Stream: 'General',
        Gender: 'Male',
        DOB: '2016-05-14',
        'Blood Group': 'O+',
        'Guardian Name': 'Rajesh Sharma',
        'Guardian Phone': '9876543210',
        Address: 'Civil Lines, Lucknow',
        'Admission No': '',
        'Roll No': '',
      },
      {
        'Full Name': 'Ananya Verma',
        Class: 11,
        Section: 'A',
        Stream: 'Science',
        Gender: 'Female',
        DOB: '2010-08-22',
        'Blood Group': 'B+',
        'Guardian Name': 'Suresh Verma',
        'Guardian Phone': '9811122334',
        Address: 'Gomti Nagar, Lucknow',
        'Admission No': '',
        'Roll No': '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'SRMS-Student-Import-Template.xlsx');
  };

  const handleImageFile = async (file: File) => {
    setImportSummary(null);
    const reader = new FileReader();
    reader.onload = () => setImgPreview(String(reader.result));
    reader.readAsDataURL(file);
    setFileName(file.name);
    setOcrRunning(true);
    setOcrProgress(5);
    setOcrStatus('Loading OCR engine...');
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng', 1, {
        logger: (m: any) => {
          if (m.status) setOcrStatus(m.status);
          if (typeof m.progress === 'number') setOcrProgress(Math.round(m.progress * 100));
        },
      });
      const { data } = await worker.recognize(file);
      await worker.terminate();
      const text = data.text || '';
      setOcrText(text);
      const parsed = parseOcrTextToRows(text, defaultClass, defaultSection);
      setRows(parsed);
      if (parsed.length === 0) {
        setShowRawText(true);
        notify('error', 'No student rows detected automatically — review raw text below and edit.');
      } else {
        notify('success', `Extracted ${parsed.length} student rows from image. Please review before importing.`);
      }
    } catch (err: any) {
      notify('error', `Image OCR failed: ${err.message || 'Check internet connection for first-time OCR model load.'}`);
    } finally {
      setOcrRunning(false);
    }
  };

  const updateRow = (id: string, patch: Partial<ParsedStudentRow>) => {
    setRows((prev) => prev.map((r) => (r._id === id ? { ...r, ...patch } : r)));
  };

  const selectedRows = rows.filter((r) => r.selected && r.full_name.trim());

  const handleCommit = async () => {
    if (!selectedRows.length) return;
    setImporting(true);
    try {
      const res = await api<{ imported: number; skipped: number; errors: string[] }>('/api/students/bulk', {
        method: 'POST',
        body: JSON.stringify({ students: selectedRows }),
      });
      setImportSummary(res);
      notify('success', `Imported ${res.imported} students${res.skipped ? ` (${res.skipped} skipped)` : ''}`);
      onImported();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Students (Excel or Image)"
      subtitle="Upload a spreadsheet (.xlsx, .xls, .csv) or a clear photo of a student register to bulk-import records."
      maxWidth="max-w-5xl"
    >
      <div className="space-y-5 text-sm">
        {/* Mode Switch + Default Class/Sec */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200">
            <button
              type="button"
              onClick={() => { setMode('excel'); resetAll(); }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'excel' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" /> Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => { setMode('image'); resetAll(); }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'image' ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              <ImageIcon className="w-4 h-4" /> Image / Photo (OCR)
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-stone-500 font-semibold">Default Class:</span>
            <select
              value={defaultClass}
              onChange={(e) => {
                const c = Number(e.target.value);
                setDefaultClass(c);
                if (mode === 'excel' && rawExcelRows.length) applyExcelMapping(rawExcelRows, mapping, c, defaultSection);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)}</option>
              ))}
            </select>
            <select
              value={defaultSection}
              onChange={(e) => {
                const s = e.target.value;
                setDefaultSection(s);
                if (mode === 'excel' && rawExcelRows.length) applyExcelMapping(rawExcelRows, mapping, defaultClass, s);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold"
            >
              {sections.map((s) => <option key={s} value={s}>Sec {s}</option>)}
            </select>
          </div>
        </div>

        {/* Upload Zone */}
        {mode === 'excel' ? (
          <div className="rounded-2xl border-2 border-dashed border-stone-300 bg-[#faf9f6] p-6 text-center hover:border-[#0f4c5c] transition">
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleExcelFile(f);
                e.target.value = '';
              }}
            />
            <FileSpreadsheet className="w-10 h-10 text-[#0f4c5c] mx-auto mb-2" />
            <p className="font-bold text-stone-800">
              {fileName ? `Loaded: ${fileName} (${rawExcelRows.length} rows)` : 'Drop or select an Excel / CSV file'}
            </p>
            <p className="text-xs text-stone-500 mt-1">
              Supports .xlsx, .xls, and .csv. Headers like Name, Class, Section, Father Name, Phone are auto-detected.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4" /> Choose Excel / CSV
              </button>
              <button
                type="button"
                onClick={downloadTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" /> Download Sample Template
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl border-2 border-dashed border-stone-300 bg-[#faf9f6] p-5 text-center hover:border-[#0f4c5c] transition">
              <input
                ref={imgInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/bmp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImageFile(f);
                  e.target.value = '';
                }}
              />
              {imgPreview ? (
                <div className="flex flex-col sm:flex-row items-center gap-4 text-left">
                  <img
                    src={imgPreview}
                    alt="Uploaded register"
                    className="w-44 h-28 object-cover rounded-xl border border-stone-300 bg-white shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-stone-800 truncate">{fileName}</p>
                    {ocrRunning ? (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-[#0f4c5c] font-semibold">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span className="capitalize">{ocrStatus}… {ocrProgress}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
                          <div className="h-full bg-[#0f4c5c] transition-all" style={{ width: `${ocrProgress}%` }} />
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => imgInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f4c5c] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" /> Upload Another Image
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRawText((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" /> {showRawText ? 'Hide' : 'Show'} Raw OCR Text
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <ImageIcon className="w-10 h-10 text-amber-600 mx-auto mb-2" />
                  <p className="font-bold text-stone-800">Upload a photo or scan of a student list / register</p>
                  <p className="text-xs text-stone-500 mt-1 max-w-lg mx-auto">
                    Works best with clear, well-lit printed lists (e.g. one student per line: <code className="bg-stone-200/70 px-1 rounded">1. Aarav Sharma  Rajesh Sharma  9876543210</code>). You can edit every row before importing.
                  </p>
                  <button
                    type="button"
                    onClick={() => imgInputRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-4 h-4" /> Choose Image (.png, .jpg, .webp)
                  </button>
                </>
              )}
            </div>

            {showRawText && (
              <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">Raw Extracted Text (edit lines if needed, then re-parse)</span>
                  <button
                    type="button"
                    onClick={() => setRows(parseOcrTextToRows(ocrText, defaultClass, defaultSection))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0f4c5c] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Re-parse Text
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={ocrText}
                  onChange={(e) => setOcrText(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-stone-300 font-mono text-xs"
                />
              </div>
            )}
          </div>
        )}

        {/* Excel Column Mapping */}
        {mode === 'excel' && headers.length > 0 && (
          <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-600">Column Mapping</h4>
              {sheetNames.length > 1 && (
                <select
                  value={activeSheet}
                  onChange={(e) => workbook && loadWorkbookSheet(workbook, e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs bg-white font-semibold"
                >
                  {sheetNames.map((n) => <option key={n} value={n}>Sheet: {n}</option>)}
                </select>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 text-xs">
              {FIELD_DEFS.slice(0, 8).map((f) => (
                <div key={f.key}>
                  <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">{f.label}</label>
                  <select
                    value={mapping[f.key] || ''}
                    onChange={(e) => {
                      const next = { ...mapping, [f.key]: e.target.value };
                      setMapping(next);
                      applyExcelMapping(rawExcelRows, next, defaultClass, defaultSection);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-stone-300 bg-white"
                  >
                    <option value="">— Skip —</option>
                    {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Import Result Banner */}
        {importSummary && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs space-y-1">
            <p className="font-bold text-emerald-900 flex items-center gap-2 text-sm">
              <CheckCircle2 className="w-4 h-4" />
              Imported {importSummary.imported} student{importSummary.imported === 1 ? '' : 's'}
              {importSummary.skipped > 0 ? ` • ${importSummary.skipped} skipped` : ''}
            </p>
            {importSummary.errors.length > 0 && (
              <ul className="list-disc pl-5 text-amber-900 mt-1 space-y-0.5">
                {importSummary.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            )}
          </div>
        )}

        {/* Preview & Inline Edit Table */}
        {rows.length > 0 && (
          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-[#faf9f6] border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-800">Preview & Edit ({rows.length} rows)</span>
                <Badge tone="teal">{selectedRows.length} selected</Badge>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    {
                      _id: `manual-${Date.now()}`,
                      selected: true,
                      full_name: '',
                      class_num: defaultClass,
                      section: defaultSection,
                      stream: defaultClass >= 11 ? 'Science' : 'General',
                      gender: 'Male',
                      dob: '',
                      blood_group: '',
                      guardian_name: '',
                      guardian_phone: '',
                      address: '',
                      admission_no: '',
                      roll_no: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-[11px] font-semibold hover:bg-stone-50 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Row
              </button>
            </div>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-stone-50 border-b border-stone-200 text-[10px] uppercase tracking-wider text-stone-500 z-10">
                  <tr>
                    <th className="py-2 px-2.5 text-center w-8">
                      <input
                        type="checkbox"
                        checked={rows.length > 0 && rows.every((r) => r.selected)}
                        onChange={(e) => setRows((prev) => prev.map((r) => ({ ...r, selected: e.target.checked })))}
                        className="accent-[#0f4c5c]"
                      />
                    </th>
                    <th className="py-2 px-2 text-left min-w-[150px]">Student Name *</th>
                    <th className="py-2 px-1.5 text-left w-20">Class</th>
                    <th className="py-2 px-1.5 text-left w-14">Sec</th>
                    <th className="py-2 px-1.5 text-left w-20">Gender</th>
                    <th className="py-2 px-2 text-left min-w-[135px]">Guardian</th>
                    <th className="py-2 px-2 text-left w-28">Phone</th>
                    <th className="py-2 px-2 text-center w-10">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map((r) => (
                    <tr key={r._id} className={!r.selected ? 'opacity-45 bg-stone-50' : ''}>
                      <td className="py-1.5 px-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) => updateRow(r._id, { selected: e.target.checked })}
                          className="accent-[#0f4c5c]"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={r.full_name}
                          onChange={(e) => updateRow(r._id, { full_name: e.target.value })}
                          placeholder="Student name"
                          className={`w-full px-2 py-1 rounded border text-xs ${
                            !r.full_name.trim() ? 'border-rose-400 bg-rose-50' : 'border-stone-200'
                          }`}
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <select
                          value={r.class_num}
                          onChange={(e) => updateRow(r._id, { class_num: Number(e.target.value) })}
                          className="w-full px-1 py-1 rounded border border-stone-200 bg-white"
                        >
                          {Array.from({ length: 12 }, (_, i) => (
                            <option key={i + 1} value={i + 1}>{i + 1}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-1.5">
                        <input
                          value={r.section}
                          onChange={(e) => updateRow(r._id, { section: e.target.value.toUpperCase().slice(0, 2) })}
                          className="w-full px-1.5 py-1 rounded border border-stone-200 text-center"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <select
                          value={r.gender}
                          onChange={(e) => updateRow(r._id, { gender: e.target.value })}
                          className="w-full px-1 py-1 rounded border border-stone-200 bg-white"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={r.guardian_name}
                          onChange={(e) => updateRow(r._id, { guardian_name: e.target.value })}
                          placeholder="Parent / Guardian"
                          className="w-full px-2 py-1 rounded border border-stone-200"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={r.guardian_phone}
                          onChange={(e) => updateRow(r._id, { guardian_phone: e.target.value })}
                          placeholder="Mobile"
                          className="w-full px-2 py-1 rounded border border-stone-200 font-mono"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((x) => x._id !== r._id))}
                          className="p-1 rounded text-stone-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-amber-50/60 border-t border-amber-200/70 flex items-center gap-2 text-[11px] text-amber-900">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Blank Admission No. and Roll No. are auto-generated cleanly. Duplicate Admission Numbers are skipped safely.</span>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={importing || selectedRows.length === 0}
            onClick={handleCommit}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{importing ? 'Importing...' : `Import ${selectedRows.length} Student${selectedRows.length === 1 ? '' : 's'}`}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

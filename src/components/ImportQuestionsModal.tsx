import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Image as ImageIcon,
  FileText,
  Upload,
  Download,
  Loader2,
  Trash2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api';
import { Modal, Badge } from './ui';

interface DraftQuestion {
  _id: string;
  selected: boolean;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  marks: number;
  explanation: string;
}

type FieldKey =
  | 'question_text'
  | 'option_a'
  | 'option_b'
  | 'option_c'
  | 'option_d'
  | 'correct_option'
  | 'marks'
  | 'explanation';

const FIELD_DEFS: { key: FieldKey; label: string; aliases: string[] }[] = [
  { key: 'question_text', label: 'Question *', aliases: ['question', 'question text', 'q', 'query', 'problem', 'prompt'] },
  { key: 'option_a', label: 'Option A *', aliases: ['option a', 'opt a', 'a', 'choice a'] },
  { key: 'option_b', label: 'Option B *', aliases: ['option b', 'opt b', 'b', 'choice b'] },
  { key: 'option_c', label: 'Option C', aliases: ['option c', 'opt c', 'c', 'choice c'] },
  { key: 'option_d', label: 'Option D', aliases: ['option d', 'opt d', 'd', 'choice d'] },
  { key: 'correct_option', label: 'Correct Answer', aliases: ['correct', 'correct answer', 'answer', 'ans', 'key', 'correct option'] },
  { key: 'marks', label: 'Marks', aliases: ['marks', 'mark', 'points', 'score'] },
  { key: 'explanation', label: 'Explanation', aliases: ['explanation', 'hint', 'solution', 'note', 'reason'] },
];

function normalizeCorrect(raw: any, a: string, b: string, c: string, d: string): 'A' | 'B' | 'C' | 'D' {
  const s = String(raw ?? '').trim();
  if (!s) return 'A';
  const upper = s.toUpperCase().replace(/^OPTION\s*/i, '').replace(/[().:\s]+$/g, '');
  if (['A', 'B', 'C', 'D'].includes(upper)) return upper as 'A' | 'B' | 'C' | 'D';
  const letter = upper.match(/^([ABCD])[).:\s-]/);
  if (letter) return letter[1] as 'A' | 'B' | 'C' | 'D';
  // Match by option text
  const lower = s.toLowerCase();
  if (a && a.toLowerCase() === lower) return 'A';
  if (b && b.toLowerCase() === lower) return 'B';
  if (c && c.toLowerCase() === lower) return 'C';
  if (d && d.toLowerCase() === lower) return 'D';
  return 'A';
}

function autoMapHeaders(headers: string[]): Record<FieldKey, string> {
  const map = {} as Record<FieldKey, string>;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const nh = headers.map((h) => ({ raw: h, key: norm(h) }));
  for (const f of FIELD_DEFS) {
    let hit = nh.find((h) => f.aliases.includes(h.key));
    if (!hit) hit = nh.find((h) => f.aliases.some((al) => al.length >= 3 && h.key.includes(al)));
    map[f.key] = hit ? hit.raw : '';
  }
  return map;
}

// Parses BOTH pipe-delimited lines AND multi-line printed exam sheets (Q1... A)... B)... C)... D)... Ans: B)
function parseQuestionText(raw: string): DraftQuestion[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];

  // 1. Check pipe-separated format first
  const pipeLines = lines.filter((l) => l.split('|').length >= 3);
  if (pipeLines.length >= 1 && pipeLines.length >= lines.length * 0.5) {
    return pipeLines.map((line, i) => {
      const p = line.split('|').map((x) => x.trim());
      const a = p[1] || '';
      const b = p[2] || '';
      const c = p[3] || '';
      const d = p[4] || '';
      return {
        _id: `pipe-${i}-${Date.now()}`,
        selected: Boolean(p[0] && a && b),
        question_text: p[0] || '',
        option_a: a,
        option_b: b,
        option_c: c || '—',
        option_d: d || '—',
        correct_option: normalizeCorrect(p[5], a, b, c, d),
        marks: Number(p[6]) > 0 ? Number(p[6]) : 1,
        explanation: p[7] || '',
      };
    });
  }

  // 2. Smart multi-line OCR / printed question paper parser
  const parsed: DraftQuestion[] = [];
  let cur: DraftQuestion | null = null;

  const pushCur = () => {
    if (cur && cur.question_text.trim()) {
      parsed.push({
        ...cur,
        option_a: cur.option_a || 'Option A',
        option_b: cur.option_b || 'Option B',
        option_c: cur.option_c || 'Option C',
        option_d: cur.option_d || 'Option D',
        selected: Boolean(cur.question_text && cur.option_a && cur.option_b),
      });
    }
    cur = null;
  };

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/[“”]/g, '"').replace(/[’]/g, "'");

    // Answer line: "Ans: B" / "Answer: (C)" / "Correct: A"
    const ansMatch = line.match(/^(?:ans(?:wer)?|correct(?:\s*option|\s*answer)?)\s*[:=-]?\s*\(?([a-dA-D])\)?/i);
    if (ansMatch && cur) {
      cur.correct_option = ansMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
      continue;
    }

    // Explanation line
    const expMatch = line.match(/^(?:exp(?:lanation)?|hint|sol(?:ution)?)\s*[:=-]\s*(.+)/i);
    if (expMatch && cur) {
      cur.explanation = expMatch[1].trim();
      continue;
    }

    // Inline options on one line e.g. "(A) 2  (B) 3  (C) 4  (D) 5" or "A. 2 B. 3 C. 4 D. 5"
    const inlineMatches = [...line.matchAll(/(?:^|\s)\(?([a-dA-D])[).:]\s+([^\n(]+?)(?=(?:\s+\(?[a-dA-D][).:]\s)|$)/g)];
    if (inlineMatches.length >= 2 && cur) {
      for (const m of inlineMatches) {
        const key = `option_${m[1].toLowerCase()}` as 'option_a' | 'option_b' | 'option_c' | 'option_d';
        cur[key] = m[2].trim();
      }
      continue;
    }

    // Single option line: "A. text" / "(a) text" / "A) text"
    const optMatch = line.match(/^\(?([a-dA-D])[).:]\s+(.+)/);
    if (optMatch && cur) {
      const key = `option_${optMatch[1].toLowerCase()}` as 'option_a' | 'option_b' | 'option_c' | 'option_d';
      cur[key] = optMatch[2].trim();
      continue;
    }

    // Question start: "Q1. ..." / "1. ..." / "1) ..." / "Q.1 ..."
    const qMatch = line.match(/^(?:Q(?:uestion)?\.?\s*)?\d{1,3}[.):]\s+(.+)/i);
    if (qMatch) {
      pushCur();
      cur = {
        _id: `q-${parsed.length}-${Date.now()}-${i}`,
        selected: true,
        question_text: qMatch[1].trim(),
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_option: 'A',
        marks: 1,
        explanation: '',
      };
      continue;
    }

    // Fallback: start a new question if none active, else append to current question text
    if (!cur) {
      cur = {
        _id: `q-${parsed.length}-${Date.now()}-${i}`,
        selected: true,
        question_text: line,
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_option: 'A',
        marks: 1,
        explanation: '',
      };
    } else if (!cur.option_a) {
      cur.question_text = `${cur.question_text} ${line}`.trim();
    }
  }
  pushCur();
  return parsed;
}

export function ImportQuestionsModal({
  open,
  onClose,
  testId,
  testTitle,
  onImported,
  notify,
}: {
  open: boolean;
  onClose: () => void;
  testId: number;
  testTitle: string;
  onImported: () => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [mode, setMode] = useState<'excel' | 'image' | 'paste'>('excel');

  // Excel state
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawExcel, setRawExcel] = useState<Record<string, any>[]>([]);
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({} as Record<FieldKey, string>);
  const [fileName, setFileName] = useState('');

  // Image OCR state
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [rawText, setRawText] = useState('');
  const [showRaw, setShowRaw] = useState(false);

  // Paste state
  const [pasteInput, setPasteInput] = useState('');

  // Shared preview rows
  const [rows, setRows] = useState<DraftQuestion[]>([]);
  const [saving, setSaving] = useState(false);

  const excelRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setRows([]);
    setFileName('');
    setHeaders([]);
    setRawExcel([]);
    setWorkbook(null);
    setSheetNames([]);
    setImgPreview(null);
    setRawText('');
    setOcrStatus('');
    setOcrProgress(0);
    setShowRaw(false);
  };

  const applyExcelMap = (data: Record<string, any>[], map: Record<FieldKey, string>) => {
    const out: DraftQuestion[] = data
      .map((r, i) => {
        const q = String(map.question_text ? r[map.question_text] ?? '' : '').trim();
        const a = String(map.option_a ? r[map.option_a] ?? '' : '').trim();
        const b = String(map.option_b ? r[map.option_b] ?? '' : '').trim();
        const c = String(map.option_c ? r[map.option_c] ?? '' : '').trim();
        const d = String(map.option_d ? r[map.option_d] ?? '' : '').trim();
        const marksRaw = Number(map.marks ? r[map.marks] : 1);
        return {
          _id: `xlsq-${i}-${Date.now()}`,
          selected: Boolean(q && a && b),
          question_text: q,
          option_a: a,
          option_b: b,
          option_c: c || '—',
          option_d: d || '—',
          correct_option: normalizeCorrect(map.correct_option ? r[map.correct_option] : 'A', a, b, c, d),
          marks: Number.isFinite(marksRaw) && marksRaw > 0 ? marksRaw : 1,
          explanation: String(map.explanation ? r[map.explanation] ?? '' : '').trim(),
        };
      })
      .filter((x) => x.question_text);
    setRows(out);
  };

  const loadSheet = (wb: XLSX.WorkBook, name: string) => {
    const json = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[name], { defval: '' });
    if (!json.length) {
      notify('error', `Sheet "${name}" is empty.`);
      return;
    }
    const cols = Object.keys(json[0]);
    const auto = autoMapHeaders(cols);
    setActiveSheet(name);
    setHeaders(cols);
    setRawExcel(json);
    setMapping(auto);
    applyExcelMap(json, auto);
  };

  const handleExcel = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      loadSheet(wb, wb.SheetNames[0]);
    } catch (err: any) {
      notify('error', `Could not read Excel/CSV: ${err.message}`);
    }
  };

  const downloadTemplate = () => {
    const sample = [
      {
        Question: 'What is the capital of India?',
        'Option A': 'Mumbai',
        'Option B': 'New Delhi',
        'Option C': 'Kolkata',
        'Option D': 'Chennai',
        'Correct Answer': 'B',
        Marks: 1,
        Explanation: 'New Delhi is the capital city of India.',
      },
      {
        Question: 'Which planet is known as the Red Planet?',
        'Option A': 'Earth',
        'Option B': 'Venus',
        'Option C': 'Mars',
        'Option D': 'Jupiter',
        'Correct Answer': 'C',
        Marks: 1,
        Explanation: 'Iron oxide on Mars gives it a reddish appearance.',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Questions');
    XLSX.writeFile(wb, 'SRMS-MCQ-Questions-Template.xlsx');
  };

  const handleImage = async (file: File) => {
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
      setRawText(text);
      const parsed = parseQuestionText(text);
      setRows(parsed);
      if (!parsed.length) {
        setShowRaw(true);
        notify('error', 'Could not auto-detect questions — edit raw OCR text below and click Re-parse.');
      } else {
        notify('success', `Extracted ${parsed.length} question(s) from image. Please review & pick correct answers.`);
      }
    } catch (err: any) {
      notify('error', `OCR failed: ${err.message}`);
    } finally {
      setOcrRunning(false);
    }
  };

  const updateRow = (id: string, patch: Partial<DraftQuestion>) => {
    setRows((prev) => prev.map((r) => (r._id === id ? { ...r, ...patch } : r)));
  };

  const selectedRows = rows.filter((r) => r.selected && r.question_text.trim() && r.option_a.trim() && r.option_b.trim());

  const handleCommit = async () => {
    if (!selectedRows.length) return;
    setSaving(true);
    try {
      const res = await api<{ added: number }>(`/api/live-tests/${testId}/questions/bulk`, {
        method: 'POST',
        body: JSON.stringify({ questions: selectedRows }),
      });
      notify('success', `Added ${res.added} question${res.added === 1 ? '' : 's'} to ${testTitle}`);
      onImported();
      onClose();
      reset();
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk Import Questions"
      subtitle={`Add multiple MCQs to "${testTitle}" via Excel/CSV, Photo OCR, or Paste Text.`}
      maxWidth="max-w-5xl"
    >
      <div className="space-y-4 text-sm">
        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200 flex-wrap">
          {[
            ['excel', 'Excel / CSV', FileSpreadsheet],
            ['image', 'Image / Photo (OCR)', ImageIcon],
            ['paste', 'Paste Text', FileText],
          ].map(([id, label, Icon]: any) => (
            <button
              key={id}
              type="button"
              onClick={() => { setMode(id); reset(); }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === id ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        {/* EXCEL / CSV */}
        {mode === 'excel' && (
          <div className="space-y-3">
            <div className="rounded-2xl border-2 border-dashed border-stone-300 bg-[#faf9f6] p-6 text-center hover:border-[#0f4c5c] transition">
              <input
                ref={excelRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleExcel(f);
                  e.target.value = '';
                }}
              />
              <FileSpreadsheet className="w-9 h-9 text-[#0f4c5c] mx-auto mb-2" />
              <p className="font-bold text-stone-800">
                {fileName ? `Loaded: ${fileName} (${rawExcel.length} rows)` : 'Upload an Excel (.xlsx, .xls) or CSV file'}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Auto-detects columns: Question, Option A–D, Correct Answer, Marks, Explanation.
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => excelRef.current?.click()}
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

            {headers.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-600">Column Mapping</span>
                  {sheetNames.length > 1 && (
                    <select
                      value={activeSheet}
                      onChange={(e) => workbook && loadSheet(workbook, e.target.value)}
                      className="px-2 py-1 rounded-lg border border-stone-300 text-xs bg-white font-semibold"
                    >
                      {sheetNames.map((s) => <option key={s} value={s}>Sheet: {s}</option>)}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {FIELD_DEFS.map((f) => (
                    <div key={f.key}>
                      <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">{f.label}</label>
                      <select
                        value={mapping[f.key] || ''}
                        onChange={(e) => {
                          const next = { ...mapping, [f.key]: e.target.value };
                          setMapping(next);
                          applyExcelMap(rawExcel, next);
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
          </div>
        )}

        {/* IMAGE / OCR */}
        {mode === 'image' && (
          <div className="space-y-3">
            <div className="rounded-2xl border-2 border-dashed border-stone-300 bg-[#faf9f6] p-5 text-center hover:border-[#0f4c5c] transition">
              <input
                ref={imgRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/bmp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImage(f);
                  e.target.value = '';
                }}
              />
              {imgPreview ? (
                <div className="flex flex-col sm:flex-row items-center gap-4 text-left">
                  <img
                    src={imgPreview}
                    alt="Question paper"
                    className="w-48 h-32 object-cover rounded-xl border border-stone-300 bg-white shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-stone-800 truncate">{fileName}</p>
                    {ocrRunning ? (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#0f4c5c]">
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
                          onClick={() => imgRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f4c5c] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" /> Upload Another Image
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRaw((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" /> {showRaw ? 'Hide' : 'Edit'} Raw OCR Text
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <ImageIcon className="w-9 h-9 text-amber-600 mx-auto mb-2" />
                  <p className="font-bold text-stone-800">Upload a photo or scan of a printed MCQ question paper</p>
                  <p className="text-xs text-stone-500 mt-1 max-w-xl mx-auto">
                    Detects numbered questions (<code className="bg-stone-200/70 px-1 rounded">1. ...</code> / <code className="bg-stone-200/70 px-1 rounded">Q1. ...</code>), options (<code className="bg-stone-200/70 px-1 rounded">A) B) C) D)</code>), and <code className="bg-stone-200/70 px-1 rounded">Ans: B</code>. You can review & fix any option before saving.
                  </p>
                  <button
                    type="button"
                    onClick={() => imgRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-4 h-4" /> Choose Image (.png, .jpg, .webp)
                  </button>
                </>
              )}
            </div>

            {showRaw && (
              <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">Raw OCR Text (fix lines if needed, then re-parse)</span>
                  <button
                    type="button"
                    onClick={() => setRows(parseQuestionText(rawText))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0f4c5c] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Re-parse Questions
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-stone-300 font-mono text-xs"
                />
              </div>
            )}
          </div>
        )}

        {/* PASTE TEXT */}
        {mode === 'paste' && (
          <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-2.5">
            <p className="text-xs text-stone-600">
              Paste <strong>pipe format</strong> (<code className="bg-stone-100 px-1 rounded">Question | A | B | C | D | Answer | Marks</code>) <strong>OR</strong> standard question paper format (<code className="bg-stone-100 px-1 rounded">1. ... A) ... B) ... Ans: B</code>):
            </p>
            <textarea
              rows={6}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder={`1. What is the value of 5 × 6?\nA) 25\nB) 30\nC) 35\nD) 40\nAns: B\n\nCapital of India? | Mumbai | New Delhi | Kolkata | Chennai | B | 1`}
              className="w-full p-3 rounded-xl border border-stone-300 font-mono text-xs"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const p = parseQuestionText(pasteInput);
                  setRows(p);
                  if (!p.length) notify('error', 'No questions detected in pasted text.');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0f4c5c] text-white text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Parse Questions
              </button>
            </div>
          </div>
        )}

        {/* Shared Editable Preview Cards */}
        {rows.length > 0 && (
          <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-[#faf9f6] border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-800">Review & Edit Questions ({rows.length})</span>
                <Badge tone="teal">{selectedRows.length} ready</Badge>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    {
                      _id: `manual-${Date.now()}`,
                      selected: true,
                      question_text: '',
                      option_a: '',
                      option_b: '',
                      option_c: '',
                      option_d: '',
                      correct_option: 'A',
                      marks: 1,
                      explanation: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Add Blank Row
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-stone-100 p-3 space-y-2.5 bg-stone-50/40">
              {rows.map((r, idx) => (
                <div
                  key={r._id}
                  className={`rounded-xl border bg-white p-3 space-y-2 text-xs ${
                    r.selected ? 'border-stone-200' : 'border-stone-200 opacity-50'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={r.selected}
                      onChange={(e) => updateRow(r._id, { selected: e.target.checked })}
                      className="accent-[#0f4c5c] mt-1.5"
                    />
                    <span className="font-bold text-[#0f4c5c] mt-1 shrink-0">Q{idx + 1}.</span>
                    <input
                      value={r.question_text}
                      onChange={(e) => updateRow(r._id, { question_text: e.target.value })}
                      placeholder="Question text..."
                      className={`flex-1 px-2.5 py-1 rounded-lg border font-semibold ${
                        !r.question_text.trim() ? 'border-rose-400 bg-rose-50' : 'border-stone-200'
                      }`}
                    />
                    <select
                      value={r.correct_option}
                      onChange={(e) => updateRow(r._id, { correct_option: e.target.value as any })}
                      title="Correct Answer"
                      className="px-2 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 font-bold"
                    >
                      <option value="A">Ans: A</option>
                      <option value="B">Ans: B</option>
                      <option value="C">Ans: C</option>
                      <option value="D">Ans: D</option>
                    </select>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={r.marks}
                      onChange={(e) => updateRow(r._id, { marks: Number(e.target.value) || 1 })}
                      title="Marks"
                      className="w-14 px-2 py-1 rounded-lg border border-stone-200 text-center font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((x) => x._id !== r._id))}
                      className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pl-6">
                    {(['a', 'b', 'c', 'd'] as const).map((k) => {
                      const opt = k.toUpperCase();
                      const isAns = r.correct_option === opt;
                      return (
                        <input
                          key={k}
                          value={r[`option_${k}`]}
                          onChange={(e) => updateRow(r._id, { [`option_${k}`]: e.target.value } as any)}
                          placeholder={`Option ${opt}`}
                          className={`px-2 py-1 rounded-lg border ${
                            isAns ? 'border-emerald-400 bg-emerald-50/40 font-semibold' : 'border-stone-200'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || selectedRows.length === 0}
            onClick={handleCommit}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{saving ? 'Adding...' : `Import ${selectedRows.length} Question${selectedRows.length === 1 ? '' : 's'}`}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

import React, { useEffect, useState, useCallback } from 'react';
import {
  FileBadge,
  IdCard,
  Printer,
  GraduationCap,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../api';
import { SchoolSettings, Student } from '../types';
import { classRoman, formatDate, getInitials } from '../utils';
import { Badge, LoadingState } from '../components/ui';

export function DocumentsPage({
  school,
  notify,
}: {
  school: SchoolSettings;
  notify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [tab, setTab] = useState<'certificates' | 'ids' | 'history'>('certificates');
  const [students, setStudents] = useState<Student[]>([]);
  const [classFilter, setClassFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Certificate generator state
  const [certType, setCertType] = useState<'bonafide' | 'tc' | 'character'>('bonafide');
  const [selectedStudentId, setSelectedStudentId] = useState<number>(0);
  const [reason, setReason] = useState('Passport / Scholarship Application');
  const [conduct, setConduct] = useState('Very Good');
  const [issuedCert, setIssuedCert] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);

  const logo = school.school_logo_data;

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const qs = classFilter === 'all' ? 'status=active' : `status=active&classNum=${classFilter}`;
      const rows = await api<Student[]>(`/api/students?${qs}`);
      setStudents(rows);
      if (rows.length && !selectedStudentId) setSelectedStudentId(rows[0].id);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [classFilter, selectedStudentId, notify]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    if (tab === 'history') {
      api('/api/certificates').then(setHistory).catch(() => {});
    }
  }, [tab]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) || students[0] || null;

  const issueCertificate = async () => {
    if (!selectedStudent) return;
    try {
      const res = await api('/api/certificates', {
        method: 'POST',
        body: JSON.stringify({ cert_type: certType, student_id: selectedStudent.id, reason, conduct }),
      });
      setIssuedCert(res.certificate);
      notify('success', `Issued ${res.certificate.cert_no} for ${selectedStudent.full_name}`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const certHeading =
    certType === 'tc' ? 'Transfer Certificate (T.C.)' :
    certType === 'character' ? 'Character Certificate' : 'Bonafide Certificate';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 font-display">Documents, Certificates & ID Cards</h1>
          <p className="text-sm text-stone-500">Print official Bonafide / TC / Character Certificates and bulk A4 Student ID Card sheets.</p>
        </div>
        <div className="inline-flex rounded-xl bg-stone-200/70 p-1">
          {[
            ['certificates', 'Certificates', FileBadge],
            ['ids', 'Bulk ID Cards', IdCard],
            ['history', 'Issued Register', CheckCircle2],
          ].map(([id, label, Icon]: any) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === id ? 'bg-white text-[#0f4c5c] shadow-sm' : 'text-stone-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* CERTIFICATES TAB */}
      {tab === 'certificates' && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
          {/* Controls */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 text-sm no-print">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Certificate Type</label>
              <select value={certType} onChange={(e) => { setCertType(e.target.value as any); setIssuedCert(null); }} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white font-semibold">
                <option value="bonafide">Bonafide Certificate</option>
                <option value="tc">Transfer Certificate (TC)</option>
                <option value="character">Character Certificate</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Select Student</label>
              <select value={selectedStudentId} onChange={(e) => { setSelectedStudentId(Number(e.target.value)); setIssuedCert(null); }} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({classRoman(s.class_num)}-{s.section})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Purpose / Reason</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-300" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Conduct</label>
              <select value={conduct} onChange={(e) => setConduct(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white">
                <option>Exemplary</option><option>Very Good</option><option>Good</option><option>Satisfactory</option>
              </select>
            </div>
            <button
              onClick={issueCertificate}
              disabled={!selectedStudent}
              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Generate Official Cert No.
            </button>
            <button
              onClick={() => window.print()}
              disabled={!selectedStudent}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" /> Print / Save PDF
            </button>
          </div>

          {/* Printable Certificate Preview */}
          <div className="xl:col-span-3">
            {!selectedStudent ? (
              <div className="bg-white rounded-2xl border border-stone-200 py-16 text-center text-sm text-stone-500">
                Add or select a student to preview official certificates.
              </div>
            ) : (
              <div className="print-sheet bg-white rounded-2xl border-2 border-[#0f4c5c]/25 p-6 sm:p-10 shadow-sm">
                <div className="border-4 border-double border-[#0f4c5c] rounded-lg p-8 sm:p-12 space-y-7">
                  {/* Letterhead */}
                  <div className="text-center border-b-2 border-amber-600/60 pb-5">
                    {logo ? (
                      <img src={logo} alt="School Logo" className="w-16 h-16 object-contain mx-auto mb-2" />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-[#0f4c5c] text-amber-300 flex items-center justify-center mx-auto mb-2">
                        <GraduationCap className="w-8 h-8" />
                      </div>
                    )}
                    <h2 className="font-serif-doc text-3xl font-bold text-[#0f4c5c] uppercase tracking-wide">
                      {school.school_name}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">{school.address}</p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Ph: {school.phone} • {school.email} • Affiliation: {school.affiliation_code}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono text-stone-600">
                    <span>Cert No: <strong>{issuedCert?.cert_no || 'DRAFT-PREVIEW'}</strong></span>
                    <span>Date: <strong>{formatDate(new Date().toISOString().slice(0, 10))}</strong></span>
                  </div>

                  <div className="text-center">
                    <span className="inline-block px-6 py-1.5 rounded-full bg-[#0f4c5c] text-amber-200 font-serif-doc text-sm font-bold uppercase tracking-widest">
                      {certHeading}
                    </span>
                  </div>

                  {/* Body */}
                  <div className="font-serif-doc text-stone-800 leading-[2.1] text-sm sm:text-base text-justify">
                    {certType === 'bonafide' && (
                      <p>
                        This is to certify that <strong>{selectedStudent.full_name}</strong>, Son/Daughter of <strong>{selectedStudent.guardian_name}</strong>, bearing Admission No. <strong className="font-mono">{selectedStudent.admission_no}</strong>, is a bonafide student of this institution studying in <strong>Class {classRoman(selectedStudent.class_num)}–{selectedStudent.section}</strong> (Roll No. {selectedStudent.roll_no}) during the academic session <strong>{school.academic_year}</strong>. As per school records, his/her Date of Birth is <strong>{formatDate(selectedStudent.dob)}</strong>. This certificate is issued upon request for <em>{reason || 'official purpose'}</em>.
                      </p>
                    )}
                    {certType === 'character' && (
                      <p>
                        This is to certify that <strong>{selectedStudent.full_name}</strong>, Son/Daughter of <strong>{selectedStudent.guardian_name}</strong> (Admission No. <strong className="font-mono">{selectedStudent.admission_no}</strong>), has been a student of <strong>Class {classRoman(selectedStudent.class_num)}–{selectedStudent.section}</strong> at {school.school_name}. During his/her stay in the school, his/her conduct and moral character have been found to be <strong>{conduct}</strong>. We wish him/her every success in future endeavours.
                      </p>
                    )}
                    {certType === 'tc' && (
                      <div className="space-y-4">
                        <p>
                          Certified that the following particulars of <strong>{selectedStudent.full_name}</strong> are true and correct as recorded in the Admission Register of <strong>{school.school_name}</strong>:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-sm bg-[#faf9f6] border border-stone-200 p-4 rounded-lg font-sans leading-normal">
                          <div><span className="text-stone-500">1. Admission No:</span> <strong className="font-mono">{selectedStudent.admission_no}</strong></div>
                          <div><span className="text-stone-500">2. Guardian Name:</span> <strong>{selectedStudent.guardian_name}</strong></div>
                          <div><span className="text-stone-500">3. Date of Birth:</span> <strong>{formatDate(selectedStudent.dob)}</strong></div>
                          <div><span className="text-stone-500">4. Class Last Studied:</span> <strong>Class {classRoman(selectedStudent.class_num)}–{selectedStudent.section}</strong></div>
                          <div><span className="text-stone-500">5. Admission Date:</span> <strong>{formatDate(selectedStudent.admission_date)}</strong></div>
                          <div><span className="text-stone-500">6. General Conduct:</span> <strong>{conduct}</strong></div>
                          <div className="sm:col-span-2"><span className="text-stone-500">7. Reason for Leaving:</span> <strong>{reason || 'Guardian Request'}</strong></div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Signatures */}
                  <div className="grid grid-cols-3 gap-6 pt-16 text-center text-xs">
                    <div>
                      <div className="border-t border-stone-400 pt-1.5 font-semibold text-stone-700">Office Clerk</div>
                      <p className="text-[10px] text-stone-400">Prepared By</p>
                    </div>
                    <div>
                      <div className="w-20 h-20 rounded-full border border-dashed border-stone-300 mx-auto -mt-12 flex items-center justify-center text-[9px] text-stone-300 uppercase">
                        School Seal
                      </div>
                    </div>
                    <div>
                      <div className="border-t border-stone-400 pt-1.5 font-bold text-[#0f4c5c]">{school.principal_name}</div>
                      <p className="text-[10px] text-stone-500">Principal</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BULK ID CARDS TAB */}
      {tab === 'ids' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-3">
              <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white font-semibold">
                <option value="all">All Active Students ({students.length})</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>Class {classRoman(i + 1)}</option>
                ))}
              </select>
            </div>
            <button
              onClick={() => window.print()}
              disabled={!students.length}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f4c5c] hover:bg-[#0c3f4d] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" /> Print A4 ID Card Sheet ({students.length})
            </button>
          </div>

          {loading ? (
            <LoadingState label="Generating ID cards..." />
          ) : students.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 py-14 text-center text-sm text-stone-500">
              No students found for ID cards.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 print:grid-cols-2 print:gap-3">
              {students.map((s) => (
                <div key={s.id} className="bg-white rounded-xl border-2 border-[#0f4c5c]/80 overflow-hidden shadow-sm break-inside-avoid">
                  <div className="bg-[#0f4c5c] text-white px-3 py-2.5 flex items-center gap-2">
                    {logo ? (
                      <img src={logo} alt="" className="w-7 h-7 rounded bg-white p-0.5 object-contain shrink-0" />
                    ) : (
                      <div className="w-7 h-7 rounded bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                        <GraduationCap className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 leading-tight">
                      <p className="font-bold text-[11px] truncate">{school.school_name}</p>
                      <p className="text-[9px] text-amber-200 uppercase tracking-wider">Identity Card • {school.academic_year}</p>
                    </div>
                  </div>
                  <div className="p-3.5 text-center space-y-2">
                    {(s as any).photo_data ? (
                      <img
                        src={(s as any).photo_data}
                        alt={s.full_name}
                        className="w-16 h-16 rounded-xl object-cover mx-auto border-2 border-[#0f4c5c]/20"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-teal-50 border-2 border-teal-200 text-[#0f4c5c] font-bold text-lg flex items-center justify-center mx-auto">
                        {getInitials(s.full_name)}
                      </div>
                    )}
                    <div>
                      <p className="font-bold text-stone-900 text-sm leading-tight">{s.full_name}</p>
                      <p className="text-[11px] font-semibold text-[#0f4c5c]">
                        Class {classRoman(s.class_num)}–{s.section} • Roll #{s.roll_no}
                      </p>
                    </div>
                    <div className="text-[10px] text-left bg-[#faf9f6] border border-stone-200 rounded-lg p-2 space-y-0.5 text-stone-700">
                      <p><span className="text-stone-400">Adm No:</span> <strong className="font-mono">{s.admission_no}</strong></p>
                      <p><span className="text-stone-400">Guardian:</span> <strong>{s.guardian_name}</strong></p>
                      <p><span className="text-stone-400">Phone:</span> <strong>{s.guardian_phone || '—'}</strong></p>
                      <p><span className="text-stone-400">Blood Grp:</span> <strong>{s.blood_group || '—'}</strong></p>
                    </div>
                  </div>
                  <div className="bg-amber-50 border-t border-amber-200/70 px-3 py-1.5 text-center text-[9px] text-amber-900 font-semibold">
                    {school.phone || school.address || 'Principal Authorized'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          {history.length === 0 ? (
            <div className="py-14 text-center text-sm text-stone-500">No certificates issued yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#faf9f6] border-b border-stone-200 text-[11px] uppercase text-stone-500">
                  <tr>
                    <th className="py-3 px-4 text-left">Cert No</th>
                    <th className="py-3 px-3 text-left">Type</th>
                    <th className="py-3 px-3 text-left">Student</th>
                    <th className="py-3 px-3 text-left">Class</th>
                    <th className="py-3 px-3 text-left">Issued By</th>
                    <th className="py-3 px-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="py-3 px-4 font-mono text-xs font-bold text-[#0f4c5c]">{h.cert_no}</td>
                      <td className="py-3 px-3"><Badge tone="teal">{h.cert_type.toUpperCase()}</Badge></td>
                      <td className="py-3 px-3 font-semibold">{h.student_name}</td>
                      <td className="py-3 px-3">{h.class_label}</td>
                      <td className="py-3 px-3 text-xs text-stone-500">{h.issued_by}</td>
                      <td className="py-3 px-4 text-right text-xs text-stone-500">{formatDate(h.issued_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { Language, SchoolRecord, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import {
  buildBulkStudentCsvTemplate,
  parseAndValidateBulkStudents,
} from '../utils/bulkStudentImport';

interface BulkStudentImportModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  school: SchoolRecord;
  existingStudents: StudentRecord[];
  onImportStudents: (students: StudentRecord[]) => void;
}

export const BulkStudentImportModal: React.FC<BulkStudentImportModalProps> = ({
  open,
  onClose,
  lang,
  school,
  existingStudents,
  onImportStudents,
}) => {
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(
    () =>
      parseAndValidateBulkStudents({
        rawText,
        school,
        existingStudents,
      }),
    [rawText, school, existingStudents]
  );

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDownloadTemplate = () => {
    const defaultClass = school?.approvedClasses?.[0] || 'Class 5';
    const csvContent = buildBulkStudentCsvTemplate(defaultClass);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student_import_template_${school.code || school.id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConfirmImport = () => {
    if (parsed.validStudents.length === 0) return;
    onImportStudents(parsed.validStudents);
    setRawText('');
    setFileName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={b('বাল্ক শিক্ষার্থী ইম্পোর্ট', 'Bulk Student Import', lang)}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {b('বাল্ক শিক্ষার্থী তালিকা ইম্পোর্ট (CSV / JSON)', 'Bulk Student List Import (CSV / JSON)', lang)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {b(
                  'CSV বা JSON ফাইল আপলোড করুন অথবা কলামসহ তালিকা পেস্ট করুন — প্রয়োজনীয় ফিল্ড স্বয়ংক্রিয়ভাবে যাচাই হবে।',
                  'Upload a CSV/JSON file or paste delimited rows — required fields & duplicate rolls are validated automatically.',
                  lang
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={b('বন্ধ করুন', 'Close', lang)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {b('আবশ্যক ফিল্ডসমূহ:', 'Required Fields:', lang)}{' '}
                <span className="font-mono text-[11px]">
                  nameBn / nameEn, className, section, roll, gender, guardianMobile
                </span>
              </div>
              <div>
                {b(
                  'ঐচ্ছিক: fatherName, motherName, dob, birthRegNo, bloodGroup, address',
                  'Optional: fatherName, motherName, dob, birthRegNo, bloodGroup, address',
                  lang
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                {b('CSV টেমপ্লেট ডাউনলোড', 'Download CSV Template', lang)}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                {b('ফাইল নির্বাচন করুন', 'Choose File', lang)}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.json,text/csv,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {fileName && (
            <div className="text-xs text-teal-700 dark:text-teal-300 font-medium">
              {b('নির্বাচিত ফাইল:', 'Selected file:', lang)} <span className="font-mono">{fileName}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {b('CSV / TSV / JSON ডাটা পেস্ট করুন অথবা ফাইল থেকে লোড করুন', 'Paste CSV / TSV / JSON data or load from file', lang)}
            </label>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={6}
              placeholder="nameBn,nameEn,className,section,roll,gender,guardianMobile"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {parsed.headerErrorBn && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? parsed.headerErrorBn : parsed.headerErrorEn}</span>
            </div>
          )}

          {parsed.rows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  {b(
                    `মোট সারি: ${parsed.rows.length} · বৈধ: ${parsed.validStudents.length} · ত্রুটিপূর্ণ: ${parsed.errorCount}`,
                    `Total rows: ${parsed.rows.length} · Valid: ${parsed.validStudents.length} · Errors: ${parsed.errorCount}`,
                    lang
                  )}
                </span>
              </div>
              <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-x-auto max-h-64">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">#</th>
                      <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">{b('নাম', 'Name', lang)}</th>
                      <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">{b('শ্রেণি / শাখা / রোল', 'Class / Sec / Roll', lang)}</th>
                      <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">{b('মোবাইল', 'Mobile', lang)}</th>
                      <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">{b('যাচাই ফলাফল', 'Validation', lang)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {parsed.rows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={
                          row.valid
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-rose-50/60 dark:bg-rose-950/20'
                        }
                      >
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-500">{row.rowNumber}</td>
                        <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-100">
                          {row.raw.nameBn || row.raw.nameEn || '—'}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-slate-600 dark:text-slate-300">
                          {[row.raw.className, row.raw.section, row.raw.roll ? `#${row.raw.roll}` : '']
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {row.raw.guardianMobile || '—'}
                        </td>
                        <td className="py-2 px-3">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {b('বৈধ (প্রস্তুত)', 'Valid', lang)}
                            </span>
                          ) : (
                            <div className="text-rose-700 dark:text-rose-400 font-medium space-y-0.5">
                              {(lang === 'bn' ? row.errorsBn : row.errorsEn).map((err, i) => (
                                <div key={i}>• {err}</div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {b('বাতিল', 'Cancel', lang)}
          </button>
          <button
            type="button"
            disabled={parsed.validStudents.length === 0}
            onClick={handleConfirmImport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            {b(
              `বৈধ শিক্ষার্থী ইম্পোর্ট করুন (${parsed.validStudents.length})`,
              `Import Valid Students (${parsed.validStudents.length})`,
              lang
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

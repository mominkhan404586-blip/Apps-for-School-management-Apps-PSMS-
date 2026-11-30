import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer } from 'lucide-react';
import {
  FeeRecord,
  Language,
  SchoolRecord,
  StudentAttendanceHistoryEntry,
  StudentRecord,
} from '../types';
import { b } from '../i18n/translations';
import {
  attendanceHistoryToCsv,
  computeAttendanceExportSummary,
  computeFeeExportSummary,
  feeLedgerToCsv,
} from '../utils/csvAndPdfExport';

interface AttendanceAndFeesExportBarProps {
  mode: 'attendance' | 'fees';
  lang: Language;
  school: SchoolRecord;
  students: StudentRecord[];
  attendanceHistory?: StudentAttendanceHistoryEntry[];
  fees?: FeeRecord[];
  onExportMessage?: (msg: string) => void;
}

export const AttendanceAndFeesExportBar: React.FC<AttendanceAndFeesExportBarProps> = ({
  mode,
  lang,
  school,
  students,
  attendanceHistory = [],
  fees = [],
  onExportMessage,
}) => {
  const [isPrinting, setIsPrinting] = useState(false);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const schoolAttendance = useMemo(
    () => attendanceHistory.filter((a) => a.schoolId === school.id),
    [attendanceHistory, school.id]
  );

  const attendanceSummary = useMemo(
    () => computeAttendanceExportSummary(schoolAttendance),
    [schoolAttendance]
  );
  const feeSummary = useMemo(() => computeFeeExportSummary(fees), [fees]);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-admin-pdf-report');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-admin-pdf-report');
    };
  }, []);

  const hasData = mode === 'attendance' ? schoolAttendance.length > 0 : fees.length > 0;

  const handleDownloadCsv = () => {
    if (!hasData) return;
    const csv =
      mode === 'attendance'
        ? attendanceHistoryToCsv({ records: schoolAttendance, students, lang })
        : feeLedgerToCsv({ fees, students, lang });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const today = new Date().toISOString().slice(0, 10);
    a.download =
      mode === 'attendance'
        ? `attendance_${school.code || school.id}_${today}.csv`
        : `fee_records_${school.code || school.id}_${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onExportMessage?.(
      b('CSV ফাইল ডাউনলোড হয়েছে।', 'CSV report downloaded.', lang)
    );
  };

  const handlePrintPdf = () => {
    if (!hasData) return;
    setIsPrinting(true);
    document.body.classList.add('printing-admin-pdf-report');
    setTimeout(() => {
      window.print();
    }, 60);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 no-print">
        <button
          type="button"
          disabled={!hasData}
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          {mode === 'attendance'
            ? b('উপস্থিতি CSV ডাউনলোড', 'Export Attendance CSV', lang)
            : b('ফি রেকর্ড CSV ডাউনলোড', 'Export Fees CSV', lang)}
        </button>
        <button
          type="button"
          disabled={!hasData}
          onClick={handlePrintPdf}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Printer className="w-3.5 h-3.5" />
          {mode === 'attendance'
            ? b('উপস্থিতি PDF প্রিন্ট (A4)', 'Export Attendance PDF (A4)', lang)
            : b('ফি রেকর্ড PDF প্রিন্ট (A4)', 'Export Fees PDF (A4)', lang)}
        </button>
      </div>

      {isPrinting &&
        createPortal(
          <div className="attendance-fee-pdf-portal hidden print:block bg-white text-slate-900 p-4">
            <div className="border-b-2 border-slate-800 pb-3 mb-4 flex items-start justify-between">
              <div>
                <h1 className="text-lg font-bold">{school.nameBn}</h1>
                <p className="text-xs text-slate-600">
                  {school.nameEn} · {school.fullAddress}
                </p>
                <p className="text-sm font-semibold mt-1">
                  {mode === 'attendance'
                    ? b('শিক্ষার্থী উপস্থিতি প্রতিবেদন (A4)', 'Student Attendance Report (A4)', lang)
                    : b('শিক্ষার্থী ফি ও বকেয়া হিসাব প্রতিবেদন (A4)', 'Student Fee & Ledger Report (A4)', lang)}
                </p>
              </div>
              <div className="text-right text-xs text-slate-600 tabular-nums">
                <div>{b('তারিখ:', 'Date:', lang)} {new Date().toISOString().slice(0, 10)}</div>
                <div>{b('কোড:', 'Code:', lang)} {school.code}</div>
              </div>
            </div>

            {mode === 'attendance' ? (
              <>
                <div className="grid grid-cols-4 gap-2 mb-4 text-xs border border-slate-300 rounded-lg p-2.5 tabular-nums">
                  <div>{b('মোট এন্ট্রি:', 'Total Marks:', lang)} <strong>{attendanceSummary.total}</strong></div>
                  <div>{b('উপস্থিত:', 'Present:', lang)} <strong>{attendanceSummary.present}</strong></div>
                  <div>{b('বিলম্বে:', 'Late:', lang)} <strong>{attendanceSummary.late}</strong></div>
                  <div>{b('অনুপস্থিত:', 'Absent:', lang)} <strong>{attendanceSummary.absent}</strong> ({attendanceSummary.ratePct}%)</div>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-400 bg-slate-100">
                      <th className="py-1.5 px-2">{b('তারিখ', 'Date', lang)}</th>
                      <th className="py-1.5 px-2">{b('আইডি', 'ID', lang)}</th>
                      <th className="py-1.5 px-2">{b('নাম', 'Name', lang)}</th>
                      <th className="py-1.5 px-2">{b('শ্রেণি / রোল', 'Class / Roll', lang)}</th>
                      <th className="py-1.5 px-2">{b('অবস্থা', 'Status', lang)}</th>
                      <th className="py-1.5 px-2">{b('সময়', 'Time', lang)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schoolAttendance.map((r) => {
                      const stu = studentMap.get(r.studentId);
                      return (
                        <tr key={r.id} className="border-b border-slate-200">
                          <td className="py-1.5 px-2 font-mono tabular-nums">{r.dateIso}</td>
                          <td className="py-1.5 px-2 font-mono">{stu?.permanentId ?? '—'}</td>
                          <td className="py-1.5 px-2">{stu ? (lang === 'bn' ? stu.nameBn : stu.nameEn) : r.studentId}</td>
                          <td className="py-1.5 px-2 tabular-nums">{stu ? `${stu.className} (#${stu.roll})` : '—'}</td>
                          <td className="py-1.5 px-2 capitalize">{r.status}</td>
                          <td className="py-1.5 px-2 tabular-nums">{r.scanTime ?? '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 mb-4 text-xs border border-slate-300 rounded-lg p-2.5 tabular-nums">
                  <div>{b('মোট ধার্যকৃত ফি:', 'Total Expected:', lang)} <strong>৳{feeSummary.totalExpected.toLocaleString()}</strong></div>
                  <div>{b('মোট আদায়কৃত:', 'Total Collected:', lang)} <strong>৳{feeSummary.totalCollected.toLocaleString()}</strong></div>
                  <div>{b('মোট বকেয়া:', 'Total Due:', lang)} <strong>৳{feeSummary.totalDue.toLocaleString()}</strong></div>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-400 bg-slate-100">
                      <th className="py-1.5 px-2">{b('রশিদ', 'Receipt', lang)}</th>
                      <th className="py-1.5 px-2">{b('শিক্ষার্থী', 'Student', lang)}</th>
                      <th className="py-1.5 px-2">{b('শ্রেণি', 'Class', lang)}</th>
                      <th className="py-1.5 px-2">{b('খাত ও মাস', 'Category & Month', lang)}</th>
                      <th className="py-1.5 px-2">{b('মোট', 'Total', lang)}</th>
                      <th className="py-1.5 px-2">{b('পরিশোধ', 'Paid', lang)}</th>
                      <th className="py-1.5 px-2">{b('বকেয়া', 'Due', lang)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fees.map((f) => {
                      const due = Math.max(0, f.totalAmount - f.paidAmount);
                      return (
                        <tr key={f.id} className="border-b border-slate-200 tabular-nums">
                          <td className="py-1.5 px-2 font-mono">{f.receiptNo}</td>
                          <td className="py-1.5 px-2">{f.studentName}</td>
                          <td className="py-1.5 px-2">{f.className}</td>
                          <td className="py-1.5 px-2">{lang === 'bn' ? f.categoryBn : f.categoryEn} ({f.month})</td>
                          <td className="py-1.5 px-2">৳{f.totalAmount}</td>
                          <td className="py-1.5 px-2">৳{f.paidAmount}</td>
                          <td className="py-1.5 px-2">৳{due}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
};

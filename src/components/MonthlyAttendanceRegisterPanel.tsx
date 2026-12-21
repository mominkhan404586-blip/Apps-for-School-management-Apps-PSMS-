import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Download, Printer } from 'lucide-react';
import type {
  Language,
  SchoolRecord,
  StudentAttendanceHistoryEntry,
  StudentRecord,
} from '../types';
import { b } from '../i18n/translations';
import {
  buildMonthlyAttendanceMatrix,
  monthlyAttendanceMatrixToCsv,
} from '../utils/schoolBackupAndExport';

export interface MonthlyAttendanceRegisterPanelProps {
  lang: Language;
  school: SchoolRecord;
  students: StudentRecord[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
}

const MONTH_NAMES_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];
const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MonthlyAttendanceRegisterPanel: React.FC<MonthlyAttendanceRegisterPanelProps> = ({
  lang,
  school,
  students,
  attendanceHistory,
}) => {
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [classFilter, setClassFilter] = useState<string>('all');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-monthly-register');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-monthly-register');
    };
  }, []);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.schoolId === school.id && s.className) set.add(s.className);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, school.id]);

  const matrix = useMemo(
    () =>
      buildMonthlyAttendanceMatrix({
        students,
        attendanceHistory,
        schoolId: school.id,
        year,
        month,
        classFilter,
      }),
    [students, attendanceHistory, school.id, year, month, classFilter]
  );

  const monthLabel =
    lang === 'bn' ? MONTH_NAMES_BN[month - 1] ?? '' : MONTH_NAMES_EN[month - 1] ?? '';

  const handleDownloadCsv = () => {
    if (matrix.rows.length === 0) return;
    const csv = monthlyAttendanceMatrixToCsv(matrix, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-register-${school.code || school.id}-${year}-${String(month).padStart(2, '0')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (matrix.rows.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-monthly-register');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const printableBody = (
    <div className="space-y-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            {lang === 'bn' ? school.nameBn : school.nameEn || school.nameBn}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {b('মাসিক হাজিরা রেজিস্টার', 'Monthly Attendance Register', lang)} · {monthLabel} {year}
            {classFilter !== 'all' ? ` · ${classFilter}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400">P: {matrix.totalPresent}</span>
          <span className="text-rose-700 dark:text-rose-400">A: {matrix.totalAbsent}</span>
          <span className="text-amber-700 dark:text-amber-400">L: {matrix.totalLate}</span>
          <span className="text-slate-800 dark:text-slate-200">
            {b('হার', 'Rate', lang)}: {matrix.overallRatePct}%
          </span>
        </div>
      </div>

      {matrix.rows.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
          {b('এই ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি।', 'No students match this filter.', lang)}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200">
                <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center whitespace-nowrap">
                  {b('রোল', 'Roll', lang)}
                </th>
                <th className="border border-slate-200 dark:border-slate-700 px-1.5 py-1 text-left whitespace-nowrap min-w-[100px]">
                  {b('শিক্ষার্থী', 'Student', lang)}
                </th>
                {matrix.dayNumbers.map((d) => (
                  <th
                    key={d}
                    className="border border-slate-200 dark:border-slate-700 px-0.5 py-1 text-center min-w-[16px] tabular-nums"
                  >
                    {d}
                  </th>
                ))}
                <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center text-emerald-700 dark:text-emerald-300">P</th>
                <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center text-rose-700 dark:text-rose-300">A</th>
                <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center text-amber-700 dark:text-amber-300">L</th>
                <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center whitespace-nowrap">%</th>
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.studentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center font-mono tabular-nums">
                    {row.roll}
                  </td>
                  <td className="border border-slate-200 dark:border-slate-700 px-1.5 py-1 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {lang === 'bn' ? row.nameBn || row.nameEn : row.nameEn || row.nameBn}
                  </td>
                  {matrix.dayNumbers.map((d) => {
                    const code = row.days[d];
                    const cls =
                      code === 'P'
                        ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                        : code === 'A'
                          ? 'text-rose-700 dark:text-rose-400 font-bold bg-rose-50/60 dark:bg-rose-950/30'
                          : code === 'L'
                            ? 'text-amber-700 dark:text-amber-400 font-bold'
                            : 'text-slate-300 dark:text-slate-700';
                    return (
                      <td
                        key={d}
                        className={`border border-slate-200 dark:border-slate-700 px-0.5 py-1 text-center ${cls}`}
                      >
                        {code || '·'}
                      </td>
                    );
                  })}
                  <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {row.presentCount}
                  </td>
                  <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                    {row.absentCount}
                  </td>
                  <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    {row.lateCount}
                  </td>
                  <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center font-semibold tabular-nums">
                    {row.markedDays > 0 ? `${row.attendanceRatePct}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="pt-8 grid grid-cols-2 gap-12 text-xs text-slate-600 dark:text-slate-400">
        <div className="border-t border-slate-400 pt-1.5 text-center">
          {b('শ্রেণি শিক্ষকের স্বাক্ষর', 'Class Teacher Signature', lang)}
        </div>
        <div className="border-t border-slate-400 pt-1.5 text-center">
          {b('প্রধান শিক্ষকের স্বাক্ষর', 'Head Teacher Signature', lang)}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <section
        data-testid="monthly-attendance-register-panel"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/70 flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4 text-teal-700 dark:text-teal-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {b('মাসিক হাজিরা রেজিস্টার (A4 ল্যান্ডস্কেপ প্রিন্ট ও CSV)', 'Monthly Attendance Register (A4 Landscape & CSV)', lang)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {b(
                  'Excel-বান্ধব UTF-8 বাংলা CSV ডাউনলোড বা সরাসরি A4 ল্যান্ডস্কেপ কাগজে প্রিন্ট করুন (অতিরিক্ত Firestore রিড নেই)।',
                  'Export Excel-ready UTF-8 CSV or print cleanly on A4 landscape (zero extra Firestore reads).',
                  lang
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              aria-label={b('মাস', 'Month', lang)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              {MONTH_NAMES_BN.map((bn, idx) => (
                <option key={bn} value={idx + 1}>
                  {lang === 'bn' ? bn : MONTH_NAMES_EN[idx]}
                </option>
              ))}
            </select>

            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              aria-label={b('বছর', 'Year', lang)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label={b('শ্রেণি', 'Class', lang)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="all">{b('সকল শ্রেণি', 'All Classes', lang)}</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={matrix.rows.length === 0}
              onClick={handleDownloadCsv}
              data-testid="monthly-register-csv-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-teal-600" />
              <span>{b('CSV ডাউনলোড', 'Export CSV', lang)}</span>
            </button>

            <button
              type="button"
              disabled={matrix.rows.length === 0}
              onClick={handlePrint}
              data-testid="monthly-register-print-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{b('প্রিন্ট / PDF', 'Print / PDF', lang)}</span>
            </button>
          </div>
        </div>

        {printableBody}
      </section>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="monthly-register-print-portal hidden">{printableBody}</div>,
          document.body
        )}
    </>
  );
};

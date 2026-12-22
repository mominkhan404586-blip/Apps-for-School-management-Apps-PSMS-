import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Download, Printer } from 'lucide-react';
import type { FeeRecord, Language, SchoolRecord, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import {
  buildDueFeeDefaulterRows,
  dueFeeDefaultersToCsv,
} from '../utils/schoolPrintPackEngine';

export interface DueFeesDefaulterSheetPanelProps {
  lang: Language;
  school: SchoolRecord;
  fees: FeeRecord[];
  students: StudentRecord[];
}

export const DueFeesDefaulterSheetPanel: React.FC<DueFeesDefaulterSheetPanelProps> = ({
  lang,
  school,
  fees,
  students,
}) => {
  const [classFilter, setClassFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-defaulter-sheet');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-defaulter-sheet');
    };
  }, []);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.schoolId === school.id && s.className) set.add(s.className);
    });
    fees.forEach((f) => {
      if ((!f.schoolId || f.schoolId === school.id) && f.className) set.add(f.className);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, fees, school.id]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    fees.forEach((f) => {
      if ((!f.schoolId || f.schoolId === school.id) && f.month) set.add(f.month);
    });
    return Array.from(set).sort().reverse();
  }, [fees, school.id]);

  const rows = useMemo(
    () =>
      buildDueFeeDefaulterRows({
        fees,
        students,
        schoolId: school.id,
        classFilter,
        monthFilter,
      }),
    [fees, students, school.id, classFilter, monthFilter]
  );

  const totalPendingAmount = useMemo(
    () => rows.reduce((sum, r) => sum + r.totalDue, 0),
    [rows]
  );

  const handleDownloadCsv = () => {
    if (rows.length === 0) return;
    const csv = dueFeeDefaultersToCsv(rows, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `due-fee-defaulters-${school.code || school.id}-${monthFilter === 'all' ? 'all' : monthFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (rows.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-defaulter-sheet');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const renderTable = (isPrintView: boolean) => (
    <div className={isPrintView ? 'text-slate-900 bg-white' : ''}>
      {isPrintView && (
        <div className="text-center border-b-2 border-slate-800 pb-2 mb-3">
          <div className="text-base font-extrabold">
            {lang === 'bn' ? school.nameBn : school.nameEn || school.nameBn}
          </div>
          <div className="text-[11px] font-bold">
            {b('শিক্ষার্থীভিত্তিক বকেয়া ফি তালিকা', 'Student-wise Pending Fee Defaulter List', lang)}
          </div>
          <div className="text-[10px] text-slate-600 mt-0.5">
            {b('শ্রেণি:', 'Class:', lang)} {classFilter === 'all' ? b('সকল', 'All', lang) : classFilter}
            {' · '}
            {b('মাস:', 'Month:', lang)} {monthFilter === 'all' ? b('সকল', 'All', lang) : monthFilter}
            {' · '}
            {b('বকেয়া শিক্ষার্থী:', 'Students:', lang)} {rows.length}
            {' · '}
            {b('মোট বকেয়া:', 'Total Due:', lang)} ৳{totalPendingAmount.toLocaleString()}
          </div>
        </div>
      )}
      <div className={isPrintView ? '' : 'overflow-x-auto'}>
        <table className={`w-full text-left border-collapse ${isPrintView ? 'text-[10px] border border-slate-400' : 'text-xs'}`}>
          <thead>
            <tr className={isPrintView ? 'bg-slate-100 text-slate-900' : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800'}>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('রোল', 'Roll', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('শিক্ষার্থী ও শ্রেণি', 'Student & Class', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('অভিভাবকের মোবাইল', 'Guardian Mobile', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('বকেয়া মাস', 'Due Months', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold text-right ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('ধার্য / আদায়', 'Assessed / Paid', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold text-right ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('মোট বকেয়া', 'Total Due', lang)}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <tr key={r.studentId} className="break-inside-avoid">
                <td className={`px-2 py-2 tabular-nums font-bold ${isPrintView ? 'border border-slate-300' : ''}`}>
                  {r.roll || '-'}
                </td>
                <td className={`px-2 py-2 ${isPrintView ? 'border border-slate-300' : ''}`}>
                  <div className="font-semibold">{r.studentName}</div>
                  <div className="text-[10px] text-slate-500">
                    {r.className}
                    {r.section ? ` · ${r.section}` : ''}
                    {' · '}
                    {b(`${r.dueReceiptsCount}টি রসিদ`, `${r.dueReceiptsCount} receipt(s)`, lang)}
                  </div>
                </td>
                <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${isPrintView ? 'border border-slate-300' : ''}`}>
                  {r.guardianMobile || '-'}
                </td>
                <td className={`px-2 py-2 text-[11px] ${isPrintView ? 'border border-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
                  {r.months.join(', ') || '-'}
                </td>
                <td className={`px-2 py-2 text-right tabular-nums whitespace-nowrap ${isPrintView ? 'border border-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
                  ৳{r.totalAssessed.toLocaleString()} / ৳{r.totalPaid.toLocaleString()}
                </td>
                <td className={`px-2 py-2 text-right tabular-nums font-bold whitespace-nowrap ${isPrintView ? 'border border-slate-300 text-slate-900' : 'text-rose-600 dark:text-rose-400'}`}>
                  ৳{r.totalDue.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={isPrintView ? 'bg-slate-100 font-bold' : 'bg-rose-50/70 dark:bg-rose-950/30 font-bold border-t border-slate-200 dark:border-slate-800'}>
              <td
                colSpan={5}
                className={`px-2 py-2 text-right ${isPrintView ? 'border border-slate-300' : ''}`}
              >
                {b('সর্বমোট বকেয়া:', 'Grand Total Due:', lang)}
              </td>
              <td
                className={`px-2 py-2 text-right tabular-nums ${isPrintView ? 'border border-slate-300' : 'text-rose-700 dark:text-rose-300'}`}
              >
                ৳{totalPendingAmount.toLocaleString()}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {isPrintView && (
        <div className="grid grid-cols-2 gap-12 pt-10 text-center text-[10px] text-slate-700">
          <div className="border-t border-slate-400 pt-1">
            {b('হিসাবরক্ষক / আদায়কারীর স্বাক্ষর', 'Accountant / Collector Signature', lang)}
          </div>
          <div className="border-t border-slate-400 pt-1">
            {b('প্রধান শিক্ষকের স্বাক্ষর', 'Head Teacher Signature', lang)}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <section
        data-testid="due-fees-defaulter-panel"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b(
                  'শিক্ষার্থীভিত্তিক বকেয়া ফি তালিকা',
                  'Student-wise Pending Fee Defaulter List',
                  lang
                )}
              </h2>
              <p className="text-[11px] text-slate-500">
                {b(
                  `মোট ${rows.length} জন শিক্ষার্থীর ৳${totalPendingAmount.toLocaleString()} বকেয়া`,
                  `${rows.length} student(s) with ৳${totalPendingAmount.toLocaleString()} total due`,
                  lang
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label={b('শ্রেণি', 'Class', lang)}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="all">{b('সকল শ্রেণি', 'All Classes', lang)}</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label={b('মাস', 'Month', lang)}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="all">{b('সকল মাস', 'All Months', lang)}</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleDownloadCsv}
              data-testid="due-fees-csv-btn"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handlePrint}
              data-testid="due-fees-print-btn"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 dark:bg-rose-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{b('A4 প্রিন্ট', 'Print A4', lang)}</span>
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-lg px-3 py-3 text-center font-medium">
            {b(
              'নির্বাচিত ফিল্টারে কোনো বকেয়া ফি নেই।',
              'No pending dues for the selected filter.',
              lang
            )}
          </p>
        ) : (
          renderTable(false)
        )}
      </section>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="defaulter-sheet-print-portal hidden">{renderTable(true)}</div>,
          document.body
        )}
    </>
  );
};

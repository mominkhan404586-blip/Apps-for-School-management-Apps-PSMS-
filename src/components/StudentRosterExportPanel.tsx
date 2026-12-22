import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Download, Printer, Users } from 'lucide-react';
import type { Language, SchoolRecord, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import {
  buildStudentRosterRows,
  studentRosterToCsv,
} from '../utils/schoolPrintPackEngine';

export interface StudentRosterExportPanelProps {
  lang: Language;
  school: SchoolRecord;
  students: StudentRecord[];
}

export const StudentRosterExportPanel: React.FC<StudentRosterExportPanelProps> = ({
  lang,
  school,
  students,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-student-roster');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-student-roster');
    };
  }, []);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.schoolId === school.id && s.className) set.add(s.className);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, school.id]);

  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (
        s.schoolId === school.id &&
        (classFilter === 'all' || s.className === classFilter) &&
        s.section
      ) {
        set.add(s.section);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, school.id, classFilter]);

  const rows = useMemo(
    () =>
      buildStudentRosterRows({
        students,
        schoolId: school.id,
        classFilter,
        sectionFilter,
        statusFilter,
      }),
    [students, school.id, classFilter, sectionFilter, statusFilter]
  );

  const handleDownloadCsv = () => {
    if (rows.length === 0) return;
    const csv = studentRosterToCsv(rows, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student-roster-${school.code || school.id}-${classFilter === 'all' ? 'all' : classFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (rows.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-student-roster');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const renderRosterTable = (isPrintView: boolean) => (
    <div className={isPrintView ? 'text-slate-900 bg-white' : ''}>
      {isPrintView && (
        <div className="text-center border-b-2 border-slate-800 pb-2 mb-3">
          <div className="text-base font-extrabold">
            {lang === 'bn' ? school.nameBn : school.nameEn || school.nameBn}
          </div>
          <div className="text-[11px] font-bold">
            {b('শিক্ষার্থী ডিরেক্টরি ও জরুরি যোগাযোগ তালিকা', 'Student Roster & Emergency Contact List', lang)}
          </div>
          <div className="text-[10px] text-slate-600 mt-0.5">
            {b('শ্রেণি:', 'Class:', lang)} {classFilter === 'all' ? b('সকল', 'All', lang) : classFilter}
            {' · '}
            {b('শাখা:', 'Section:', lang)} {sectionFilter === 'all' ? b('সকল', 'All', lang) : sectionFilter}
            {' · '}
            {b('মোট শিক্ষার্থী:', 'Total:', lang)} {rows.length}
            {' · '}
            {b('প্রিন্টের তারিখ:', 'Printed:', lang)} {new Date().toISOString().slice(0, 10)}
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
                {b('শিক্ষার্থীর নাম', 'Student Name', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('শ্রেণি / শাখা', 'Class / Sec', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('পিতা / মাতা', 'Father / Mother', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('অভিভাবকের মোবাইল', 'Guardian Mobile', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('রক্ত', 'Blood', lang)}
              </th>
              <th className={`px-2 py-2 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                {b('স্থায়ী আইডি', 'Perm. ID', lang)}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <tr key={r.studentId} className="break-inside-avoid">
                <td className={`px-2 py-1.5 tabular-nums font-bold ${isPrintView ? 'border border-slate-300' : ''}`}>
                  {r.roll}
                </td>
                <td className={`px-2 py-1.5 font-semibold ${isPrintView ? 'border border-slate-300' : ''}`}>
                  {lang === 'bn' ? r.nameBn : r.nameEn}
                </td>
                <td className={`px-2 py-1.5 whitespace-nowrap ${isPrintView ? 'border border-slate-300' : ''}`}>
                  {r.className} {r.section ? `· ${r.section}` : ''}
                </td>
                <td className={`px-2 py-1.5 ${isPrintView ? 'border border-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
                  {r.fatherName || '-'}
                  {r.motherName ? ` / ${r.motherName}` : ''}
                </td>
                <td className={`px-2 py-1.5 font-mono tabular-nums whitespace-nowrap ${isPrintView ? 'border border-slate-300' : ''}`}>
                  {r.guardianMobile || '-'}
                </td>
                <td className={`px-2 py-1.5 whitespace-nowrap ${isPrintView ? 'border border-slate-300' : ''}`}>
                  {r.bloodGroup || '-'}
                </td>
                <td className={`px-2 py-1.5 font-mono text-[10px] whitespace-nowrap ${isPrintView ? 'border border-slate-300' : 'text-slate-500'}`}>
                  {r.permanentId}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isPrintView && (
        <div className="grid grid-cols-2 gap-12 pt-10 text-center text-[10px] text-slate-700">
          <div className="border-t border-slate-400 pt-1">
            {b('শ্রেণি শিক্ষকের স্বাক্ষর', 'Class Teacher Signature', lang)}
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
        data-testid="student-roster-export-panel"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-2 text-left cursor-pointer"
          >
            <Users className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              {b(
                'প্রিন্টযোগ্য শিক্ষার্থী ডিরেক্টরি ও জরুরি যোগাযোগ তালিকা',
                'Printable Student Roster & Emergency Contact List',
                lang
              )}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              ({rows.length})
            </span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setSectionFilter('all');
              }}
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
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              aria-label={b('শাখা', 'Section', lang)}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="all">{b('সকল শাখা', 'All Sections', lang)}</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label={b('অবস্থা', 'Status', lang)}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="active">{b('সক্রিয়', 'Active', lang)}</option>
              <option value="all">{b('সকল অবস্থা', 'All Status', lang)}</option>
              <option value="pending">{b('অপেক্ষমাণ', 'Pending', lang)}</option>
              <option value="suspended">{b('স্থগিত', 'Suspended', lang)}</option>
            </select>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleDownloadCsv}
              data-testid="student-roster-csv-btn"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handlePrint}
              data-testid="student-roster-print-btn"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{b('A4 প্রিন্ট', 'Print A4', lang)}</span>
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            {rows.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                {b('নির্বাচিত ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি।', 'No students match this filter.', lang)}
              </p>
            ) : (
              renderRosterTable(false)
            )}
          </div>
        )}
      </section>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="student-roster-print-portal hidden">
            {renderRosterTable(true)}
          </div>,
          document.body
        )}
    </>
  );
};

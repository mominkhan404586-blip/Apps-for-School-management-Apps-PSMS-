import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Layers, Printer } from 'lucide-react';
import type {
  ExamRecord,
  GradingRuleItem,
  Language,
  SchoolRecord,
  StudentRecord,
} from '../types';
import { b } from '../i18n/translations';
import { evaluateGradeWithRules } from '../utils/rbacAndGrading';
import { SchoolLogoBadge } from './SchoolLogoBadge';

export interface PrintableReportCardPanelProps {
  lang: Language;
  school?: SchoolRecord;
  students: StudentRecord[];
  exams: ExamRecord[];
  gradingRules?: GradingRuleItem[];
}

export const PrintableReportCardPanel: React.FC<PrintableReportCardPanelProps> = ({
  lang,
  school,
  students,
  exams,
  gradingRules,
}) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(() => exams[0]?.id ?? '');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => students[0]?.id ?? '');
  const [printMode, setPrintMode] = useState<'none' | 'single' | 'batch'>('none');

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-report-card');
      setPrintMode('none');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-report-card');
    };
  }, []);

  const activeExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? exams[0],
    [exams, selectedExamId]
  );

  const studentsWithEntries = useMemo(() => {
    if (!activeExam) return students;
    const entryIds = new Set(activeExam.entries.map((en) => en.studentId));
    const matched = students.filter((s) => entryIds.has(s.id));
    return matched.length > 0 ? matched : students;
  }, [activeExam, students]);

  const activeStudent = useMemo(
    () =>
      studentsWithEntries.find((s) => s.id === selectedStudentId) ?? studentsWithEntries[0],
    [studentsWithEntries, selectedStudentId]
  );

  const buildSheetForStudent = useCallback(
    (stu: StudentRecord) => {
      if (!activeExam) return null;
      const rows = activeExam.entries
        .filter((en) => en.studentId === stu.id)
        .map((en) => {
          const obtained =
            (Number(en.written) || 0) +
            (Number(en.mcq) || 0) +
            (Number(en.oral) || 0) +
            (Number(en.continuous) || 0);
          const full = Number(en.fullMarks) || 100;
          const pass = Number(en.passMarks) || 33;
          const grade = evaluateGradeWithRules(obtained, full, pass, gradingRules);
          return {
            subjectBn: en.subjectBn,
            subjectEn: en.subjectEn,
            obtained,
            full,
            pass,
            letterGrade: grade.letterGrade,
            gpa: grade.gpa,
            passed: grade.passed,
          };
        });
      const totalObtained = rows.reduce((s, r) => s + r.obtained, 0);
      const totalFull = rows.reduce((s, r) => s + r.full, 0);
      const allPassed = rows.length > 0 && rows.every((r) => r.passed);
      const avgGpa = allPassed
        ? Number((rows.reduce((s, r) => s + r.gpa, 0) / rows.length).toFixed(2))
        : 0;

      return (
        <div
          key={stu.id}
          className="relative overflow-hidden border-2 border-slate-300 dark:border-slate-700 rounded-xl p-5 sm:p-6 space-y-4 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs break-after-page last:break-after-auto"
        >
          {school?.logoUrl && (
            <img
              src={school.logoUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 object-contain opacity-[0.045]"
            />
          )}
          <div className="relative text-center border-b border-slate-200 dark:border-slate-800 pb-3 space-y-1">
            <div className="flex justify-center mb-1.5">
              <SchoolLogoBadge
                school={school}
                expectedSchoolId={school?.id}
                sizeClass="w-12 h-12"
                iconClass="w-6 h-6"
                printFriendly
              />
            </div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              {b(school?.nameBn || 'বিদ্যালয়ের নাম', school?.nameEn || 'School Name', lang)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {b(activeExam.titleBn, activeExam.titleEn, lang)} · {activeExam.academicYear || new Date().getFullYear()}
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              {b('একাডেমিক অগ্রগতি প্রতিবেদন (রিপোর্ট কার্ড)', 'ACADEMIC PROGRESS REPORT CARD', lang)}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-slate-500">{b('নাম', 'Name', lang)}: </span>
              <strong className="text-slate-900 dark:text-white">{b(stu.nameBn, stu.nameEn, lang)}</strong>
            </div>
            <div>
              <span className="text-slate-500">{b('রোল', 'Roll', lang)}: </span>
              <strong className="tabular-nums">{stu.roll}</strong>
            </div>
            <div>
              <span className="text-slate-500">{b('শ্রেণি', 'Class', lang)}: </span>
              <strong>{stu.className}</strong>
            </div>
            <div>
              <span className="text-slate-500">{b('সেকশন', 'Section', lang)}: </span>
              <strong>{stu.section}</strong>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="py-6 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
              {b(
                'এই পরীক্ষায় এই শিক্ষার্থীর কোনো নম্বর এখনো এন্ট্রি করা হয়নি।',
                'No marks entered for this student in the selected exam yet.',
                lang
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <th className="border border-slate-300 dark:border-slate-700 px-3 py-2">{b('বিষয়', 'Subject', lang)}</th>
                    <th className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right">{b('পূর্ণমান', 'Full', lang)}</th>
                    <th className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right">{b('প্রাপ্ত নম্বর', 'Obtained', lang)}</th>
                    <th className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-center">{b('গ্রেড', 'Grade', lang)}</th>
                    <th className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-center">{b('GPA', 'GPA', lang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={`${row.subjectEn}-${idx}`} className="tabular-nums">
                      <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold">
                        {b(row.subjectBn, row.subjectEn, lang)}
                      </td>
                      <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right">{row.full}</td>
                      <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right font-bold">{row.obtained}</td>
                      <td className={`border border-slate-300 dark:border-slate-700 px-3 py-2 text-center font-bold ${row.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                        {row.letterGrade}
                      </td>
                      <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-center">{row.gpa.toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 dark:bg-slate-900 font-extrabold tabular-nums">
                    <td className="border border-slate-300 dark:border-slate-700 px-3 py-2">{b('মোট / গড় ফলাফল', 'Total / Final Result', lang)}</td>
                    <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right">{totalFull}</td>
                    <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right">{totalObtained}</td>
                    <td className={`border border-slate-300 dark:border-slate-700 px-3 py-2 text-center ${allPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {allPassed ? b('উত্তীর্ণ', 'PASS', lang) : b('অনুত্তীর্ণ', 'FAIL', lang)}
                    </td>
                    <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-center">{avgGpa.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-3 gap-4 pt-10 text-center text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <div className="border-t border-slate-400 pt-1">{b('শ্রেণি শিক্ষক', 'Class Teacher', lang)}</div>
            <div className="border-t border-slate-400 pt-1">{b('অভিভাবকের স্বাক্ষর', 'Guardian Signature', lang)}</div>
            <div className="border-t border-slate-400 pt-1">{b('প্রধান শিক্ষক', 'Head Teacher', lang)}</div>
          </div>
        </div>
      );
    },
    [activeExam, gradingRules, lang, school]
  );

  if (exams.length === 0 || students.length === 0) {
    return null;
  }

  const startPrint = (mode: 'single' | 'batch') => {
    setPrintMode(mode);
    document.body.classList.add('printing-report-card');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const singleSheet = activeStudent ? buildSheetForStudent(activeStudent) : null;
  const batchSheets =
    printMode === 'batch' ? studentsWithEntries.map((s) => buildSheetForStudent(s)) : null;

  return (
    <>
      <section
        data-testid="printable-report-card-panel"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            <span>{b('বাংলা প্রিন্টযোগ্য রিপোর্ট কার্ড (A4)', 'Printable Bangla Report Card (A4)', lang)}</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={b('পরীক্ষা নির্বাচন', 'Select Exam', lang)}
              value={activeExam?.id ?? ''}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {b(ex.titleBn, ex.titleEn, lang)}
                </option>
              ))}
            </select>

            <select
              aria-label={b('শিক্ষার্থী নির্বাচন', 'Select Student', lang)}
              value={activeStudent?.id ?? ''}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
            >
              {studentsWithEntries.map((st) => (
                <option key={st.id} value={st.id}>
                  #{st.roll} · {b(st.nameBn, st.nameEn, lang)} ({st.className})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => startPrint('single')}
              className="h-9 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{b('প্রিন্ট / PDF', 'Print / PDF', lang)}</span>
            </button>

            <button
              type="button"
              onClick={() => startPrint('batch')}
              data-testid="batch-report-card-print-btn"
              className="h-9 px-3 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-800 dark:text-indigo-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {b(
                  `সবগুলো প্রিন্ট (${studentsWithEntries.length})`,
                  `Batch Print (${studentsWithEntries.length})`,
                  lang
                )}
              </span>
            </button>
          </div>
        </div>

        {singleSheet}
      </section>

      {printMode !== 'none' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="report-card-print-portal hidden space-y-6">
            {printMode === 'batch' ? batchSheets : singleSheet}
          </div>,
          document.body
        )}
    </>
  );
};

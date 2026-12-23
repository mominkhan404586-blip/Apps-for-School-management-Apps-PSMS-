import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { IdCard, Printer, X } from 'lucide-react';
import type {
  ExamRecord,
  ExamRoutineRecord,
  Language,
  SchoolRecord,
  StudentRecord,
} from '../types';
import { b } from '../i18n/translations';
import { SchoolLogoBadge } from './SchoolLogoBadge';
import { buildAdmitCardEntries, type AdmitCardEntry } from '../utils/schoolPrintPackEngine';

export interface ExamAdmitCardPrintModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  school: SchoolRecord;
  students: StudentRecord[];
  exams: ExamRecord[];
  examRoutines?: ExamRoutineRecord[];
  initialExamId?: string;
}

export const ExamAdmitCardPrintModal: React.FC<ExamAdmitCardPrintModalProps> = ({
  open,
  onClose,
  lang,
  school,
  students,
  exams,
  examRoutines,
  initialExamId,
}) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(initialExamId || exams[0]?.id || '');
  const [classFilter, setClassFilter] = useState<string>('exam_default');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    if (open && initialExamId) {
      setSelectedExamId(initialExamId);
    } else if (open && !selectedExamId && exams[0]?.id) {
      setSelectedExamId(exams[0].id);
    }
  }, [open, initialExamId, selectedExamId, exams]);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-admit-cards');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-admit-cards');
    };
  }, []);

  const activeExam = useMemo(
    () => exams.find((ex) => ex.id === selectedExamId) ?? exams[0] ?? null,
    [exams, selectedExamId]
  );

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.schoolId === school.id && s.className) set.add(s.className);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, school.id]);

  const effectiveClassFilter =
    classFilter === 'exam_default' ? activeExam?.className || 'all' : classFilter;

  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (
        s.schoolId === school.id &&
        (effectiveClassFilter === 'all' || s.className === effectiveClassFilter) &&
        s.section
      ) {
        set.add(s.section);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, school.id, effectiveClassFilter]);

  const entries = useMemo(() => {
    if (!activeExam) return [];
    return buildAdmitCardEntries({
      students,
      exam: activeExam,
      examRoutines,
      schoolId: school.id,
      classFilter: effectiveClassFilter,
      sectionFilter,
    });
  }, [activeExam, students, examRoutines, school.id, effectiveClassFilter, sectionFilter]);

  // Chunk into groups of 4 cards per A4 page for crisp printing with cut guides.
  const pages = useMemo(() => {
    const out: AdmitCardEntry[][] = [];
    for (let i = 0; i < entries.length; i += 4) {
      out.push(entries.slice(i, i + 4));
    }
    return out;
  }, [entries]);

  if (!open) return null;

  const handlePrint = () => {
    if (entries.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-admit-cards');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const renderCard = (entry: AdmitCardEntry) => {
    const stu = entry.student;
    const stuName = lang === 'bn' ? stu.nameBn || stu.nameEn : stu.nameEn || stu.nameBn;
    const initials = (stu.nameEn || stu.nameBn || 'S').trim().slice(0, 2).toUpperCase();
    const visibleSlots = entry.routineItems.slice(0, 6);

    return (
      <article
        key={stu.id}
        className="relative overflow-hidden border-2 border-dashed border-slate-400 rounded-lg p-3 bg-white text-slate-900 flex flex-col justify-between gap-2 break-inside-avoid min-h-[128mm]"
      >
        {school.logoUrl && (
          <img
            src={school.logoUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-36 object-contain opacity-[0.045]"
          />
        )}
        <div className="relative space-y-2">
          <div className="flex items-start justify-between gap-2 border-b-2 border-slate-800 pb-1.5">
            <div className="flex items-start gap-2 min-w-0">
              <SchoolLogoBadge
                school={school}
                expectedSchoolId={school.id}
                sizeClass="w-9 h-9"
                roundedClass="rounded-lg"
                iconClass="w-4 h-4"
                printFriendly
              />
              <div className="min-w-0">
                <div className="text-[12px] font-extrabold leading-tight truncate">
                  {lang === 'bn' ? school.nameBn : school.nameEn || school.nameBn}
                </div>
                <div className="text-[9px] text-slate-600">
                  {school.eiin ? `EIIN: ${school.eiin}` : ''}
                  {school.eiin && school.code ? ' · ' : ''}
                  {school.code ? `${school.code}` : ''}
                  {school.mobile ? ` · ${school.mobile}` : ''}
                </div>
                <div className="mt-1 inline-block px-2 py-0.5 bg-slate-900 text-white text-[9px] font-bold tracking-wide rounded-sm uppercase">
                  {b('প্রবেশপত্র', 'ADMIT CARD', lang)}
                </div>
              </div>
            </div>
            <div className="w-12 h-14 border border-slate-400 rounded-sm overflow-hidden shrink-0 flex items-center justify-center bg-slate-50 text-[11px] font-bold text-slate-500">
              {stu.photoUrl ? (
                <img
                  src={stu.photoUrl}
                  alt={stuName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
          </div>

          <div className="text-center">
            <div className="text-[11px] font-bold text-slate-900">
              {b(entry.examTitleBn, entry.examTitleEn, lang)}
              {entry.academicYear ? ` (${entry.academicYear})` : ''}
            </div>
            {entry.dateRange && (
              <div className="text-[9px] text-slate-600">{entry.dateRange}</div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] border border-slate-300 rounded-md p-2 bg-slate-50/70">
            <div className="col-span-2 truncate">
              <span className="text-slate-500">{b('নাম:', 'Name:', lang)}</span>{' '}
              <strong className="text-slate-900">{stuName}</strong>
            </div>
            <div>
              <span className="text-slate-500">{b('শ্রেণি:', 'Class:', lang)}</span>{' '}
              <strong>{stu.className}</strong>
            </div>
            <div>
              <span className="text-slate-500">{b('শাখা:', 'Section:', lang)}</span>{' '}
              <strong>{stu.section || '-'}</strong>
            </div>
            <div>
              <span className="text-slate-500">{b('রোল নং:', 'Roll:', lang)}</span>{' '}
              <strong className="tabular-nums">{stu.roll}</strong>
            </div>
            <div className="truncate">
              <span className="text-slate-500">{b('আইডি:', 'ID:', lang)}</span>{' '}
              <span className="font-mono text-[9px] font-semibold">{stu.permanentId}</span>
            </div>
            {stu.fatherName && (
              <div className="col-span-2 truncate">
                <span className="text-slate-500">{b('পিতা:', 'Father:', lang)}</span>{' '}
                <span>{stu.fatherName}</span>
              </div>
            )}
          </div>

          {visibleSlots.length > 0 ? (
            <div>
              <div className="text-[9px] font-bold text-slate-700 mb-0.5">
                {b('পরীক্ষার সময়সূচি', 'Exam Schedule', lang)}
              </div>
              <table className="w-full text-[9px] border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border border-slate-300 px-1 py-0.5 text-left">
                      {b('তারিখ', 'Date', lang)}
                    </th>
                    <th className="border border-slate-300 px-1 py-0.5 text-left">
                      {b('বিষয়', 'Subject', lang)}
                    </th>
                    <th className="border border-slate-300 px-1 py-0.5 text-left">
                      {b('সময়', 'Time', lang)}
                    </th>
                    <th className="border border-slate-300 px-1 py-0.5 text-center">
                      {b('কক্ষ', 'Room', lang)}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleSlots.map((slot, idx) => (
                    <tr key={`${slot.examDate}-${slot.subjectEn}-${idx}`}>
                      <td className="border border-slate-300 px-1 py-0.5 tabular-nums whitespace-nowrap">
                        {slot.examDate}
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 truncate max-w-[34mm]">
                        {b(slot.subjectBn, slot.subjectEn, lang)}
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 tabular-nums whitespace-nowrap">
                        {slot.startTime}
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">
                        {slot.room || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {entry.routineItems.length > 6 && (
                <div className="text-[8px] text-slate-500 mt-0.5">
                  {b(
                    `+ আরও ${entry.routineItems.length - 6}টি বিষয় (রুটিন দেখুন)`,
                    `+ ${entry.routineItems.length - 6} more subject(s) — see routine`,
                    lang
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[9px] text-slate-500 italic border border-slate-200 rounded px-2 py-1.5">
              {b(
                'পরীক্ষার নির্ধারিত সময়সূচি ও কক্ষ নম্বর বিদ্যালয়ের নোটিশ বোর্ড / রুটিন থেকে জেনে নিন।',
                'Please check the school notice board or exam routine for dates and room numbers.',
                lang
              )}
            </p>
          )}
        </div>

        <div className="space-y-2 pt-1">
          <div className="text-[8px] text-slate-600 leading-snug">
            {b(
              'নির্দেশনা: পরীক্ষা শুরুর অন্তত ১৫ মিনিট পূর্বে প্রবেশপত্রসহ কক্ষে উপস্থিত থাকতে হবে।',
              'Note: Bring this admit card and arrive at least 15 minutes before exam start.',
              lang
            )}
          </div>
          <div className="grid grid-cols-2 gap-6 pt-5 text-center text-[9px] font-semibold text-slate-700">
            <div className="border-t border-slate-500 pt-0.5">
              {b('শ্রেণি শিক্ষক', 'Class Teacher', lang)}
            </div>
            <div className="border-t border-slate-500 pt-0.5">
              {b('প্রধান শিক্ষক', 'Head Teacher', lang)}
            </div>
          </div>
        </div>
      </article>
    );
  };

  const renderPages = () => (
    <div className="space-y-6">
      {pages.map((pageCards, pageIdx) => (
        <div
          key={`admit-page-${pageIdx}`}
          className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
            pageIdx < pages.length - 1 ? 'break-after-page' : ''
          }`}
        >
          {pageCards.map(renderCard)}
        </div>
      ))}
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 overflow-y-auto no-print"
        role="dialog"
        aria-modal="true"
        data-testid="admit-cards-modal"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <IdCard className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b(
                  'ব্যাচ পরীক্ষার প্রবেশপত্র প্রিন্ট (প্রতি পেজে ৪টি)',
                  'Batch Exam Admit Cards Print (4 per A4)',
                  lang
                )}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {exams.length > 0 && (
                <select
                  value={activeExam?.id || ''}
                  onChange={(e) => {
                    setSelectedExamId(e.target.value);
                    setClassFilter('exam_default');
                    setSectionFilter('all');
                  }}
                  aria-label={b('পরীক্ষা', 'Exam', lang)}
                  className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {b(ex.titleBn, ex.titleEn, lang)} ({ex.className})
                    </option>
                  ))}
                </select>
              )}
              <select
                value={effectiveClassFilter}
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
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={handlePrint}
                data-testid="admit-cards-print-btn"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  {b(`প্রিন্ট (${entries.length})`, `Print (${entries.length})`, lang)}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={b('বন্ধ করুন', 'Close', lang)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto bg-slate-50/70 dark:bg-slate-950/40">
            {!activeExam ? (
              <p className="text-xs text-slate-500 text-center py-8">
                {b(
                  'প্রবেশপত্র প্রিন্টের জন্য প্রথমে একটি পরীক্ষা তৈরি করুন।',
                  'Create an exam first to print admit cards.',
                  lang
                )}
              </p>
            ) : entries.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                {b(
                  'নির্বাচিত শ্রেণি ও শাখায় কোনো সক্রিয় শিক্ষার্থী নেই।',
                  'No active students found for the selected class/section.',
                  lang
                )}
              </p>
            ) : (
              renderPages()
            )}
          </div>
        </div>
      </div>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="admit-cards-print-portal hidden">{renderPages()}</div>,
          document.body
        )}
    </>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Lock,
  Printer,
  ShieldAlert,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  ExamRecord,
  GradingRuleItem,
  Language,
  SchoolRecord,
  StudentRecord,
  SubjectResultSubmission,
} from '../types';
import {
  computeComprehensiveResultViews,
  computeResultCompletionProgress,
} from '../utils/academicEngine';
import { b } from '../i18n/translations';

export type ComprehensiveResultMode =
  | 'summary_class'
  | 'detailed_class'
  | 'own_result'
  | 'class_wise'
  | 'whole_institution';

interface ComprehensiveResultsViewProps {
  lang: Language;
  role: 'school_admin' | 'teacher' | 'guardian' | 'student_profile';
  school?: SchoolRecord;
  exams: ExamRecord[];
  students: StudentRecord[];
  gradingRules: GradingRuleItem[];
  subjectSubmissions?: SubjectResultSubmission[];
  lockedStudent?: StudentRecord;
  onFinalizeExam?: (examId: string) => { allowed: boolean; message: string } | void;
  onPublishExam?: (examId: string) => { allowed: boolean; message: string } | void;
  onHoldExam?: (examId: string) => void;
}

const RANK_ORDINALS_EN = (n: number): string => {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
};

export const ComprehensiveResultsView: React.FC<ComprehensiveResultsViewProps> = ({
  lang,
  role,
  school,
  exams,
  students,
  gradingRules,
  subjectSubmissions = [],
  lockedStudent,
  onFinalizeExam,
  onPublishExam,
  onHoldExam,
}) => {
  const isOwnOnly = role === 'guardian' || role === 'student_profile';

  const schoolExams = useMemo(
    () =>
      exams.filter(
        (ex) => !school || !ex.schoolId || ex.schoolId === school.id
      ),
    [exams, school]
  );

  const [selectedExamId, setSelectedExamId] = useState<string>(
    () => schoolExams.find((e) => e.status === 'published')?.id ?? schoolExams[0]?.id ?? ''
  );
  const [activeMode, setActiveMode] = useState<ComprehensiveResultMode>(
    isOwnOnly ? 'own_result' : 'summary_class'
  );
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    lockedStudent?.id ?? students[0]?.id ?? ''
  );
  const [finalizeConfirmOpen, setFinalizeConfirmOpen] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const activeExam =
    schoolExams.find((e) => e.id === selectedExamId) ??
    schoolExams.find((e) => e.status === 'published') ??
    schoolExams[0];

  const previousExam = useMemo(() => {
    if (!activeExam) return undefined;
    if (activeExam.previousExamId) {
      return schoolExams.find((e) => e.id === activeExam.previousExamId);
    }
    const others = schoolExams.filter((e) => e.id !== activeExam.id && e.entries.length > 0);
    return others[0];
  }, [activeExam, schoolExams]);

  const bundle = useMemo(() => {
    if (!activeExam) return null;
    return computeComprehensiveResultViews(activeExam, students, gradingRules, previousExam);
  }, [activeExam, students, gradingRules, previousExam]);

  const completionProgress = useMemo(() => {
    if (!activeExam || !school) return null;
    return computeResultCompletionProgress(subjectSubmissions, school.id, activeExam.id);
  }, [activeExam, school, subjectSubmissions]);

  const availableClasses = useMemo(
    () => bundle?.summaryByClass.map((c) => c.className) ?? [],
    [bundle]
  );

  const effectiveClass =
    selectedClass !== 'all' && availableClasses.includes(selectedClass)
      ? selectedClass
      : availableClasses[0] ?? '';

  const targetOwnStudent =
    lockedStudent ?? students.find((s) => s.id === selectedStudentId) ?? students[0];

  const ownResult = useMemo(() => {
    if (!bundle || !targetOwnStudent) return null;
    return bundle.getOwnResult(targetOwnStudent);
  }, [bundle, targetOwnStudent]);

  const handleExportCsv = () => {
    if (!bundle || !activeExam) return;
    const summary = bundle.summaryByClass.find((c) => c.className === effectiveClass) ?? bundle.summaryByClass[0];
    if (!summary) return;
    const header = ['Rank', 'Roll', 'Student Name', 'Gender', 'Class', 'Total Obtained', 'Full Marks', 'Avg %', 'GPA', 'Grade', 'Status'];
    const lines = summary.rows.map((r) => [
      r.rank,
      r.roll,
      `"${r.studentName.replace(/"/g, '""')}"`,
      r.gender,
      r.className,
      r.totalObtained,
      r.totalFull,
      r.avgPct,
      r.gpa.toFixed(2),
      r.letterGrade,
      r.passed ? 'Pass' : 'Fail',
    ].join(','));
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeExam.titleEn.replace(/\s+/g, '_')}_${summary.className.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (schoolExams.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-xs text-slate-500 text-center">
        {b(
          'এখনো কোনো পরীক্ষার ফলাফল রেকর্ড তৈরি হয়নি। পরীক্ষা ও নম্বর এন্ট্রি শুরু করলে ফলাফল বিশ্লেষণ এখানে প্রদর্শিত হবে।',
          'No examination records found yet. Results and reports will appear once exams and marks are entered.',
          lang
        )}
      </div>
    );
  }

  if (!activeExam || !bundle) return null;

  const statusBadge =
    activeExam.status === 'published'
      ? {
          cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
          label: b('প্রকাশিত (Published)', 'Published', lang),
        }
      : activeExam.status === 'finalized'
        ? {
            cls: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800',
            label: b('চূড়ান্তকৃত (Finalized — প্রকাশের অপেক্ষায়)', 'Finalized (Ready to Publish)', lang),
          }
        : {
            cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
            label: b(`খসড়া (${activeExam.status === 'draft' ? 'Draft' : activeExam.status})`, `Draft (${activeExam.status})`, lang),
          };

  const currentSummary =
    bundle.summaryByClass.find((c) => c.className === effectiveClass) ?? bundle.summaryByClass[0];
  const currentDetailed =
    bundle.detailedByClass.find((c) => c.className === effectiveClass) ?? bundle.detailedByClass[0];

  return (
    <div className="space-y-5 text-xs">
      {/* Header & Draft -> Finalize -> Publish Workflow Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              {isOwnOnly
                ? b('নিজের পরীক্ষার ফলাফল (Personal Result)', 'Student Personal Result Report', lang)
                : b('বিস্তারিত ফলাফল ও মেধাক্রম বিশ্লেষণ কেন্দ্র (৫টি ফলাফল ভিউ)', 'Comprehensive Result & Analytics Center (5 Modes)', lang)}
            </h2>
            <p className="text-slate-500 mt-0.5">
              {b(activeExam.titleBn, activeExam.titleEn, lang)} · {activeExam.dateRange}
              {activeExam.finalizedAt ? ` · Finalized: ${activeExam.finalizedAt}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              aria-label={b('পরীক্ষা নির্বাচন', 'Select Exam', lang)}
              value={activeExam.id}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                setActionFeedback(null);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
            >
              {schoolExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {b(ex.titleBn, ex.titleEn, lang)} ({ex.className})
                </option>
              ))}
            </select>

            <span className={`px-2.5 py-1.5 rounded-lg border font-bold ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>

            {!isOwnOnly && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {b('প্রিন্ট', 'Print', lang)}
                </button>
              </>
            )}
          </div>
        </div>

        {/* School Admin Draft -> Finalize -> Publish Controls */}
        {role === 'school_admin' && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="space-y-0.5">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                {b('ফলাফল প্রকাশের ধাপ: Draft → Finalize → Publish', 'Result Approval Pipeline: Draft → Finalize → Publish', lang)}
              </div>
              <div className="text-[11px] text-slate-500">
                {completionProgress && completionProgress.totalCount > 0
                  ? b(
                      `বিষয়ভিত্তিক নম্বর জমা: ${completionProgress.completedCount}/${completionProgress.totalCount}টি সম্পন্ন`,
                      `Subject submissions: ${completionProgress.completedCount}/${completionProgress.totalCount} completed`,
                      lang
                    )
                  : b(
                      `মোট এন্ট্রি: ${activeExam.entries.length}টি · প্রকাশের পূর্বে Finalize নিশ্চিত করুন।`,
                      `Total entries: ${activeExam.entries.length} · Finalize marks before publishing to parents.`,
                      lang
                    )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeExam.status !== 'finalized' && activeExam.status !== 'published' && onFinalizeExam && (
                <button
                  type="button"
                  onClick={() => setFinalizeConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {b('চূড়ান্ত করুন (Finalize Result)', 'Finalize Result', lang)}
                </button>
              )}

              {activeExam.status === 'finalized' && onPublishExam && (
                <button
                  type="button"
                  onClick={() => {
                    const res = onPublishExam(activeExam.id);
                    if (res) {
                      setActionFeedback({ ok: res.allowed, msg: res.message });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {b('ফলাফল প্রকাশ করুন (Publish Result)', 'Publish Result', lang)}
                </button>
              )}

              {activeExam.status === 'published' && onHoldExam && (
                <button
                  type="button"
                  onClick={() => {
                    onHoldExam(activeExam.id);
                    setActionFeedback({
                      ok: true,
                      msg: b('ফলাফল পুনরায় যাচাইয়ের জন্য স্থগিত করা হয়েছে।', 'Result moved back to Draft/Held for review.', lang),
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  {b('ফলাফল স্থগিত করুন (Unpublish)', 'Hold / Unpublish', lang)}
                </button>
              )}
            </div>
          </div>
        )}

        {actionFeedback && (
          <div
            className={`p-3 rounded-lg border font-semibold ${
              actionFeedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
            }`}
          >
            {actionFeedback.msg}
          </div>
        )}

        {/* Mode Switcher Tabs (5 Viewing Modes) */}
        {!isOwnOnly && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800 no-print">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'summary_class' as const, bn: '১. সংক্ষিপ্ত শ্রেণির ফলাফল', en: '1. Summary Class' },
                { id: 'detailed_class' as const, bn: '২. বিস্তারিত শ্রেণির ফলাফল', en: '2. Detailed Class' },
                { id: 'own_result' as const, bn: '৩. একক শিক্ষার্থীর ফলাফল', en: '3. Own Result' },
                { id: 'class_wise' as const, bn: '৪. শ্রেণিভিত্তিক (ছাত্র/ছাত্রী পাস)', en: '4. Class-wise Boys/Girls' },
                { id: 'whole_institution' as const, bn: '৫. পুরো প্রতিষ্ঠানের ফলাফল', en: '5. Whole Institution' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer transition-colors ${
                    activeMode === m.id
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {b(m.bn, m.en, lang)}
                </button>
              ))}
            </div>

            {(activeMode === 'summary_class' || activeMode === 'detailed_class') && availableClasses.length > 0 && (
              <select
                aria-label={b('শ্রেণি নির্বাচন', 'Filter Class', lang)}
                value={effectiveClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
              >
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            )}

            {activeMode === 'own_result' && students.length > 0 && (
              <select
                aria-label={b('শিক্ষার্থী নির্বাচন', 'Select Student', lang)}
                value={targetOwnStudent?.id ?? ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.nameBn} ({st.className} · Roll {st.roll})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* MODE 1: সংক্ষিপ্ত শ্রেণির ফলাফল (Summary Class Result) */}
      {activeMode === 'summary_class' && currentSummary && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: b('মোট শিক্ষার্থী', 'Total Students', lang), value: currentSummary.totalStudents, cls: 'text-slate-900 dark:text-white' },
              { label: b('পাস করেছে', 'Passed', lang), value: `${currentSummary.passedCount} (${currentSummary.passPct}%)`, cls: 'text-emerald-700 dark:text-emerald-400' },
              { label: b('ফেল করেছে', 'Failed', lang), value: `${currentSummary.failedCount} (${currentSummary.failPct}%)`, cls: 'text-red-600 dark:text-red-400' },
              { label: b('সর্বোচ্চ নম্বর', 'Highest Marks', lang), value: currentSummary.highestMarks, cls: 'text-blue-700 dark:text-blue-400' },
              { label: b('সর্বনিম্ন নম্বর', 'Lowest Marks', lang), value: currentSummary.lowestMarks, cls: 'text-amber-700 dark:text-amber-400' },
              { label: b('শ্রেণি', 'Class', lang), value: currentSummary.className, cls: 'text-indigo-700 dark:text-indigo-400' },
            ].map((card) => (
              <div key={card.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500">{card.label}</div>
                <div className={`text-lg font-extrabold tabular-nums mt-0.5 ${card.cls}`}>{card.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm flex items-center justify-between">
              <span>{currentSummary.className} — {b('সংক্ষিপ্ত শ্রেণির ফলাফল', 'Summary Class Result', lang)}</span>
              <span className="text-xs text-slate-500 font-normal">
                {b(`পাসের হার: ${currentSummary.passPct}%`, `Pass Rate: ${currentSummary.passPct}%`, lang)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                    <th className="py-2.5 px-4 font-semibold">{b('রোল', 'Roll', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold">{b('শিক্ষার্থীর নাম', 'Student Name', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{b('মোট নম্বর', 'Total Marks', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold text-center">{b('গ্রেড', 'Grade', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">GPA</th>
                    <th className="py-2.5 px-3 font-semibold text-center">{b('অবস্থান (Rank)', 'Rank', lang)}</th>
                    <th className="py-2.5 px-4 font-semibold text-center">{b('ফলাফল', 'Pass / Fail', lang)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {currentSummary.rows.map((row) => (
                    <tr key={row.studentId}>
                      <td className="py-2.5 px-4 font-mono font-bold tabular-nums">#{row.roll}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{row.studentName}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                        {row.totalObtained} / {row.totalFull}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{row.letterGrade}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold">{row.gpa.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-center font-bold text-blue-700 dark:text-blue-400">
                        {RANK_ORDINALS_EN(row.rank)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            row.passed
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                              : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400'
                          }`}
                        >
                          {row.passed ? b('পাস (Pass)', 'Pass', lang) : b('ফেল (Fail)', 'Fail', lang)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: বিস্তারিত শ্রেণির ফলাফল (Detailed Class Result + Previous Rank -> Current Rank) */}
      {activeMode === 'detailed_class' && currentDetailed && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-blue-700" />
              {currentDetailed.className} — {b('বিস্তারিত বিষয়ভিত্তিক ফলাফল ও অবস্থান পরিবর্তন', 'Detailed Subject Matrix & Previous → Current Rank', lang)}
            </div>
            <span className="text-[11px] text-slate-500">
              {b('পূর্বের অবস্থান → বর্তমান অবস্থান দেখানো হয়েছে', 'Shows Previous Rank → Current Rank progression', lang)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <th className="py-2.5 px-3 font-semibold">{b('রোল', 'Roll', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold">{b('শিক্ষার্থীর নাম', 'Student', lang)}</th>
                  {currentDetailed.subjectsList.map((sub) => (
                    <th key={sub.subjectEn} className="py-2.5 px-2.5 font-semibold text-center whitespace-nowrap">
                      {b(sub.subjectBn, sub.subjectEn, lang)}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 font-semibold text-right">{b('মোট', 'Total', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">GPA</th>
                  <th className="py-2.5 px-3 font-semibold text-center">{b('পূর্বের → বর্তমান র‍্যাংক', 'Prev → Curr Rank', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-center">{b('অবস্থা', 'Status', lang)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {currentDetailed.rows.map((row) => (
                  <tr key={row.studentId}>
                    <td className="py-2.5 px-3 font-mono font-bold tabular-nums">#{row.roll}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{row.studentName}</td>
                    {currentDetailed.subjectsList.map((sub) => {
                      const cell = row.subjectResults.find((s) => s.subjectEn === sub.subjectEn);
                      return (
                        <td key={sub.subjectEn} className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                          {cell ? (
                            <span className={cell.passed ? '' : 'text-red-600 dark:text-red-400 font-bold'}>
                              {cell.total}{' '}
                              <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400">
                                ({cell.letterGrade})
                              </span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold">{row.totalObtained}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold">{row.gpa.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap font-bold">
                      {row.previousRank !== null ? (
                        <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                          {RANK_ORDINALS_EN(row.previousRank)}
                          <ArrowRight className="w-3 h-3" />
                          <span className="text-emerald-700 dark:text-emerald-400">{RANK_ORDINALS_EN(row.currentRank)}</span>
                        </span>
                      ) : (
                        <span className="text-blue-700 dark:text-blue-400">{RANK_ORDINALS_EN(row.currentRank)}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          row.passed
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                            : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400'
                        }`}
                      >
                        {row.passed ? b('পাস', 'Pass', lang) : b('ফেল', 'Fail', lang)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODE 3: নিজের ফলাফল (Own Result — Student Profile & Parent Portal strictly isolated) */}
      {activeMode === 'own_result' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          {!targetOwnStudent || !ownResult ? (
            <p className="text-slate-500 text-center py-4">
              {b('নির্বাচিত শিক্ষার্থীর জন্য এই পরীক্ষার কোনো নম্বর পাওয়া যায়নি।', 'No result records found for the selected student in this exam.', lang)}
            </p>
          ) : !ownResult.isPublished && isOwnOnly ? (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {b(
                'এই পরীক্ষার ফলাফল এখনো প্রকাশিত (Published) হয়নি। চূড়ান্ত প্রকাশের পর এখানে নিজস্ব নম্বরপত্র দেখা যাবে।',
                'This exam result has not been published yet. Personal marksheet unlocks upon official publication.',
                lang
              )}
            </div>
          ) : (
            (() => {
              // When Admin/Teacher inspects Mode 3 before publication, still allow preview from detailedByClass
              const previewRow =
                ownResult.isPublished
                  ? null
                  : bundle.detailedByClass
                      .find((d) => d.className === targetOwnStudent.className)
                      ?.rows.find((r) => r.studentId === targetOwnStudent.id) ?? null;

              const subjects = ownResult.isPublished ? ownResult.subjects : previewRow?.subjectResults ?? [];
              const totalObt = ownResult.isPublished ? ownResult.totalObtained : previewRow?.totalObtained ?? 0;
              const totalFull = ownResult.isPublished ? ownResult.totalFull : previewRow?.totalFull ?? 0;
              const gpa = ownResult.isPublished ? ownResult.gpa : previewRow?.gpa ?? 0;
              const grade = ownResult.isPublished ? ownResult.letterGrade : previewRow?.letterGrade ?? '—';
              const prevRank = ownResult.isPublished ? ownResult.previousRank : previewRow?.previousRank ?? null;
              const currRank = ownResult.isPublished ? ownResult.currentRank : previewRow?.currentRank ?? 0;
              const passed = ownResult.isPublished ? ownResult.passed : previewRow?.passed ?? false;

              if (subjects.length === 0) {
                return (
                  <p className="text-slate-500 text-center py-4">
                    {b('এই পরীক্ষার কোনো নম্বর এখনো এন্ট্রি করা হয়নি।', 'No marks entered for this student yet.', lang)}
                  </p>
                );
              }

              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-emerald-700" />
                        {targetOwnStudent.nameBn} ({targetOwnStudent.className} · Roll #{targetOwnStudent.roll})
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        ID: {targetOwnStudent.permanentId} · {b(activeExam.titleBn, activeExam.titleEn, lang)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer no-print"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {b('নম্বরপত্র প্রিন্ট', 'Print Marksheet', lang)}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-[11px] text-slate-500">{b('মোট নম্বর', 'Total Marks', lang)}</div>
                      <div className="text-base font-extrabold tabular-nums mt-0.5">{totalObt} / {totalFull}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-[11px] text-slate-500">GPA</div>
                      <div className="text-base font-extrabold tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">{gpa.toFixed(2)}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-[11px] text-slate-500">{b('গ্রেড', 'Letter Grade', lang)}</div>
                      <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 mt-0.5">{grade}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-[11px] text-slate-500">{b('পূর্বের বনাম বর্তমান অবস্থান', 'Prev vs Current Rank', lang)}</div>
                      <div className="text-base font-extrabold text-indigo-700 dark:text-indigo-400 mt-0.5">
                        {prevRank !== null ? `${RANK_ORDINALS_EN(prevRank)} → ${RANK_ORDINALS_EN(currRank)}` : RANK_ORDINALS_EN(currRank)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-[11px] text-slate-500">{b('ফলাফল', 'Result Status', lang)}</div>
                      <div className={`text-base font-extrabold mt-0.5 ${passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {passed ? b('উত্তীর্ণ (Pass)', 'Passed', lang) : b('অনুত্তীর্ণ (Fail)', 'Failed', lang)}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                          <th className="py-2.5 px-3 font-semibold">{b('বিষয়', 'Subject', lang)}</th>
                          <th className="py-2.5 px-3 font-semibold text-right">{b('লিখিত', 'Written', lang)}</th>
                          <th className="py-2.5 px-3 font-semibold text-right">MCQ</th>
                          <th className="py-2.5 px-3 font-semibold text-right">{b('মৌখিক/ধারাবাহিক', 'Oral + CA', lang)}</th>
                          <th className="py-2.5 px-3 font-semibold text-right">{b('প্রাপ্ত মোট', 'Total', lang)}</th>
                          <th className="py-2.5 px-3 font-semibold text-center">{b('গ্রেড', 'Grade', lang)}</th>
                          <th className="py-2.5 px-3 font-semibold text-right">{b('গ্রেড পয়েন্ট', 'Point', lang)}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {subjects.map((sub) => (
                          <tr key={sub.subjectEn}>
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{b(sub.subjectBn, sub.subjectEn, lang)}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{sub.written}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{sub.mcq}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{sub.oral + sub.continuous}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums font-bold">{sub.total} / {sub.fullMarks}</td>
                            <td className="py-2.5 px-3 text-center font-bold">{sub.letterGrade}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums font-bold">{sub.gpa.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* MODE 4: শ্রেণিভিত্তিক ফলাফল (Class-wise Result with Boys & Girls Pass Breakdown) */}
      {activeMode === 'class_wise' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-700" />
            {b('শ্রেণিভিত্তিক ফলাফল (ছাত্র ও ছাত্রী আলাদা পাস হিসাবসহ)', 'Class-wise Result Summary (Boys & Girls Pass Breakdown)', lang)}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{b('শ্রেণি', 'Class', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('মোট শিক্ষার্থী', 'Total', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('ছাত্র পাস (মোট)', 'Boys Passed', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('ছাত্রী পাস (মোট)', 'Girls Passed', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('মোট পাস / ফেল', 'Pass / Fail', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('পাসের হার %', 'Pass %', lang)}</th>
                  <th className="py-2.5 px-4 font-semibold">{b('শ্রেণির সর্বোচ্চ নম্বরপ্রাপ্ত', 'Class Top Scorer', lang)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {bundle.classWiseBreakdown.map((cw) => (
                  <tr key={cw.className}>
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{cw.className}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold">{cw.totalStudents}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold text-blue-700 dark:text-blue-400">
                      {cw.boysPassed} / {cw.boysCount}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold text-pink-700 dark:text-pink-400">
                      {cw.girlsPassed} / {cw.girlsCount}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">{cw.totalPassed}</span> /{' '}
                      <span className="text-red-600 dark:text-red-400 font-bold">{cw.totalFailed}</span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-extrabold text-emerald-700 dark:text-emerald-400">
                      {cw.passPct}%
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-white">{cw.highestScorerName}</span>{' '}
                      <span className="text-slate-500 tabular-nums">({cw.highestMarks})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODE 5: পুরো প্রতিষ্ঠানের ফলাফল (Whole Institution Result + Merit List) */}
      {activeMode === 'whole_institution' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: b('মোট পরীক্ষার্থী', 'Total Appeared', lang), value: bundle.wholeInstitution.totalStudents, cls: 'text-slate-900 dark:text-white' },
              { label: b('মোট পাস (হার)', 'Total Passed', lang), value: `${bundle.wholeInstitution.totalPassed} (${bundle.wholeInstitution.passPct}%)`, cls: 'text-emerald-700 dark:text-emerald-400' },
              { label: b('মোট ফেল (হার)', 'Total Failed', lang), value: `${bundle.wholeInstitution.totalFailed} (${bundle.wholeInstitution.failPct}%)`, cls: 'text-red-600 dark:text-red-400' },
              { label: b('ছাত্র পাস', 'Boys Passed', lang), value: `${bundle.wholeInstitution.boysPassed}/${bundle.wholeInstitution.totalBoys}`, cls: 'text-blue-700 dark:text-blue-400' },
              { label: b('ছাত্রী পাস', 'Girls Passed', lang), value: `${bundle.wholeInstitution.girlsPassed}/${bundle.wholeInstitution.totalGirls}`, cls: 'text-pink-700 dark:text-pink-400' },
              { label: b('সেরা ফলাফলকৃত শ্রেণি', 'Top Performing Class', lang), value: bundle.wholeInstitution.highestScoringClass, cls: 'text-indigo-700 dark:text-indigo-400' },
            ].map((item) => (
              <div key={item.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div className={`text-base font-extrabold tabular-nums mt-0.5 ${item.cls}`}>{item.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              {b('পুরো প্রতিষ্ঠানের সম্মিলিত মেধাতালিকা (1st, 2nd, 3rd...)', 'Institution-Wide Top Merit List', lang)}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                    <th className="py-2.5 px-4 font-semibold">{b('মেধাক্রম', 'Merit Position', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold">{b('শিক্ষার্থীর নাম', 'Student Name', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold">{b('শ্রেণি ও রোল', 'Class & Roll', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{b('প্রাপ্ত নম্বর (%)', 'Marks (%)', lang)}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">GPA</th>
                    <th className="py-2.5 px-4 font-semibold text-center">{b('গ্রেড', 'Grade', lang)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {bundle.wholeInstitution.topMeritList.slice(0, 20).map((m) => (
                    <tr key={m.studentId}>
                      <td className="py-2.5 px-4 font-extrabold text-blue-700 dark:text-blue-400">
                        <span className="inline-flex items-center gap-1">
                          {m.rank <= 3 && <Award className="w-3.5 h-3.5 text-amber-500" />}
                          {RANK_ORDINALS_EN(m.rank)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{m.studentName}</td>
                      <td className="py-2.5 px-3">{m.className} · Roll #{m.roll}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                        {m.totalObtained}/{m.totalFull} ({m.avgPct}%)
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold">{m.gpa.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-center font-bold text-emerald-700 dark:text-emerald-400">{m.letterGrade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Finalize Result */}
      {finalizeConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-700" />
              {b('ফলাফল চূড়ান্ত করার নিশ্চিতকরণ', 'Confirm Result Finalization', lang)}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {b(
                `আপনি কি "${activeExam.titleBn}" পরীক্ষার ফলাফল চূড়ান্ত (Finalize) করতে চান? চূড়ান্ত করার পর মেধাক্রম লক হয়ে যাবে এবং প্রকাশের জন্য প্রস্তুত হবে।`,
                `Are you sure you want to finalize "${activeExam.titleEn}"? Once finalized, marks and rankings lock for publication.`,
                lang
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFinalizeConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {b('বাতিল', 'Cancel', lang)}
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = onFinalizeExam?.(activeExam.id);
                  if (res) {
                    setActionFeedback({ ok: res.allowed, msg: res.message });
                  }
                  setFinalizeConfirmOpen(false);
                }}
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer"
              >
                {b('হ্যাঁ, চূড়ান্ত করুন (Finalize)', 'Confirm Finalize', lang)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

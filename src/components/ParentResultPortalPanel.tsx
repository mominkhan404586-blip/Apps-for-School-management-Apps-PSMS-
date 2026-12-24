import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Award,
  Bell,
  CheckCircle2,
  Clock,
  Printer,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { ExamRecord, GradingRuleItem, Language, SchoolRecord, StudentRecord } from '../types';
import {
  type DigitalMarksheetData,
  type ResultPublicationRecord,
  type ResultPublicationSettings,
  buildStudentDigitalMarksheet,
  computeParentChildResultBundle,
  createDefaultResultPublicationSettings,
} from '../utils/resultPublicationEngine';
import { b } from '../i18n/translations';
import { DigitalMarksheetModal } from './DigitalMarksheetModal';

interface ParentResultPortalPanelProps {
  lang: Language;
  linkedChildren: StudentRecord[];
  activeChildId: string;
  onSelectChild?: (childId: string) => void;
  allStudents: StudentRecord[];
  schools: SchoolRecord[];
  exams: ExamRecord[];
  publications: ResultPublicationRecord[];
  settingsBySchool: Record<string, ResultPublicationSettings>;
  gradingRules?: GradingRuleItem[];
}

export const ParentResultPortalPanel: React.FC<ParentResultPortalPanelProps> = ({
  lang,
  linkedChildren,
  activeChildId,
  onSelectChild,
  allStudents,
  schools,
  exams,
  publications,
  settingsBySchool,
  gradingRules,
}) => {
  const [selectedChildId, setSelectedChildId] = useState(activeChildId || linkedChildren[0]?.id || '');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [marksheetModalData, setMarksheetModalData] = useState<DigitalMarksheetData[] | null>(null);

  const effectiveChild =
    linkedChildren.find((c) => c.id === selectedChildId) ??
    linkedChildren.find((c) => c.id === activeChildId) ??
    linkedChildren[0];

  const effectiveSchoolSettings = useMemo(() => {
    if (!effectiveChild) return null;
    return {
      ...createDefaultResultPublicationSettings(effectiveChild.schoolId),
      ...(settingsBySchool[effectiveChild.schoolId] ?? {}),
    };
  }, [effectiveChild, settingsBySchool]);
  const allowIndividualMarksheet = effectiveSchoolSettings?.publishIndividualMarksheet !== false;

  const bundle = useMemo(() => {
    if (!effectiveChild) return null;
    return computeParentChildResultBundle({
      child: effectiveChild,
      exams,
      allStudents,
      publications,
      settingsBySchool,
      gradingRules,
    });
  }, [effectiveChild, exams, allStudents, publications, settingsBySchool, gradingRules]);

  const activeExamResult = useMemo(() => {
    if (!bundle || bundle.publishedExams.length === 0) return null;
    return (
      bundle.publishedExams.find((ex) => ex.examId === selectedExamId) ??
      bundle.latestResult
    );
  }, [bundle, selectedExamId]);

  const chartData = useMemo(() => {
    if (!activeExamResult) return [];
    return activeExamResult.subjects.map((s) => ({
      name: lang === 'bn' ? s.subjectBn : s.subjectEn,
      obtained: s.absent ? 0 : s.obtained,
      full: s.fullMarks,
    }));
  }, [activeExamResult, lang]);

  const openMarksheet = (examId: string) => {
    if (!effectiveChild) return;
    const exam = exams.find((e) => e.id === examId);
    const school = schools.find((s) => s.id === effectiveChild.schoolId);
    const pub = publications.find((p) => p.examId === examId && p.schoolId === effectiveChild.schoolId);
    const settings =
      settingsBySchool[effectiveChild.schoolId] ??
      createDefaultResultPublicationSettings(effectiveChild.schoolId);
    if (!exam) return;
    const ms = buildStudentDigitalMarksheet({
      school,
      exam,
      student: effectiveChild,
      allStudents,
      publication: pub,
      settings,
      gradingRules,
      originUrl: typeof window !== 'undefined' ? window.location.origin : '',
    });
    if (ms) {
      setMarksheetModalData([ms]);
    }
  };

  if (!effectiveChild || !bundle) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs text-slate-500">
        {b('সংযুক্ত কোনো শিক্ষার্থী পাওয়া যায়নি।', 'No linked child found for this parent account.', lang)}
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="parent-result-portal">
      {/* Multi-child switcher */}
      {linkedChildren.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300 px-2">
            <Users className="w-3.5 h-3.5 text-emerald-700" />
            {b('সন্তান নির্বাচন করুন:', 'Select Child:', lang)}
          </span>
          {linkedChildren.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setSelectedChildId(ch.id);
                setSelectedExamId('');
                onSelectChild?.(ch.id);
              }}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                ch.id === effectiveChild.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {ch.nameBn} ({ch.className})
            </button>
          ))}
        </div>
      )}

      {/* Result Published Notification Banner */}
      {bundle.latestResult && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Bell className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">
                {b(
                  `নতুন ফলাফল প্রকাশিত হয়েছে: ${bundle.latestResult.examTitleBn}`,
                  `Result Published: ${bundle.latestResult.examTitleEn}`,
                  lang
                )}
              </p>
              <p className="text-emerald-800/80 dark:text-emerald-300/80">
                {b(
                  `${effectiveChild.nameBn} • প্রকাশের তারিখ: ${bundle.latestResult.publishedAt.slice(0, 10)} • ভার্সন v${bundle.latestResult.versionNumber}`,
                  `${effectiveChild.nameEn || effectiveChild.nameBn} • Published: ${bundle.latestResult.publishedAt.slice(0, 10)} • v${bundle.latestResult.versionNumber}`,
                  lang
                )}
              </p>
            </div>
          </div>
          {allowIndividualMarksheet ? (
            <button
              type="button"
              onClick={() => openMarksheet(bundle.latestResult!.examId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {b('মার্কশিট ও PDF ডাউনলোড', 'Marksheet & PDF', lang)}
            </button>
          ) : (
            <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              {b('মার্কশিট ডাউনলোড সাময়িকভাবে বন্ধ', 'Marksheet download disabled by school', lang)}
            </span>
          )}
        </div>
      )}

      {/* Strict Unpublished Notice */}
      {bundle.hiddenUnpublishedCount > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          <span>
            {b(
              `${bundle.hiddenUnpublishedCount}টি পরীক্ষার ফলাফল এখনো প্রক্রিয়াধীন। অ্যাডমিন প্রকাশ করার পর এখানে দৃশ্যমান হবে।`,
              `${bundle.hiddenUnpublishedCount} exam result(s) are pending publication by the school admin and are not yet visible.`,
              lang
            )}
          </span>
        </div>
      )}

      {bundle.publishedExams.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <Award className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {b('এখনো কোনো প্রকাশিত ফলাফল নেই', 'No published results yet', lang)}
          </p>
          <p className="text-xs text-slate-500">
            {b(
              'বিদ্যালয় অ্যাডমিন নির্ধারিত সময়ে ফলাফল প্রকাশ করলে তা এখানে স্বয়ংক্রিয়ভাবে দেখাবে।',
              'Once your school admin publishes an exam result, it will appear here automatically.',
              lang
            )}
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI Row + Previous Exam Comparison */}
          {activeExamResult && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-[11px] font-semibold text-slate-500">{b('মোট নম্বর', 'Total Marks', lang)}</p>
                <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                  {activeExamResult.totalObtained}/{activeExamResult.totalFull}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">{activeExamResult.percentage}%</p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-[11px] font-semibold text-slate-500">GPA & {b('গ্রেড', 'Grade', lang)}</p>
                <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">
                  {activeExamResult.gpa.toFixed(2)} ({activeExamResult.letterGrade})
                </p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  {activeExamResult.passed ? b('উত্তীর্ণ', 'Passed', lang) : b('অকৃতকার্য', 'Failed', lang)}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-[11px] font-semibold text-slate-500">
                  {activeExamResult.showMeritList ? b('শ্রেণিতে অবস্থান', 'Class Position', lang) : b('ফলাফল অবস্থা', 'Status', lang)}
                </p>
                <p className="text-xl font-extrabold text-blue-700 dark:text-blue-400 mt-1">
                  {activeExamResult.showMeritList && activeExamResult.position != null
                    ? `#${activeExamResult.position}`
                    : activeExamResult.passed
                      ? b('পাস', 'PASS', lang)
                      : b('ফেল', 'FAIL', lang)}
                </p>
                <p className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                  {activeExamResult.verificationId}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-[11px] font-semibold text-slate-500">
                  {b('পূর্ববর্তী পরীক্ষার তুলনা', 'Vs Previous Exam', lang)}
                </p>
                {bundle.deltaFromPrevious.hasPrevious ? (
                  <div className="mt-1 flex items-center gap-1.5">
                    {bundle.deltaFromPrevious.percentageDelta >= 0 ? (
                      <TrendingUp className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <TrendingDown className="w-5 h-5 text-red-600" />
                    )}
                    <span
                      className={`text-xl font-extrabold ${
                        bundle.deltaFromPrevious.percentageDelta >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {bundle.deltaFromPrevious.percentageDelta >= 0 ? '+' : ''}
                      {bundle.deltaFromPrevious.percentageDelta}%
                    </span>
                  </div>
                ) : (
                  <p className="text-sm font-bold text-slate-400 mt-2">
                    {b('তুলনার তথ্য নেই', 'No prior exam', lang)}
                  </p>
                )}
                {bundle.deltaFromPrevious.hasPrevious && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    GPA {bundle.deltaFromPrevious.gpaDelta >= 0 ? '+' : ''}
                    {bundle.deltaFromPrevious.gpaDelta.toFixed(2)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Subject-wise Performance Chart + Examination History */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('বিষয়ভিত্তিক পারফরম্যান্স', 'Subject-wise Performance', lang)}
                </h3>
                {activeExamResult && allowIndividualMarksheet && (
                  <button
                    type="button"
                    onClick={() => openMarksheet(activeExamResult.examId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                    {b('ডিজিটাল মার্কশিট', 'Digital Marksheet', lang)}
                  </button>
                )}
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="obtained" name={b('প্রাপ্ত নম্বর', 'Obtained', lang)} fill="#047857" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="full" name={b('পূর্ণমান', 'Full', lang)} fill="#cbd5e1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('প্রকাশিত পরীক্ষার ইতিহাস', 'Published Exam History', lang)}
              </h3>
              <div className="space-y-2">
                {bundle.publishedExams.map((ex) => {
                  const active = ex.examId === activeExamResult?.examId;
                  return (
                    <button
                      key={ex.examId}
                      type="button"
                      onClick={() => setSelectedExamId(ex.examId)}
                      className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {lang === 'bn' ? ex.examTitleBn : ex.examTitleEn}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          v{ex.versionNumber}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-[11px] text-slate-500">
                        <span>{ex.publishedAt.slice(0, 10)}</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {ex.percentage}% • GPA {ex.gpa.toFixed(2)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      <DigitalMarksheetModal
        open={Boolean(marksheetModalData)}
        onClose={() => setMarksheetModalData(null)}
        lang={lang}
        marksheets={marksheetModalData ?? []}
      />
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  History,
  Lock,
  Printer,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import type {
  ExamRecord,
  GradingRuleItem,
  Language,
  ResultAuditEntry,
  SchoolRecord,
  StudentRecord,
} from '../types';
import {
  type DigitalMarksheetData,
  type RankingCriteria,
  type ResultPublicationRecord,
  type ResultPublicationSettings,
  buildMasterResultSheet,
  buildMeritListReport,
  buildResultAnnouncementPayloads,
  buildStudentDigitalMarksheet,
  computeResultStatisticsReport,
  createDefaultResultPublicationSettings,
  exportMasterResultSheetToCsv,
  exportMeritListToCsv,
  exportStatisticsToCsv,
  isResultVisibleToGuardian,
} from '../utils/resultPublicationEngine';
import { b } from '../i18n/translations';
import { DigitalMarksheetModal } from './DigitalMarksheetModal';

export interface ResultPublicationControlCenterProps {
  lang: Language;
  school: SchoolRecord;
  exams: ExamRecord[];
  students: StudentRecord[];
  publications: ResultPublicationRecord[];
  settings: ResultPublicationSettings;
  resultAuditLogs: ResultAuditEntry[];
  gradingRules?: GradingRuleItem[];
  actorName: string;
  onUpdateSettings: (next: ResultPublicationSettings) => void;
  onApproveResult: (examId: string) => void;
  onSchedulePublish: (examId: string, scheduledIso: string) => void;
  onPublishResult: (examId: string, revisionReason: string) => void;
  onUnpublishResult: (examId: string, reason: string) => void;
  onOpenPublicPortal?: () => void;
  initialSubTab?: ControlSubTab;
  onRequestLoadVersions?: (publicationId: string) => void;
}

export type ControlSubTab = 'lifecycle' | 'master' | 'merit' | 'marksheets' | 'stats' | 'versions' | 'settings';

const GRADE_COLORS = ['#047857', '#059669', '#10b981', '#0284c7', '#6366f1', '#f59e0b', '#dc2626', '#991b1b'];

export const ResultPublicationControlCenter: React.FC<ResultPublicationControlCenterProps> = ({
  lang,
  school,
  exams,
  students,
  publications,
  settings,
  resultAuditLogs,
  gradingRules,
  actorName,
  onUpdateSettings,
  onApproveResult,
  onSchedulePublish,
  onPublishResult,
  onUnpublishResult,
  onOpenPublicPortal,
  initialSubTab = 'lifecycle',
  onRequestLoadVersions,
}) => {
  const [subTab, setSubTab] = useState<ControlSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id ?? '');
  const [scheduleInput, setScheduleInput] = useState('');
  const [revisionReason, setRevisionReason] = useState('');
  const [unpublishReason, setUnpublishReason] = useState('');
  const [actionNotice, setActionNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [marksheetPack, setMarksheetPack] = useState<DigitalMarksheetData[] | null>(null);

  // Master sheet filters
  const [masterSort, setMasterSort] = useState<'roll' | 'merit'>('roll');
  const [masterPassFilter, setMasterPassFilter] = useState<'all' | 'pass' | 'fail'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [meritTopN, setMeritTopN] = useState<number>(0);

  const activeExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? exams[0],
    [exams, selectedExamId]
  );

  const activePub = useMemo(
    () => (activeExam ? publications.find((p) => p.examId === activeExam.id && p.schoolId === school.id) : undefined),
    [activeExam, publications, school.id]
  );

  const effectiveSettings = useMemo(
    () => ({ ...createDefaultResultPublicationSettings(school.id), ...settings }),
    [school.id, settings]
  );
  const isAlreadyPublishedOnce = Boolean(
    activePub && ((activePub.currentVersion ?? 0) > 0 || activePub.versions.length > 0)
  );
  const isVisibleNow = isResultVisibleToGuardian(activePub, activeExam);

  useEffect(() => {
    if (
      subTab === 'versions' &&
      activePub &&
      activePub.currentVersion > activePub.versions.length &&
      onRequestLoadVersions
    ) {
      onRequestLoadVersions(activePub.id);
    }
  }, [subTab, activePub, onRequestLoadVersions]);

  const availableSections = useMemo(() => {
    if (!activeExam) return [];
    const set = new Set<string>();
    students
      .filter((s) => s.schoolId === school.id && (!activeExam.className || s.className === activeExam.className))
      .forEach((s) => {
        if (s.section) set.add(s.section);
      });
    return Array.from(set).sort();
  }, [students, school.id, activeExam]);

  const masterSheet = useMemo(() => {
    if (!activeExam) return null;
    return buildMasterResultSheet({
      exam: activeExam,
      entries: activeExam.entries,
      students,
      gradingRules,
      showMeritList: effectiveSettings.showMeritList,
      rankingCriteria: effectiveSettings.rankingCriteria,
      classNameFilter: activeExam.className,
      sectionFilter,
      alwaysComputeInternalMerit: true,
    });
  }, [activeExam, students, gradingRules, effectiveSettings.showMeritList, effectiveSettings.rankingCriteria, sectionFilter]);

  const filteredMasterRows = useMemo(() => {
    if (!masterSheet) return [];
    const filtered = masterSheet.rows.filter((r) => {
      if (masterPassFilter === 'pass') return r.passed;
      if (masterPassFilter === 'fail') return !r.passed;
      return true;
    });
    if (masterSort === 'merit') {
      return [...filtered].sort((a, b) => {
        const pa = a.position ?? 999999;
        const pb = b.position ?? 999999;
        if (pa !== pb) return pa - pb;
        return a.roll - b.roll;
      });
    }
    return [...filtered].sort((a, b) => a.roll - b.roll);
  }, [masterSheet, masterPassFilter, masterSort]);

  const meritReport = useMemo(() => {
    if (!activeExam) return null;
    return buildMeritListReport({
      exam: activeExam,
      entries: activeExam.entries,
      students,
      gradingRules,
      rankingCriteria: effectiveSettings.rankingCriteria,
      classNameFilter: activeExam.className,
      sectionFilter,
      topN: meritTopN > 0 ? meritTopN : undefined,
    });
  }, [activeExam, students, gradingRules, effectiveSettings.rankingCriteria, sectionFilter, meritTopN]);

  const previousExam = useMemo(() => {
    if (!activeExam) return undefined;
    return exams.find((e) => e.id !== activeExam.id && e.className === activeExam.className && e.entries.length > 0);
  }, [exams, activeExam]);

  const statsReport = useMemo(() => {
    if (!activeExam) return null;
    return computeResultStatisticsReport({
      exam: activeExam,
      students,
      gradingRules,
      previousExam,
    });
  }, [activeExam, students, gradingRules, previousExam]);

  const announcementPreview = useMemo(() => {
    if (!activeExam || !activePub) return null;
    return buildResultAnnouncementPayloads({
      school,
      exam: activeExam,
      publication: activePub,
      settings: effectiveSettings,
      actorName,
      baseUrl: typeof window !== 'undefined' ? window.location.origin : '',
    });
  }, [school, activeExam, activePub, effectiveSettings, actorName]);

  const allClassMarksheets = useMemo(() => {
    if (!activeExam) return [];
    const examStudentIds = Array.from(new Set(activeExam.entries.map((e) => e.studentId)));
    const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
    return examStudentIds
      .map((sid) => {
        const stu = students.find((s) => s.id === sid);
        if (!stu) return null;
        return buildStudentDigitalMarksheet({
          school,
          exam: activeExam,
          student: stu,
          allStudents: students,
          publication: activePub,
          settings: effectiveSettings,
          gradingRules,
          originUrl,
          forcePreview: true,
        });
      })
      .filter((m): m is DigitalMarksheetData => Boolean(m))
      .sort((a, b) => a.roll - b.roll);
  }, [activeExam, students, school, activePub, effectiveSettings, gradingRules]);

  const prePublishChecklist = useMemo(() => {
    if (!activeExam) return [];
    const classStuCount = students.filter(
      (s) => s.schoolId === school.id && (!activeExam.className || s.className === activeExam.className)
    ).length;
    const examStuCount = new Set(activeExam.entries.map((e) => e.studentId)).size;
    const isApproved = Boolean(
      activePub?.status === 'approved' || activePub?.status === 'published' || activePub?.status === 'republished'
    );
    return [
      {
        ok: activeExam.entries.length > 0,
        labelBn: `মোট নম্বর এন্ট্রি: ${activeExam.entries.length} টি`,
        labelEn: `Marks entries present: ${activeExam.entries.length}`,
      },
      {
        ok: classStuCount === 0 || examStuCount >= classStuCount,
        labelBn: `শিক্ষার্থী কভারেজ: ${examStuCount}/${classStuCount || examStuCount} জন`,
        labelEn: `Student coverage: ${examStuCount}/${classStuCount || examStuCount}`,
      },
      {
        ok: isApproved,
        labelBn: isApproved ? 'অ্যাডমিন অনুমোদন সম্পন্ন' : 'প্রকাশের আগে অনুমোদন (Approve) করা ভালো',
        labelEn: isApproved ? 'Admin approval recorded' : 'Recommend approving before publish',
      },
      {
        ok: effectiveSettings.publicPortalEnabled,
        labelBn: effectiveSettings.publicPortalEnabled ? 'পাবলিক পোর্টাল চালু আছে' : 'পাবলিক পোর্টাল বন্ধ রাখা হয়েছে',
        labelEn: effectiveSettings.publicPortalEnabled ? 'Public Portal enabled' : 'Public Portal disabled',
      },
    ];
  }, [activeExam, activePub, students, school.id, effectiveSettings.publicPortalEnabled]);

  const downloadCsv = (csv: string, filename: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMasterCsv = () => {
    if (!masterSheet) return;
    downloadCsv(
      exportMasterResultSheetToCsv(masterSheet, effectiveSettings.showMeritList),
      `master_result_${masterSheet.examId}_${masterSheet.className.replace(/\s+/g, '_')}.csv`
    );
  };

  const handleDownloadMeritCsv = () => {
    if (!meritReport) return;
    downloadCsv(
      exportMeritListToCsv(meritReport),
      `merit_list_${meritReport.examId}_${meritReport.className.replace(/\s+/g, '_')}.csv`
    );
  };

  const handleDownloadStatsCsv = () => {
    if (!statsReport || !activeExam) return;
    downloadCsv(
      exportStatisticsToCsv(statsReport, activeExam.titleEn),
      `result_stats_${activeExam.id}.csv`
    );
  };

  const handleTriggerPublish = () => {
    if (!activeExam) return;
    if (isAlreadyPublishedOnce && !revisionReason.trim()) {
      setActionNotice({
        type: 'err',
        text: b(
          'পুনঃপ্রকাশের আগে সংশোধনের কারণ লেখা বাধ্যতামূলক (নতুন ভার্সন তৈরি হবে)।',
          'A revision reason is mandatory before re-publishing (creates a new immutable version).',
          lang
        ),
      });
      return;
    }
    onPublishResult(activeExam.id, revisionReason.trim());
    setRevisionReason('');
    setActionNotice({
      type: 'ok',
      text: isAlreadyPublishedOnce
        ? b('সংশোধিত ফলাফল নতুন ভার্সন হিসেবে পুনঃপ্রকাশিত হয়েছে।', 'Revised results re-published as a new immutable version.', lang)
        : b('ফলাফল সফলভাবে প্রকাশিত হয়েছে ও ক্লাউড/পাবলিক পোর্টালে সিঙ্ক শুরু হয়েছে।', 'Results published and syncing to cloud & public portal.', lang),
    });
  };

  const statusBadge = () => {
    const st = activePub?.status ?? (activeExam?.status === 'published' ? 'published' : 'draft');
    const map: Record<string, { labelBn: string; labelEn: string; cls: string }> = {
      draft: { labelBn: 'খসড়া (অপ্রকাশিত)', labelEn: 'Draft (Hidden)', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
      approved: { labelBn: 'অনুমোদিত (প্রকাশের অপেক্ষায়)', labelEn: 'Approved (Pending Release)', cls: 'bg-blue-50 text-blue-700 border-blue-300' },
      scheduled: { labelBn: 'নির্ধারিত সময়ে প্রকাশিত হবে', labelEn: 'Scheduled', cls: 'bg-indigo-50 text-indigo-700 border-indigo-300' },
      published: { labelBn: 'প্রকাশিত', labelEn: 'Published', cls: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
      republished: { labelBn: 'পুনঃপ্রকাশিত', labelEn: 'Re-Published', cls: 'bg-teal-50 text-teal-800 border-teal-300' },
      unpublished: { labelBn: 'প্রকাশ প্রত্যাহারকৃত', labelEn: 'Unpublished', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
    };
    const info = map[st] ?? map.draft;
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold ${info.cls}`}>
        {isVisibleNow ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
        {b(info.labelBn, info.labelEn, lang)}
        {activePub?.currentVersion ? ` • v${activePub.currentVersion}` : ''}
      </span>
    );
  };

  const tabs: Array<{ id: ControlSubTab; labelBn: string; labelEn: string; icon: React.ReactNode }> = [
    { id: 'lifecycle', labelBn: 'প্রকাশ ও নিয়ন্ত্রণ', labelEn: 'Publish Control', icon: <Send className="w-3.5 h-3.5" /> },
    { id: 'master', labelBn: 'মাস্টার রেজাল্ট শিট', labelEn: 'Master Sheet', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
    { id: 'merit', labelBn: 'মেধা তালিকা', labelEn: 'Merit List', icon: <Trophy className="w-3.5 h-3.5" /> },
    { id: 'marksheets', labelBn: 'ডিজিটাল মার্কশিট', labelEn: 'Marksheets', icon: <Award className="w-3.5 h-3.5" /> },
    { id: 'stats', labelBn: 'পরিসংখ্যান ও রিপোর্ট', labelEn: 'Statistics', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'versions', labelBn: 'ভার্সন ও অডিট লগ', labelEn: 'Versions & Audit', icon: <History className="w-3.5 h-3.5" /> },
    { id: 'settings', labelBn: 'ফলাফল সেটিংস', labelEn: 'Settings', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4" data-testid="result-publication-control-center">
      {/* Top Control Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {b('অ্যাডমিন ফলাফল প্রকাশ নিয়ন্ত্রণ কেন্দ্র', 'Admin Result Publication Control Center', lang)}
              </h2>
              {statusBadge()}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {b(
                'প্রকাশের আগে ফলাফল অভিভাবক ও পাবলিক পোর্টালে সম্পূর্ণ গোপন থাকে। পুনঃপ্রকাশে প্রতিটি পূর্ববর্তী ভার্সন অপরিবর্তিত থাকে।',
                'Unpublished results remain strictly hidden from guardians and the public portal. Every re-publish creates a new immutable version.',
                lang
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeExam?.id ?? ''}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                setSectionFilter('all');
                setActionNotice(null);
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {exams.length === 0 && <option value="">{b('কোনো পরীক্ষা নেই', 'No exams', lang)}</option>}
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {lang === 'bn' ? ex.titleBn : ex.titleEn} ({ex.className})
                </option>
              ))}
            </select>
            {onOpenPublicPortal && (
              <button
                type="button"
                onClick={onOpenPublicPortal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                {b('পাবলিক পোর্টাল', 'Public Portal', lang)}
              </button>
            )}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                subTab === t.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.icon}
              {b(t.labelBn, t.labelEn, lang)}
            </button>
          ))}
        </div>
      </div>

      {actionNotice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold flex items-center gap-2 ${
            actionNotice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {actionNotice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{actionNotice.text}</span>
        </div>
      )}

      {!activeExam ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
          {b('ফলাফল পরিচালনার জন্য প্রথমে একটি পরীক্ষা তৈরি করুন।', 'Create an exam first to manage result publication.', lang)}
        </div>
      ) : (
        <>
          {/* TAB 1: PUBLISH LIFECYCLE */}
          {subTab === 'lifecycle' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('প্রকাশ কার্যক্রম ও শিডিউল', 'Publication Actions & Schedule', lang)}
                </h3>

                {/* Pre-Publication Safety Checklist */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-[11px]">
                  {prePublishChecklist.map((item) => (
                    <div key={item.labelEn} className="flex items-center gap-1.5 font-semibold">
                      {item.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span className={item.ok ? 'text-slate-800 dark:text-slate-200' : 'text-amber-800 dark:text-amber-300'}>
                        {b(item.labelBn, item.labelEn, lang)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setMarksheetPack(allClassMarksheets)}
                    disabled={allClassMarksheets.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {b('সব মার্কশিট প্রিভিউ / ডাউনলোড', 'Preview / Download All Marksheets', lang)} ({allClassMarksheets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApproveResult(activeExam.id);
                      setActionNotice({
                        type: 'ok',
                        text: b('ফলাফল প্রকাশের জন্য অনুমোদিত হয়েছে (এখনো অভিভাবকদের কাছে গোপন)।', 'Result approved for release (still hidden from parents).', lang),
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {b('অনুমোদন করুন', 'Approve', lang)}
                  </button>
                </div>

                {/* Publish / Re-Publish with mandatory revision reason */}
                <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
                  <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    {isAlreadyPublishedOnce
                      ? b('পুনঃপ্রকাশের কারণ (নতুন ভার্সন v' + ((activePub?.currentVersion ?? 1) + 1) + ' তৈরি হবে — বাধ্যতামূলক)', 'Revision Reason for Re-Publish (Creates v' + ((activePub?.currentVersion ?? 1) + 1) + ' — Required)', lang)
                      : b('প্রকাশনা নোট (ঐচ্ছিক)', 'Publication Note (Optional)', lang)}
                  </label>
                  <input
                    type="text"
                    value={revisionReason}
                    onChange={(e) => setRevisionReason(e.target.value)}
                    placeholder={
                      isAlreadyPublishedOnce
                        ? b('যেমন: গণিত বিষয়ের খাতা পুনঃনিরীক্ষায় নম্বর সংশোধন', 'e.g. Math re-scrutiny mark correction', lang)
                        : b('যেমন: বার্ষিক পরীক্ষার চূড়ান্ত ফলাফল প্রকাশ', 'e.g. Final release of term results', lang)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleTriggerPublish}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    {isAlreadyPublishedOnce ? <RefreshCw className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                    {isAlreadyPublishedOnce ? b('সংশোধিত ফলাফল পুনঃপ্রকাশ করুন', 'Re-Publish New Version', lang) : b('এখনই ফলাফল প্রকাশ করুন', 'Publish Results Now', lang)}
                  </button>
                </div>

                {/* Schedule Publish */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      {b('নির্ধারিত সময়ে প্রকাশ (Schedule)', 'Schedule Publish Date/Time', lang)}
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduleInput}
                      onChange={(e) => setScheduleInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!scheduleInput) return;
                        onSchedulePublish(activeExam.id, new Date(scheduleInput).toISOString());
                        setActionNotice({
                          type: 'ok',
                          text: b('ফলাফল প্রকাশের সময়সূচি সংরক্ষিত হয়েছে। নির্ধারিত সময়ের আগে গোপন থাকবে।', 'Publish schedule saved. Results remain hidden until the scheduled time.', lang),
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer"
                    >
                      {b('শিডিউল সংরক্ষণ', 'Save Schedule', lang)}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                      <EyeOff className="w-3.5 h-3.5" />
                      {b('ফলাফল প্রকাশ প্রত্যাহার (Unpublish)', 'Unpublish Results', lang)}
                    </label>
                    <input
                      type="text"
                      value={unpublishReason}
                      onChange={(e) => setUnpublishReason(e.target.value)}
                      placeholder={b('প্রত্যাহারের কারণ লিখুন', 'Reason to unpublish', lang)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUnpublishResult(activeExam.id, unpublishReason.trim() || 'Admin unpublished');
                        setUnpublishReason('');
                        setActionNotice({
                          type: 'ok',
                          text: b('ফলাফল অভিভাবক ও পাবলিক পোর্টাল থেকে প্রত্যাহার করা হয়েছে।', 'Results unpublished and hidden from parents & public portal.', lang),
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer"
                    >
                      {b('প্রত্যাহার করুন', 'Unpublish', lang)}
                    </button>
                  </div>
                </div>
              </div>

              {/* Announcement & Notification Summary */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('ঘোষণা ও নোটিশ প্রিভিউ (পদ্ধতি ৬)', 'Announcement Preview (Method 6)', lang)}
                </h3>
                {announcementPreview ? (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                      <p className="font-bold text-slate-900 dark:text-white">{announcementPreview.notice.titleBn}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line">
                        {announcementPreview.notice.bodyBn}
                      </p>
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      • {b('বিদ্যালয় নোটিশ + অ্যাডমিন, শিক্ষক ও অভিভাবকদের ইন-অ্যাপ নোটিফিকেশন স্বয়ংক্রিয়ভাবে তৈরি হয়।', 'Notice & in-app notifications dispatched to School Admin, Teachers, and Parents.', lang)}
                    </p>
                    {announcementPreview.smsPreviewText && (
                      <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-[11px]">
                        <strong className="block text-blue-900 dark:text-blue-200">BD SMS Gateway Preview:</strong>
                        {announcementPreview.smsPreviewText}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-slate-500">
                    {b('ফলাফল প্রকাশিত হলে স্বয়ংক্রিয় নোটিশ ও ভেরিফিকেশন লিংক এখানে দেখা যাবে।', 'Once published, the generated notice and verification link preview appear here.', lang)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: MASTER RESULT SHEET (Method 2) */}
          {subTab === 'master' && masterSheet && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {b('মাস্টার রেজাল্ট শিট (পদ্ধতি ২)', 'Master Result Sheet (Method 2)', lang)}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {b(
                      `পরীক্ষার্থী: ${masterSheet.summary.totalExaminees} • পাস: ${masterSheet.summary.passedCount} • ফেল: ${masterSheet.summary.failedCount} • পাসের হার: ${masterSheet.summary.passRatePct}% • অনুপস্থিত: ${masterSheet.summary.absentCount}`,
                      `Examinees: ${masterSheet.summary.totalExaminees} • Passed: ${masterSheet.summary.passedCount} • Failed: ${masterSheet.summary.failedCount} • Pass Rate: ${masterSheet.summary.passRatePct}% • Absent: ${masterSheet.summary.absentCount}`,
                      lang
                    )}
                    {!effectiveSettings.publishMasterResultSheet && (
                      <span className="ml-2 text-amber-700 font-bold">
                        ({b('পাবলিক/অভিভাবক প্রদর্শন বর্তমানে বন্ধ', 'External display currently OFF', lang)})
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <select
                    value={masterSort}
                    onChange={(e) => setMasterSort(e.target.value as 'roll' | 'merit')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="roll">{b('সাজান: রোল অনুযায়ী', 'Sort: Roll Order', lang)}</option>
                    <option value="merit">{b('সাজান: মেধাক্রম অনুযায়ী', 'Sort: Merit Position', lang)}</option>
                  </select>
                  <select
                    value={masterPassFilter}
                    onChange={(e) => setMasterPassFilter(e.target.value as 'all' | 'pass' | 'fail')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="all">{b('সবাই', 'All', lang)}</option>
                    <option value="pass">{b('শুধু উত্তীর্ণ', 'Passed Only', lang)}</option>
                    <option value="fail">{b('শুধু অকৃতকার্য', 'Failed Only', lang)}</option>
                  </select>
                  {availableSections.length > 0 && (
                    <select
                      value={sectionFilter}
                      onChange={(e) => setSectionFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                    >
                      <option value="all">{b('সকল শাখা', 'All Sections', lang)}</option>
                      {availableSections.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadMasterCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {b('Excel / CSV', 'Export CSV', lang)}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {b('প্রিন্ট / PDF', 'Print / PDF', lang)}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                      <th className="px-2.5 py-2 text-center">{b('রোল', 'Roll', lang)}</th>
                      <th className="px-2.5 py-2 text-left">{b('শিক্ষার্থী', 'Student', lang)}</th>
                      {masterSheet.subjects.map((sub) => (
                        <th key={sub.subjectEn} className="px-2 py-2 text-center whitespace-nowrap">
                          {lang === 'bn' ? sub.subjectBn : sub.subjectEn}
                          <span className="block text-[9px] text-slate-400">/{sub.fullMarks}</span>
                        </th>
                      ))}
                      <th className="px-2 py-2 text-center">{b('মোট', 'Total', lang)}</th>
                      <th className="px-2 py-2 text-center">%</th>
                      <th className="px-2 py-2 text-center">GPA</th>
                      <th className="px-2 py-2 text-center">{b('গ্রেড', 'Grade', lang)}</th>
                      <th className="px-2 py-2 text-center">{b('ফলাফল', 'Result', lang)}</th>
                      <th className="px-2 py-2 text-center">{b('অবস্থান', 'Pos', lang)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMasterRows.map((r) => (
                      <tr key={r.studentId} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-2.5 py-2 text-center font-mono font-bold">{r.roll}</td>
                        <td className="px-2.5 py-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{r.studentName}</td>
                        {r.subjects.map((c) => (
                          <td key={c.subjectEn} className="px-2 py-2 text-center">
                            {c.markStatus === 'exempted' ? (
                              <span className="text-slate-500 font-semibold">EX</span>
                            ) : c.markStatus === 'not_applicable' ? (
                              <span className="text-slate-400">N/A</span>
                            ) : c.absent ? (
                              <span className="text-amber-600 font-bold">ABS</span>
                            ) : (
                              c.obtained
                            )}
                          </td>
                        ))}
                        <td className="px-2 py-2 text-center font-bold">{r.totalObtained}/{r.totalFull}</td>
                        <td className="px-2 py-2 text-center">{r.percentage}%</td>
                        <td className="px-2 py-2 text-center font-bold text-emerald-700 dark:text-emerald-400">{r.gpa.toFixed(2)}</td>
                        <td className="px-2 py-2 text-center font-bold">{r.letterGrade}</td>
                        <td className="px-2 py-2 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
                            {r.passed ? b('পাস', 'Pass', lang) : b('ফেল', 'Fail', lang)}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center font-bold text-blue-700 dark:text-blue-400">
                          {r.position != null ? `#${r.position}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary Footer */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-xs">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <span className="text-[10px] text-slate-500 block">{b('সর্বোচ্চ নম্বর', 'Highest Total', lang)}</span>
                  <strong>{masterSheet.summary.highestTotal}</strong>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <span className="text-[10px] text-slate-500 block">{b('সর্বনিম্ন নম্বর', 'Lowest Total', lang)}</span>
                  <strong>{masterSheet.summary.lowestTotal}</strong>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <span className="text-[10px] text-slate-500 block">{b('গড় শতকরা', 'Average %', lang)}</span>
                  <strong>{masterSheet.summary.averagePct}%</strong>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <span className="text-[10px] text-slate-500 block">{b('পাস / ফেল', 'Passed / Failed', lang)}</span>
                  <strong>{masterSheet.summary.passedCount} / {masterSheet.summary.failedCount}</strong>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <span className="text-[10px] text-slate-500 block">{b('পাসের হার', 'Pass Rate', lang)}</span>
                  <strong className="text-emerald-700 dark:text-emerald-400">{masterSheet.summary.passRatePct}%</strong>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MERIT LIST & POSITION PUBLICATION (Method 5) */}
          {subTab === 'merit' && meritReport && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-600" />
                    {b('মেধা তালিকা ও অবস্থান (পদ্ধতি ৫ — Competition Ranking)', 'Merit List & Positions (Method 5 — Competition Ranking)', lang)}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {b(
                      `সমান নম্বরে সমান অবস্থান (১, ২, ২, ৪, ৫) — রোল দিয়ে কখনো টাই ভাঙা হয় না। মানদণ্ড: ${meritReport.rankingCriteria}`,
                      `Equal scores share the same rank (1, 2, 2, 4, 5) — ties are never broken by roll number. Criteria: ${meritReport.rankingCriteria}`,
                      lang
                    )}
                    {!effectiveSettings.showMeritList && (
                      <span className="ml-2 text-amber-700 font-bold">
                        ({b('পাবলিক/অভিভাবক প্রদর্শন বর্তমানে বন্ধ', 'Public/Parent display currently OFF', lang)})
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  {availableSections.length > 0 && (
                    <select
                      value={sectionFilter}
                      onChange={(e) => setSectionFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                    >
                      <option value="all">{b('সকল শাখা', 'All Sections', lang)}</option>
                      {availableSections.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    value={meritTopN}
                    onChange={(e) => setMeritTopN(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value={0}>{b('সব উত্তীর্ণ শিক্ষার্থী', 'All Ranked', lang)}</option>
                    <option value={3}>{b('শীর্ষ ৩ জন', 'Top 3', lang)}</option>
                    <option value={5}>{b('শীর্ষ ৫ জন', 'Top 5', lang)}</option>
                    <option value={10}>{b('শীর্ষ ১০ জন', 'Top 10', lang)}</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleDownloadMeritCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {b('প্রিন্ট / PDF', 'Print / PDF', lang)}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-amber-50 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200 border-b border-amber-200 dark:border-amber-800">
                      <th className="px-3 py-2 text-center">{b('মেধাক্রম', 'Rank', lang)}</th>
                      <th className="px-3 py-2 text-center">{b('রোল', 'Roll', lang)}</th>
                      <th className="px-3 py-2 text-left">{b('শিক্ষার্থীর নাম', 'Student Name', lang)}</th>
                      <th className="px-3 py-2 text-center">{b('শাখা', 'Section', lang)}</th>
                      <th className="px-3 py-2 text-center">{b('মোট নম্বর', 'Total', lang)}</th>
                      <th className="px-3 py-2 text-center">%</th>
                      <th className="px-3 py-2 text-center">GPA</th>
                      <th className="px-3 py-2 text-center">{b('গ্রেড', 'Grade', lang)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meritReport.entries.map((entry) => (
                      <tr key={entry.studentId} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="px-3 py-2 text-center font-extrabold text-amber-700 dark:text-amber-400">
                          #{entry.rank}
                          {entry.isTied && (
                            <span className="ml-1 text-[10px] font-bold text-indigo-600">
                              ({b('যৌথ', 'Tie', lang)})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">{entry.roll}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">{entry.studentName}</td>
                        <td className="px-3 py-2 text-center">{entry.section || '—'}</td>
                        <td className="px-3 py-2 text-center font-bold">{entry.totalObtained}/{entry.totalFull}</td>
                        <td className="px-3 py-2 text-center">{entry.percentage}%</td>
                        <td className="px-3 py-2 text-center font-bold text-emerald-700 dark:text-emerald-400">{entry.gpa.toFixed(2)}</td>
                        <td className="px-3 py-2 text-center font-bold">{entry.letterGrade}</td>
                      </tr>
                    ))}
                    {meritReport.entries.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-slate-500">
                          {b('মেধা তালিকায় অন্তর্ভুক্ত করার মতো কোনো উত্তীর্ণ শিক্ষার্থী নেই।', 'No eligible passed students for merit ranking.', lang)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {meritReport.unrankedCount > 0 && (
                <p className="text-[11px] text-slate-500">
                  {b(
                    `দ্রষ্টব্য: ${meritReport.unrankedCount} জন অকৃতকার্য/অনুপস্থিত শিক্ষার্থীকে মেধাক্রমের বাইরে রাখা হয়েছে।`,
                    `Note: ${meritReport.unrankedCount} failed/absent student(s) are excluded from merit positions.`,
                    lang
                  )}
                </p>
              )}
            </div>
          )}

          {/* TAB 4: INDIVIDUAL DIGITAL MARKSHEETS (Method 1) */}
          {subTab === 'marksheets' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {b('এক-ক্লিকে শ্রেণির ডিজিটাল মার্কশিট (পদ্ধতি ১)', 'Individual & Class Pack Digital Marksheets (Method 1)', lang)}
                  </h3>
                  {!effectiveSettings.publishIndividualMarksheet && (
                    <p className="text-[11px] text-amber-700 font-bold mt-0.5">
                      {b('অভিভাবকদের জন্য একক মার্কশিট ডাউনলোড বর্তমানে বন্ধ আছে (সেটিংস থেকে চালু করুন)।', 'Individual marksheet download for parents is currently OFF in Settings.', lang)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMarksheetPack(allClassMarksheets)}
                  disabled={allClassMarksheets.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {b(`সকল মার্কশিট একসাথে প্রিন্ট (${allClassMarksheets.length})`, `Print All Class Marksheets (${allClassMarksheets.length})`, lang)}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {allClassMarksheets.map((ms) => (
                  <div
                    key={ms.studentId}
                    className="border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{ms.studentNameBn}</p>
                      <p className="text-[11px] text-slate-500">
                        {b('রোল', 'Roll', lang)} {ms.roll} • {ms.totalObtained}/{ms.totalFull} • GPA {ms.gpa.toFixed(2)} ({ms.letterGrade})
                      </p>
                      <p className="text-[9px] font-mono text-slate-400 mt-1 truncate">{ms.verificationId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMarksheetPack([ms])}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-bold cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      {b('মার্কশিট ও QR দেখুন', 'View Marksheet & QR', lang)}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: STATISTICS & REPORT (Method 4) */}
          {subTab === 'stats' && statsReport && (
            <div className="space-y-4">
              <div className="flex items-center justify-end gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleDownloadStatsCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {b('পরিসংখ্যান CSV ডাউনলোড', 'Export Stats CSV', lang)}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  PDF / Print
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-[11px] text-slate-500">{b('পাসের হার', 'Pass Rate', lang)}</p>
                  <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">{statsReport.passRatePct}%</p>
                  {statsReport.comparisonWithPrevious.hasPrevious && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {b('পূর্ববর্তী তুলনায়', 'Vs prior:', lang)} {statsReport.comparisonWithPrevious.passRateDelta >= 0 ? '+' : ''}
                      {statsReport.comparisonWithPrevious.passRateDelta}%
                    </p>
                  )}
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-[11px] text-slate-500">{b('সর্বোচ্চ নম্বর', 'Highest Marks', lang)}</p>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{statsReport.highestMarks}</p>
                  <p className="text-[10px] text-slate-500 truncate">{statsReport.highestMarksStudent}</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-[11px] text-slate-500">{b('সর্বোচ্চ GPA', 'Highest GPA', lang)}</p>
                  <p className="text-2xl font-extrabold text-blue-700 dark:text-blue-400">{statsReport.highestGpa.toFixed(2)}</p>
                  <p className="text-[10px] text-slate-500 truncate">{statsReport.highestGpaStudent}</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-[11px] text-slate-500">{b('দুর্বল বিষয়', 'Weak Subjects', lang)}</p>
                  <p className="text-2xl font-extrabold text-amber-600">{statsReport.weakSubjects.length}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {statsReport.weakSubjects.map((w) => (lang === 'bn' ? w.subjectBn : w.subjectEn)).join(', ') || b('কোনোটিই নয়', 'None', lang)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {b('বিষয়ভিত্তিক পাসের হার (%)', 'Subject-wise Pass Rate (%)', lang)}
                  </h3>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={statsReport.subjectStats}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey={lang === 'bn' ? 'subjectBn' : 'subjectEn'} tick={{ fontSize: 10 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar dataKey="passRatePct" name={b('পাসের হার %', 'Pass Rate %', lang)} fill="#047857" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {b('গ্রেড বণ্টন', 'Grade Distribution', lang)}
                  </h3>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={statsReport.gradeDistribution.filter((g) => g.count > 0)}
                          dataKey="count"
                          nameKey="grade"
                          cx="50%"
                          cy="50%"
                          outerRadius={78}
                          label={(pieProps) => {
                            const p = pieProps as unknown as { grade?: string; pct?: number };
                            return `${p.grade ?? ''} (${p.pct ?? 0}%)`;
                          }}
                        >
                          {statsReport.gradeDistribution.filter((g) => g.count > 0).map((entry, idx) => (
                            <Cell key={entry.grade} fill={GRADE_COLORS[idx % GRADE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: IMMUTABLE VERSIONS & AUDIT LOG */}
          {subTab === 'versions' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('প্রকাশিত ভার্সন ইতিহাস (অপরিবর্তনীয়)', 'Immutable Published Versions', lang)}
                </h3>
                {!activePub || activePub.versions.length === 0 ? (
                  <p className="text-slate-500">{b('এখনো কোনো ভার্সন প্রকাশিত হয়নি।', 'No published versions yet.', lang)}</p>
                ) : (
                  <div className="space-y-2.5">
                    {[...activePub.versions].reverse().map((v) => (
                      <div key={v.verificationId} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-emerald-800 dark:text-emerald-400">
                            v{v.versionNumber} — {v.status === 'republished' ? b('পুনঃপ্রকাশিত', 'Re-Published', lang) : b('প্রকাশিত', 'Published', lang)}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">{v.verificationId}</span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">{v.revisionReason}</p>
                        <p className="text-[10px] text-slate-500">
                          {v.publishedBy} • {v.publishedAt.replace('T', ' ').slice(0, 16)}
                          {v.changedCount > 0 ? ` • ${v.changedCount} changes` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('নম্বর পরিবর্তন অডিট লগ', 'Marks & Result Audit Log', lang)}
                </h3>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {resultAuditLogs
                    .filter((l) => l.examId === activeExam.id || !l.examId)
                    .slice(0, 25)
                    .map((log) => (
                      <div key={log.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                        <p className="font-semibold text-slate-900 dark:text-white">{log.note || log.action}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {log.actorName} ({log.actorRole}) • {log.timestamp}
                        </p>
                      </div>
                    ))}
                  {resultAuditLogs.filter((l) => l.examId === activeExam.id || !l.examId).length === 0 && (
                    <p className="text-slate-500">{b('কোনো অডিট রেকর্ড নেই।', 'No audit entries yet.', lang)}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: RESULT SETTINGS (6 Independent Publication Methods + Ranking Criteria) */}
          {subTab === 'settings' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 text-xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('৬টি স্বাধীন ফলাফল প্রকাশ পদ্ধতি (সকল ডিফল্ট চালু)', '6 Independent Publication Methods (All ON by Default)', lang)}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {b(
                    'প্রতিটি পদ্ধতি আলাদাভাবে চালু বা বন্ধ রাখা যাবে। মেধা তালিকা প্রদর্শন বন্ধ থাকলেও অভ্যন্তরীণ মেধাক্রম গণনা সর্বদা সচল থাকে।',
                    'Toggle each method independently. Internal merit calculation remains active even when public merit display is turned off.',
                    lang
                  )}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: 'publishIndividualMarksheet', bn: '১. একক ডিজিটাল মার্কশিট', en: '1. Individual Digital Marksheet' },
                  { key: 'publishMasterResultSheet', bn: '২. শ্রেণিভিত্তিক মাস্টার রেজাল্ট শিট', en: '2. Class-wise Master Result Sheet' },
                  { key: 'publicPortalEnabled', bn: '৩. পাবলিক রেজাল্ট পোর্টাল', en: '3. Public Result Portal' },
                  { key: 'publishStatistics', bn: '৪. ফলাফল পরিসংখ্যান ড্যাশবোর্ড', en: '4. Result Statistics Dashboard' },
                  { key: 'showMeritList', bn: '৫. মেধা তালিকা ও অবস্থান প্রদর্শন', en: '5. Merit List & Position Publication' },
                  { key: 'publishAnnouncement', bn: '৬. স্বয়ংক্রিয় ঘোষণা ও নোটিশ', en: '6. Result Announcement & Notice' },
                  { key: 'showSubjectPosition', bn: 'বিষয়ভিত্তিক অবস্থান দেখান', en: 'Show Subject-wise Position' },
                  { key: 'smsNotificationEnabled', bn: 'BD SMS Gateway প্রিভিউ সক্রিয় করুন', en: 'Enable BD SMS Gateway Preview' },
                  { key: 'requireAdminUnlockAfterSubmit', bn: 'Submit করার পর অ্যাডমিন আনলক বাধ্যতামূলক', en: 'Lock Marks After Submit (Admin Unlock Required)' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{b(opt.bn, opt.en, lang)}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(effectiveSettings[opt.key as keyof ResultPublicationSettings])}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...effectiveSettings,
                          [opt.key]: e.target.checked,
                          updatedAt: new Date().toISOString(),
                          updatedBy: actorName,
                        })
                      }
                      className="w-4 h-4 accent-emerald-700"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {b('মেধাক্রম নির্ধারণের মানদণ্ড', 'Merit Ranking Criteria', lang)}
                  </label>
                  <select
                    value={effectiveSettings.rankingCriteria}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...effectiveSettings,
                        rankingCriteria: e.target.value as RankingCriteria,
                        updatedAt: new Date().toISOString(),
                        updatedBy: actorName,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                  >
                    <option value="total_marks">{b('মোট প্রাপ্ত নম্বর (Total Marks)', 'Total Obtained Marks', lang)}</option>
                    <option value="gpa">{b('GPA (তারপর মোট নম্বর)', 'GPA (then Total Marks)', lang)}</option>
                    <option value="weighted_score">{b('শতকরা / ভারিত স্কোর (Weighted %)', 'Weighted Score (%)', lang)}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {b('প্রধান শিক্ষকের স্বাক্ষর লেবেল (বাংলা)', 'Head Teacher Signature Label (BN)', lang)}
                  </label>
                  <input
                    type="text"
                    value={effectiveSettings.headTeacherLabelBn}
                    onChange={(e) =>
                      onUpdateSettings({ ...effectiveSettings, headTeacherLabelBn: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {b('শ্রেণিশিক্ষকের স্বাক্ষর লেবেল (বাংলা)', 'Class Teacher Signature Label (BN)', lang)}
                  </label>
                  <input
                    type="text"
                    value={effectiveSettings.classTeacherLabelBn}
                    onChange={(e) =>
                      onUpdateSettings({ ...effectiveSettings, classTeacherLabelBn: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {b(
                    'শিক্ষকরা পূর্ণমান, পাস নম্বর বা অন্য শিক্ষকের বিষয়ের নম্বর পরিবর্তন করতে পারবেন না।',
                    'Teachers cannot modify full marks, pass marks, or marks for another teacher’s assigned subject.',
                    lang
                  )}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      <DigitalMarksheetModal
        open={Boolean(marksheetPack)}
        onClose={() => setMarksheetPack(null)}
        lang={lang}
        marksheets={marksheetPack ?? []}
      />
    </div>
  );
};

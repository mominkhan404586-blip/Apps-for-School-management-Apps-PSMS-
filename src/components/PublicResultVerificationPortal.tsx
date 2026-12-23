import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Search, ShieldCheck, AlertTriangle, X, Printer, RotateCcw, Loader2 } from 'lucide-react';
import type { ExamRecord, GradingRuleItem, Language, SchoolRecord, StudentRecord } from '../types';
import {
  type DigitalMarksheetData,
  type ResultPublicationRecord,
  type ResultPublicationSettings,
  lookupPublicResultByRollOrCode,
} from '../utils/resultPublicationEngine';
import { resolveApiUrl } from '../utils/deploymentConfig';
import { b } from '../i18n/translations';
import { DigitalMarksheetModal } from './DigitalMarksheetModal';

interface PublicCatalogItem {
  schoolId: string;
  schoolNameBn: string;
  schoolNameEn: string;
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  academicYear: string;
  className: string;
  publishedAt: string;
  versionNumber: number;
}

interface PublicResultVerificationPortalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  initialVerificationId?: string;
  schools: SchoolRecord[];
  exams: ExamRecord[];
  students: StudentRecord[];
  publications: ResultPublicationRecord[];
  settingsBySchool: Record<string, ResultPublicationSettings>;
  gradingRules?: GradingRuleItem[];
}

export const PublicResultVerificationPortal: React.FC<PublicResultVerificationPortalProps> = ({
  open,
  onClose,
  lang,
  initialVerificationId = '',
  schools,
  exams,
  students,
  publications,
  settingsBySchool,
  gradingRules,
}) => {
  const [mode, setMode] = useState<'roll' | 'verify'>(initialVerificationId ? 'verify' : 'roll');
  const [verificationCode, setVerificationCode] = useState(initialVerificationId);
  const [schoolId, setSchoolId] = useState(schools[0]?.id ?? '');
  const [examId, setExamId] = useState('');
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()));
  const [className, setClassName] = useState('');
  const [rollInput, setRollInput] = useState('');
  const [catalog, setCatalog] = useState<PublicCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState<{
    found: boolean;
    message: string;
    marksheet?: DigitalMarksheetData;
    rateLimited?: boolean;
  } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Fetch published catalog from server so fresh/unauthenticated browsers see published exams
  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch(resolveApiUrl('/api/public-results/catalog'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: PublicCatalogItem[] } | null) => {
        if (!active || !data?.items) return;
        setCatalog(data.items);
      })
      .catch(() => {
        // Fallback to local state when server catalog is unreachable
      });
    return () => {
      active = false;
    };
  }, [open]);

  const schoolOptions = useMemo(() => {
    const map = new Map<string, { id: string; nameBn: string; nameEn: string }>();
    schools.forEach((s) => map.set(s.id, { id: s.id, nameBn: s.nameBn, nameEn: s.nameEn }));
    catalog.forEach((c) => {
      if (!map.has(c.schoolId)) {
        map.set(c.schoolId, { id: c.schoolId, nameBn: c.schoolNameBn, nameEn: c.schoolNameEn });
      }
    });
    return Array.from(map.values());
  }, [schools, catalog]);

  const schoolExams = useMemo(() => {
    const map = new Map<
      string,
      { id: string; titleBn: string; titleEn: string; className: string; academicYear: string }
    >();
    exams
      .filter((e) => e.schoolId === schoolId)
      .forEach((e) =>
        map.set(e.id, {
          id: e.id,
          titleBn: e.titleBn,
          titleEn: e.titleEn,
          className: e.className || '',
          academicYear: e.academicYear || String(new Date().getFullYear()),
        })
      );
    catalog
      .filter((c) => c.schoolId === schoolId)
      .forEach((c) =>
        map.set(c.examId, {
          id: c.examId,
          titleBn: c.examTitleBn,
          titleEn: c.examTitleEn,
          className: c.className || '',
          academicYear: c.academicYear || String(new Date().getFullYear()),
        })
      );
    return Array.from(map.values());
  }, [exams, catalog, schoolId]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>([String(new Date().getFullYear())]);
    schoolExams.forEach((ex) => {
      if (ex.academicYear) set.add(ex.academicYear);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [schoolExams]);

  useEffect(() => {
    if (!schoolId && schoolOptions[0]?.id) {
      setSchoolId(schoolOptions[0].id);
    }
  }, [schoolOptions, schoolId]);

  useEffect(() => {
    if (schoolExams.length > 0 && !schoolExams.some((e) => e.id === examId)) {
      setExamId(schoolExams[0].id);
      setClassName(schoolExams[0].className || '');
      if (schoolExams[0].academicYear) setAcademicYear(schoolExams[0].academicYear);
    }
  }, [schoolExams, examId]);

  const executeLookup = async (params: {
    activeMode: 'roll' | 'verify';
    verId?: string;
  }) => {
    setLoading(true);
    setResultMsg(null);
    const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
    try {
      const payload =
        params.activeMode === 'verify'
          ? { verificationId: (params.verId ?? verificationCode).trim() }
          : {
              schoolId,
              examId,
              academicYear: academicYear.trim(),
              className: className.trim(),
              roll: Number(rollInput),
            };
      const resp = await fetch(resolveApiUrl('/api/public-results/lookup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (resp.status === 429) {
        const errBody = (await resp.json().catch(() => ({}))) as { error?: string; errorEn?: string };
        setResultMsg({
          found: false,
          rateLimited: true,
          message: b(
            errBody.error || 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। এক মিনিট পর আবার চেষ্টা করুন।',
            errBody.errorEn || 'Too many result lookups. Please try again in a minute.',
            lang
          ),
        });
        setLoading(false);
        return;
      }
      if (resp.ok) {
        const data = (await resp.json()) as { found?: boolean; marksheet?: DigitalMarksheetData };
        if (data.found && data.marksheet) {
          const ms: DigitalMarksheetData = {
            ...data.marksheet,
            qrVerifyUrl: originUrl
              ? `${originUrl}/?verifyResult=${encodeURIComponent(data.marksheet.verificationId)}`
              : data.marksheet.qrVerifyUrl,
          };
          setResultMsg({
            found: true,
            message: b('ফলাফল সফলভাবে যাচাই ও পাওয়া গেছে।', 'Result successfully verified and retrieved.', lang),
            marksheet: ms,
          });
          setLoading(false);
          return;
        }
      }
      if (resp.status === 404) {
        // Check local published snapshots in case the same browser published offline/without server sync yet
        const localRes =
          params.activeMode === 'verify'
            ? lookupPublicResultByRollOrCode({
                queryVerificationId: params.verId ?? verificationCode,
                schools,
                exams,
                students,
                publications,
                settingsBySchool,
                gradingRules,
                originUrl,
              })
            : lookupPublicResultByRollOrCode({
                schoolId,
                examId,
                className,
                roll: Number(rollInput),
                schools,
                exams,
                students,
                publications,
                settingsBySchool,
                gradingRules,
                originUrl,
              });
        setResultMsg({
          found: localRes.found,
          message: localRes.found
            ? b('ফলাফল সফলভাবে যাচাই ও পাওয়া গেছে।', 'Result successfully verified and retrieved.', lang)
            : b(
                localRes.reasonBn || 'কোনো প্রকাশিত ফলাফল পাওয়া যায়নি।',
                localRes.reasonEn || 'No published result matched your search.',
                lang
              ),
          marksheet: localRes.marksheet,
        });
        setLoading(false);
        return;
      }
    } catch {
      // Network unreachable — fall back cleanly to local verified snapshot lookup
    }

    const fallback =
      params.activeMode === 'verify'
        ? lookupPublicResultByRollOrCode({
            queryVerificationId: params.verId ?? verificationCode,
            schools,
            exams,
            students,
            publications,
            settingsBySchool,
            gradingRules,
            originUrl,
          })
        : lookupPublicResultByRollOrCode({
            schoolId,
            examId,
            className,
            roll: Number(rollInput),
            schools,
            exams,
            students,
            publications,
            settingsBySchool,
            gradingRules,
            originUrl,
          });
    setResultMsg({
      found: fallback.found,
      message: fallback.found
        ? b('ফলাফল সফলভাবে যাচাই ও পাওয়া গেছে।', 'Result successfully verified and retrieved.', lang)
        : b(fallback.reasonBn || 'কোনো ফলাফল পাওয়া যায়নি।', fallback.reasonEn || 'No matching result found.', lang),
      marksheet: fallback.marksheet,
    });
    setLoading(false);
  };

  useEffect(() => {
    if (initialVerificationId && open) {
      setMode('verify');
      setVerificationCode(initialVerificationId);
      void executeLookup({ activeMode: 'verify', verId: initialVerificationId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVerificationId, open]);

  if (!open) return null;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void executeLookup({ activeMode: mode });
  };

  const handleClear = () => {
    setVerificationCode('');
    setRollInput('');
    setClassName(schoolExams.find((ex) => ex.id === examId)?.className || '');
    setResultMsg(null);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        data-testid="public-result-portal"
      >
        <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold leading-tight">
                  {b('পাবলিক ফলাফল ও QR যাচাই পোর্টাল', 'Public Result & QR Verification Portal', lang)}
                </h2>
                <p className="text-[11px] text-emerald-100">
                  {b(
                    'শুধুমাত্র প্রকাশিত ও অনুমোদিত ফলাফল দেখায় — ব্যক্তিগত তথ্য (ফোন/ঠিকানা) গোপন থাকে।',
                    'Shows only officially published results — private info (phone/address) is protected.',
                    lang
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/15 text-white cursor-pointer"
              aria-label={b('বন্ধ করুন', 'Close', lang)}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {/* Mode Switch */}
            <div className="flex gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('roll');
                  setResultMsg(null);
                }}
                className={`flex-1 py-2 rounded-lg transition cursor-pointer ${
                  mode === 'roll'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {b('রোল নম্বর দিয়ে খুঁজুন', 'Search by Roll Number', lang)}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('verify');
                  setResultMsg(null);
                }}
                className={`flex-1 py-2 rounded-lg transition cursor-pointer ${
                  mode === 'verify'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {b('QR / ভেরিফিকেশন আইডি', 'QR / Verification ID', lang)}
              </button>
            </div>

            <form onSubmit={handleSearch} className="space-y-3 text-xs">
              {mode === 'roll' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {b('বিদ্যালয় নির্বাচন করুন', 'Select School', lang)}
                    </label>
                    <select
                      value={schoolId}
                      onChange={(e) => setSchoolId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      {schoolOptions.length === 0 && (
                        <option value="">{b('কোনো বিদ্যালয় নেই', 'No schools available', lang)}</option>
                      )}
                      {schoolOptions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'bn' ? s.nameBn : s.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {b('পরীক্ষা নির্বাচন করুন', 'Select Exam', lang)}
                    </label>
                    <select
                      value={examId}
                      onChange={(e) => {
                        setExamId(e.target.value);
                        const match = schoolExams.find((ex) => ex.id === e.target.value);
                        if (match) {
                          setClassName(match.className || '');
                          if (match.academicYear) setAcademicYear(match.academicYear);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      {schoolExams.length === 0 && (
                        <option value="">{b('কোনো প্রকাশিত পরীক্ষা নেই', 'No exams available', lang)}</option>
                      )}
                      {schoolExams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {lang === 'bn' ? ex.titleBn : ex.titleEn} ({ex.className})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {b('শিক্ষাবর্ষ (Academic Year)', 'Academic Year', lang)}
                    </label>
                    <select
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      data-testid="public-result-year-select"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      {yearOptions.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {b('শ্রেণি', 'Class', lang)}
                    </label>
                    <input
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder={b('যেমন: Class 5 / ৫ম শ্রেণি', 'e.g. Class 5', lang)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {b('রোল নম্বর', 'Roll Number', lang)}
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={rollInput}
                      onChange={(e) => setRollInput(e.target.value)}
                      placeholder={b('যেমন: 1', 'e.g. 1', lang)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {b('মার্কশিটের ভেরিফিকেশন আইডি লিখুন', 'Enter Marksheet Verification ID', lang)}
                  </label>
                  <input
                    type="text"
                    required
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                    placeholder="VER-PSMS-EXAM01-V1-R01ABCD"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold cursor-pointer"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  {b('ফলাফল যাচাই ও দেখুন', 'Search & Verify Result', lang)}
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  data-testid="public-result-clear-btn"
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {b('মুছুন', 'Clear', lang)}
                </button>
              </div>
            </form>

            {resultMsg && (
              <div
                className={`rounded-xl border p-4 text-xs space-y-3 ${
                  resultMsg.found
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                    : resultMsg.rateLimited
                      ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                }`}
              >
                <div className="flex items-start gap-2">
                  {resultMsg.found ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        resultMsg.rateLimited ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    />
                  )}
                  <p className="font-bold text-slate-900 dark:text-white">{resultMsg.message}</p>
                </div>

                {resultMsg.marksheet && (
                  <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {resultMsg.marksheet.studentNameBn}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {resultMsg.marksheet.schoolNameBn} • {resultMsg.marksheet.className} •{' '}
                          {b('শিক্ষাবর্ষ', 'Year', lang)} {resultMsg.marksheet.academicYear} •{' '}
                          {b('রোল', 'Roll', lang)} {resultMsg.marksheet.roll}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        GPA {resultMsg.marksheet.gpa.toFixed(2)} ({resultMsg.marksheet.letterGrade})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                      <span>
                        {b('মোট:', 'Total:', lang)}{' '}
                        <strong>
                          {resultMsg.marksheet.totalObtained}/{resultMsg.marksheet.totalFull}
                        </strong>
                      </span>
                      <span>
                        {b('ফলাফল:', 'Status:', lang)}{' '}
                        <strong className={resultMsg.marksheet.passed ? 'text-emerald-700' : 'text-red-600'}>
                          {resultMsg.marksheet.passed ? b('উত্তীর্ণ', 'Passed', lang) : b('অকৃতকার্য', 'Failed', lang)}
                        </strong>
                      </span>
                      {resultMsg.marksheet.showMeritList && resultMsg.marksheet.position != null && (
                        <span>
                          {b('মেধাক্রম:', 'Position:', lang)} <strong>#{resultMsg.marksheet.position}</strong>
                        </span>
                      )}
                      <span className="font-mono text-[10px]">
                        {b('ভার্সন:', 'Version:', lang)} v{resultMsg.marksheet.versionNumber}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {b('পূর্ণ ডিজিটাল মার্কশিট ও QR প্রিন্ট', 'Full Digital Marksheet & Print', lang)}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {resultMsg?.marksheet && (
        <DigitalMarksheetModal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          lang={lang}
          marksheets={[resultMsg.marksheet]}
        />
      )}
    </>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Save, UserCheck, Users, XCircle } from 'lucide-react';
import type { Language, StudentAttendanceHistoryEntry, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import {
  buildInitialRollCallMap,
  computeRollCallUpdates,
  cycleQuickAttendanceStatus,
  filterActiveStudentsForRollCall,
  listActiveClassSectionOptions,
  setAllRollCallStatus,
  summarizeRollCall,
  type QuickAttendanceStatus,
} from '../utils/quickRollCallEngine';

export interface QuickRollCallPanelProps {
  lang: Language;
  students: StudentRecord[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  allowedClasses?: string[];
  canTakeAttendance?: boolean;
  onManualAttendanceMark: (
    student: StudentRecord,
    status: 'present' | 'absent' | 'late',
    dateIso: string
  ) => void;
}

export const QuickRollCallPanel: React.FC<QuickRollCallPanelProps> = ({
  lang,
  students,
  attendanceHistory,
  allowedClasses,
  canTakeAttendance = true,
  onManualAttendanceMark,
}) => {
  const options = useMemo(
    () => listActiveClassSectionOptions(students, allowedClasses),
    [students, allowedClasses]
  );

  const [selectedKey, setSelectedKey] = useState<string>(() => options[0]?.key ?? '');
  const [dateIso, setDateIso] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [statusMap, setStatusMap] = useState<Record<string, QuickAttendanceStatus>>({});
  const [lastSavedMsg, setLastSavedMsg] = useState<string>('');

  const activeOption = useMemo(
    () => options.find((opt) => opt.key === selectedKey) ?? options[0],
    [options, selectedKey]
  );

  useEffect(() => {
    if (!selectedKey && options[0]) {
      setSelectedKey(options[0].key);
    }
  }, [options, selectedKey]);

  const roster = useMemo(
    () =>
      activeOption
        ? filterActiveStudentsForRollCall(students, activeOption.className, activeOption.section)
        : [],
    [students, activeOption]
  );

  useEffect(() => {
    setStatusMap(buildInitialRollCallMap(roster, attendanceHistory, dateIso));
    setLastSavedMsg('');
  }, [activeOption?.key, dateIso, roster.length]);

  const summary = useMemo(
    () => summarizeRollCall(roster, statusMap, attendanceHistory, dateIso),
    [roster, statusMap, attendanceHistory, dateIso]
  );

  if (options.length === 0) {
    return null;
  }

  const handleToggleStudent = (studentId: string) => {
    if (!canTakeAttendance) return;
    setStatusMap((prev) => ({
      ...prev,
      [studentId]: cycleQuickAttendanceStatus(prev[studentId] ?? 'present'),
    }));
    setLastSavedMsg('');
  };

  const handleMarkAllPresent = () => {
    if (!canTakeAttendance) return;
    setStatusMap(setAllRollCallStatus(roster, 'present'));
    setLastSavedMsg('');
  };

  const handleSaveRollCall = () => {
    if (!canTakeAttendance) return;
    const updates = computeRollCallUpdates(roster, statusMap, attendanceHistory, dateIso, true);
    if (updates.length === 0) {
      setLastSavedMsg(
        b(
          'সব শিক্ষার্থীর হাজিরা আগেই সংরক্ষিত আছে — কোনো পরিবর্তন নেই।',
          'All entries already saved — no changes to commit.',
          lang
        )
      );
      return;
    }
    for (const u of updates) {
      onManualAttendanceMark(u.student, u.status, dateIso);
    }
    setLastSavedMsg(
      b(
        `${updates.length} জন শিক্ষার্থীর হাজিরা সংরক্ষণ করা হয়েছে (অফলাইন-নিরাপদ কিউসহ)।`,
        `Saved ${updates.length} attendance record(s) (with offline-safe sync queue).`,
        lang
      )
    );
  };

  const statusStyle = (status: QuickAttendanceStatus) => {
    if (status === 'absent') {
      return 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200';
    }
    if (status === 'late') {
      return 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200';
    }
    return 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200';
  };

  const statusLabel = (status: QuickAttendanceStatus) => {
    if (status === 'absent') return b('অনুপস্থিত', 'Absent', lang);
    if (status === 'late') return b('বিলম্বে', 'Late', lang);
    return b('উপস্থিত', 'Present', lang);
  };

  return (
    <section
      data-testid="quick-roll-call-panel"
      className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-4 space-y-3 text-xs no-print"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>
              {b(
                '১-ট্যাপ দ্রুত ক্লাস হাজিরা (সবাই উপস্থিত ডিফল্ট)',
                '1-Tap Quick Class Roll-Call (All Present Default)',
                lang
              )}
            </span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {b(
              'সবাই উপস্থিত থাকে — শুধু অনুপস্থিত বা বিলম্বিত শিক্ষার্থীর ওপর ট্যাপ করে সংরক্ষণ করুন (অফলাইনেও কাজ করে)।',
              'Tap any student to cycle Present → Absent → Late, then save once (works offline too).',
              lang
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={b('শ্রেণি ও সেকশন নির্বাচন', 'Select class & section', lang)}
            value={activeOption?.key ?? ''}
            onChange={(e) => setSelectedKey(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
          >
            {options.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.className} — {opt.section} ({opt.count})
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label={b('হাজিরার তারিখ', 'Attendance date', lang)}
            value={dateIso}
            onChange={(e) => setDateIso(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
          />
        </div>
      </div>

      {/* Live summary + quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200">
            <Users className="w-3.5 h-3.5" />
            {b('মোট', 'Total', lang)}: {summary.total}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 font-bold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {b('উপস্থিত', 'Present', lang)}: {summary.present}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-100 dark:bg-red-950/50 font-bold text-red-800 dark:text-red-200">
            <XCircle className="w-3.5 h-3.5" />
            {b('অনুপস্থিত', 'Absent', lang)}: {summary.absent}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 font-bold text-amber-900 dark:text-amber-200">
            <Clock className="w-3.5 h-3.5" />
            {b('বিলম্বে', 'Late', lang)}: {summary.late}
          </span>
        </div>

        {canTakeAttendance && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="h-8 px-3 rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-semibold cursor-pointer"
            >
              {b('সবাই উপস্থিত', 'All Present', lang)}
            </button>
            <button
              type="button"
              data-testid="quick-roll-call-save-btn"
              onClick={handleSaveRollCall}
              className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {summary.changed > 0
                  ? b(`সংরক্ষণ (${summary.changed})`, `Save (${summary.changed})`, lang)
                  : b('সংরক্ষণ করুন', 'Save Roll-Call', lang)}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Tap Grid */}
      {roster.length === 0 ? (
        <div className="text-slate-500 py-3">
          {b('এই শ্রেণি ও সেকশনে কোনো সক্রিয় শিক্ষার্থী নেই।', 'No active students in this class/section.', lang)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
          {roster.map((stu) => {
            const st = statusMap[stu.id] ?? 'present';
            return (
              <button
                key={stu.id}
                type="button"
                disabled={!canTakeAttendance}
                onClick={() => handleToggleStudent(stu.id)}
                className={`p-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default ${statusStyle(st)}`}
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    #{stu.roll} · {b(stu.nameBn, stu.nameEn, lang)}
                  </div>
                </div>
                <span className="text-[10px] font-extrabold shrink-0 px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900/50">
                  {statusLabel(st)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {lastSavedMsg && (
        <div
          data-testid="quick-roll-call-feedback"
          className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {lastSavedMsg}
        </div>
      )}
    </section>
  );
};

import React, { useMemo } from 'react';
import {
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  AssignmentItem,
  FeeRecord,
  Language,
  LeaveRequestItem,
  NoticeItem,
  StudentAttendanceHistoryEntry,
} from '../types';
import { b } from '../i18n/translations';

export interface GuardianTodaySummaryCardProps {
  lang: Language;
  attendanceHistory: StudentAttendanceHistoryEntry[];
  assignments: AssignmentItem[];
  fees: FeeRecord[];
  leaveRequests: LeaveRequestItem[];
  notices: NoticeItem[];
  onSelectTab: (tab: string) => void;
}

export const GuardianTodaySummaryCard: React.FC<GuardianTodaySummaryCardProps> = ({
  lang,
  attendanceHistory,
  assignments,
  fees,
  leaveRequests,
  notices,
  onSelectTab,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const todayStatus = useMemo(() => {
    const entry = attendanceHistory.find((h) => (h.dateIso || '').slice(0, 10) === todayIso);
    if (!entry) return 'none';
    const raw = String(entry.status || '').toLowerCase();
    if (raw === 'present') return 'present';
    if (raw === 'absent') return 'absent';
    if (raw === 'late') return 'late';
    return 'none';
  }, [attendanceHistory, todayIso]);

  const pendingHomework = useMemo(
    () => assignments.filter((a) => a.status === 'pending').length,
    [assignments]
  );

  const dueAmount = useMemo(
    () => fees.reduce((sum, f) => sum + Math.max(0, (f.totalAmount || 0) - (f.paidAmount || 0)), 0),
    [fees]
  );

  const pendingLeaves = useMemo(
    () => leaveRequests.filter((l) => l.status === 'pending').length,
    [leaveRequests]
  );

  const publishedNotices = useMemo(
    () => notices.filter((n) => !n.status || n.status === 'Published').length,
    [notices]
  );

  const attendanceDisplay =
    todayStatus === 'present'
      ? {
          label: b('উপস্থিত', 'Present', lang),
          color: 'text-emerald-700 dark:text-emerald-300',
          bg: 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70',
          icon: CheckCircle2,
        }
      : todayStatus === 'absent'
        ? {
            label: b('অনুপস্থিত', 'Absent', lang),
            color: 'text-red-700 dark:text-red-300',
            bg: 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800/70',
            icon: XCircle,
          }
        : todayStatus === 'late'
          ? {
              label: b('বিলম্বে', 'Late', lang),
              color: 'text-amber-800 dark:text-amber-300',
              bg: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70',
              icon: Clock,
            }
          : {
              label: b('অপেক্ষমাণ', 'Not Marked', lang),
              color: 'text-slate-700 dark:text-slate-200',
              bg: 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700',
              icon: Clock,
            };

  const AttIcon = attendanceDisplay.icon;

  return (
    <section
      data-testid="guardian-today-summary-card"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          {b('আজকের স্কুল সারসংক্ষেপ', "Today's School Summary", lang)}
        </h2>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          {todayIso}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => onSelectTab('attendance')}
          className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${attendanceDisplay.bg}`}
        >
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 font-semibold">
            <AttIcon className={`w-3.5 h-3.5 ${attendanceDisplay.color}`} />
            <span>{b('আজকের হাজিরা', 'Today Attendance', lang)}</span>
          </div>
          <div className={`text-sm font-extrabold mt-1 ${attendanceDisplay.color}`}>
            {attendanceDisplay.label}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('learning')}
          className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-sky-300 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 font-semibold">
            <BookOpen className="w-3.5 h-3.5 text-sky-600" />
            <span>{b('বাকি হোমওয়ার্ক', 'Pending HW', lang)}</span>
          </div>
          <div className="text-sm font-extrabold mt-1 tabular-nums text-slate-900 dark:text-white">
            {pendingHomework}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('attendance')}
          className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-amber-300 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 font-semibold">
            <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
            <span>{b('ছুটির আবেদন', 'Pending Leave', lang)}</span>
          </div>
          <div className="text-sm font-extrabold mt-1 tabular-nums text-slate-900 dark:text-white">
            {pendingLeaves}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('fees')}
          className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-emerald-300 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 font-semibold">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
            <span>{b('বকেয়া ফি', 'Due Fees', lang)}</span>
          </div>
          <div className={`text-sm font-extrabold mt-1 tabular-nums ${dueAmount > 0 ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
            ৳{dueAmount.toLocaleString()}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('notices')}
          className="col-span-2 sm:col-span-1 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-indigo-300 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 font-semibold">
            <Bell className="w-3.5 h-3.5 text-indigo-600" />
            <span>{b('নোটিশ বোর্ড', 'Notices', lang)}</span>
          </div>
          <div className="text-sm font-extrabold mt-1 tabular-nums text-slate-900 dark:text-white">
            {publishedNotices}
          </div>
        </button>
      </div>
    </section>
  );
};

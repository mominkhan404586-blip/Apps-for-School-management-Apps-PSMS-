import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MessageSquare,
  Send,
  XCircle,
} from 'lucide-react';
import type {
  Language,
  LeaveRequestItem,
  StudentRecord,
  TeacherMessageItem,
} from '../types';
import { b } from '../i18n/translations';
import {
  countPendingLeaves,
  filterLeavesForSchool,
  groupMessageThreadsByStudent,
} from '../utils/guardianCommEngine';

export interface StaffGuardianInboxPanelProps {
  lang: Language;
  schoolId?: string;
  students: StudentRecord[];
  leaveRequests: LeaveRequestItem[];
  messages: TeacherMessageItem[];
  canManage?: boolean;
  onUpdateLeaveStatus?: (
    leaveId: string,
    status: 'approved' | 'rejected'
  ) => void;
  onReplyGuardianMessage?: (studentId: string, text: string) => void;
}

export const StaffGuardianInboxPanel: React.FC<StaffGuardianInboxPanelProps> = ({
  lang,
  schoolId,
  students,
  leaveRequests,
  messages,
  canManage = true,
  onUpdateLeaveStatus,
  onReplyGuardianMessage,
}) => {
  const [leaveFilter, setLeaveFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [replyDraft, setReplyDraft] = useState<string>('');

  const allowedStudentIds = useMemo(
    () => new Set(students.map((s) => s.id)),
    [students]
  );

  const scopedLeaves = useMemo(
    () => filterLeavesForSchool(leaveRequests, schoolId, allowedStudentIds.size > 0 ? allowedStudentIds : undefined),
    [leaveRequests, schoolId, allowedStudentIds]
  );

  const pendingLeaveCount = useMemo(
    () => countPendingLeaves(scopedLeaves),
    [scopedLeaves]
  );

  const visibleLeaves = useMemo(
    () => (leaveFilter === 'all' ? scopedLeaves : scopedLeaves.filter((l) => l.status === leaveFilter)),
    [scopedLeaves, leaveFilter]
  );

  const threads = useMemo(
    () => groupMessageThreadsByStudent(messages, students, schoolId),
    [messages, students, schoolId]
  );

  const activeThread = useMemo(
    () => threads.find((t) => t.studentId === selectedStudentId) ?? threads[0],
    [threads, selectedStudentId]
  );

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activeThread || !replyDraft.trim() || !onReplyGuardianMessage) return;
    onReplyGuardianMessage(activeThread.studentId, replyDraft.trim());
    setReplyDraft('');
  };

  const leaveBadge = (status: LeaveRequestItem['status']) => {
    if (status === 'approved') {
      return (
        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-bold text-[10px]">
          {b('অনুমোদিত', 'Approved', lang)}
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-200 font-bold text-[10px]">
          {b('প্রত্যাখ্যাত', 'Rejected', lang)}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 font-bold text-[10px]">
        {b('অপেক্ষমাণ', 'Pending', lang)}
      </span>
    );
  };

  return (
    <section
      data-testid="staff-guardian-inbox-panel"
      className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs no-print"
    >
      {/* Left: Student Leave Applications */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-amber-600" />
            <span>{b('শিক্ষার্থীর ছুটির আবেদন', 'Student Leave Requests', lang)}</span>
            {pendingLeaveCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px] font-extrabold tabular-nums">
                {pendingLeaveCount}
              </span>
            )}
          </h2>

          <div className="flex items-center gap-1">
            {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setLeaveFilter(f)}
                className={`px-2 py-1 rounded-lg font-semibold cursor-pointer ${
                  leaveFilter === f
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f === 'all'
                  ? b('সব', 'All', lang)
                  : f === 'pending'
                    ? b('অপেক্ষমাণ', 'Pending', lang)
                    : f === 'approved'
                      ? b('অনুমোদিত', 'Approved', lang)
                      : b('বাতিল', 'Rejected', lang)}
              </button>
            ))}
          </div>
        </div>

        {visibleLeaves.length === 0 ? (
          <div className="text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
            {b('এই ফিল্টারে কোনো ছুটির আবেদন নেই।', 'No student leave requests in this view.', lang)}
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {visibleLeaves.map((lv) => (
              <div
                key={lv.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">
                      {lv.studentName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lv.reasonType} · {lv.dateRange || b('তারিখ উল্লেখ নেই', 'No date', lang)}
                    </div>
                  </div>
                  {leaveBadge(lv.status)}
                </div>

                {lv.note && (
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    {lv.note}
                  </p>
                )}

                {canManage && onUpdateLeaveStatus && lv.status === 'pending' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onUpdateLeaveStatus(lv.id, 'approved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {b('অনুমোদন', 'Approve', lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateLeaveStatus(lv.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      {b('প্রত্যাখ্যান', 'Reject', lang)}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Guardian Message Inbox */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-sky-600" />
            <span>{b('অভিভাবকের মেসেজ ইনবক্স', 'Guardian Message Inbox', lang)}</span>
            {threads.length > 0 && (
              <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 text-[10px] font-extrabold tabular-nums">
                {threads.length}
              </span>
            )}
          </h2>
        </div>

        {threads.length === 0 ? (
          <div className="text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
            {b('এখনো অভিভাবকদের কোনো বার্তা আসেনি।', 'No messages from guardians yet.', lang)}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Thread switcher */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {threads.map((th) => (
                <button
                  key={th.studentId}
                  type="button"
                  onClick={() => setSelectedStudentId(th.studentId)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-left cursor-pointer ${
                    activeThread?.studentId === th.studentId
                      ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 dark:border-sky-700 text-sky-900 dark:text-sky-100 font-bold'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div>{b(th.studentNameBn, th.studentNameEn, lang)}</div>
                  {th.className && (
                    <div className="text-[10px] opacity-75">
                      {th.className} {th.roll ? `· #${th.roll}` : ''}
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* Active thread messages */}
            {activeThread && (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
                {activeThread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-2 rounded-lg max-w-[88%] ${
                      m.sender === 'teacher'
                        ? 'ml-auto bg-sky-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className={`text-[10px] font-semibold mb-0.5 ${m.sender === 'teacher' ? 'text-sky-100' : 'text-slate-500'}`}>
                      {m.senderName} · {m.time}
                    </div>
                    <div className="leading-relaxed">{m.text}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Reply */}
            {canManage && activeThread && onReplyGuardianMessage && (
              <form onSubmit={handleSendReply} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  maxLength={1000}
                  placeholder={b('অভিভাবককে উত্তর লিখুন...', 'Write a reply to guardian...', lang)}
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="submit"
                  disabled={!replyDraft.trim()}
                  className="h-9 px-3.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{b('পাঠান', 'Reply', lang)}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

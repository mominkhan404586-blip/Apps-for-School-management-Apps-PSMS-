import React, { useMemo, useState } from 'react';
import { CheckCircle2, Database, Download, ShieldCheck } from 'lucide-react';
import type {
  ExamRecord,
  FeeRecord,
  Language,
  LeaveRequestItem,
  NoticeItem,
  SchoolRecord,
  StudentAttendanceHistoryEntry,
  StudentRecord,
  TeacherMessageItem,
  TeacherRecord,
} from '../types';
import { b } from '../i18n/translations';
import {
  buildSchoolOfflineBackupEnvelope,
  readLastSchoolBackupMeta,
  recordLastSchoolBackupMeta,
  type LastSchoolBackupMeta,
} from '../utils/schoolBackupAndExport';

export interface SchoolOfflineBackupCardProps {
  lang: Language;
  school: SchoolRecord;
  students: StudentRecord[];
  teachers: TeacherRecord[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  fees: FeeRecord[];
  notices: NoticeItem[];
  exams: ExamRecord[];
  leaveRequests?: LeaveRequestItem[];
  messages?: TeacherMessageItem[];
}

export const SchoolOfflineBackupCard: React.FC<SchoolOfflineBackupCardProps> = ({
  lang,
  school,
  students,
  teachers,
  attendanceHistory,
  fees,
  notices,
  exams,
  leaveRequests = [],
  messages = [],
}) => {
  const [lastBackup, setLastBackup] = useState<LastSchoolBackupMeta | null>(() =>
    readLastSchoolBackupMeta(school.id)
  );
  const [feedback, setFeedback] = useState<string>('');

  const localCounts = useMemo(() => {
    const sid = school.id;
    const stuCount = students.filter((s) => s.schoolId === sid).length;
    const tCount = teachers.filter((t) => t.schoolId === sid).length;
    const attCount = attendanceHistory.filter((a) => a.schoolId === sid).length;
    const feeCount = fees.filter((f) => f.schoolId === sid).length;
    return stuCount + tCount + attCount + feeCount;
  }, [school.id, students, teachers, attendanceHistory, fees]);

  const handleDownloadBackup = () => {
    const envelope = buildSchoolOfflineBackupEnvelope({
      school,
      students,
      teachers,
      attendanceHistory,
      fees,
      notices,
      exams,
      leaveRequests,
      messages,
    });
    const totalRecords = Object.values(envelope.counts).reduce((sum, v) => sum + v, 0);
    const json = JSON.stringify(envelope, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `psms-school-backup-${school.code || school.id}-${envelope.exportedAtIso.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const meta: LastSchoolBackupMeta = {
      exportedAtIso: envelope.exportedAtIso,
      checksum: envelope.checksum,
      totalRecords,
    };
    recordLastSchoolBackupMeta(school.id, meta);
    setLastBackup(meta);
    setFeedback(
      b(
        `সফলভাবে ব্যাকআপ ডাউনলোড হয়েছে (${totalRecords} রেকর্ড · চেকসাম ${envelope.checksum})।`,
        `Backup downloaded (${totalRecords} records · checksum ${envelope.checksum}).`,
        lang
      )
    );
  };

  return (
    <div
      data-testid="school-offline-backup-card"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <Database className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            {b('বিদ্যালয়ের অফলাইন ব্যাকআপ (১০০% ফ্রি JSON)', 'School Offline Backup (100% Free JSON)', lang)}
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {lastBackup
              ? b(
                  `সর্বশেষ লোকাল ব্যাকআপ: ${new Date(lastBackup.exportedAtIso).toLocaleString('bn-BD')} · ${lastBackup.totalRecords} রেকর্ড · চেকসাম ${lastBackup.checksum}`,
                  `Last local backup: ${new Date(lastBackup.exportedAtIso).toLocaleString()} · ${lastBackup.totalRecords} records · checksum ${lastBackup.checksum}`,
                  lang
                )
              : b(
                  `এখনো লোকাল ব্যাকআপ ডাউনলোড করা হয়নি। বর্তমান লোডেড রেকর্ড: ${localCounts}+ (কোনো অতিরিক্ত Firestore রিড ছাড়াই সংরক্ষণ করুন)।`,
                  `No local backup downloaded yet. Currently loaded: ${localCounts}+ records (saves locally with zero extra Firestore reads).`,
                  lang
                )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadBackup}
          data-testid="school-offline-backup-btn"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{b('ব্যাকআপ ডাউনলোড', 'Download Backup', lang)}</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>
          {b(
            'Spark ফ্রি কোটা সুরক্ষিত: শুধুমাত্র আপনার বিদ্যালয়ের ডেটা এক্সপোর্ট হয়, কোনো পেইড স্টোরেজ ব্যবহৃত হয় না।',
            'Spark Free quota safe: exports only your school records with zero paid storage.',
            lang
          )}
        </span>
      </div>

      {feedback && (
        <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-lg px-2.5 py-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
};

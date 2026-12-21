import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, Download, ShieldCheck, Upload } from 'lucide-react';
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
  verifySchoolOfflineBackupEnvelope,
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lastBackup, setLastBackup] = useState<LastSchoolBackupMeta | null>(() =>
    readLastSchoolBackupMeta(school.id)
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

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
    setFeedback({
      ok: true,
      text: b(
        `সফলভাবে ব্যাকআপ ডাউনলোড হয়েছে (${totalRecords} রেকর্ড · চেকসাম ${envelope.checksum})।`,
        `Backup downloaded (${totalRecords} records · checksum ${envelope.checksum}).`,
        lang
      ),
    });
  };

  const handleVerifyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const result = verifySchoolOfflineBackupEnvelope(raw, school.id);
      if (!result.ok) {
        setFeedback({
          ok: false,
          text: b(result.reasonBn, result.reasonEn, lang),
        });
        return;
      }
      const c = result.envelope.counts;
      setFeedback({
        ok: true,
        text: b(
          `ব্যাকআপ ফাইল যাচাইকৃত ✓ (চেকসাম ${result.envelope.checksum} · শিক্ষার্থী ${c.students}, শিক্ষক ${c.teachers}, হাজিরা ${c.attendance}, ফি ${c.fees})।`,
          `Backup verified ✓ (checksum ${result.envelope.checksum} · ${c.students} students, ${c.teachers} teachers, ${c.attendance} attendance, ${c.fees} fees).`,
          lang
        ),
      });
    } catch {
      setFeedback({
        ok: false,
        text: b('ফাইলটি পড়া যায়নি।', 'Could not read the selected file.', lang),
      });
    }
  };

  return (
    <div
      data-testid="school-offline-backup-card"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleVerifyFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-testid="school-offline-backup-verify-btn"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{b('ব্যাকআপ যাচাই', 'Verify JSON', lang)}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadBackup}
            data-testid="school-offline-backup-btn"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{b('ব্যাকআপ ডাউনলোড', 'Download Backup', lang)}</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>
          {b(
            'Spark ফ্রি কোটা সুরক্ষিত: শুধুমাত্র আপনার বিদ্যালয়ের ডেটা এক্সপোর্ট ও চেকসাম যাচাই হয়, কোনো পেইড স্টোরেজ ব্যবহৃত হয় না।',
            'Spark Free quota safe: exports and verifies only your school records with zero paid storage.',
            lang
          )}
        </span>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 border ${
            feedback.ok
              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
              : 'text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, Download, Lock, ShieldCheck, Upload } from 'lucide-react';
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
  decryptBackupJsonWithPassphrase,
  encryptBackupJsonWithPassphrase,
  readLastSchoolBackupMeta,
  recordLastSchoolBackupMeta,
  verifySchoolOfflineBackupEnvelope,
  type LastSchoolBackupMeta,
  type SchoolOfflineBackupEnvelope,
} from '../utils/schoolBackupAndExport';
import type {
  FeeWaiverRecord,
  SchoolExpenseRecord,
  TeacherDailyCode,
} from '../utils/schoolOperationsPackEngine';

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
  const [passphrase, setPassphrase] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [verifiedEnvelope, setVerifiedEnvelope] = useState<SchoolOfflineBackupEnvelope | null>(null);

  const readLocalArray = <T,>(key: string): T[] => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  };

  const readLocalOverrides = (key: string): Record<string, TeacherDailyCode> => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, TeacherDailyCode>) : {};
    } catch {
      return {};
    }
  };

  const localCounts = useMemo(() => {
    const sid = school.id;
    const stuCount = students.filter((s) => s.schoolId === sid).length;
    const tCount = teachers.filter((t) => t.schoolId === sid).length;
    const attCount = attendanceHistory.filter((a) => a.schoolId === sid).length;
    const feeCount = fees.filter((f) => f.schoolId === sid).length;
    return stuCount + tCount + attCount + feeCount;
  }, [school.id, students, teachers, attendanceHistory, fees]);

  const handleDownloadBackup = async () => {
    const expenses = readLocalArray<SchoolExpenseRecord>(`psms_school_expenses_v1_${school.id}`);
    const feeWaivers = readLocalArray<FeeWaiverRecord>(`psms_fee_waivers_v1_${school.id}`);
    const teacherAttendanceOverrides = readLocalOverrides(
      `psms_teacher_att_overrides_v1_${school.id}`
    );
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
      expenses,
      feeWaivers,
      teacherAttendanceOverrides,
    });
    const totalRecords = Object.values(envelope.counts).reduce((sum, v) => sum + v, 0);
    const plainJson = JSON.stringify(envelope, null, 2);

    let outputJson = plainJson;
    let encrypted = false;
    const cleanPass = passphrase.trim();
    if (cleanPass.length > 0) {
      if (cleanPass.length < 6) {
        setFeedback({
          ok: false,
          text: b(
            'এনক্রিপ্ট করতে কমপক্ষে ৬ অক্ষরের পাসফ্রেজ দিন।',
            'Enter at least a 6-character passphrase to encrypt.',
            lang
          ),
        });
        return;
      }
      const encEnv = await encryptBackupJsonWithPassphrase(plainJson, cleanPass, school.id);
      outputJson = JSON.stringify(encEnv, null, 2);
      encrypted = true;
    }

    const blob = new Blob([outputJson], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `psms-school-backup-${school.code || school.id}-${envelope.exportedAtIso.slice(0, 10)}${encrypted ? '.enc' : ''}.json`;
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
        `${encrypted ? 'AES-GCM এনক্রিপ্টেড ' : ''}ব্যাকআপ ডাউনলোড হয়েছে (${totalRecords} রেকর্ড · চেকসাম ${envelope.checksum})।`,
        `${encrypted ? 'AES-GCM encrypted ' : ''}backup downloaded (${totalRecords} records · checksum ${envelope.checksum}).`,
        lang
      ),
    });
  };

  const handleVerifyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      let raw = await file.text();
      let wasEncrypted = false;
      if (raw.includes('"psms-school-backup-encrypted-v1"')) {
        if (!passphrase.trim()) {
          setFeedback({
            ok: false,
            text: b(
              'এটি এনক্রিপ্টেড ব্যাকআপ — যাচাই করতে উপরে পাসফ্রেজটি লিখুন।',
              'Encrypted backup detected — enter the passphrase above to verify.',
              lang
            ),
          });
          return;
        }
        const dec = await decryptBackupJsonWithPassphrase(raw, passphrase);
        if (!dec.ok) {
          setFeedback({
            ok: false,
            text: b(
              'ভুল পাসফ্রেজ অথবা ফাইলটি ক্ষতিগ্রস্ত হয়েছে।',
              dec.error,
              lang
            ),
          });
          return;
        }
        raw = dec.plainJson;
        wasEncrypted = true;
      }

      const result = verifySchoolOfflineBackupEnvelope(raw, school.id);
      if (!result.ok) {
        setVerifiedEnvelope(null);
        setFeedback({
          ok: false,
          text: b(result.reasonBn, result.reasonEn, lang),
        });
        return;
      }
      setVerifiedEnvelope(result.envelope);
      const c = result.envelope.counts;
      const opsSummaryBn =
        (c.expenses ?? 0) + (c.feeWaivers ?? 0) + (c.teacherAttendanceOverrides ?? 0) > 0
          ? `, খরচ ${c.expenses ?? 0}, মওকুফ ${c.feeWaivers ?? 0}, শিক্ষক হাজিরা ${c.teacherAttendanceOverrides ?? 0}`
          : '';
      const opsSummaryEn =
        (c.expenses ?? 0) + (c.feeWaivers ?? 0) + (c.teacherAttendanceOverrides ?? 0) > 0
          ? `, ${c.expenses ?? 0} expenses, ${c.feeWaivers ?? 0} waivers, ${c.teacherAttendanceOverrides ?? 0} teacher att.`
          : '';
      setFeedback({
        ok: true,
        text: b(
          `${wasEncrypted ? 'এনক্রিপ্টেড ' : ''}ব্যাকআপ ফাইল যাচাইকৃত ✓ (চেকসাম ${result.envelope.checksum} · শিক্ষার্থী ${c.students}, শিক্ষক ${c.teachers}, হাজিরা ${c.attendance}, ফি ${c.fees}${opsSummaryBn})।`,
          `${wasEncrypted ? 'Encrypted ' : ''}backup verified ✓ (checksum ${result.envelope.checksum} · ${c.students} students, ${c.teachers} teachers, ${c.attendance} attendance, ${c.fees} fees${opsSummaryEn}).`,
          lang
        ),
      });
    } catch {
      setVerifiedEnvelope(null);
      setFeedback({
        ok: false,
        text: b('ফাইলটি পড়া যায়নি।', 'Could not read the selected file.', lang),
      });
    }
  };

  const handleRestoreLocalOps = () => {
    if (!verifiedEnvelope) return;
    const rawExpenses = Array.isArray(verifiedEnvelope.data.expenses)
      ? verifiedEnvelope.data.expenses
      : [];
    const rawWaivers = Array.isArray(verifiedEnvelope.data.feeWaivers)
      ? verifiedEnvelope.data.feeWaivers
      : [];
    const rawOverrides =
      verifiedEnvelope.data.teacherAttendanceOverrides &&
      typeof verifiedEnvelope.data.teacherAttendanceOverrides === 'object' &&
      !Array.isArray(verifiedEnvelope.data.teacherAttendanceOverrides)
        ? verifiedEnvelope.data.teacherAttendanceOverrides
        : {};
    const expenses = rawExpenses.filter(
      (item) => item && typeof item === 'object' && item.schoolId === school.id
    );
    const feeWaivers = rawWaivers.filter(
      (item) => item && typeof item === 'object' && item.schoolId === school.id
    );
    const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
    const validCodes = new Set(['P', 'L', 'LV', 'A']);
    const teacherAttendanceOverrides: Record<string, TeacherDailyCode> = {};
    for (const [k, v] of Object.entries(rawOverrides)) {
      if (!forbidden.has(k) && k.length <= 120 && typeof v === 'string' && validCodes.has(v)) {
        teacherAttendanceOverrides[k] = v as TeacherDailyCode;
      }
    }
    try {
      window.localStorage.setItem(`psms_school_expenses_v1_${school.id}`, JSON.stringify(expenses));
      window.localStorage.setItem(`psms_fee_waivers_v1_${school.id}`, JSON.stringify(feeWaivers));
      window.localStorage.setItem(
        `psms_teacher_att_overrides_v1_${school.id}`,
        JSON.stringify(teacherAttendanceOverrides)
      );
      window.dispatchEvent(
        new CustomEvent('psms:operations-restored', { detail: { schoolId: school.id } })
      );
      setFeedback({
        ok: true,
        text: b(
          `লোকাল অপারেশন ডেটা রিস্টোর হয়েছে (খরচ ${expenses.length}, মওকুফ ${feeWaivers.length}, শিক্ষক হাজিরা ${Object.keys(teacherAttendanceOverrides).length})।`,
          `Local operations data restored (${expenses.length} expenses, ${feeWaivers.length} waivers, ${Object.keys(teacherAttendanceOverrides).length} teacher attendance entries).`,
          lang
        ),
      });
      setVerifiedEnvelope(null);
    } catch {
      setFeedback({
        ok: false,
        text: b('লোকাল স্টোরেজে রিস্টোর ব্যর্থ হয়েছে।', 'Failed to restore data into local storage.', lang),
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
            {b('বিদ্যালয়ের অফলাইন ব্যাকআপ (১০০% ফ্রি JSON / AES-GCM)', 'School Offline Backup (100% Free JSON / AES-GCM)', lang)}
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
            onClick={() => void handleDownloadBackup()}
            data-testid="school-offline-backup-btn"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{b('ব্যাকআপ ডাউনলোড', 'Download Backup', lang)}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <Lock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>{b('পাসওয়ার্ড এনক্রিপশন (ঐচ্ছিক):', 'Passphrase (optional):', lang)}</span>
        </label>
        <input
          type="password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          placeholder={b('কমপক্ষে ৬ অক্ষর (AES-256-GCM)', 'Min 6 chars (AES-256-GCM)', lang)}
          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs w-60"
        />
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
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 border ${
            feedback.ok
              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
              : 'text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70'
          }`}
        >
          <div className="flex items-center gap-1.5">
            {feedback.ok ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          {verifiedEnvelope &&
            ((verifiedEnvelope.data.expenses?.length ?? 0) > 0 ||
              (verifiedEnvelope.data.feeWaivers?.length ?? 0) > 0 ||
              Object.keys(verifiedEnvelope.data.teacherAttendanceOverrides ?? {}).length > 0) && (
              <button
                type="button"
                onClick={handleRestoreLocalOps}
                className="h-7 px-2.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
              >
                {b('খরচ/মওকুফ/হাজিরা রিস্টোর করুন', 'Restore Local Ops Data', lang)}
              </button>
            )}
        </div>
      )}
    </div>
  );
};

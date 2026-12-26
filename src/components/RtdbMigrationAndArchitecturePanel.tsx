import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import { auth } from '../firebase';
import {
  FIRESTORE_TO_RTDB_COLLECTION_SPECS,
  LEGACY_FIRESTORE_REMOVAL_CHECKLIST,
  RTDB_ROOT_PATHS,
  RTDB_SCHEMA_VERSION,
  RTDB_SCHOOL_MODULES,
  type RtdbMigrationBackupEnvelope,
} from '../utils/rtdbPrimarySchema';
import {
  REALTIME_DATABASE_RULES_JSON,
  REALTIME_DATABASE_RULES_PRETTY_JSON,
} from '../utils/realtimeDatabaseSync';
import {
  exportFirestoreBackupForRtdbMigration,
  flushOfflineRtdbQueue,
  getOfflineRtdbQueue,
  loadLastMigrationMetaLocal,
  runFirestoreToRtdbMigration,
  saveMigrationMetaToRtdb,
  startRtdbPresenceAndAutoSync,
  type RtdbMigrationProgress,
} from '../rtdbPrimaryRepository';

export interface RtdbMigrationAndArchitecturePanelProps {
  lang: Language;
  rtdbConnected: boolean;
}

const LEGACY_FIRESTORE_FILE_COUNT = 4;

export const RtdbMigrationAndArchitecturePanel: React.FC<
  RtdbMigrationAndArchitecturePanelProps
> = ({ lang, rtdbConnected }) => {
  const [liveConnected, setLiveConnected] = useState(rtdbConnected);
  const [queuedOpsCount, setQueuedOpsCount] = useState<number>(() => getOfflineRtdbQueue().length);
  const [busyAction, setBusyAction] = useState<'idle' | 'backup' | 'migrate' | 'flush'>('idle');
  const [lastBackup, setLastBackup] = useState<RtdbMigrationBackupEnvelope | null>(null);
  const [progress, setProgress] = useState<RtdbMigrationProgress | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedRules, setCopiedRules] = useState(false);
  const [lastMeta, setLastMeta] = useState<Record<string, unknown> | null>(() =>
    loadLastMigrationMetaLocal()
  );

  useEffect(() => {
    setLiveConnected(rtdbConnected);
  }, [rtdbConnected]);

  useEffect(() => {
    const stop = startRtdbPresenceAndAutoSync((connected, queueCount) => {
      setLiveConnected(connected);
      setQueuedOpsCount(queueCount);
    });
    return () => stop();
  }, []);

  const handleFlushQueue = async () => {
    setBusyAction('flush');
    setFeedback(null);
    try {
      const res = await flushOfflineRtdbQueue();
      setQueuedOpsCount(res.remaining);
      setFeedback({
        type: res.errors.length === 0 ? 'success' : 'error',
        text:
          res.errors.length === 0
            ? b(
                `অফলাইন কিউ সিঙ্ক সম্পন্ন: ${res.flushed}টি আপডেট পাঠানো হয়েছে, বাকি ${res.remaining}টি।`,
                `Offline queue synced: ${res.flushed} pushed, ${res.remaining} remaining.`,
                lang
              )
            : res.errors[0],
      });
    } finally {
      setBusyAction('idle');
    }
  };

  const triggerJsonDownload = (fileName: string, content: string) => {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackup = async () => {
    setBusyAction('backup');
    setFeedback(null);
    try {
      const envelope = await exportFirestoreBackupForRtdbMigration(500);
      setLastBackup(envelope);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      triggerJsonDownload(
        `psms-firestore-backup-${stamp}.json`,
        JSON.stringify(envelope, null, 2)
      );
      await saveMigrationMetaToRtdb({
        status: 'backup_done',
        totalSource: envelope.totalRecords,
        totalMigrated: 0,
        checksum: envelope.checksum,
      }).catch(() => {});
      setLastMeta(loadLastMigrationMetaLocal());
      setFeedback({
        type: 'success',
        text: b(
          `নিরাপদ ব্যাকআপ ডাউনলোড সম্পন্ন: ${envelope.totalRecords} রেকর্ড (Checksum: ${envelope.checksum})। কোনো Firestore বা Auth ডেটা মোছা হয়নি।`,
          `Safe backup downloaded: ${envelope.totalRecords} records (Checksum: ${envelope.checksum}). Zero Firestore or Auth data was deleted.`,
          lang
        ),
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleRunMigration = async () => {
    setBusyAction('migrate');
    setFeedback(null);
    try {
      const result = await runFirestoreToRtdbMigration({
        backupEnvelope: lastBackup ?? undefined,
        maxDocsPerCollection: 500,
        onProgress: (snap) => setProgress({ ...snap }),
      });
      setLastMeta(loadLastMigrationMetaLocal());
      setFeedback({
        type: result.phase === 'error' ? 'error' : 'success',
        text:
          result.phase === 'error'
            ? result.errors.join(' | ') ||
              b('মাইগ্রেশনে ত্রুটি হয়েছে। database.rules.json প্রকাশ করা হয়েছে কিনা যাচাই করুন।', 'Migration encountered errors. Verify database.rules.json is published.', lang)
            : b(
                `নিরাপদ মাইগ্রেশন সম্পন্ন! ${result.allMatched ? 'সব কালেকশন সফলভাবে মিলেছে ✓' : 'আংশিক মিল পাওয়া গেছে — নিচের টেবিল দেখুন।'} (Firestore ও Auth অক্ষত রয়েছে)।`,
                `Safe migration finished! ${result.allMatched ? 'All collections verified matched.' : 'Partial match — inspect parity table below.'} (Firestore & Auth untouched).`,
                lang
              ),
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(REALTIME_DATABASE_RULES_PRETTY_JSON);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 2500);
    } catch {
      setCopiedRules(false);
    }
  };

  const rulesSizeKb = (REALTIME_DATABASE_RULES_JSON.length / 1024).toFixed(1);
  const rootCount = Object.keys(RTDB_ROOT_PATHS).length;
  const schoolModuleCount = RTDB_SCHOOL_MODULES.length;
  const mappingCount = FIRESTORE_TO_RTDB_COLLECTION_SPECS.length;
  const progressPct =
    progress && progress.totalCollections > 0
      ? Math.round((progress.completedCollections / progress.totalCollections) * 100)
      : 0;
  const isVerifiedAdmin = Boolean(auth.currentUser?.emailVerified);

  return (
    <div
      data-testid="rtdb-migration-architecture-panel"
      className="rounded-2xl border border-emerald-500/35 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-600" />
            <span>
              {b(
                `PSMS Realtime Database v${RTDB_SCHEMA_VERSION} আর্কিটেকচার ও নিরাপদ মাইগ্রেশন`,
                `PSMS Realtime Database v${RTDB_SCHEMA_VERSION} Architecture & Safe Migration`,
                lang
              )}
            </span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {b(
              'সম্পূর্ণ PSMS মডিউল এখন একক Firebase Realtime Database কাঠামোতে ম্যাপ করা। পুরোনো Firestore বা Auth অ্যাকাউন্ট অনুমোদন ছাড়া মোছা হবে না।',
              'All PSMS modules are mapped to a unified Firebase Realtime Database schema. Legacy Firestore and Auth accounts are preserved untouched until approved.',
              lang
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold border ${
              liveConnected
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
            }`}
          >
            {liveConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{liveConnected ? b('অনলাইন (RTDB)', 'Online (RTDB)', lang) : b('অফলাইন / অপেক্ষমাণ', 'Offline / Standby', lang)}</span>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border border-slate-200 dark:border-slate-700">
            {b(`কিউ: ${queuedOpsCount}`, `Queued: ${queuedOpsCount}`, lang)}
          </span>
          {queuedOpsCount > 0 && (
            <button
              type="button"
              disabled={busyAction !== 'idle'}
              onClick={() => void handleFlushQueue()}
              className="h-7 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${busyAction === 'flush' ? 'animate-spin' : ''}`} />
              <span>{b('কিউ সিঙ্ক', 'Flush Queue', lang)}</span>
            </button>
          )}
        </div>
      </div>

      {/* Audit Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
          <div className="text-[11px] text-slate-500">{b('পুরোনো Firestore ফাইল', 'Legacy Firestore Files', lang)}</div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">{LEGACY_FIRESTORE_FILE_COUNT}</div>
          <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">{b('অনুমোদন ছাড়া সংরক্ষিত', 'Kept until approved', lang)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
          <div className="text-[11px] text-slate-500">{b('RTDB রুট পাথ', 'RTDB Root Paths', lang)}</div>
          <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">{rootCount}</div>
          <div className="text-[10px] text-slate-500">{b('media_assets সহ', 'Includes media_assets', lang)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
          <div className="text-[11px] text-slate-500">{b('বিদ্যালয় মডিউল', 'School Modules', lang)}</div>
          <div className="text-lg font-extrabold text-blue-700 dark:text-blue-300 mt-0.5">{schoolModuleCount}</div>
          <div className="text-[10px] text-slate-500">{b('schools/{schoolId}/*', 'schools/{schoolId}/*', lang)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
          <div className="text-[11px] text-slate-500">{b('কালেকশন ম্যাপিং', 'Collection Mappings', lang)}</div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">{mappingCount}</div>
          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">{`database.rules.json · ${rulesSizeKb} KB`}</div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          data-testid="rtdb-download-backup-btn"
          disabled={busyAction !== 'idle' || !isVerifiedAdmin}
          onClick={() => void handleDownloadBackup()}
          className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>
            {busyAction === 'backup'
              ? b('ব্যাকআপ তৈরি হচ্ছে...', 'Exporting Backup...', lang)
              : b('পূর্ণ ব্যাকআপ JSON ডাউনলোড', 'Download Full Backup JSON', lang)}
          </span>
        </button>

        <button
          type="button"
          data-testid="rtdb-run-migration-btn"
          disabled={busyAction !== 'idle' || !isVerifiedAdmin}
          onClick={() => void handleRunMigration()}
          className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <ArrowRightLeft className="w-3.5 h-3.5" />
          <span>
            {busyAction === 'migrate'
              ? b('মাইগ্রেশন চলছে...', 'Migrating...', lang)
              : b('Firestore → RTDB মাইগ্রেশন চালান', 'Run Firestore → RTDB Migration', lang)}
          </span>
        </button>

        <button
          type="button"
          data-testid="rtdb-arch-copy-rules-btn"
          onClick={() => void handleCopyRules()}
          className="h-9 px-3 rounded-xl border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedRules ? b('Rules কপি হয়েছে!', 'Rules Copied!', lang) : b('database.rules.json কপি', 'Copy database.rules.json', lang)}</span>
        </button>

        <button
          type="button"
          data-testid="rtdb-arch-download-rules-btn"
          onClick={() =>
            triggerJsonDownload(
              'database.rules.json',
              REALTIME_DATABASE_RULES_PRETTY_JSON + '\n'
            )
          }
          className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{b('Rules ডাউনলোড', 'Download Rules', lang)}</span>
        </button>
      </div>

      {!isVerifiedAdmin && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
          {b(
            'ব্যাকআপ ডাউনলোড ও লাইভ মাইগ্রেশন চালাতে ভেরিফায়েড Super Central Admin অ্যাকাউন্টে (Firebase Auth) সাইন-ইন করুন। নতুন database.rules.json এখনই কপি/ডাউনলোড করে Firebase Console → Realtime Database → Rules-এ প্রকাশ করতে পারবেন।',
            'Sign in as a verified Super Central Admin (Firebase Auth) to export backups and run live migration. You can copy or download database.rules.json now and publish it in Firebase Console → Realtime Database → Rules.',
            lang
          )}
        </div>
      )}

      {lastBackup && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 px-3 py-2 text-[11px] text-blue-900 dark:text-blue-200 font-mono">
          {`Backup: ${lastBackup.totalRecords} records · Checksum: ${lastBackup.checksum} · ${lastBackup.exportedAtIso}`}
        </div>
      )}

      {!lastBackup && lastMeta && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
          {`Last recorded run: ${String(lastMeta.status ?? '')} · Source: ${String(lastMeta.totalSource ?? 0)} · Migrated: ${String(lastMeta.totalMigrated ?? 0)} · ${String(lastMeta.updatedAtIso ?? '')}`}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-3 py-2.5 text-[11px] font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live Progress Bar */}
      {progress && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <span>
              {progress.phase}: <span className="font-mono">{progress.currentCollection}</span>
            </span>
            <span>{progressPct}% ({progress.completedCollections}/{progress.totalCollections})</span>
          </div>
          <progress
            value={progressPct}
            max={100}
            className={`w-full h-2 rounded-full overflow-hidden ${
              progress.phase === 'error' ? 'accent-red-500' : 'accent-emerald-500'
            }`}
          />
        </div>
      )}

      {/* Parity Verification Table */}
      {progress?.parityRows && progress.parityRows.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 font-bold text-slate-800 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800">
            {b('মাইগ্রেশন প্যারিটি যাচাই টেবিল', 'Migration Parity Verification Table', lang)}
          </div>
          <div className="max-h-60 overflow-y-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 sticky top-0">
                <tr>
                  <th className="px-3 py-1.5 font-semibold">{b('সোর্স', 'Source', lang)}</th>
                  <th className="px-3 py-1.5 font-semibold">{b('RTDB পাথ', 'RTDB Path', lang)}</th>
                  <th className="px-3 py-1.5 font-semibold text-right">{b('Firestore', 'Source', lang)}</th>
                  <th className="px-3 py-1.5 font-semibold text-right">{b('RTDB', 'Migrated', lang)}</th>
                  <th className="px-3 py-1.5 font-semibold text-right">{b('অবস্থা', 'Status', lang)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {progress.parityRows.map((row) => (
                  <tr key={row.collection}>
                    <td className="px-3 py-1.5 font-mono text-slate-800 dark:text-slate-200">{row.collection}</td>
                    <td className="px-3 py-1.5 font-mono text-slate-500">{row.rtdbNode}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{row.sourceCount}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{row.migratedCount}</td>
                    <td className="px-3 py-1.5 text-right">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          row.status === 'matched'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : row.status === 'partial'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              : row.status === 'skipped'
                                ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Legacy Firestore Removal Checklist (Awaiting User Approval) */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 space-y-2">
        <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            {b(
              'পুরোনো Firestore অপসারণ চেকলিস্ট (ব্যবহারকারীর আলাদা অনুমোদনের অপেক্ষায়)',
              'Legacy Firestore Removal Checklist (Awaiting explicit user approval)',
              lang
            )}
          </span>
        </div>
        <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90">
          {b(
            'RTDB লাইভ যাচাই ও মাইগ্রেশন নিশ্চিত না হওয়া পর্যন্ত নিচের কোনো ফাইল, Firestore ডাটাবেস বা Auth অ্যাকাউন্ট মোছা হবে না।',
            'None of the files below, Firestore data, or Auth accounts will be deleted until RTDB is verified live and you approve removal.',
            lang
          )}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
          {LEGACY_FIRESTORE_REMOVAL_CHECKLIST.map((item) => (
            <div
              key={item.path}
              className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-amber-900/60 px-2.5 py-1.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-mono text-[10px] font-bold text-slate-800 dark:text-slate-100 truncate">
                  {item.path}
                </div>
                <div className="text-[10px] text-slate-500 truncate">{b(item.roleBn, item.roleEn, lang)}</div>
              </div>
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[9px] font-bold">
                {b('সংরক্ষিত', 'Kept', lang)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Rules Publish Reminder */}
      <div className="text-[11px] text-slate-500 dark:text-slate-400">
        {b(
          'দ্রষ্টব্য: নতুন database.rules.json Firebase Console → Realtime Database → Rules-এ পেস্ট করে Publish করতে হবে (বিনা খরচে Spark Plan-এই চলে)।',
          'Note: Paste and publish the updated database.rules.json inside Firebase Console → Realtime Database → Rules (works on the free Spark Plan).',
          lang
        )}
      </div>
    </div>
  );
};

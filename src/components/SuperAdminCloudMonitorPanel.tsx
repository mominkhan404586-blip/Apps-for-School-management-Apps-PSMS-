import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  getActiveFirebaseProjectInfo,
  getFirebaseAppCheckStatus,
  getFirestorePersistenceStatus,
  runLiveFirestoreHealthProbe,
} from '../firebase';
import { b } from '../i18n/translations';
import {
  CURRENT_SCHEMA_VERSION,
  buildVerifiedBackupEnvelope,
  clearResolvedDiagnostics,
  estimateJsonBytes,
  formatBytesCompact,
  getFirebaseHealthSnapshot,
  recordDiagnosticEvent,
  runSafeMigration,
  subscribeFirebaseHealth,
  updateFirebaseRuntimeMetadata,
  verifyBackupEnvelope,
  type FirebaseHealthSnapshot,
} from '../utils/firebaseEnterpriseEngine';
import type { Language } from '../types';

export interface SuperAdminCloudMonitorProps {
  lang: Language;
  isOffline: boolean;
  pendingSyncCount: number;
  failedSyncCount: number;
  lastSuccessfulSyncAt?: string;
  actorEmail: string;
  schoolScope: string;
  snapshotData: {
    schools: unknown[];
    teachers: unknown[];
    students: unknown[];
    fees: unknown[];
    exams: unknown[];
    notices: unknown[];
  };
  onRetryFailedSync: () => Promise<void> | void;
  onExportEnterpriseBackup?: (json: string, filename: string) => void;
  onRestoreEnterprisePayload?: (payload: Record<string, unknown>) => void;
}

export const SuperAdminCloudMonitorPanel: React.FC<SuperAdminCloudMonitorProps> = ({
  lang,
  isOffline,
  pendingSyncCount,
  failedSyncCount,
  lastSuccessfulSyncAt,
  actorEmail,
  schoolScope,
  snapshotData,
  onRetryFailedSync,
  onRestoreEnterprisePayload,
}) => {
  const [health, setHealth] = useState<FirebaseHealthSnapshot>(() => getFirebaseHealthSnapshot());
  const [probing, setProbing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [browserQuota, setBrowserQuota] = useState<{ usage: number; quota: number } | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [migrationStatus, setMigrationStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [lastBackupVerified, setLastBackupVerified] = useState(false);
  const [eventFilter, setEventFilter] = useState<'all' | 'error' | 'upload' | 'auth' | 'cloud_function' | 'transaction_conflict'>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const projectInfo = useMemo(() => getActiveFirebaseProjectInfo(), []);
  const appCheckInfo = useMemo(() => getFirebaseAppCheckStatus(), []);
  const persistenceMode = useMemo(() => getFirestorePersistenceStatus(), []);

  useEffect(() => {
    setHealth(getFirebaseHealthSnapshot());
    const unsub = subscribeFirebaseHealth((next) => setHealth(next));
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setBrowserQuota({
            usage: est.usage ?? 0,
            quota: est.quota ?? 0,
          });
        })
        .catch(() => {});
    }
    return unsub;
  }, []);

  const dbUsageEstimateBytes = useMemo(() => estimateJsonBytes(snapshotData), [snapshotData]);

  const mediaCacheStats = useMemo(() => {
    if (typeof window === 'undefined') return { count: 0, bytes: 0 };
    try {
      const raw = window.localStorage.getItem('psms_spark_media_cache_v1');
      if (!raw) return { count: 0, bytes: 0 };
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return { count: Object.keys(parsed).length, bytes: raw.length * 2 };
    } catch {
      return { count: 0, bytes: 0 };
    }
  }, [health.lastProbeAt, health.lastSuccessfulBackupAt]);

  const filteredEvents = useMemo(() => {
    const list = health.events;
    if (eventFilter === 'all') return list.slice(0, 18);
    if (eventFilter === 'error') return list.filter((e) => e.severity === 'error').slice(0, 18);
    return list.filter((e) => e.category === eventFilter).slice(0, 18);
  }, [health.events, eventFilter]);

  const effectiveLastSync = lastSuccessfulSyncAt || health.lastSuccessfulSyncAt;
  const effectiveFirestoreStatus = isOffline ? 'offline' : health.firestoreConnectionStatus;

  const formatDateTime = (iso?: string) => {
    if (!iso) return b('এখনো হয়নি', 'Not yet', lang);
    try {
      return new Date(iso).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso.slice(0, 19).replace('T', ' ');
    }
  };

  const handleProbe = async () => {
    setProbing(true);
    try {
      const res = await runLiveFirestoreHealthProbe();
      setBackupNotice({
        ok: res.ok,
        text: res.ok
          ? b(
              `Firestore সংযোগ সক্রিয় (${res.latencyMs} ms)।`,
              `Firestore reachable (${res.latencyMs} ms).`,
              lang
            )
          : b(
              `সংযোগ ব্যর্থ: ${res.errorMessage || 'Offline'}`,
              `Probe failed: ${res.errorMessage || 'Offline'}`,
              lang
            ),
      });
    } finally {
      setProbing(false);
    }
  };

  const handleCreateVerifiedBackup = () => {
    try {
      const envelope = buildVerifiedBackupEnvelope({
        payload: {
          schemaVersion: CURRENT_SCHEMA_VERSION,
          schools: snapshotData.schools,
          teachers: snapshotData.teachers,
          students: snapshotData.students,
          fees: snapshotData.fees,
          exams: snapshotData.exams,
          notices: snapshotData.notices,
        },
        createdBy: actorEmail || 'super-admin',
        schoolScope: schoolScope || 'global',
        mediaManifestCount: mediaCacheStats.count,
      });
      const json = JSON.stringify(envelope, null, 2);
      const filename = `psms-enterprise-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);

      updateFirebaseRuntimeMetadata({ lastSuccessfulBackupAt: envelope.createdAtIso });
      recordDiagnosticEvent({
        category: 'backup',
        severity: 'info',
        code: 'BACKUP_VERIFIED',
        message: `Verified backup created (${envelope.checksum}, ${formatBytesCompact(json.length)}).`,
      });
      setLastBackupVerified(true);
      setBackupNotice({
        ok: true,
        text: b(
          `যাচাইকৃত ব্যাকআপ ডাউনলোড হয়েছে (Checksum: ${envelope.checksum.slice(0, 8)}…)।`,
          `Verified backup downloaded (Checksum: ${envelope.checksum.slice(0, 8)}…).`,
          lang
        ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      recordDiagnosticEvent({
        category: 'backup',
        severity: 'error',
        code: 'BACKUP_FAILED',
        message: msg,
      });
      setBackupNotice({ ok: false, text: msg });
    }
  };

  const handleVerifyRestoreFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const check = verifyBackupEnvelope(parsed, {
        expectedSchoolScope: schoolScope === 'global' ? undefined : schoolScope,
      });
      if (!check.valid) {
        recordDiagnosticEvent({
          category: 'backup',
          severity: 'error',
          code: 'RESTORE_VERIFICATION_FAILED',
          message: check.reason || 'Invalid backup envelope',
        });
        setBackupNotice({
          ok: false,
          text: b(
            `ব্যাকআপ যাচাই ব্যর্থ: ${check.reason}`,
            `Backup verification failed: ${check.reason}`,
            lang
          ),
        });
        return;
      }
      const env = parsed as { payload: Record<string, unknown>; checksum: string; schemaVersion: number };
      setLastBackupVerified(true);
      onRestoreEnterprisePayload?.(env.payload);
      recordDiagnosticEvent({
        category: 'backup',
        severity: 'info',
        code: 'BACKUP_VERIFIED_FOR_RESTORE',
        message: `Verified backup v${env.schemaVersion} (${env.checksum}) ready/applied.`,
      });
      setBackupNotice({
        ok: true,
        text: b(
          `ব্যাকআপ অখণ্ডতা যাচাই সফল (v${env.schemaVersion}, Checksum ঠিক আছে)।`,
          `Backup integrity verified (v${env.schemaVersion}, checksum valid).`,
          lang
        ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setBackupNotice({
        ok: false,
        text: b(`ফাইল পাঠযোগ্য নয়: ${msg}`, `Unreadable backup file: ${msg}`, lang),
      });
    }
  };

  const handleRunSafeMigrationCheck = () => {
    const res = runSafeMigration({
      state: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        fees: snapshotData.fees,
        results: [],
      },
      preMigrationBackupVerified: lastBackupVerified,
      targetVersion: CURRENT_SCHEMA_VERSION,
    });
    if (!res.ok) {
      setMigrationStatus({ ok: false, text: res.error || 'Migration blocked' });
      return;
    }
    recordDiagnosticEvent({
      category: 'migration',
      severity: 'info',
      code: 'SCHEMA_VERIFIED',
      message: `Schema v${res.toVersion} verified (non-destructive, zero data loss).`,
    });
    setMigrationStatus({
      ok: true,
      text: b(
        `স্কিমা v${res.toVersion} নিরাপদ ও সামঞ্জস্যপূর্ণ। কোনো ডেটা পরিবর্তন বা মুছে ফেলার প্রয়োজন নেই।`,
        `Schema v${res.toVersion} is up to date and compatible. Zero destructive changes needed.`,
        lang
      ),
    });
  };

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetryFailedSync();
    } finally {
      setRetrying(false);
    }
  };

  const statusTone = (state: string) => {
    if (state === 'connected') return 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800';
    if (state === 'degraded') return 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800';
    if (state === 'offline') return 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800';
    return 'text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700';
  };

  return (
    <div
      data-testid="super-admin-cloud-monitor-panel"
      className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {b(
                'Firebase এন্টারপ্রাইজ ক্লাউড ও ডেটাবেজ মনিটরিং',
                'Firebase Enterprise Cloud & Database Monitor',
                lang
              )}
            </span>
          </h3>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
            {b(
              `প্রজেক্ট: ${projectInfo.projectId} · ডেটাবেজ: ${projectInfo.databaseId}`,
              `Project: ${projectInfo.projectId} · DB: ${projectInfo.databaseId}`,
              lang
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="cloud-monitor-probe-btn"
            disabled={probing}
            onClick={() => void handleProbe()}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Zap className="w-3.5 h-3.5 text-emerald-600" />
            <span>{probing ? b('যাচাই হচ্ছে...', 'Probing...', lang) : b('লাইভ টেস্ট', 'Live Probe', lang)}</span>
          </button>
          <button
            type="button"
            data-testid="cloud-monitor-backup-btn"
            onClick={handleCreateVerifiedBackup}
            className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{b('যাচাইকৃত ব্যাকআপ', 'Verified Backup', lang)}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 px-3 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{b('ব্যাকআপ যাচাই', 'Verify Backup', lang)}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleVerifyRestoreFile(f);
            }}
          />
        </div>
      </div>

      {/* Honest Plan & Billing Notice */}
      <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/25 px-3 py-2.5 text-[11px] text-amber-950 dark:text-amber-100 flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-bold">
            {b('প্ল্যান ও সীমাবদ্ধতা (স্বচ্ছ তথ্য): ', 'Plan & Billing Transparency: ', lang)}
          </span>
          {b(
            'বর্তমান প্রজেক্টটি Spark Free Plan ($0)-এ চলছে। Firestore Offline Persistence, Transactions, Security Rules ও ম্যানুয়াল যাচাইকৃত JSON ব্যাকআপ সম্পূর্ণ সক্রিয়। কিন্তু Cloud Storage Bucket, Cloud Functions Deploy এবং Automated Firestore PITR Backup চালু করতে Firebase Console-এ Blaze Plan প্রয়োজন।',
            'Running on Spark Free Plan ($0). Firestore Offline Persistence, Transactions, Security Rules, and verified JSON Disaster Recovery backups are active. Cloud Storage Bucket, Cloud Functions deploy, and Automated Firestore PITR Backup require upgrading to Blaze Plan in Firebase Console.',
            lang
          )}
        </div>
      </div>

      {/* Primary KPI Grid (12 Core Metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className={`rounded-xl border p-3 ${statusTone(isOffline ? 'offline' : health.firebaseConnectionStatus)}`}>
          <div className="text-[11px] font-semibold flex items-center gap-1.5 opacity-85">
            {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5" />}
            <span>{b('Firebase সংযোগ', 'Firebase Status', lang)}</span>
          </div>
          <div className="text-sm font-extrabold mt-1">
            {isOffline
              ? b('অফলাইন', 'Offline', lang)
              : health.firebaseConnectionStatus === 'connected'
                ? b('সংযুক্ত', 'Connected', lang)
                : health.firebaseConnectionStatus === 'degraded'
                  ? b('ধীর গতি', 'Degraded', lang)
                  : b('যাচাই অপেক্ষমাণ', 'Pending Probe', lang)}
          </div>
          <div className="text-[10px] opacity-75 mt-0.5">
            {b('অ্যাপ চেক:', 'App Check:', lang)}{' '}
            {appCheckInfo.initialized ? b('সক্রিয়', 'Active', lang) : b('Key প্রয়োজন', 'Key Missing', lang)}
          </div>
        </div>

        <div className={`rounded-xl border p-3 ${statusTone(effectiveFirestoreStatus)}`}>
          <div className="text-[11px] font-semibold flex items-center gap-1.5 opacity-85">
            {effectiveFirestoreStatus === 'offline' ? <CloudOff className="w-3.5 h-3.5" /> : <Database className="w-3.5 h-3.5" />}
            <span>{b('Firestore স্ট্যাটাস', 'Firestore Status', lang)}</span>
          </div>
          <div className="text-sm font-extrabold mt-1">
            {effectiveFirestoreStatus === 'connected'
              ? b('সক্রিয়', 'Active', lang)
              : effectiveFirestoreStatus === 'degraded'
                ? b('ধীর সংযোগ', 'Slow', lang)
                : effectiveFirestoreStatus === 'offline'
                  ? b('বিচ্ছিন্ন', 'Disconnected', lang)
                  : b('প্রস্তুত', 'Ready', lang)}
          </div>
          <div className="text-[10px] opacity-75 mt-0.5">
            {persistenceMode === 'persistent_multi_tab'
              ? b('মাল্টি-ট্যাব অফলাইন ক্যাশ ✓', 'Multi-tab persistence ✓', lang)
              : persistenceMode === 'persistent_single_tab'
                ? b('সিঙ্গেল-ট্যাব ক্যাশ', 'Single-tab persistence', lang)
                : b('নিরাপদ মেমরি ক্যাশ + অ্যাপ IndexedDB ✓', 'Safe memory cache + app IndexedDB ✓', lang)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {b('অপেক্ষমাণ / ব্যর্থ সিঙ্ক', 'Pending / Failed Sync', lang)}
          </div>
          <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-1 flex items-center gap-2">
            <span data-testid="monitor-pending-count">{pendingSyncCount}</span>
            <span className="text-slate-400">/</span>
            <span
              data-testid="monitor-failed-count"
              className={failedSyncCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}
            >
              {failedSyncCount}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            {b('কনফ্লিক্ট শনাক্ত:', 'Conflicts:', lang)} {health.conflictCount}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {b('পারফরম্যান্স ও ল্যাটেন্সি', 'DB Latency & Ops', lang)}
          </div>
          <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-1">
            {typeof health.avgFirestoreLatencyMs === 'number'
              ? `${health.avgFirestoreLatencyMs} ms`
              : b('মাপা হয়নি', 'N/A', lang)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            R: {health.readCountSession} · W: {health.writeCountSession} · Err: {health.failedWriteCount}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {b('সর্বশেষ সফল সিঙ্ক', 'Last Successful Sync', lang)}
          </div>
          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1.5">
            {formatDateTime(effectiveLastSync)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {b('সর্বশেষ সফল ব্যাকআপ', 'Last Successful Backup', lang)}
          </div>
          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1.5">
            {formatDateTime(health.lastSuccessfulBackupAt)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
            <HardDrive className="w-3.5 h-3.5" />
            <span>{b('স্টোরেজ ও মিডিয়া ব্যবহার', 'Storage Usage', lang)}</span>
          </div>
          <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 mt-1">
            {formatBytesCompact(mediaCacheStats.bytes)} ({mediaCacheStats.count} {b('ফাইল', 'files', lang)})
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            {browserQuota
              ? `${formatBytesCompact(browserQuota.usage)} / ${formatBytesCompact(browserQuota.quota)}`
              : b('ব্রাউজার কোটা অজানা', 'Quota unavailable', lang)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {b('ডেটাবেজ আকার (আনুমানিক)', 'DB Usage Estimate', lang)}
          </div>
          <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 mt-1">
            {formatBytesCompact(dbUsageEstimateBytes)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            S:{snapshotData.students.length} · T:{snapshotData.teachers.length} · F:{snapshotData.fees.length}
          </div>
        </div>
      </div>

      {/* Error Counters Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 flex items-center justify-between">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {b('ব্যর্থ আপলোড লগ', 'Failed Uploads', lang)}
          </span>
          <span className={`font-extrabold ${health.failedUploadCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {health.failedUploadCount}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 flex items-center justify-between">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {b('Auth এরর', 'Authentication Errors', lang)}
          </span>
          <span className={`font-extrabold ${health.authErrorCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {health.authErrorCount}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 flex items-center justify-between">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {b('Cloud Functions এরর', 'Cloud Functions Errors', lang)}
          </span>
          <span className={`font-extrabold ${health.cloudFunctionErrorCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {health.cloudFunctionErrorCount}
          </span>
        </div>
      </div>

      {/* Schema Migration & Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="text-xs">
          <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>
              {b(
                `নিরাপদ স্কিমা ভার্সন: v${CURRENT_SCHEMA_VERSION} (নন-ডেসট্রাক্টিভ মাইগ্রেশন)`,
                `Safe Schema Version: v${CURRENT_SCHEMA_VERSION} (Non-destructive)`,
                lang
              )}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            {lastBackupVerified
              ? b('প্রাক-মাইগ্রেশন ব্যাকআপ যাচাইকৃত ✓', 'Pre-migration backup verified ✓', lang)
              : b('মাইগ্রেশনের আগে যাচাইকৃত ব্যাকআপ নেওয়া আবশ্যক।', 'Verified backup required before any schema migration.', lang)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunSafeMigrationCheck}
            className="h-8 px-3 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-slate-800 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
          >
            {b('মাইগ্রেশন যাচাই', 'Check Schema', lang)}
          </button>
          <button
            type="button"
            disabled={retrying || isOffline}
            onClick={() => void handleRetry()}
            className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            <span>{b('ব্যর্থ সিঙ্ক রিট্রাই', 'Retry Sync', lang)}</span>
          </button>
        </div>
      </div>

      {backupNotice && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
            backupNotice.ok
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
              : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
          }`}
        >
          {backupNotice.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{backupNotice.text}</span>
        </div>
      )}

      {migrationStatus && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
            migrationStatus.ok
              ? 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-200'
              : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>{migrationStatus.text}</span>
        </div>
      )}

      {/* Diagnostics Event Log */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                ['all', b('সব লগ', 'All', lang)],
                ['error', b('এরর', 'Errors', lang)],
                ['upload', b('আপলোড', 'Uploads', lang)],
                ['transaction_conflict', b('কনফ্লিক্ট', 'Conflicts', lang)],
                ['auth', 'Auth'],
                ['cloud_function', 'Functions'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEventFilter(key)}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  eventFilter === key
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {health.events.length > 0 && (
            <button
              type="button"
              onClick={() => setHealth(clearResolvedDiagnostics())}
              className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{b('লগ পরিষ্কার', 'Clear Logs', lang)}</span>
            </button>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredEvents.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {b('কোনো সাম্প্রতিক ডায়াগনস্টিক লগ নেই।', 'No diagnostic events recorded for this filter.', lang)}
            </div>
          ) : (
            filteredEvents.map((ev) => (
              <div key={ev.id} className="p-2.5 text-[11px] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold">
                    <span
                      className={
                        ev.severity === 'error'
                          ? 'text-red-600 dark:text-red-400'
                          : ev.severity === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      [{ev.code}]
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-normal">
                      {ev.category}
                      {ev.path ? ` · ${ev.path}` : ''}
                      {typeof ev.latencyMs === 'number' ? ` · ${ev.latencyMs}ms` : ''}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 mt-0.5 break-words">{ev.message}</p>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                  {ev.timestampIso.slice(11, 19)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

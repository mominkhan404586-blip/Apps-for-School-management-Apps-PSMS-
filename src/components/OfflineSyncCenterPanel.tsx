import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Download,
  HardDrive,
  History,
  RefreshCw,
  ShieldAlert,
  Upload,
  Wifi,
} from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import {
  SERVER_ONLY_ACTIONS,
  countQueueStatuses,
  estimateDeviceStorageUsage,
  formatBytesCompact,
  type OfflineAutoBackupRecord,
  type OfflineSnapshotMeta,
  type StorageUsageEstimate,
  type SyncHistoryEntry,
} from '../utils/offlineFirstEngine';
import type { SerializedQueuedMutation } from '../utils/offlineSyncQueue';

export interface OfflineSyncCenterPanelProps {
  lang: Language;
  isOffline: boolean;
  isSyncing: boolean;
  schoolScopeKey: string;
  schoolId?: string;
  scopedQueue: SerializedQueuedMutation[];
  syncHistory: SyncHistoryEntry[];
  lastSuccessfulSyncAt?: string;
  snapshotMeta?: OfflineSnapshotMeta;
  autoBackups?: OfflineAutoBackupRecord[];
  onManualSync: () => Promise<void> | void;
  onPreloadOfflineSnapshot: () => Promise<void> | void;
  onExportLocalBackup: () => void;
  onImportLocalBackup: (file: File) => void;
  onRestoreAutoBackup?: (backupId: string) => Promise<void> | void;
  onResolveConflictKeepLocal: (queueId: string) => Promise<void> | void;
  onResolveConflictAcceptCloud: (queueId: string) => void;
  onRetryFailedItem: (queueId: string) => Promise<void> | void;
  hasVerifiedFirebaseAuth?: boolean;
  onClearMirrorOnlyItems?: () => void;
}

function formatIsoShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OfflineSyncCenterPanel: React.FC<OfflineSyncCenterPanelProps> = ({
  lang,
  isOffline,
  isSyncing,
  schoolScopeKey,
  schoolId,
  scopedQueue,
  syncHistory,
  lastSuccessfulSyncAt,
  snapshotMeta,
  autoBackups = [],
  onManualSync,
  onPreloadOfflineSnapshot,
  onExportLocalBackup,
  onImportLocalBackup,
  onRestoreAutoBackup,
  onResolveConflictKeepLocal,
  onResolveConflictAcceptCloud,
  onRetryFailedItem,
  hasVerifiedFirebaseAuth = false,
  onClearMirrorOnlyItems,
}) => {
  const [storage, setStorage] = useState<StorageUsageEstimate | null>(null);
  const [preloadBusy, setPreloadBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void estimateDeviceStorageUsage().then((est) => {
      if (active) setStorage(est);
    });
    return () => {
      active = false;
    };
  }, [scopedQueue.length, snapshotMeta?.downloadedAtIso]);

  const counts = countQueueStatuses(scopedQueue);
  const conflictItems = scopedQueue.filter((item) => item.status === 'conflict');
  const pendingOrFailedItems = scopedQueue.filter((item) => item.status !== 'conflict');
  const mirrorOnlyItemsCount = pendingOrFailedItems.filter(
    (item) => item.needsFirestoreSync === false
  ).length;

  const handlePreload = async () => {
    setPreloadBusy(true);
    try {
      await onPreloadOfflineSnapshot();
      const est = await estimateDeviceStorageUsage();
      setStorage(est);
    } finally {
      setPreloadBusy(false);
    }
  };

  const overallLabel = isSyncing
    ? b('সিঙ্ক হচ্ছে...', 'Syncing...', lang)
    : counts.conflict > 0
      ? b(`দ্বন্দ্ব (${counts.conflict})`, `Conflicts (${counts.conflict})`, lang)
      : counts.failed > 0
        ? b(`ব্যর্থ (${counts.failed})`, `Failed (${counts.failed})`, lang)
        : isOffline
          ? b('অফলাইন মোড', 'Offline Mode', lang)
          : counts.pending > 0
            ? b(`অপেক্ষমাণ (${counts.pending})`, `Pending (${counts.pending})`, lang)
            : b('সিঙ্কড', 'Synced', lang);

  const overallBadgeClass = isSyncing
    ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200 border-blue-300 dark:border-blue-800'
    : counts.conflict > 0 || counts.failed > 0
      ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200 border-red-300 dark:border-red-800'
      : isOffline || counts.pending > 0
        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 border-amber-300 dark:border-amber-800'
        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800';

  return (
    <div
      data-testid="offline-sync-center-panel"
      className="rounded-xl border border-sky-500/30 bg-sky-50/70 dark:bg-sky-950/20 p-4 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-sm font-extrabold text-sky-950 dark:text-sky-100 flex items-center gap-2">
            {isOffline ? (
              <CloudOff className="w-4 h-4 text-amber-600 dark:text-amber-300" />
            ) : (
              <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
            )}
            <span>
              {b(
                'অফলাইন-ফার্স্ট সিঙ্ক ও লোকাল ডাটাবেস (IndexedDB)',
                'Offline-First Sync & Local Database (IndexedDB)',
                lang
              )}
            </span>
          </div>
          <p className="text-[11px] text-sky-900/80 dark:text-sky-200/80 mt-0.5">
            {b(
              'Firebase Cloud ও Express সার্ভারের সঙ্গে নিরাপদ, স্কুল-আইসোলেটেড সিঙ্ক (ডুপ্লিকেট প্রতিরোধ ও কনফ্লিক্ট রেজোলিউশনসহ)।',
              'School-isolated offline storage with automatic cloud sync (Firebase + server API), duplicate prevention & conflict resolution.',
              lang
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="offline-sync-scope-badge"
            className="px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-[10px] font-bold text-slate-700 dark:text-slate-200"
          >
            {schoolId ? `${b('স্কুল:', 'Scope:', lang)} ${schoolId}` : schoolScopeKey}
          </span>
          <span
            data-testid="offline-sync-overall-status"
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${overallBadgeClass}`}
          >
            {overallLabel}
          </span>
        </div>
      </div>

      {/* Status Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
        <div className="rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {b('পেন্ডিং', 'Pending', lang)}
          </div>
          <div data-testid="offline-count-pending" className="text-base font-extrabold text-amber-600 tabular-nums">
            {counts.pending}
          </div>
        </div>
        <div className="rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {b('সিঙ্কিং', 'Syncing', lang)}
          </div>
          <div className="text-base font-extrabold text-blue-600 tabular-nums">
            {isSyncing ? Math.max(1, counts.syncing) : counts.syncing}
          </div>
        </div>
        <div className="rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {b('ব্যর্থ', 'Failed', lang)}
          </div>
          <div data-testid="offline-count-failed" className="text-base font-extrabold text-red-600 tabular-nums">
            {counts.failed}
          </div>
        </div>
        <div className="rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {b('কনফ্লিক্ট', 'Conflicts', lang)}
          </div>
          <div data-testid="offline-count-conflicts" className="text-base font-extrabold text-rose-600 tabular-nums">
            {counts.conflict}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {b('সর্বশেষ সিঙ্ক', 'Last Synced', lang)}
          </div>
          <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
            {formatIsoShort(lastSuccessfulSyncAt)}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <button
          type="button"
          data-testid="offline-manual-sync-btn"
          disabled={isOffline || isSyncing}
          onClick={() => void onManualSync()}
          className="h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{b('এখনই সিঙ্ক করুন', 'Sync Now', lang)}</span>
        </button>

        <button
          type="button"
          data-testid="offline-preload-btn"
          disabled={preloadBusy}
          onClick={() => void handlePreload()}
          className="h-9 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>
            {preloadBusy
              ? b('ডাউনলোড হচ্ছে...', 'Caching...', lang)
              : b('অফলাইন ডেটা ডাউনলোড', 'Download for Offline', lang)}
          </span>
        </button>

        <button
          type="button"
          data-testid="offline-local-backup-export-btn"
          onClick={onExportLocalBackup}
          className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{b('লোকাল ব্যাকআপ (JSON)', 'Export Local Backup', lang)}</span>
        </button>

        <label
          data-testid="offline-local-backup-import-label"
          className="h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 hover:bg-sky-50 dark:hover:bg-slate-800 text-sky-900 dark:text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{b('লোকাল ব্যাকআপ রিস্টোর', 'Restore Local Backup', lang)}</span>
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onImportLocalBackup(f);
            }}
          />
        </label>
      </div>

      {/* Storage Usage & Offline Snapshot Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100">
            <span className="flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-sky-600" />
              {b('ডিভাইস স্টোরেজ ব্যবহার', 'Device Storage Usage', lang)}
            </span>
            <span data-testid="offline-storage-usage-text" className="tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
              {storage
                ? `${formatBytesCompact(storage.usageBytes)} / ${formatBytesCompact(storage.quotaBytes)} (${storage.percentUsed}%)`
                : b('হিসাব হচ্ছে...', 'Estimating...', lang)}
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-sky-600 transition-all"
              style={{ width: `${Math.max(2, storage?.percentUsed ?? 2)}%` }}
            />
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            localStorage: {storage ? formatBytesCompact(storage.localStorageBytes) : '—'} ·{' '}
            {storage?.supported
              ? b('IndexedDB + Quota API সক্রিয়', 'IndexedDB + Storage Quota API active', lang)
              : b('আনুমানিক লোকাল স্টোরেজ', 'Estimated local storage', lang)}
          </div>
        </div>

        <div className="rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            {b('সংরক্ষিত অফলাইন স্ন্যাপশট', 'Cached Offline Snapshot', lang)}
          </div>
          {snapshotMeta ? (
            <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
              <div>
                {b('ডাউনলোড:', 'Downloaded:', lang)} <strong>{formatIsoShort(snapshotMeta.downloadedAtIso)}</strong> ({formatBytesCompact(snapshotMeta.approxBytes)})
              </div>
              <div>
                {b(
                  `শিক্ষার্থী: ${snapshotMeta.recordCounts.students} · শিক্ষক: ${snapshotMeta.recordCounts.teachers} · পরীক্ষা: ${snapshotMeta.recordCounts.exams} · ফি: ${snapshotMeta.recordCounts.fees} · উপস্থিতি: ${snapshotMeta.recordCounts.attendance} · নোটিশ: ${snapshotMeta.recordCounts.notices}`,
                  `Students: ${snapshotMeta.recordCounts.students} · Teachers: ${snapshotMeta.recordCounts.teachers} · Exams: ${snapshotMeta.recordCounts.exams} · Fees: ${snapshotMeta.recordCounts.fees} · Attendance: ${snapshotMeta.recordCounts.attendance} · Notices: ${snapshotMeta.recordCounts.notices}`,
                  lang
                )}
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {b(
                'এখনো ম্যানুয়াল অফলাইন স্ন্যাপশট তৈরি হয়নি — উপরের "অফলাইন ডেটা ডাউনলোড" বোতামে চাপুন।',
                'No manual offline snapshot yet — click "Download for Offline" above.',
                lang
              )}
            </div>
          )}
        </div>
      </div>

      {/* Automatic Rotating Safety Backups (IndexedDB) */}
      {autoBackups.length > 0 && (
        <div
          data-testid="offline-auto-backups-list"
          className="rounded-lg bg-white/85 dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              {b(
                `স্বয়ংক্রিয় নিরাপত্তা ব্যাকআপ (${autoBackups.length}/5 — চেকসাম যাচাইকৃত)`,
                `Automatic Safety Backups (${autoBackups.length}/5 — Checksum Verified)`,
                lang
              )}
            </span>
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {autoBackups.map((bk) => (
              <div
                key={bk.id}
                className="rounded-md bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/60 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {formatIsoShort(bk.createdAtIso)}
                  </span>{' '}
                  <span className="text-[10px] text-slate-500">
                    · {bk.reason} · {formatBytesCompact(bk.approxBytes)}
                  </span>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {b(
                      `শিক্ষার্থী: ${bk.recordCounts.students} · শিক্ষক: ${bk.recordCounts.teachers} · ফি: ${bk.recordCounts.fees} · চেকসাম: ${bk.checksum.slice(0, 8)}`,
                      `Students: ${bk.recordCounts.students} · Teachers: ${bk.recordCounts.teachers} · Fees: ${bk.recordCounts.fees} · Checksum: ${bk.checksum.slice(0, 8)}`,
                      lang
                    )}
                  </div>
                </div>
                {onRestoreAutoBackup && (
                  <button
                    type="button"
                    onClick={() => void onRestoreAutoBackup(bk.id)}
                    className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer shrink-0"
                  >
                    {b('রিস্টোর', 'Restore', lang)}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Conflicts Resolution */}
      {conflictItems.length > 0 && (
        <div
          data-testid="offline-conflict-list"
          className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-2"
        >
          <div className="text-xs font-extrabold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            {b(
              `সিঙ্ক কনফ্লিক্ট (${conflictItems.length}) — নিরাপদ সিদ্ধান্ত নিন`,
              `Sync Conflicts (${conflictItems.length}) — Choose Resolution`,
              lang
            )}
          </div>
          {conflictItems.map((item) => (
            <div
              key={item.id}
              className="rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  {item.collection} · {item.action} · <span className="font-mono text-[10px]">{item.operationId || item.id}</span>
                </div>
                <div className="text-rose-700 dark:text-rose-300">
                  {item.lastError || b('অন্য ডিভাইসে এই তথ্যটি আগেই পরিবর্তিত হয়েছে।', 'Modified on another device.', lang)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onResolveConflictKeepLocal(item.id)}
                  className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  {b('লোকাল রাখুন', 'Keep Local', lang)}
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflictAcceptCloud(item.id)}
                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {b('ক্লাউড নিন', 'Accept Cloud', lang)}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pending / Failed Queue */}
      {pendingOrFailedItems.length > 0 && (
        <div
          data-testid="offline-pending-queue-list"
          className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/25 p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
              {b(
                `অপেক্ষমাণ / রিট্রাই কিউ (${pendingOrFailedItems.length}) — ক্লাউড নিশ্চিত না হওয়া পর্যন্ত মুছে যাবে না`,
                `Pending / Retry Queue (${pendingOrFailedItems.length}) — Preserved locally until confirmed`,
                lang
              )}
            </div>
            {hasVerifiedFirebaseAuth && mirrorOnlyItemsCount > 0 && onClearMirrorOnlyItems && (
              <button
                type="button"
                data-testid="offline-clear-mirror-only-btn"
                onClick={onClearMirrorOnlyItems}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer shrink-0"
              >
                {b(
                  `Firestore-এ সংরক্ষিত ${mirrorOnlyItemsCount}টি মিরর এন্ট্রি পরিষ্কার করুন`,
                  `Clear ${mirrorOnlyItemsCount} Firestore-saved mirror entr${mirrorOnlyItemsCount === 1 ? 'y' : 'ies'}`,
                  lang
                )}
              </button>
            )}
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {pendingOrFailedItems.slice(0, 20).map((item) => (
              <div
                key={item.id}
                className="rounded-md bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-800 dark:text-slate-100">{item.collection}</span>{' '}
                  <span className="text-slate-500">({item.action})</span>{' '}
                  <span className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold text-slate-600 dark:text-slate-300">
                    {item.needsFirestoreSync === false
                      ? b('সার্ভার মিরর', 'Server Mirror', lang)
                      : b('ক্লাউড Firestore', 'Cloud Firestore', lang)}
                  </span>{' '}
                  <span className="font-mono text-[10px] text-slate-400">{item.operationId || item.id}</span>
                  {item.lastError && (
                    <div className="text-[10px] text-red-600 dark:text-red-400 truncate max-w-md">
                      {item.lastError}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold text-[10px]">
                    {item.status || 'pending'} · #{item.attempts ?? 0}
                  </span>
                  {item.status === 'failed' && !isOffline && (
                    <button
                      type="button"
                      onClick={() => void onRetryFailedItem(item.id)}
                      className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold text-[10px] cursor-pointer"
                    >
                      {b('রিট্রাই', 'Retry', lang)}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sync History */}
      <div className="rounded-lg bg-white/85 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-sky-600" />
          {b('সিঙ্ক ইতিহাস (Sync History)', 'Sync History', lang)}
        </div>
        {syncHistory.length === 0 ? (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {b('এখনো কোনো সিঙ্ক রেকর্ড নেই।', 'No sync events recorded yet.', lang)}
          </div>
        ) : (
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
            {syncHistory.slice(0, 15).map((h) => (
              <div key={h.id} className="py-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-200 truncate">
                  <strong>{h.collection}</strong> · {h.action}{' '}
                  {h.detail ? <span className="text-slate-500">— {h.detail}</span> : null}
                </span>
                <span className="flex items-center gap-2 shrink-0 text-[10px]">
                  <span
                    className={`px-1.5 py-0.5 rounded font-bold ${
                      h.outcome === 'synced' || h.outcome === 'preloaded' || h.outcome === 'duplicate_ignored'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : h.outcome === 'queued'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    {h.outcome}
                  </span>
                  <span className="text-slate-400">{formatIsoShort(h.timestampIso)}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Server-Only Operations Notice */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/60 p-3 space-y-1.5">
        <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
          {b(
            'ইন্টারনেট প্রয়োজনীয় কাজসমূহ (অফলাইনে সীমাবদ্ধ)',
            'Server-Only Operations (Require Internet Connection)',
            lang
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px] text-slate-600 dark:text-slate-300">
          {SERVER_ONLY_ACTIONS.map((item) => (
            <div key={item.key} className="flex items-start gap-1.5">
              <span className="text-amber-600">•</span>
              <span>{lang === 'bn' ? item.labelBn : item.labelEn}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

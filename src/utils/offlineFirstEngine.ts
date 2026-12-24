import type { PersistedDomainState } from './localDomainPersistence';
import { computeBackupChecksum } from './firebaseEnterpriseEngine';
import {
  sanitizeSerializedQueuedMutation,
  type SerializedQueuedMutation,
} from './offlineSyncQueue';

export const OFFLINE_IDB_NAME = 'psms_offline_first_v1';
export const OFFLINE_IDB_VERSION = 2;
export const OFFLINE_HISTORY_STORAGE_KEY = 'psms_offline_sync_history_v1';
export const OFFLINE_META_STORAGE_KEY = 'psms_offline_sync_meta_v1';
export const OFFLINE_MAX_HISTORY_ENTRIES = 120;
export const OFFLINE_MAX_QUEUE_ENTRIES = 500;
export const OFFLINE_MAX_AUTO_BACKUPS_PER_SCOPE = 5;
export const OFFLINE_MAX_AUTO_RETRY_ATTEMPTS = 6;
export const OFFLINE_BASE_RETRY_MS = 2000;
export const OFFLINE_MAX_RETRY_MS = 30000;
export const OFFLINE_DEAD_LETTER_PAUSE_MS = 24 * 60 * 60 * 1000;

export type SyncHistoryOutcome =
  | 'synced'
  | 'duplicate_ignored'
  | 'queued'
  | 'failed'
  | 'conflict'
  | 'resolved_local'
  | 'resolved_cloud'
  | 'preloaded';

export interface SyncHistoryEntry {
  id: string;
  operationId?: string;
  schoolScopeKey: string;
  collection: string;
  action: string;
  outcome: SyncHistoryOutcome;
  timestampIso: string;
  detail?: string;
}

export interface OfflineSnapshotMeta {
  schoolScopeKey: string;
  schoolId?: string;
  downloadedAtIso: string;
  recordCounts: {
    students: number;
    teachers: number;
    exams: number;
    fees: number;
    attendance: number;
    notices: number;
    routines: number;
    documents: number;
  };
  approxBytes: number;
}

export interface OfflineSnapshotRecord {
  schoolScopeKey: string;
  meta: OfflineSnapshotMeta;
  state: PersistedDomainState;
}

export interface OfflineSyncMetaState {
  lastSuccessfulSyncAt?: string;
  lastSyncAttemptAt?: string;
  lastPreloadByScope: Record<string, OfflineSnapshotMeta>;
}

export interface StorageUsageEstimate {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  localStorageBytes: number;
  supported: boolean;
}

export interface RecordConflictAssessment {
  hasConflict: boolean;
  changedFields: string[];
  localUpdatedAt?: string;
  serverUpdatedAt?: string;
}

export interface OfflineBackupEnvelope {
  format: 'psms-offline-backup-v1';
  schemaVersion?: number;
  checksum?: string;
  exportedAtIso: string;
  schoolScopeKey: string;
  schoolId?: string;
  pendingOperationsCount: number;
  state: PersistedDomainState;
  pendingQueue: SerializedQueuedMutation[];
  lastSuccessfulSyncAt?: string;
}

export type AutoBackupReason = 'periodic' | 'preload' | 'pre_restore' | 'manual';

export interface OfflineAutoBackupRecord {
  id: string;
  schoolScopeKey: string;
  schoolId?: string;
  reason: AutoBackupReason;
  createdAtIso: string;
  checksum: string;
  approxBytes: number;
  recordCounts: OfflineSnapshotMeta['recordCounts'];
  envelope: OfflineBackupEnvelope;
}

export type QueueRetryOutcomeKind =
  | 'conflict'
  | 'awaiting_auth'
  | 'synced'
  | 'retry_scheduled'
  | 'dead_letter_manual';

export interface QueueRetryDecision {
  kind: QueueRetryOutcomeKind;
  dropFromQueue: boolean;
  nextStatus?: SerializedQueuedMutation['status'];
  nextAttempts?: number;
  nextRetryAtMs?: number;
  needsFirestoreSync?: boolean;
  duplicate?: boolean;
  errorText?: string;
  conflictServerItem?: Record<string, unknown>;
}

export interface ServerOnlyActionDescriptor {
  key: string;
  labelBn: string;
  labelEn: string;
}

export const SERVER_ONLY_ACTIONS: ServerOnlyActionDescriptor[] = [
  {
    key: 'new_account_registration',
    labelBn: 'নতুন অ্যাকাউন্ট নিবন্ধন ও পরিচয় যাচাই',
    labelEn: 'New account registration & identity verification',
  },
  {
    key: 'first_device_auth',
    labelBn: 'নতুন ডিভাইসে প্রথমবার লগইন / Authentication',
    labelEn: 'First-time authentication on a new device',
  },
  {
    key: 'new_school_approval',
    labelBn: 'নতুন স্কুল তৈরি ও অনুমোদন',
    labelEn: 'New school creation & central approval',
  },
  {
    key: 'password_security_change',
    labelBn: 'পাসওয়ার্ড পরিবর্তন ও অ্যাকাউন্ট নিরাপত্তা যাচাই',
    labelEn: 'Password change & account security verification',
  },
  {
    key: 'guardian_link_code_verify',
    labelBn: 'Guardian Link Code-এর সার্ভারভিত্তিক যাচাই',
    labelEn: 'Server-side Guardian Link Code verification',
  },
  {
    key: 'external_notifications',
    labelBn: 'SMS, ইমেইল ও Push Notification পাঠানো',
    labelEn: 'Sending SMS, email & push notifications',
  },
  {
    key: 'cloud_file_upload',
    labelBn: 'ক্লাউড স্টোরেজে নতুন ফাইল আপলোড',
    labelEn: 'Uploading new files to cloud storage',
  },
];

export function resolveSchoolScopeKey(
  role?: string | null,
  schoolId?: string | null,
  userId?: string | null
): string {
  const cleanRole = (role || 'guest').trim().toLowerCase();
  const cleanSchool = (schoolId || '').trim();
  const cleanUser = (userId || '').trim();
  if (cleanRole === 'central_admin') {
    return 'central_admin';
  }
  if (cleanRole === 'guardian') {
    return `guardian:${cleanSchool || 'global'}:${cleanUser || 'default'}`;
  }
  if (cleanRole === 'teacher') {
    return `teacher:${cleanSchool || 'UNASSIGNED'}:${cleanUser || 'default'}`;
  }
  if (cleanSchool) {
    return `school:${cleanSchool}`;
  }
  return `user:${cleanRole}:${cleanUser || 'default'}`;
}

export function generateOperationId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `op-${Date.now()}-${rand}`;
}

export function computeRetryDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.min(10, Math.floor(attempt)));
  return Math.min(OFFLINE_MAX_RETRY_MS, OFFLINE_BASE_RETRY_MS * Math.pow(2, safeAttempt));
}

export function isOperationEligibleForRetry(
  entry: SerializedQueuedMutation,
  nowMs: number = Date.now(),
  force = false
): boolean {
  if (entry.status === 'conflict' || entry.status === 'synced') return false;
  if (force) return true;
  if (typeof entry.nextRetryAtMs === 'number' && entry.nextRetryAtMs > nowMs) {
    return false;
  }
  return true;
}

export function classifyQueueRetryOutcome(params: {
  hasVerifiedFirebaseUser: boolean;
  needsFirestoreSync: boolean;
  fsRes: { ok: boolean; errorCode?: string; errorMessage?: string; skippedDuplicate?: boolean };
  srvRes: {
    ok: boolean;
    errorCode?: string;
    errorMessage?: string;
    duplicate?: boolean;
    isConflict?: boolean;
    conflictServerItem?: Record<string, unknown>;
  };
  attempts: number;
  nowMs?: number;
  isTransientError: (errorCode?: string, errorMessage?: string) => boolean;
}): QueueRetryDecision {
  const nowMs = params.nowMs ?? Date.now();
  const nextAttempts = Math.max(0, Math.floor(params.attempts || 0)) + 1;

  // 1. Version conflict from either Firestore Transaction or Server API — NEVER drop!
  if (params.srvRes.isConflict || params.fsRes.errorCode === 'CONFLICT') {
    return {
      kind: 'conflict',
      dropFromQueue: false,
      nextStatus: 'conflict',
      nextAttempts,
      needsFirestoreSync: params.fsRes.errorCode === 'CONFLICT' ? true : params.needsFirestoreSync,
      errorText:
        params.fsRes.errorCode === 'CONFLICT'
          ? params.fsRes.errorMessage || 'Firestore version conflict detected.'
          : params.srvRes.errorMessage || 'Server sync conflict detected.',
      conflictServerItem: params.srvRes.conflictServerItem,
    };
  }

  // 2. Item requires Firestore commit, but verified Firebase Auth is unavailable right now.
  // NEVER silently drop it as cloud-synced!
  if (params.needsFirestoreSync && !params.hasVerifiedFirebaseUser) {
    return {
      kind: 'awaiting_auth',
      dropFromQueue: false,
      nextStatus: 'pending',
      nextAttempts: Math.max(0, Math.floor(params.attempts || 0)),
      nextRetryAtMs: nowMs + OFFLINE_MAX_RETRY_MS,
      needsFirestoreSync: true,
      errorText: 'Waiting for verified Firebase sign-in to commit to Cloud Firestore.',
    };
  }

  // 3. Confirmed cloud commit (Firestore committed, or Firestore already saved and Express mirror committed/unavailable)
  const fsCommittedOrSkipped = !params.needsFirestoreSync || params.fsRes.ok;
  const mirrorUnavailableForVerifiedUser =
    !params.needsFirestoreSync &&
    params.hasVerifiedFirebaseUser &&
    params.srvRes.errorCode === 'MIRROR_UNAVAILABLE';
  if (
    fsCommittedOrSkipped &&
    (params.srvRes.ok ||
      mirrorUnavailableForVerifiedUser ||
      (params.needsFirestoreSync && params.hasVerifiedFirebaseUser && params.fsRes.ok))
  ) {
    return {
      kind: 'synced',
      dropFromQueue: true,
      duplicate: Boolean(
        params.srvRes.duplicate ||
          params.fsRes.skippedDuplicate ||
          mirrorUnavailableForVerifiedUser
      ),
    };
  }

  // 4. Error handling — retry transient errors with backoff; dead-letter permanent rejections safely (never dropped!)
  const fsRetryable =
    params.fsRes.ok ||
    params.isTransientError(params.fsRes.errorCode, params.fsRes.errorMessage) ||
    params.fsRes.errorCode === 'NOT_AUTHENTICATED';
  const srvRetryable =
    params.srvRes.ok ||
    params.isTransientError(params.srvRes.errorCode, params.srvRes.errorMessage) ||
    params.srvRes.errorCode === 'NOT_AUTHENTICATED';

  const errorText =
    (!params.fsRes.ok ? params.fsRes.errorMessage : undefined) ||
    params.srvRes.errorMessage ||
    'Sync rejected by server rules';

  if (fsRetryable && srvRetryable && nextAttempts < OFFLINE_MAX_AUTO_RETRY_ATTEMPTS) {
    return {
      kind: 'retry_scheduled',
      dropFromQueue: false,
      nextStatus: 'failed',
      nextAttempts,
      nextRetryAtMs: nowMs + computeRetryDelayMs(nextAttempts),
      needsFirestoreSync: params.needsFirestoreSync && !params.fsRes.ok,
      errorText,
    };
  }

  return {
    kind: 'dead_letter_manual',
    dropFromQueue: false,
    nextStatus: 'failed',
    nextAttempts: Math.max(nextAttempts, OFFLINE_MAX_AUTO_RETRY_ATTEMPTS),
    nextRetryAtMs: nowMs + OFFLINE_DEAD_LETTER_PAUSE_MS,
    needsFirestoreSync: params.needsFirestoreSync && !params.fsRes.ok,
    errorText,
  };
}

export function filterQueueByScope(
  queue: SerializedQueuedMutation[],
  scopeKey: string,
  role?: string | null
): SerializedQueuedMutation[] {
  if (role === 'central_admin') return queue;
  return queue.filter((entry) => {
    if (!entry.schoolScopeKey) return true;
    return entry.schoolScopeKey === scopeKey;
  });
}

export function countQueueStatuses(queue: SerializedQueuedMutation[]): {
  total: number;
  pending: number;
  syncing: number;
  failed: number;
  conflict: number;
} {
  let pending = 0;
  let syncing = 0;
  let failed = 0;
  let conflict = 0;
  for (const item of queue) {
    if (item.status === 'conflict') conflict += 1;
    else if (item.status === 'failed') failed += 1;
    else if (item.status === 'syncing') syncing += 1;
    else pending += 1;
  }
  return { total: queue.length, pending, syncing, failed, conflict };
}

export function extractRecordTimestamp(record?: Record<string, unknown> | null): string | undefined {
  if (!record) return undefined;
  const candidate =
    record._serverUpdatedAt ?? record.updatedAt ?? record.updatedAtIso ?? record.lastUpdatedAt;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : undefined;
}

const IGNORED_DIFF_KEYS = new Set([
  'updatedAt',
  'updatedAtIso',
  '_serverUpdatedAt',
  'lastSyncedAt',
  'clientUpdatedAt',
]);

export function detectRecordConflict(
  localItem?: Record<string, unknown> | null,
  serverItem?: Record<string, unknown> | null,
  baseUpdatedAt?: string
): RecordConflictAssessment {
  if (!localItem || !serverItem) {
    return { hasConflict: false, changedFields: [] };
  }
  const serverUpdatedAt = extractRecordTimestamp(serverItem);
  const localUpdatedAt = extractRecordTimestamp(localItem);
  const changedFields: string[] = [];

  const keys = new Set([...Object.keys(localItem), ...Object.keys(serverItem)]);
  for (const key of keys) {
    if (IGNORED_DIFF_KEYS.has(key)) continue;
    if (JSON.stringify(localItem[key]) !== JSON.stringify(serverItem[key])) {
      changedFields.push(key);
    }
  }

  if (changedFields.length === 0) {
    return { hasConflict: false, changedFields: [], localUpdatedAt, serverUpdatedAt };
  }

  if (baseUpdatedAt && serverUpdatedAt) {
    const baseMs = Date.parse(baseUpdatedAt);
    const serverMs = Date.parse(serverUpdatedAt);
    if (Number.isFinite(baseMs) && Number.isFinite(serverMs) && serverMs > baseMs) {
      return { hasConflict: true, changedFields, localUpdatedAt, serverUpdatedAt };
    }
  }

  return { hasConflict: false, changedFields, localUpdatedAt, serverUpdatedAt };
}

const SENSITIVE_KEYS = new Set([
  'loginPassword',
  'password',
  'portalToken',
  'accessToken',
  'refreshToken',
  'passwordHash',
  'secret',
  'apiKey',
]);

export function redactSensitiveBackupFields<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => redactSensitiveBackupFields(entry)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(k)) continue;
    out[k] = redactSensitiveBackupFields(v);
  }
  return out as T;
}

export function buildSnapshotMeta(
  schoolScopeKey: string,
  state: PersistedDomainState,
  schoolId?: string
): OfflineSnapshotMeta {
  const safeState = redactSensitiveBackupFields(state);
  const approxBytes = (() => {
    try {
      return JSON.stringify(safeState).length;
    } catch {
      return 0;
    }
  })();
  return {
    schoolScopeKey,
    ...(schoolId ? { schoolId } : {}),
    downloadedAtIso: new Date().toISOString(),
    recordCounts: {
      students: Array.isArray(state.students) ? state.students.length : 0,
      teachers: Array.isArray(state.teachers) ? state.teachers.length : 0,
      exams: Array.isArray(state.exams) ? state.exams.length : 0,
      fees: Array.isArray(state.fees) ? state.fees.length : 0,
      attendance:
        (Array.isArray(state.attendanceHistory) ? state.attendanceHistory.length : 0) +
        (Array.isArray(state.teacherAttendance) ? state.teacherAttendance.length : 0),
      notices: Array.isArray(state.notices) ? state.notices.length : 0,
      routines:
        (Array.isArray(state.masterRoutines) ? state.masterRoutines.length : 0) +
        (Array.isArray(state.examRoutines) ? state.examRoutines.length : 0),
      documents: Array.isArray(state.officialDocuments) ? state.officialDocuments.length : 0,
    },
    approxBytes,
  };
}

export function computeOfflineBackupEnvelopeChecksum(
  schoolScopeKey: string,
  state: PersistedDomainState,
  pendingQueue: SerializedQueuedMutation[]
): string {
  return computeBackupChecksum(
    JSON.stringify({
      schoolScopeKey,
      state,
      pendingQueue,
    })
  );
}

export function buildOfflineBackupEnvelope(input: {
  schoolScopeKey: string;
  schoolId?: string;
  state: PersistedDomainState;
  pendingQueue: SerializedQueuedMutation[];
  lastSuccessfulSyncAt?: string;
}): OfflineBackupEnvelope {
  const scopedQueue = input.pendingQueue
    .filter((entry) => !entry.schoolScopeKey || entry.schoolScopeKey === input.schoolScopeKey)
    .map((entry) => redactSensitiveBackupFields(entry));
  const safeState = redactSensitiveBackupFields(input.state);
  const checksum = computeOfflineBackupEnvelopeChecksum(
    input.schoolScopeKey,
    safeState,
    scopedQueue
  );
  return {
    format: 'psms-offline-backup-v1',
    schemaVersion: 2,
    checksum,
    exportedAtIso: new Date().toISOString(),
    schoolScopeKey: input.schoolScopeKey,
    ...(input.schoolId ? { schoolId: input.schoolId } : {}),
    pendingOperationsCount: scopedQueue.length,
    state: safeState,
    pendingQueue: scopedQueue,
    ...(input.lastSuccessfulSyncAt ? { lastSuccessfulSyncAt: input.lastSuccessfulSyncAt } : {}),
  };
}

export function validateOfflineBackupEnvelope(
  raw: unknown,
  expectedSchoolScopeKey?: string,
  allowCrossScope = false
):
  | { ok: true; envelope: OfflineBackupEnvelope; checksumStatus: 'verified' | 'legacy_no_checksum' }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Invalid backup file format.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'psms-offline-backup-v1') {
    return { ok: false, error: 'Unsupported backup format version.' };
  }
  const fileScope = typeof obj.schoolScopeKey === 'string' ? obj.schoolScopeKey.trim() : '';
  if (!fileScope) {
    return { ok: false, error: 'Backup is missing school scope identifier.' };
  }
  if (!allowCrossScope && expectedSchoolScopeKey && fileScope !== expectedSchoolScopeKey) {
    return {
      ok: false,
      error: `Cross-school restore blocked: backup belongs to "${fileScope}" but active scope is "${expectedSchoolScopeKey}".`,
    };
  }
  const state = obj.state as PersistedDomainState | undefined;
  if (!state || typeof state !== 'object') {
    return { ok: false, error: 'Backup state payload is missing.' };
  }
  const pendingQueue = Array.isArray(obj.pendingQueue)
    ? obj.pendingQueue
        .map((entry) => sanitizeSerializedQueuedMutation(entry))
        .filter((entry): entry is SerializedQueuedMutation => Boolean(entry))
        .map((entry) => redactSensitiveBackupFields(entry))
    : [];
  const safeState = redactSensitiveBackupFields(state);

  let checksumStatus: 'verified' | 'legacy_no_checksum' = 'legacy_no_checksum';
  const providedChecksum = typeof obj.checksum === 'string' ? obj.checksum.trim() : '';
  if (providedChecksum) {
    const computed = computeOfflineBackupEnvelopeChecksum(fileScope, safeState, pendingQueue);
    if (computed !== providedChecksum) {
      return {
        ok: false,
        error: 'Backup checksum mismatch — file may be corrupted or modified.',
      };
    }
    checksumStatus = 'verified';
  }

  return {
    ok: true,
    checksumStatus,
    envelope: {
      format: 'psms-offline-backup-v1',
      ...(typeof obj.schemaVersion === 'number' ? { schemaVersion: obj.schemaVersion } : {}),
      ...(providedChecksum ? { checksum: providedChecksum } : {}),
      exportedAtIso:
        typeof obj.exportedAtIso === 'string' ? obj.exportedAtIso : new Date().toISOString(),
      schoolScopeKey: fileScope,
      ...(typeof obj.schoolId === 'string' ? { schoolId: obj.schoolId } : {}),
      pendingOperationsCount: pendingQueue.length,
      state: safeState,
      pendingQueue,
      ...(typeof obj.lastSuccessfulSyncAt === 'string'
        ? { lastSuccessfulSyncAt: obj.lastSuccessfulSyncAt }
        : {}),
    },
  };
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// =========================================================================
// IndexedDB Persistent Storage Layer (with graceful fallback to localStorage)
// =========================================================================

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(OFFLINE_IDB_NAME, OFFLINE_IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'schoolScopeKey' });
        }
        if (!db.objectStoreNames.contains('queue')) {
          const qStore = db.createObjectStore('queue', { keyPath: 'id' });
          qStore.createIndex('schoolScopeKey', 'schoolScopeKey', { unique: false });
          qStore.createIndex('status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains('syncHistory')) {
          const hStore = db.createObjectStore('syncHistory', { keyPath: 'id' });
          hStore.createIndex('schoolScopeKey', 'schoolScopeKey', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('autoBackups')) {
          const bStore = db.createObjectStore('autoBackups', { keyPath: 'id' });
          bStore.createIndex('schoolScopeKey', 'schoolScopeKey', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
  return cachedDbPromise;
}

export async function idbSaveSchoolSnapshot(
  schoolScopeKey: string,
  state: PersistedDomainState,
  schoolId?: string
): Promise<OfflineSnapshotMeta> {
  const safeState = redactSensitiveBackupFields(state);
  const meta = buildSnapshotMeta(schoolScopeKey, safeState, schoolId);
  const db = await openOfflineIdb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(['snapshots', 'meta'], 'readwrite');
        tx.objectStore('snapshots').put({ schoolScopeKey, meta, state: safeState });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  const currentMeta = loadOfflineSyncMeta();
  currentMeta.lastPreloadByScope[schoolScopeKey] = meta;
  saveOfflineSyncMeta(currentMeta);
  return meta;
}

export async function idbLoadSchoolSnapshot(
  schoolScopeKey: string
): Promise<OfflineSnapshotRecord | null> {
  const db = await openOfflineIdb();
  if (!db) return null;
  return new Promise<OfflineSnapshotRecord | null>((resolve) => {
    try {
      const tx = db.transaction('snapshots', 'readonly');
      const req = tx.objectStore('snapshots').get(schoolScopeKey);
      req.onsuccess = () => {
        const result = req.result as OfflineSnapshotRecord | undefined;
        resolve(result ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbReplaceQueueMirror(queue: SerializedQueuedMutation[]): Promise<void> {
  const db = await openOfflineIdb();
  if (!db) return;
  const clean = queue
    .map((entry) => sanitizeSerializedQueuedMutation(entry))
    .filter((entry): entry is SerializedQueuedMutation => Boolean(entry))
    .slice(-OFFLINE_MAX_QUEUE_ENTRIES);
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('queue', 'readwrite');
      const store = tx.objectStore('queue');
      store.clear();
      for (const entry of clean) {
        store.put(redactSensitiveBackupFields(entry));
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbLoadQueueMirror(): Promise<SerializedQueuedMutation[]> {
  const db = await openOfflineIdb();
  if (!db) return [];
  return new Promise<SerializedQueuedMutation[]>((resolve) => {
    try {
      const tx = db.transaction('queue', 'readonly');
      const req = tx.objectStore('queue').getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        resolve(
          list
            .map((entry) => sanitizeSerializedQueuedMutation(entry))
            .filter((entry): entry is SerializedQueuedMutation => Boolean(entry))
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbSaveAutoBackup(input: {
  schoolScopeKey: string;
  schoolId?: string;
  state: PersistedDomainState;
  pendingQueue: SerializedQueuedMutation[];
  lastSuccessfulSyncAt?: string;
  reason: AutoBackupReason;
}): Promise<OfflineAutoBackupRecord | null> {
  const envelope = buildOfflineBackupEnvelope({
    schoolScopeKey: input.schoolScopeKey,
    schoolId: input.schoolId,
    state: input.state,
    pendingQueue: input.pendingQueue,
    lastSuccessfulSyncAt: input.lastSuccessfulSyncAt,
  });
  const meta = buildSnapshotMeta(input.schoolScopeKey, envelope.state, input.schoolId);
  const record: OfflineAutoBackupRecord = {
    id: `ab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    schoolScopeKey: input.schoolScopeKey,
    ...(input.schoolId ? { schoolId: input.schoolId } : {}),
    reason: input.reason,
    createdAtIso: envelope.exportedAtIso,
    checksum: envelope.checksum || '',
    approxBytes: meta.approxBytes,
    recordCounts: meta.recordCounts,
    envelope,
  };
  const db = await openOfflineIdb();
  if (!db) return null;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('autoBackups', 'readwrite');
      const store = tx.objectStore('autoBackups');
      store.put(record);
      const idx = store.index('schoolScopeKey');
      const req = idx.getAll(input.schoolScopeKey);
      req.onsuccess = () => {
        const list = (Array.isArray(req.result) ? req.result : []) as OfflineAutoBackupRecord[];
        list.sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
        const toDelete = list.slice(OFFLINE_MAX_AUTO_BACKUPS_PER_SCOPE);
        for (const stale of toDelete) {
          store.delete(stale.id);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  return record;
}

export async function idbListAutoBackups(
  schoolScopeKey: string
): Promise<OfflineAutoBackupRecord[]> {
  const db = await openOfflineIdb();
  if (!db) return [];
  return new Promise<OfflineAutoBackupRecord[]>((resolve) => {
    try {
      const tx = db.transaction('autoBackups', 'readonly');
      const req = tx.objectStore('autoBackups').index('schoolScopeKey').getAll(schoolScopeKey);
      req.onsuccess = () => {
        const list = (Array.isArray(req.result) ? req.result : []) as OfflineAutoBackupRecord[];
        list.sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
        resolve(list.slice(0, OFFLINE_MAX_AUTO_BACKUPS_PER_SCOPE));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export function loadSyncHistory(): SyncHistoryEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SyncHistoryEntry[]).slice(0, OFFLINE_MAX_HISTORY_ENTRIES) : [];
  } catch {
    return [];
  }
}

export function appendSyncHistoryEntry(
  entry: Omit<SyncHistoryEntry, 'id' | 'timestampIso'>
): SyncHistoryEntry[] {
  const nextEntry: SyncHistoryEntry = {
    ...entry,
    id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestampIso: new Date().toISOString(),
  };
  const updated = [nextEntry, ...loadSyncHistory()].slice(0, OFFLINE_MAX_HISTORY_ENTRIES);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(OFFLINE_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors
    }
  }
  void openOfflineIdb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction('syncHistory', 'readwrite');
      tx.objectStore('syncHistory').put(nextEntry);
    } catch {
      // Non-fatal
    }
  });
  return updated;
}

export function loadOfflineSyncMeta(): OfflineSyncMetaState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { lastPreloadByScope: {} };
  }
  try {
    const raw = window.localStorage.getItem(OFFLINE_META_STORAGE_KEY);
    if (!raw) return { lastPreloadByScope: {} };
    const parsed = JSON.parse(raw) as Partial<OfflineSyncMetaState>;
    return {
      lastSuccessfulSyncAt:
        typeof parsed.lastSuccessfulSyncAt === 'string' ? parsed.lastSuccessfulSyncAt : undefined,
      lastSyncAttemptAt:
        typeof parsed.lastSyncAttemptAt === 'string' ? parsed.lastSyncAttemptAt : undefined,
      lastPreloadByScope:
        parsed.lastPreloadByScope && typeof parsed.lastPreloadByScope === 'object'
          ? parsed.lastPreloadByScope
          : {},
    };
  } catch {
    return { lastPreloadByScope: {} };
  }
}

export function saveOfflineSyncMeta(meta: OfflineSyncMetaState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OFFLINE_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore quota errors
  }
}

export async function estimateDeviceStorageUsage(): Promise<StorageUsageEstimate> {
  let localStorageBytes = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i) || '';
        const val = window.localStorage.getItem(key) || '';
        localStorageBytes += (key.length + val.length) * 2;
      }
    }
  } catch {
    localStorageBytes = 0;
  }

  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const est = await navigator.storage.estimate();
      const usageBytes = est.usage ?? localStorageBytes;
      const quotaBytes = est.quota ?? 0;
      const percentUsed =
        quotaBytes > 0 ? Math.min(100, Math.round((usageBytes / quotaBytes) * 1000) / 10) : 0;
      return {
        usageBytes,
        quotaBytes,
        percentUsed,
        localStorageBytes,
        supported: true,
      };
    }
  } catch {
    // Fallback below
  }

  return {
    usageBytes: localStorageBytes,
    quotaBytes: 5 * 1024 * 1024,
    percentUsed: Math.min(100, Math.round((localStorageBytes / (5 * 1024 * 1024)) * 1000) / 10),
    localStorageBytes,
    supported: false,
  };
}

export function requestBackgroundSyncRegistration(tag = 'psms-offline-sync'): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready
    .then((reg) => {
      const syncReg = reg as ServiceWorkerRegistration & {
        sync?: { register: (t: string) => Promise<void> };
      };
      if (syncReg.sync && typeof syncReg.sync.register === 'function') {
        return syncReg.sync.register(tag);
      }
      return undefined;
    })
    .catch(() => {
      // Background Sync API not supported in all Android WebViews — JS retry timer handles recovery.
    });
}

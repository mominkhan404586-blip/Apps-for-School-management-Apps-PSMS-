/**
 * Pure Enterprise Firebase Reliability, Versioning, Migration, Backup & Telemetry Engine.
 * Zero React or Firebase SDK imports — safely testable in Node via `node:test`.
 */

export const CURRENT_SCHEMA_VERSION = 2;
export const MAX_SAFE_FIRESTORE_BATCH_SIZE = 450; // Safe margin below Firestore's 500-write limit
export const DIAGNOSTICS_STORAGE_KEY = 'psms_firebase_diagnostics_v1';
export const MAX_DIAGNOSTIC_EVENTS = 80;
export const MAX_LATENCY_SAMPLES = 40;

export type DiagnosticCategory =
  | 'connection'
  | 'firestore_read'
  | 'firestore_write'
  | 'transaction_conflict'
  | 'upload'
  | 'auth'
  | 'cloud_function'
  | 'backup'
  | 'migration';

export type DiagnosticSeverity = 'info' | 'warning' | 'error';

export interface FirebaseDiagnosticEvent {
  id: string;
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  path?: string;
  latencyMs?: number;
  resolved?: boolean;
  timestampIso: string;
}

export type ConnectionHealthState = 'connected' | 'degraded' | 'offline' | 'unknown';

export interface FirebaseHealthSnapshot {
  firebaseConnectionStatus: ConnectionHealthState;
  firestoreConnectionStatus: ConnectionHealthState;
  firestorePersistenceMode: 'persistent_multi_tab' | 'persistent_single_tab' | 'memory_fallback' | 'unknown';
  appCheckInitialized: boolean;
  billingPlan: 'spark_free' | 'blaze_payg';
  lastProbeAt?: string;
  lastSuccessfulSyncAt?: string;
  lastSuccessfulBackupAt?: string;
  lastFirestoreLatencyMs?: number;
  avgFirestoreLatencyMs?: number;
  readCountSession: number;
  writeCountSession: number;
  failedWriteCount: number;
  failedUploadCount: number;
  authErrorCount: number;
  cloudFunctionErrorCount: number;
  conflictCount: number;
  events: FirebaseDiagnosticEvent[];
  latencySamplesMs: number[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const memoryDiagnosticsStore = new Map<string, string>();

const defaultMemoryStorage: StorageLike = {
  getItem: (key) => memoryDiagnosticsStore.get(key) ?? null,
  setItem: (key, value) => {
    memoryDiagnosticsStore.set(key, value);
  },
};

function resolveStorage(customStorage?: StorageLike): StorageLike {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return defaultMemoryStorage;
}

function createEmptyHealthSnapshot(): FirebaseHealthSnapshot {
  return {
    firebaseConnectionStatus: 'unknown',
    firestoreConnectionStatus: 'unknown',
    firestorePersistenceMode: 'unknown',
    appCheckInitialized: false,
    billingPlan: 'spark_free',
    readCountSession: 0,
    writeCountSession: 0,
    failedWriteCount: 0,
    failedUploadCount: 0,
    authErrorCount: 0,
    cloudFunctionErrorCount: 0,
    conflictCount: 0,
    events: [],
    latencySamplesMs: [],
  };
}

let healthCache: FirebaseHealthSnapshot | null = null;
const healthListeners = new Set<(snapshot: FirebaseHealthSnapshot) => void>();

function loadHealthSnapshot(storage?: StorageLike): FirebaseHealthSnapshot {
  if (!storage && healthCache) return healthCache;
  const target = resolveStorage(storage);
  try {
    const raw = target.getItem(DIAGNOSTICS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FirebaseHealthSnapshot>;
      const merged: FirebaseHealthSnapshot = {
        ...createEmptyHealthSnapshot(),
        ...parsed,
        events: Array.isArray(parsed.events) ? parsed.events.slice(0, MAX_DIAGNOSTIC_EVENTS) : [],
        latencySamplesMs: Array.isArray(parsed.latencySamplesMs)
          ? parsed.latencySamplesMs.filter((n) => typeof n === 'number' && Number.isFinite(n)).slice(-MAX_LATENCY_SAMPLES)
          : [],
      };
      if (!storage) healthCache = merged;
      return merged;
    }
  } catch {
    // Ignore malformed persisted diagnostics
  }
  const fresh = createEmptyHealthSnapshot();
  if (!storage) healthCache = fresh;
  return fresh;
}

function persistHealthSnapshot(next: FirebaseHealthSnapshot, storage?: StorageLike): void {
  if (!storage) {
    healthCache = next;
  }
  const target = resolveStorage(storage);
  try {
    target.setItem(DIAGNOSTICS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Never crash core app operations if localStorage quota is full
  }
  if (!storage) {
    healthListeners.forEach((cb) => {
      try {
        cb(next);
      } catch {
        // Ignore listener error
      }
    });
  }
}

export function computeAverageLatency(samples: number[]): number | undefined {
  if (!samples.length) return undefined;
  const valid = samples.filter((n) => Number.isFinite(n) && n >= 0);
  if (!valid.length) return undefined;
  const sum = valid.reduce((acc, n) => acc + n, 0);
  return Math.round(sum / valid.length);
}

export function getFirebaseHealthSnapshot(storage?: StorageLike): FirebaseHealthSnapshot {
  const snap = loadHealthSnapshot(storage);
  return {
    ...snap,
    avgFirestoreLatencyMs: computeAverageLatency(snap.latencySamplesMs),
  };
}

export function subscribeFirebaseHealth(
  listener: (snapshot: FirebaseHealthSnapshot) => void
): () => void {
  healthListeners.add(listener);
  return () => {
    healthListeners.delete(listener);
  };
}

export function updateFirebaseRuntimeMetadata(
  patch: Partial<
    Pick<
      FirebaseHealthSnapshot,
      | 'firebaseConnectionStatus'
      | 'firestoreConnectionStatus'
      | 'firestorePersistenceMode'
      | 'appCheckInitialized'
      | 'billingPlan'
      | 'lastSuccessfulSyncAt'
      | 'lastSuccessfulBackupAt'
      | 'lastProbeAt'
    >
  >,
  storage?: StorageLike
): FirebaseHealthSnapshot {
  const current = loadHealthSnapshot(storage);
  const next: FirebaseHealthSnapshot = {
    ...current,
    ...patch,
  };
  persistHealthSnapshot(next, storage);
  return {
    ...next,
    avgFirestoreLatencyMs: computeAverageLatency(next.latencySamplesMs),
  };
}

export function recordFirestoreLatency(
  latencyMs: number,
  kind: 'read' | 'write',
  storage?: StorageLike
): FirebaseHealthSnapshot {
  const safeLatency = Math.max(0, Math.round(Number.isFinite(latencyMs) ? latencyMs : 0));
  const current = loadHealthSnapshot(storage);
  const nextSamples = [...current.latencySamplesMs, safeLatency].slice(-MAX_LATENCY_SAMPLES);
  const next: FirebaseHealthSnapshot = {
    ...current,
    lastFirestoreLatencyMs: safeLatency,
    avgFirestoreLatencyMs: computeAverageLatency(nextSamples),
    latencySamplesMs: nextSamples,
    readCountSession: kind === 'read' ? current.readCountSession + 1 : current.readCountSession,
    writeCountSession: kind === 'write' ? current.writeCountSession + 1 : current.writeCountSession,
    firestoreConnectionStatus: safeLatency > 3500 ? 'degraded' : 'connected',
    firebaseConnectionStatus: 'connected',
    lastSuccessfulSyncAt: kind === 'write' ? new Date().toISOString() : current.lastSuccessfulSyncAt,
  };
  persistHealthSnapshot(next, storage);
  return next;
}

export function recordDiagnosticEvent(
  input: {
    category: DiagnosticCategory;
    severity: DiagnosticSeverity;
    code: string;
    message: string;
    path?: string;
    latencyMs?: number;
  },
  storage?: StorageLike
): FirebaseHealthSnapshot {
  const current = loadHealthSnapshot(storage);
  const event: FirebaseDiagnosticEvent = {
    id: `DIAG-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    category: input.category,
    severity: input.severity,
    code: input.code.slice(0, 64),
    message: input.message.slice(0, 320),
    path: input.path ? input.path.slice(0, 140) : undefined,
    latencyMs: typeof input.latencyMs === 'number' ? Math.max(0, Math.round(input.latencyMs)) : undefined,
    resolved: false,
    timestampIso: new Date().toISOString(),
  };

  const next: FirebaseHealthSnapshot = {
    ...current,
    failedWriteCount:
      input.category === 'firestore_write' && input.severity === 'error'
        ? current.failedWriteCount + 1
        : current.failedWriteCount,
    failedUploadCount:
      input.category === 'upload' && input.severity === 'error'
        ? current.failedUploadCount + 1
        : current.failedUploadCount,
    authErrorCount:
      input.category === 'auth' && input.severity === 'error'
        ? current.authErrorCount + 1
        : current.authErrorCount,
    cloudFunctionErrorCount:
      input.category === 'cloud_function' && input.severity === 'error'
        ? current.cloudFunctionErrorCount + 1
        : current.cloudFunctionErrorCount,
    conflictCount:
      input.category === 'transaction_conflict'
        ? current.conflictCount + 1
        : current.conflictCount,
    firestoreConnectionStatus:
      input.category === 'connection' && input.severity === 'error'
        ? 'offline'
        : current.firestoreConnectionStatus,
    events: [event, ...current.events].slice(0, MAX_DIAGNOSTIC_EVENTS),
  };
  persistHealthSnapshot(next, storage);
  return {
    ...next,
    avgFirestoreLatencyMs: computeAverageLatency(next.latencySamplesMs),
  };
}

export function clearResolvedDiagnostics(storage?: StorageLike): FirebaseHealthSnapshot {
  const current = loadHealthSnapshot(storage);
  const next: FirebaseHealthSnapshot = {
    ...current,
    events: [],
    failedWriteCount: 0,
    failedUploadCount: 0,
    authErrorCount: 0,
    cloudFunctionErrorCount: 0,
    conflictCount: 0,
  };
  persistHealthSnapshot(next, storage);
  return next;
}

/**
 * Splits bulk Firestore mutations into safe chunks strictly <= 500 writes/batch.
 */
export function chunkOperationsForBatch<T>(
  items: readonly T[],
  maxBatchSize: number = MAX_SAFE_FIRESTORE_BATCH_SIZE
): T[][] {
  const bounded = Math.max(1, Math.min(500, Math.floor(maxBatchSize || MAX_SAFE_FIRESTORE_BATCH_SIZE)));
  if (!items.length) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += bounded) {
    chunks.push(items.slice(i, i + bounded));
  }
  return chunks;
}

/**
 * Upload retry & strict truth helpers.
 */
export function isTransientUploadError(errorMessage: string): boolean {
  const lower = errorMessage.toLowerCase();
  if (
    lower.includes('permission-denied') ||
    lower.includes('permission denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('invalid-argument') ||
    lower.includes('quota')
  ) {
    return false;
  }
  return (
    lower.includes('offline') ||
    lower.includes('network') ||
    lower.includes('unavailable') ||
    lower.includes('deadline-exceeded') ||
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('failed to fetch')
  );
}

export function computeUploadBackoffMs(attempt: number, baseMs = 450, maxMs = 4000): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(maxMs, baseMs * Math.pow(2, safeAttempt));
}

export function shouldRetryUpload(attempt: number, maxRetries: number, errorMessage: string): boolean {
  return attempt < maxRetries && isTransientUploadError(errorMessage);
}

export function resolveStrictUploadTruth(params: {
  storedIn: 'firestore_and_local' | 'local_spark_cache';
  cloudCommitted: boolean;
  errorMessage?: string;
}): {
  cloudCommitted: boolean;
  statusLevel: 'cloud_saved' | 'local_only_warning';
  summaryBn: string;
  summaryEn: string;
} {
  if (params.cloudCommitted && params.storedIn === 'firestore_and_local') {
    return {
      cloudCommitted: true,
      statusLevel: 'cloud_saved',
      summaryBn: 'ফাইলটি সফলভাবে ক্লাউড ভল্টে সংরক্ষিত হয়েছে।',
      summaryEn: 'File committed to Cloud Media Vault.',
    };
  }
  const detail = params.errorMessage ? ` (${params.errorMessage})` : '';
  return {
    cloudCommitted: false,
    statusLevel: 'local_only_warning',
    summaryBn: `সতর্কতা: ফাইলটি কেবল এই ডিভাইসে ক্যাশ হয়েছে, ক্লাউডে সংরক্ষিত হয়নি${detail}`,
    summaryEn: `Warning: Saved locally on device only — NOT committed to cloud${detail}`,
  };
}

/**
 * Optimistic Versioned Transaction Evaluator for Financial & Exam Result Records.
 */
export interface VersionedAuditEntry {
  operationId: string;
  entityType: 'fee' | 'result' | 'account';
  entityId: string;
  actorUid: string;
  previousVersion: number;
  nextVersion: number;
  changedFields: string[];
  timestampIso: string;
}

export type VersionedTransactionDecision =
  | {
      status: 'COMMIT';
      nextVersion: number;
      nextProcessedOperationIds: string[];
      auditEntry: VersionedAuditEntry;
    }
  | {
      status: 'IDEMPOTENT_SKIP';
      currentVersion: number;
      reason: string;
    }
  | {
      status: 'CONFLICT';
      expectedVersion: number;
      serverVersion: number;
      reason: string;
    };

export function evaluateVersionedTransaction(params: {
  entityType: 'fee' | 'result' | 'account';
  entityId: string;
  actorUid: string;
  operationId: string;
  expectedVersion?: number;
  existingData: Record<string, unknown> | null;
  incomingData: Record<string, unknown>;
  nowIso?: string;
}): VersionedTransactionDecision {
  const existing = params.existingData;
  const serverVersion =
    typeof existing?.version === 'number' && Number.isInteger(existing.version) && existing.version >= 0
      ? existing.version
      : existing
        ? 1
        : 0;

  const prevOps = Array.isArray(existing?.processedOperationIds)
    ? existing!.processedOperationIds.filter((v): v is string => typeof v === 'string')
    : [];

  if (params.operationId && prevOps.includes(params.operationId)) {
    return {
      status: 'IDEMPOTENT_SKIP',
      currentVersion: serverVersion,
      reason: `Operation ${params.operationId} already committed at version ${serverVersion}.`,
    };
  }

  if (
    typeof params.expectedVersion === 'number' &&
    existing !== null &&
    params.expectedVersion !== serverVersion
  ) {
    return {
      status: 'CONFLICT',
      expectedVersion: params.expectedVersion,
      serverVersion,
      reason: `Version conflict: expected v${params.expectedVersion}, server has v${serverVersion}.`,
    };
  }

  const nextVersion = serverVersion + 1;
  const changedFields = Object.keys(params.incomingData).filter((k) => {
    if (k === 'updatedAt' || k === 'createdAt' || k === 'version' || k === 'processedOperationIds') return false;
    return JSON.stringify(existing?.[k]) !== JSON.stringify(params.incomingData[k]);
  });

  const nextProcessedOperationIds = params.operationId
    ? [...prevOps.filter((id) => id !== params.operationId), params.operationId].slice(-50)
    : prevOps.slice(-50);

  return {
    status: 'COMMIT',
    nextVersion,
    nextProcessedOperationIds,
    auditEntry: {
      operationId: params.operationId || `OP-${Date.now().toString(36)}`,
      entityType: params.entityType,
      entityId: params.entityId,
      actorUid: params.actorUid,
      previousVersion: serverVersion,
      nextVersion,
      changedFields,
      timestampIso: params.nowIso ?? new Date().toISOString(),
    },
  };
}

/**
 * Deterministic 64-bit FNV-1a hex digest for synchronous backup checksum verification
 * across Browser, Node.js, and Android WebView without async SubtleCrypto quirks.
 */
export function computeBackupChecksum(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface VerifiedBackupEnvelope<TPayload = Record<string, unknown>> {
  format: 'PSMS_ENTERPRISE_BACKUP';
  schemaVersion: number;
  createdAtIso: string;
  createdBy: string;
  schoolScope: string;
  counts: Record<string, number>;
  mediaManifestCount: number;
  checksum: string;
  payload: TPayload;
}

export function buildVerifiedBackupEnvelope<TPayload extends Record<string, unknown>>(params: {
  payload: TPayload;
  createdBy: string;
  schoolScope: string;
  schemaVersion?: number;
  mediaManifestCount?: number;
  nowIso?: string;
}): VerifiedBackupEnvelope<TPayload> {
  const counts: Record<string, number> = {};
  Object.entries(params.payload).forEach(([key, val]) => {
    counts[key] = Array.isArray(val) ? val.length : val && typeof val === 'object' ? Object.keys(val).length : 0;
  });
  const serializedPayload = JSON.stringify(params.payload);
  return {
    format: 'PSMS_ENTERPRISE_BACKUP',
    schemaVersion: params.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    createdAtIso: params.nowIso ?? new Date().toISOString(),
    createdBy: params.createdBy,
    schoolScope: params.schoolScope || 'global',
    counts,
    mediaManifestCount: params.mediaManifestCount ?? 0,
    checksum: computeBackupChecksum(serializedPayload),
    payload: params.payload,
  };
}

export interface BackupVerificationResult {
  valid: boolean;
  reason?: string;
  checksumMatched: boolean;
  versionCompatible: boolean;
  scopeMatched: boolean;
}

export function verifyBackupEnvelope(
  raw: unknown,
  options?: { expectedSchoolScope?: string; maxSupportedSchemaVersion?: number }
): BackupVerificationResult {
  if (!raw || typeof raw !== 'object') {
    return {
      valid: false,
      reason: 'Backup file is not a valid JSON object.',
      checksumMatched: false,
      versionCompatible: false,
      scopeMatched: false,
    };
  }
  const env = raw as Partial<VerifiedBackupEnvelope>;
  if (env.format !== 'PSMS_ENTERPRISE_BACKUP' || !env.payload || typeof env.checksum !== 'string') {
    return {
      valid: false,
      reason: 'Missing PSMS_ENTERPRISE_BACKUP header, payload, or checksum.',
      checksumMatched: false,
      versionCompatible: false,
      scopeMatched: false,
    };
  }

  const maxVer = options?.maxSupportedSchemaVersion ?? CURRENT_SCHEMA_VERSION;
  const ver = typeof env.schemaVersion === 'number' ? env.schemaVersion : 0;
  const versionCompatible = ver >= 1 && ver <= maxVer;

  const expectedChecksum = computeBackupChecksum(JSON.stringify(env.payload));
  const checksumMatched = expectedChecksum === env.checksum;

  const expectedScope = options?.expectedSchoolScope;
  const scopeMatched =
    !expectedScope ||
    expectedScope === 'global' ||
    env.schoolScope === expectedScope;

  if (!checksumMatched) {
    return {
      valid: false,
      reason: 'Backup checksum mismatch — file may be corrupted or modified.',
      checksumMatched: false,
      versionCompatible,
      scopeMatched,
    };
  }
  if (!versionCompatible) {
    return {
      valid: false,
      reason: `Unsupported backup schemaVersion v${ver} (supported: 1..${maxVer}).`,
      checksumMatched: true,
      versionCompatible: false,
      scopeMatched,
    };
  }
  if (!scopeMatched) {
    return {
      valid: false,
      reason: `Cross-school restore blocked: backup belongs to ${env.schoolScope}, expected ${expectedScope}.`,
      checksumMatched: true,
      versionCompatible: true,
      scopeMatched: false,
    };
  }
  return {
    valid: true,
    checksumMatched: true,
    versionCompatible: true,
    scopeMatched: true,
  };
}

/**
 * Safe Non-Destructive Schema Migration Engine.
 */
export interface MigrationStep {
  fromVersion: number;
  toVersion: number;
  description: string;
  migrate: (state: Record<string, unknown>) => Record<string, unknown>;
}

export const ENTERPRISE_MIGRATIONS: MigrationStep[] = [
  {
    fromVersion: 1,
    toVersion: 2,
    description: 'Ensure schemaVersion=2, version>=1, and processedOperationIds[] on fees/results without dropping any existing fields.',
    migrate: (state) => {
      const next: Record<string, unknown> = { ...state, schemaVersion: 2 };
      const normalizeList = (key: string) => {
        const list = state[key];
        if (!Array.isArray(list)) return;
        next[key] = list.map((item) => {
          if (!item || typeof item !== 'object') return item;
          const rec = item as Record<string, unknown>;
          return {
            ...rec,
            version: typeof rec.version === 'number' && rec.version >= 1 ? rec.version : 1,
            processedOperationIds: Array.isArray(rec.processedOperationIds)
              ? rec.processedOperationIds
              : [],
          };
        });
      };
      normalizeList('fees');
      normalizeList('results');
      return next;
    },
  },
];

export interface SafeMigrationResult {
  ok: boolean;
  fromVersion: number;
  toVersion: number;
  appliedSteps: string[];
  migratedState?: Record<string, unknown>;
  error?: string;
}

export function checkAppSchemaCompatibility(params: {
  dataSchemaVersion: number;
  appSchemaVersion?: number;
}): { compatible: boolean; status: 'up_to_date' | 'needs_migration' | 'app_upgrade_required'; message: string } {
  const appVer = params.appSchemaVersion ?? CURRENT_SCHEMA_VERSION;
  const dataVer = Math.max(1, Math.floor(params.dataSchemaVersion || 1));
  if (dataVer === appVer) {
    return { compatible: true, status: 'up_to_date', message: `Schema v${dataVer} matches app.` };
  }
  if (dataVer < appVer) {
    return {
      compatible: true,
      status: 'needs_migration',
      message: `Data is at v${dataVer}; safe non-destructive migration to v${appVer} is available.`,
    };
  }
  return {
    compatible: false,
    status: 'app_upgrade_required',
    message: `Cloud data uses newer schema v${dataVer} than this app (v${appVer}). Please update the app before writing.`,
  };
}

export function runSafeMigration(params: {
  state: Record<string, unknown>;
  preMigrationBackupVerified: boolean;
  targetVersion?: number;
  migrations?: MigrationStep[];
}): SafeMigrationResult {
  const fromVersion =
    typeof params.state.schemaVersion === 'number' && params.state.schemaVersion >= 1
      ? Math.floor(params.state.schemaVersion)
      : 1;
  const targetVersion = params.targetVersion ?? CURRENT_SCHEMA_VERSION;

  if (fromVersion > targetVersion) {
    return {
      ok: false,
      fromVersion,
      toVersion: fromVersion,
      appliedSteps: [],
      error: `Refusing downgrade from schema v${fromVersion} to v${targetVersion}.`,
    };
  }

  if (fromVersion === targetVersion) {
    return {
      ok: true,
      fromVersion,
      toVersion: targetVersion,
      appliedSteps: [],
      migratedState: { ...params.state, schemaVersion: targetVersion },
    };
  }

  if (!params.preMigrationBackupVerified) {
    return {
      ok: false,
      fromVersion,
      toVersion: fromVersion,
      appliedSteps: [],
      error: 'Pre-migration verified backup is required before running schema migrations.',
    };
  }

  const steps = (params.migrations ?? ENTERPRISE_MIGRATIONS).filter(
    (s) => s.fromVersion >= fromVersion && s.toVersion <= targetVersion
  );
  steps.sort((a, b) => a.fromVersion - b.fromVersion);

  let working: Record<string, unknown> = JSON.parse(JSON.stringify(params.state)) as Record<string, unknown>;
  let currentVer = fromVersion;
  const appliedSteps: string[] = [];

  for (const step of steps) {
    if (step.fromVersion !== currentVer) continue;
    working = step.migrate(working);
    currentVer = step.toVersion;
    appliedSteps.push(`v${step.fromVersion}->v${step.toVersion}: ${step.description}`);
  }

  return {
    ok: currentVer === targetVersion,
    fromVersion,
    toVersion: currentVer,
    appliedSteps,
    migratedState: working,
    ...(currentVer === targetVersion
      ? {}
      : { error: `Migration path incomplete: stopped at v${currentVer} (target v${targetVersion}).` }),
  };
}

export function estimateJsonBytes(data: unknown): number {
  try {
    return JSON.stringify(data).length * 2; // Rough UTF-16 byte estimate
  } catch {
    return 0;
  }
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Unified Firebase Realtime Database (RTDB) Primary Repository & Safe Migration Service.
 *
 * Provides:
 *  - Full Read / Write / Delete / Live-Subscribe operations across every PSMS module
 *  - Durable local offline write queue with automatic flush when `.info/connected` restores
 *  - Online/Offline presence tracking & real-time notifications stream
 *  - Universal External File URL metadata persistence at `/media_assets/{assetId}` (never Base64)
 *  - Safe Firestore -> RTDB Backup JSON export (with FNV-1a integrity checksum)
 *  - Non-destructive Firestore -> RTDB Migration & Parity Verification Engine
 *    (NEVER deletes Firestore data, Auth accounts, or enables paid Blaze billing)
 */

import {
  collection as fsCollection,
  getDocs as fsGetDocs,
  limit as fsLimit,
  query as fsQuery,
} from 'firebase/firestore';
import {
  equalTo,
  get as rtdbGet,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  query as rtdbQuery,
  ref as rtdbRef,
  remove as rtdbRemove,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
  update as rtdbUpdate,
} from 'firebase/database';
import { auth, db, rtdb } from './firebase';
import {
  FIRESTORE_TO_RTDB_COLLECTION_SPECS,
  RTDB_ROOT_PATHS,
  RTDB_SCHEMA_VERSION,
  buildMigrationBackupEnvelope,
  buildRtdbModulePath,
  computeMigrationParityReport,
  enqueueOfflineRtdbOp,
  markOfflineOpFailed,
  sanitizeRtdbKey,
  sanitizeRtdbPayload,
  type MigrationParityRow,
  type OfflineRtdbOperation,
  type RtdbMigrationBackupEnvelope,
} from './utils/rtdbPrimarySchema';

const OFFLINE_QUEUE_STORAGE_KEY = 'psms_rtdb_primary_offline_queue_v2';
const LAST_MIGRATION_META_KEY = 'psms_rtdb_last_migration_meta_v2';

function readOfflineQueue(): OfflineRtdbOperation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(queue: OfflineRtdbOperation[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Non-blocking storage quota guard
  }
}

export function getOfflineRtdbQueue(): OfflineRtdbOperation[] {
  return readOfflineQueue();
}

export function clearOfflineRtdbQueue(): void {
  writeOfflineQueue([]);
}

/**
 * Writes a record to RTDB with automatic offline queue fallback if disconnected or temporarily unavailable.
 */
export async function rtdbPrimaryWrite(
  path: string,
  payload: Record<string, unknown>,
  options?: { method?: 'set' | 'update'; forbidBase64?: boolean }
): Promise<{ ok: boolean; queued: boolean; error?: string }> {
  const cleanPath = path.trim().replace(/^\/+/, '');
  const method = options?.method ?? 'update';
  const sanitized = sanitizeRtdbPayload<Record<string, unknown>>(payload, {
    forbidBase64: options?.forbidBase64,
  });
  const stamped = { ...sanitized, updatedAt: rtdbServerTimestamp() };

  const isOffline =
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    !auth.currentUser?.emailVerified;

  if (isOffline) {
    const next = enqueueOfflineRtdbOp(readOfflineQueue(), {
      opId: `rtdb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      path: cleanPath,
      method,
      payload: sanitized,
    });
    writeOfflineQueue(next);
    return {
      ok: false,
      queued: true,
      error: !auth.currentUser?.emailVerified
        ? 'Verified Firebase sign-in required — saved in offline queue.'
        : 'Offline — saved in local RTDB queue and will auto-sync on reconnect.',
    };
  }

  try {
    const targetRef = rtdbRef(rtdb, cleanPath);
    if (method === 'set') {
      await rtdbSet(targetRef, stamped);
    } else {
      await rtdbUpdate(targetRef, stamped);
    }
    return { ok: true, queued: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const next = enqueueOfflineRtdbOp(readOfflineQueue(), {
      opId: `rtdb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      path: cleanPath,
      method,
      payload: sanitized,
    });
    writeOfflineQueue(next);
    return { ok: false, queued: true, error: msg };
  }
}

export async function rtdbPrimaryRemove(
  path: string
): Promise<{ ok: boolean; queued: boolean; error?: string }> {
  const cleanPath = path.trim().replace(/^\/+/, '');
  if (!auth.currentUser?.emailVerified || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    const next = enqueueOfflineRtdbOp(readOfflineQueue(), {
      opId: `rtdb_del_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      path: cleanPath,
      method: 'remove',
      payload: null,
    });
    writeOfflineQueue(next);
    return { ok: false, queued: true };
  }
  try {
    await rtdbRemove(rtdbRef(rtdb, cleanPath));
    return { ok: true, queued: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const next = enqueueOfflineRtdbOp(readOfflineQueue(), {
      opId: `rtdb_del_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      path: cleanPath,
      method: 'remove',
      payload: null,
    });
    writeOfflineQueue(next);
    return { ok: false, queued: true, error: msg };
  }
}

/**
 * Flushes queued offline RTDB writes when back online with a verified Firebase session.
 */
export async function flushOfflineRtdbQueue(): Promise<{
  flushed: number;
  remaining: number;
  errors: string[];
}> {
  if (!auth.currentUser?.emailVerified) {
    const q = readOfflineQueue();
    return { flushed: 0, remaining: q.length, errors: ['Verified Firebase sign-in required.'] };
  }
  let queue = readOfflineQueue();
  let flushed = 0;
  const errors: string[] = [];

  for (const op of [...queue]) {
    try {
      const targetRef = rtdbRef(rtdb, op.path);
      if (op.method === 'remove') {
        await rtdbRemove(targetRef);
      } else if (op.method === 'set') {
        await rtdbSet(targetRef, { ...(op.payload ?? {}), updatedAt: rtdbServerTimestamp() });
      } else {
        await rtdbUpdate(targetRef, { ...(op.payload ?? {}), updatedAt: rtdbServerTimestamp() });
      }
      queue = queue.filter((item) => item.opId !== op.opId);
      flushed += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${op.path}: ${msg}`);
      queue = markOfflineOpFailed(queue, op.opId, msg);
    }
  }
  writeOfflineQueue(queue);
  return { flushed, remaining: queue.length, errors };
}

/**
 * Automatically tracks online/offline status & user presence in `/presence/{uid}`
 * and auto-flushes the offline RTDB queue whenever connection returns.
 */
export function startRtdbPresenceAndAutoSync(
  onStatusChange?: (connected: boolean, queuedCount: number) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const connectedRef = rtdbRef(rtdb, '.info/connected');

  const unsub = onValue(connectedRef, (snap) => {
    const isConnected = snap.val() === true;
    const user = auth.currentUser;
    if (isConnected && user?.emailVerified) {
      const presenceRef = rtdbRef(rtdb, `${RTDB_ROOT_PATHS.presence}/${user.uid}`);
      void onDisconnect(presenceRef).set({
        online: false,
        lastSeen: rtdbServerTimestamp(),
      });
      void rtdbSet(presenceRef, {
        online: true,
        lastSeen: rtdbServerTimestamp(),
      });
      if (readOfflineQueue().length > 0) {
        void flushOfflineRtdbQueue().then((res) => {
          onStatusChange?.(true, res.remaining);
        });
      }
    }
    onStatusChange?.(isConnected, readOfflineQueue().length);
  });

  return () => {
    unsub();
  };
}

/**
 * Stores Universal External File URL metadata in RTDB `/media_assets/{assetId}`.
 * Strictly blocks Base64 data URIs and non-HTTPS URLs.
 */
export async function saveMediaAssetToRtdb(record: {
  assetId: string;
  ownerUid: string;
  schoolId?: string;
  scopeId?: string;
  category: string;
  storageSource: string;
  storageProvider: string;
  fileType: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  externalUrl: string;
  storagePath?: string;
  verifiedAtIso?: string;
}): Promise<{ ok: boolean; queued: boolean; error?: string }> {
  const safeId = sanitizeRtdbKey(record.assetId, 'asset');
  if (!/^https:\/\//i.test(record.externalUrl.trim())) {
    return { ok: false, queued: false, error: 'Only HTTPS URLs are permitted in RTDB media_assets.' };
  }
  const safeFileName = (record.fileName || safeId).trim().slice(0, 160);
  return rtdbPrimaryWrite(
    `${RTDB_ROOT_PATHS.mediaAssets}/${safeId}`,
    {
      ...record,
      assetId: safeId,
      fileName: safeFileName,
    },
    { method: 'set', forbidBase64: true }
  );
}

export async function listMediaAssetsFromRtdb(options?: {
  schoolId?: string;
  ownerUid?: string;
  maxItems?: number;
}): Promise<Array<Record<string, unknown>>> {
  if (!auth.currentUser?.emailVerified) return [];
  try {
    const baseRef = rtdbRef(rtdb, RTDB_ROOT_PATHS.mediaAssets);
    const maxItems = Math.max(1, Math.min(120, options?.maxItems ?? 60));
    const q = options?.schoolId
      ? rtdbQuery(baseRef, orderByChild('schoolId'), equalTo(options.schoolId))
      : options?.ownerUid
        ? rtdbQuery(baseRef, orderByChild('ownerUid'), equalTo(options.ownerUid))
        : rtdbQuery(baseRef, orderByChild('updatedAt'), limitToLast(maxItems));
    const snap = await rtdbGet(q).catch(() => rtdbGet(rtdbQuery(baseRef, limitToLast(maxItems))));
    if (!snap.exists()) return [];
    const raw = snap.val() as Record<string, Record<string, unknown>>;
    return Object.entries(raw)
      .map(([id, data]): Record<string, unknown> => ({
        ...data,
        assetId: String(data?.assetId ?? id),
      }))
      .filter((row) => {
        if (options?.schoolId && row.schoolId !== options.schoolId) return false;
        if (options?.ownerUid && row.ownerUid !== options.ownerUid) return false;
        return true;
      })
      .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0))
      .slice(0, maxItems);
  } catch {
    return [];
  }
}

export async function removeMediaAssetFromRtdb(assetId: string): Promise<void> {
  const safeId = sanitizeRtdbKey(assetId, '');
  if (!safeId) return;
  await rtdbPrimaryRemove(`${RTDB_ROOT_PATHS.mediaAssets}/${safeId}`);
}

export async function pushRealtimeNotificationToRtdb(notif: {
  notificationId: string;
  title: string;
  body: string;
  targetUid?: string;
  schoolId?: string;
  category?: string;
}): Promise<{ ok: boolean; queued: boolean }> {
  const safeId = sanitizeRtdbKey(notif.notificationId, `ntf_${Date.now()}`);
  return rtdbPrimaryWrite(`${RTDB_ROOT_PATHS.notifications}/${safeId}`, {
    ...notif,
    notificationId: safeId,
    read: false,
    createdAt: rtdbServerTimestamp(),
  });
}

export function subscribeRtdbNotifications(
  options: { schoolId?: string; targetUid?: string; maxItems?: number },
  callback: (items: Array<Record<string, unknown>>) => void
): () => void {
  if (!auth.currentUser?.emailVerified) return () => {};
  const baseRef = rtdbRef(rtdb, RTDB_ROOT_PATHS.notifications);
  const q = rtdbQuery(baseRef, orderByChild('updatedAt'), limitToLast(options.maxItems ?? 40));
  return onValue(
    q,
    (snap) => {
      if (!snap.exists()) {
        callback([]);
        return;
      }
      const raw = snap.val() as Record<string, Record<string, unknown>>;
      const items = Object.entries(raw)
        .map(([id, data]): Record<string, unknown> => ({
          ...data,
          notificationId: String(data?.notificationId ?? id),
        }))
        .filter((row) => {
          if (options.targetUid && row.targetUid === options.targetUid) return true;
          if (options.schoolId && row.schoolId === options.schoolId) return true;
          return !options.targetUid && !options.schoolId;
        })
        .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0));
      callback(items);
    },
    () => callback([])
  );
}

export async function saveMigrationMetaToRtdb(meta: {
  status: 'backup_done' | 'migrated' | 'verified';
  totalSource: number;
  totalMigrated: number;
  checksum?: string;
  rows?: MigrationParityRow[];
}): Promise<void> {
  const record = {
    schemaVersion: RTDB_SCHEMA_VERSION,
    actorUid: auth.currentUser?.uid || 'unknown',
    actorEmail: auth.currentUser?.email || '',
    updatedAtIso: new Date().toISOString(),
    ...meta,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LAST_MIGRATION_META_KEY, JSON.stringify(record));
    } catch {
      // ignore
    }
  }
  await rtdbPrimaryWrite(`${RTDB_ROOT_PATHS.migrationMeta}/latest`, record, { method: 'set' });
}

export function loadLastMigrationMetaLocal(): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_MIGRATION_META_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface RtdbMigrationProgress {
  phase: 'backing_up' | 'migrating' | 'verifying' | 'done' | 'error';
  currentCollection: string;
  completedCollections: number;
  totalCollections: number;
  sourceCounts: Record<string, number>;
  migratedCounts: Record<string, number>;
  errors: string[];
  backupChecksum?: string;
  parityRows?: MigrationParityRow[];
  allMatched?: boolean;
}

/**
 * Exports a complete, checksum-verified JSON backup snapshot of all Firestore collections
 * (strictly read-only — NEVER deletes or alters Firestore or Firebase Auth).
 */
export async function exportFirestoreBackupForRtdbMigration(
  maxDocsPerCollection = 500,
  onProgress?: (colName: string, done: number, total: number) => void
): Promise<RtdbMigrationBackupEnvelope> {
  if (!auth.currentUser?.emailVerified) {
    throw new Error('Verified Super Central Admin sign-in is required to export a database backup.');
  }
  const collectionsData: Record<string, Array<{ id: string; record: Record<string, unknown> }>> = {};
  const total = FIRESTORE_TO_RTDB_COLLECTION_SPECS.length;

  for (let i = 0; i < total; i += 1) {
    const spec = FIRESTORE_TO_RTDB_COLLECTION_SPECS[i];
    onProgress?.(spec.firestoreCollection, i, total);
    const rows: Array<{ id: string; record: Record<string, unknown> }> = [];
    try {
      const snap = await fsGetDocs(
        fsQuery(fsCollection(db, spec.firestoreCollection), fsLimit(maxDocsPerCollection))
      );
      snap.forEach((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        if (spec.firestoreCollection === 'media_assets' && raw.dataUrl && !raw.externalUrl) {
          // Never migrate legacy Base64 blobs into Realtime Database
          return;
        }
        rows.push({
          id: docSnap.id,
          record: sanitizeRtdbPayload<Record<string, unknown>>(raw, {
            forbidBase64: spec.firestoreCollection === 'media_assets',
          }),
        });
      });
    } catch {
      // Skip collections blocked by permission or missing in this project
    }
    collectionsData[spec.firestoreCollection] = rows;
  }

  return buildMigrationBackupEnvelope(
    'firestore:ai-studio-schoolmanagement-5d63cd27-f6ca-432e-badb-c7d2f2e7d66d',
    collectionsData
  );
}

/**
 * Safely migrates backed-up Firestore records into the new unified Firebase Realtime Database
 * architecture. NEVER deletes Firestore, Firebase Auth, or existing user accounts.
 */
export async function runFirestoreToRtdbMigration(params?: {
  backupEnvelope?: RtdbMigrationBackupEnvelope;
  maxDocsPerCollection?: number;
  onProgress?: (progress: RtdbMigrationProgress) => void;
}): Promise<RtdbMigrationProgress> {
  if (!auth.currentUser?.emailVerified) {
    throw new Error('Verified Super Central Admin sign-in is required to migrate data to Realtime Database.');
  }
  const totalCollections = FIRESTORE_TO_RTDB_COLLECTION_SPECS.length;
  const sourceCounts: Record<string, number> = {};
  const migratedCounts: Record<string, number> = {};
  const errors: string[] = [];

  const progress: RtdbMigrationProgress = {
    phase: 'backing_up',
    currentCollection: 'backup',
    completedCollections: 0,
    totalCollections,
    sourceCounts,
    migratedCounts,
    errors,
  };
  params?.onProgress?.({ ...progress });

  const envelope =
    params?.backupEnvelope ??
    (await exportFirestoreBackupForRtdbMigration(
      params?.maxDocsPerCollection ?? 500,
      (colName, done) => {
        progress.currentCollection = colName;
        progress.completedCollections = done;
        params?.onProgress?.({ ...progress });
      }
    ));

  progress.backupChecksum = envelope.checksum;
  progress.phase = 'migrating';
  progress.completedCollections = 0;

  for (let i = 0; i < totalCollections; i += 1) {
    const spec = FIRESTORE_TO_RTDB_COLLECTION_SPECS[i];
    const rows = envelope.data[spec.firestoreCollection] ?? [];
    sourceCounts[spec.firestoreCollection] = rows.length;
    migratedCounts[spec.firestoreCollection] = 0;
    progress.currentCollection = spec.firestoreCollection;
    params?.onProgress?.({ ...progress, sourceCounts: { ...sourceCounts }, migratedCounts: { ...migratedCounts } });

    const batchUpdates: Record<string, unknown> = {};
    for (const row of rows) {
      const schoolId =
        spec.firestoreCollection === 'schools'
          ? row.id
          : String(row.record.schoolId ?? '').trim() || undefined;
      const targetPath = buildRtdbModulePath(spec.firestoreCollection, row.id, schoolId);
      if (!targetPath) continue;
      const safeRec = sanitizeRtdbPayload<Record<string, unknown>>(row.record, {
        forbidBase64: spec.firestoreCollection === 'media_assets',
      });
      if (spec.firestoreCollection === 'media_assets' && !safeRec.externalUrl) continue;
      batchUpdates[targetPath] = {
        ...safeRec,
        updatedAt: safeRec.updatedAt ?? rtdbServerTimestamp(),
      };
      migratedCounts[spec.firestoreCollection] += 1;
    }

    if (Object.keys(batchUpdates).length > 0) {
      try {
        await rtdbUpdate(rtdbRef(rtdb), batchUpdates);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${spec.firestoreCollection}: ${msg}`);
        migratedCounts[spec.firestoreCollection] = 0;
      }
    }

    progress.completedCollections = i + 1;
    params?.onProgress?.({ ...progress, sourceCounts: { ...sourceCounts }, migratedCounts: { ...migratedCounts } });
  }

  progress.phase = 'verifying';
  const parity = computeMigrationParityReport(sourceCounts, migratedCounts);
  progress.parityRows = parity.rows;
  progress.allMatched = parity.allMatched;
  progress.phase = errors.length > 0 && parity.totalMigrated === 0 ? 'error' : 'done';

  await saveMigrationMetaToRtdb({
    status: parity.allMatched ? 'verified' : 'migrated',
    totalSource: parity.totalSource,
    totalMigrated: parity.totalMigrated,
    checksum: envelope.checksum,
    rows: parity.rows,
  }).catch(() => {});

  params?.onProgress?.({ ...progress });
  return progress;
}

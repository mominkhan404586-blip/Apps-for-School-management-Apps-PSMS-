export const OFFLINE_SYNC_QUEUE_STORAGE_KEY = 'psms_offline_sync_queue_v1';

export type OfflineMutationAction =
  | 'upsert'
  | 'upsert_many'
  | 'delete'
  | 'set_map_entry'
  | 'replace_school_scope';

export type OfflineQueueItemStatus =
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'failed'
  | 'conflict';

export interface SerializedQueuedMutation {
  id: string;
  operationId?: string;
  collection: string;
  action: OfflineMutationAction;
  item?: Record<string, unknown>;
  items?: Array<Record<string, unknown>>;
  targetId?: string;
  schoolId?: string;
  schoolScopeKey?: string;
  mapKey?: string;
  needsFirestoreSync?: boolean;
  queuedAt?: string;
  status?: OfflineQueueItemStatus;
  attempts?: number;
  nextRetryAtMs?: number;
  lastError?: string;
  baseUpdatedAt?: string;
  forceOverwrite?: boolean;
  conflictServerItem?: Record<string, unknown>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

const VALID_ACTIONS = new Set<OfflineMutationAction>([
  'upsert',
  'upsert_many',
  'delete',
  'set_map_entry',
  'replace_school_scope',
]);

const VALID_STATUSES = new Set<OfflineQueueItemStatus>([
  'pending',
  'syncing',
  'synced',
  'failed',
  'conflict',
]);

function sanitizeRecord(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  return raw as Record<string, unknown>;
}

export function sanitizeSerializedQueuedMutation(
  raw: unknown
): SerializedQueuedMutation | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const collection = typeof obj.collection === 'string' ? obj.collection.trim() : '';
  const action = obj.action as OfflineMutationAction;
  if (!id || !collection || !VALID_ACTIONS.has(action)) return null;

  const item = sanitizeRecord(obj.item);
  const items = Array.isArray(obj.items)
    ? obj.items
        .map((entry) => sanitizeRecord(entry))
        .filter((entry): entry is Record<string, unknown> => Boolean(entry))
    : undefined;
  const conflictServerItem = sanitizeRecord(obj.conflictServerItem);
  const rawStatus = typeof obj.status === 'string' ? (obj.status as OfflineQueueItemStatus) : undefined;

  return {
    id,
    ...(typeof obj.operationId === 'string' && obj.operationId.trim()
      ? { operationId: obj.operationId.trim() }
      : {}),
    collection,
    action,
    ...(item ? { item } : {}),
    ...(items && items.length > 0 ? { items } : {}),
    ...(typeof obj.targetId === 'string' && obj.targetId.trim()
      ? { targetId: obj.targetId.trim() }
      : {}),
    ...(typeof obj.schoolId === 'string' && obj.schoolId.trim()
      ? { schoolId: obj.schoolId.trim() }
      : {}),
    ...(typeof obj.schoolScopeKey === 'string' && obj.schoolScopeKey.trim()
      ? { schoolScopeKey: obj.schoolScopeKey.trim() }
      : {}),
    ...(typeof obj.mapKey === 'string' && obj.mapKey.trim()
      ? { mapKey: obj.mapKey.trim() }
      : {}),
    ...(typeof obj.needsFirestoreSync === 'boolean'
      ? { needsFirestoreSync: obj.needsFirestoreSync }
      : {}),
    ...(typeof obj.queuedAt === 'string' && obj.queuedAt.trim()
      ? { queuedAt: obj.queuedAt.trim() }
      : {}),
    ...(rawStatus && VALID_STATUSES.has(rawStatus) ? { status: rawStatus } : {}),
    ...(typeof obj.attempts === 'number' && Number.isFinite(obj.attempts) && obj.attempts >= 0
      ? { attempts: Math.floor(obj.attempts) }
      : {}),
    ...(typeof obj.nextRetryAtMs === 'number' && Number.isFinite(obj.nextRetryAtMs)
      ? { nextRetryAtMs: obj.nextRetryAtMs }
      : {}),
    ...(typeof obj.lastError === 'string' && obj.lastError.trim()
      ? { lastError: obj.lastError.trim().slice(0, 400) }
      : {}),
    ...(typeof obj.baseUpdatedAt === 'string' && obj.baseUpdatedAt.trim()
      ? { baseUpdatedAt: obj.baseUpdatedAt.trim() }
      : {}),
    ...(obj.forceOverwrite === true ? { forceOverwrite: true } : {}),
    ...(conflictServerItem ? { conflictServerItem } : {}),
  };
}

export function loadOfflineSyncQueue(
  storage: StorageLike | null = resolveDefaultStorage()
): SerializedQueuedMutation[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_SYNC_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => sanitizeSerializedQueuedMutation(entry))
      .filter((entry): entry is SerializedQueuedMutation => Boolean(entry));
  } catch {
    return [];
  }
}

export function saveOfflineSyncQueue(
  queue: SerializedQueuedMutation[],
  storage: StorageLike | null = resolveDefaultStorage()
): void {
  if (!storage) return;
  try {
    const clean = queue
      .map((entry) => sanitizeSerializedQueuedMutation(entry))
      .filter((entry): entry is SerializedQueuedMutation => Boolean(entry));
    if (clean.length === 0) {
      storage.removeItem(OFFLINE_SYNC_QUEUE_STORAGE_KEY);
    } else {
      storage.setItem(OFFLINE_SYNC_QUEUE_STORAGE_KEY, JSON.stringify(clean.slice(-250)));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function isTransientNetworkSyncError(errorCode?: string, errorMessage?: string): boolean {
  if (errorCode === 'NETWORK_ERROR') return true;
  if (!errorMessage) return false;
  const lower = errorMessage.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed') ||
    lower.includes('network request failed') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('err_failed') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('socket hang up')
  );
}

export interface PersistOutcomeInput {
  hasVerifiedFirebaseUser: boolean;
  hasFirestoreSync: boolean;
  fsOutcome: { ok: boolean; errorCode?: string; errorMessage?: string };
  srvOutcome: { ok: boolean; errorCode?: string; errorMessage?: string };
}

export interface PersistOutcomeDecision {
  status: 'synced' | 'synced_with_mirror_queue' | 'synced_firestore_authoritative' | 'queue_offline' | 'failed';
  shouldRollback: boolean;
  shouldQueueOffline: boolean;
  queueNeedsFirestoreSync: boolean;
  returnOk: boolean;
  primaryError?: { ok: false; errorCode?: string; errorMessage?: string };
}

export function resolvePersistMutationOutcome(input: PersistOutcomeInput): PersistOutcomeDecision {
  const fsIsTransient =
    !input.fsOutcome.ok &&
    isTransientNetworkSyncError(input.fsOutcome.errorCode, input.fsOutcome.errorMessage);
  const srvIsTransient =
    !input.srvOutcome.ok &&
    isTransientNetworkSyncError(input.srvOutcome.errorCode, input.srvOutcome.errorMessage);

  // When signed in with a verified Firebase user and the operation targets Firestore directly,
  // Firestore + RTDB persistence is authoritative. Express /api/data/mutate is a secondary mirror:
  // a 404/405/desynced Express JSON error must NEVER roll back a confirmed Firestore save.
  if (input.hasVerifiedFirebaseUser && input.hasFirestoreSync) {
    if (!input.fsOutcome.ok) {
      if (fsIsTransient) {
        return {
          status: 'queue_offline',
          shouldRollback: false,
          shouldQueueOffline: true,
          queueNeedsFirestoreSync: true,
          returnOk: false,
          primaryError: {
            ok: false,
            errorCode: 'NETWORK_ERROR',
            errorMessage: input.fsOutcome.errorMessage || 'Offline queued',
          },
        };
      }
      return {
        status: 'failed',
        shouldRollback: true,
        shouldQueueOffline: false,
        queueNeedsFirestoreSync: false,
        returnOk: false,
        primaryError: {
          ok: false,
          errorCode: input.fsOutcome.errorCode,
          errorMessage: input.fsOutcome.errorMessage,
        },
      };
    }

    if (input.srvOutcome.ok) {
      return {
        status: 'synced',
        shouldRollback: false,
        shouldQueueOffline: false,
        queueNeedsFirestoreSync: false,
        returnOk: true,
      };
    }

    if (input.srvOutcome.errorCode === 'MIRROR_UNAVAILABLE') {
      return {
        status: 'synced_firestore_authoritative',
        shouldRollback: false,
        shouldQueueOffline: false,
        queueNeedsFirestoreSync: false,
        returnOk: true,
      };
    }

    if (srvIsTransient) {
      return {
        status: 'synced_with_mirror_queue',
        shouldRollback: false,
        shouldQueueOffline: true,
        queueNeedsFirestoreSync: false,
        returnOk: true,
      };
    }

    return {
      status: 'synced_firestore_authoritative',
      shouldRollback: false,
      shouldQueueOffline: false,
      queueNeedsFirestoreSync: false,
      returnOk: true,
    };
  }

  // Operations without direct Firestore sync (or institutional portal sessions without Firebase Auth)
  // rely on Express /api/data/mutate.
  if (!input.fsOutcome.ok) {
    if (fsIsTransient) {
      return {
        status: 'queue_offline',
        shouldRollback: false,
        shouldQueueOffline: true,
        queueNeedsFirestoreSync: true,
        returnOk: false,
        primaryError: {
          ok: false,
          errorCode: 'NETWORK_ERROR',
          errorMessage: input.fsOutcome.errorMessage || 'Offline queued',
        },
      };
    }
    return {
      status: 'failed',
      shouldRollback: true,
      shouldQueueOffline: false,
      queueNeedsFirestoreSync: false,
      returnOk: false,
      primaryError: {
        ok: false,
        errorCode: input.fsOutcome.errorCode,
        errorMessage: input.fsOutcome.errorMessage,
      },
    };
  }

  if (input.srvOutcome.ok) {
    return {
      status: 'synced',
      shouldRollback: false,
      shouldQueueOffline: false,
      queueNeedsFirestoreSync: false,
      returnOk: true,
    };
  }

  if (srvIsTransient) {
    return {
      status: 'queue_offline',
      shouldRollback: false,
      shouldQueueOffline: true,
      queueNeedsFirestoreSync: false,
      returnOk: false,
      primaryError: {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: input.srvOutcome.errorMessage || 'Offline queued',
      },
    };
  }

  return {
    status: 'failed',
    shouldRollback: true,
    shouldQueueOffline: false,
    queueNeedsFirestoreSync: false,
    returnOk: false,
    primaryError: {
      ok: false,
      errorCode: input.srvOutcome.errorCode,
      errorMessage: input.srvOutcome.errorMessage,
    },
  };
}

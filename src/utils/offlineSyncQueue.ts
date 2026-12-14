export const OFFLINE_SYNC_QUEUE_STORAGE_KEY = 'psms_offline_sync_queue_v1';

export type OfflineMutationAction =
  | 'upsert'
  | 'upsert_many'
  | 'delete'
  | 'set_map_entry'
  | 'replace_school_scope';

export interface SerializedQueuedMutation {
  id: string;
  collection: string;
  action: OfflineMutationAction;
  item?: Record<string, unknown>;
  items?: Array<Record<string, unknown>>;
  targetId?: string;
  schoolId?: string;
  mapKey?: string;
  needsFirestoreSync?: boolean;
  queuedAt?: string;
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

  return {
    id,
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
    ...(typeof obj.mapKey === 'string' && obj.mapKey.trim()
      ? { mapKey: obj.mapKey.trim() }
      : {}),
    ...(typeof obj.needsFirestoreSync === 'boolean'
      ? { needsFirestoreSync: obj.needsFirestoreSync }
      : {}),
    ...(typeof obj.queuedAt === 'string' && obj.queuedAt.trim()
      ? { queuedAt: obj.queuedAt.trim() }
      : {}),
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
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('err_internet_disconnected')
  );
}

import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type FieldValue,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BdLocationDatabase,
  LocationLevelKey,
  LocationNode,
  LocationSyncHistoryEntry,
  LocationValidationAuditReport,
} from '../types';

export const LOCATION_COLLECTION_MAP: Record<LocationLevelKey, string> = {
  divisions: 'locations_divisions',
  districts: 'locations_districts',
  upazilas: 'locations_upazilas',
  unions: 'locations_unions',
  villages: 'locations_villages',
  cities: 'locations_cities',
  wards: 'locations_wards',
};

export const LOCATION_SYNC_LEVEL_ORDER: LocationLevelKey[] = [
  'divisions',
  'districts',
  'upazilas',
  'cities',
  'wards',
  'unions',
  'villages',
];

export const LOCATION_SYNC_META_COLLECTION = 'locations_sync_meta';
export const LOCATION_SYNC_MANIFEST_DOC = 'manifest';
const RESUME_STATE_STORAGE_KEY = 'psms_bd_location_sync_resume_v1';
const SYNC_HISTORY_STORAGE_KEY = 'psms_bd_location_sync_history_v1';

export interface FirestoreSyncResumeCheckpoint {
  startedAt: string;
  levels: LocationLevelKey[];
  levelIndex: number;
  itemIndex: number;
  writtenCount: number;
  totalCount: number;
}

export interface LocationBatchSyncProgress {
  status: 'running' | 'paused' | 'completed' | 'error';
  currentLevel: LocationLevelKey | null;
  completedItems: number;
  totalItems: number;
  batchesCommitted: number;
  errors: string[];
  levelProgress: Partial<Record<LocationLevelKey, { written: number; total: number }>>;
}

export interface FirestoreBdLocationPayload {
  id: string;
  name_bn: string;
  name_en: string;
  location_type: NonNullable<LocationNode['locationType']>;
  parent_id: string | null;
  division_id: string | null;
  district_id: string | null;
  upazila_id: string | null;
  union_id: string | null;
  city_id: string | null;
  ward_id: string | null;
  official_code: string | null;
  postcode: string | null;
  lat: number | null;
  lon: number | null;
  area_sqkm: number | null;
  source: string;
  source_year: number;
  verification_status: 'verified' | 'unverified';
  verification_note: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  synced_at: FieldValue;
}

export interface FirestoreLocationSyncManifest {
  metaId: string;
  pipelineVersion: string;
  referenceStandard: string;
  sourceYear: number;
  counts: Record<string, number>;
  verificationBreakdown?: Record<string, unknown>;
  syncedByUid: string;
  status: 'idle' | 'syncing' | 'completed' | 'partial';
  createdAt?: unknown;
  updatedAt?: unknown;
}

const DEFAULT_TYPE_BY_LEVEL: Record<LocationLevelKey, NonNullable<LocationNode['locationType']>> = {
  divisions: 'division',
  districts: 'district',
  upazilas: 'upazila',
  unions: 'union',
  villages: 'village',
  cities: 'paurashava',
  wards: 'ward',
};

export function chunkArray<T>(items: T[], chunkSize = 400): T[][] {
  const safeSize = Math.max(1, Math.min(450, Math.floor(chunkSize)));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    out.push(items.slice(i, i + safeSize));
  }
  return out;
}

export function normalizeFirestoreSafeLocationId(rawId: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  return cleaned.slice(0, 128) || `loc-${Date.now()}`;
}

export function toFirestoreLocationRecord(
  node: LocationNode,
  level: LocationLevelKey
): FirestoreBdLocationPayload {
  const nowIso = new Date().toISOString();
  const id = normalizeFirestoreSafeLocationId(node.id);
  const nameEn = (node.nameEn || node.nameBn || id).trim().slice(0, 200);
  const nameBn = (node.nameBn || nameEn).trim().slice(0, 200);
  const locationType = node.locationType ?? DEFAULT_TYPE_BY_LEVEL[level];
  return {
    id,
    name_bn: nameBn,
    name_en: nameEn,
    location_type: locationType,
    parent_id: node.parentId ? normalizeFirestoreSafeLocationId(node.parentId) : null,
    division_id: node.divisionId ? normalizeFirestoreSafeLocationId(node.divisionId) : null,
    district_id: node.districtId ? normalizeFirestoreSafeLocationId(node.districtId) : null,
    upazila_id: node.upazilaId ? normalizeFirestoreSafeLocationId(node.upazilaId) : null,
    union_id: node.unionId ? normalizeFirestoreSafeLocationId(node.unionId) : null,
    city_id: node.cityId ? normalizeFirestoreSafeLocationId(node.cityId) : null,
    ward_id: node.wardId ? normalizeFirestoreSafeLocationId(node.wardId) : null,
    official_code: node.officialCode ? String(node.officialCode).trim().slice(0, 64) : null,
    postcode: node.postcode ? String(node.postcode).trim().slice(0, 16) : null,
    lat: typeof node.lat === 'number' && Number.isFinite(node.lat) ? node.lat : null,
    lon: typeof node.lon === 'number' && Number.isFinite(node.lon) ? node.lon : null,
    area_sqkm: typeof node.areaSqkm === 'number' && Number.isFinite(node.areaSqkm) ? node.areaSqkm : null,
    source: (node.source || 'BBS Statistical Yearbook 2024 & UN OCHA COD-AB').trim().slice(0, 200),
    source_year:
      typeof node.sourceYear === 'number' && node.sourceYear >= 2000 && node.sourceYear <= 2100
        ? Math.floor(node.sourceYear)
        : 2024,
    verification_status: node.verificationStatus === 'unverified' ? 'unverified' : 'verified',
    verification_note: node.verificationNote ? String(node.verificationNote).trim().slice(0, 200) : null,
    is_active: node.isActive !== false,
    created_at:
      typeof node.createdAt === 'string' && node.createdAt.length >= 10 ? node.createdAt.slice(0, 64) : nowIso,
    updated_at:
      typeof node.updatedAt === 'string' && node.updatedAt.length >= 10 ? node.updatedAt.slice(0, 64) : nowIso,
    synced_at: serverTimestamp(),
  };
}

export function createLocationBackupPayload(
  locationDb: BdLocationDatabase,
  auditReport?: LocationValidationAuditReport | null
): {
  backupVersion: string;
  exportedAt: string;
  counts: Record<LocationLevelKey, number>;
  auditReport: LocationValidationAuditReport | null;
  data: BdLocationDatabase;
} {
  return {
    backupVersion: '1.0',
    exportedAt: new Date().toISOString(),
    counts: {
      divisions: locationDb.divisions.length,
      districts: locationDb.districts.length,
      upazilas: locationDb.upazilas.length,
      unions: locationDb.unions.length,
      villages: locationDb.villages.length,
      cities: locationDb.cities.length,
      wards: locationDb.wards.length,
    },
    auditReport: auditReport ?? null,
    data: locationDb,
  };
}

export function loadLocationSyncResumeState(): FirestoreSyncResumeCheckpoint | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RESUME_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirestoreSyncResumeCheckpoint;
    if (
      parsed &&
      Array.isArray(parsed.levels) &&
      typeof parsed.levelIndex === 'number' &&
      typeof parsed.itemIndex === 'number'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocationSyncResumeState(checkpoint: FirestoreSyncResumeCheckpoint): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RESUME_STATE_STORAGE_KEY, JSON.stringify(checkpoint));
  } catch {
    // Non-blocking storage quota guard
  }
}

export function clearLocationSyncResumeState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RESUME_STATE_STORAGE_KEY);
  } catch {
    // Non-blocking
  }
}

export function getLocationSyncHistory(): LocationSyncHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SYNC_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendLocationSyncHistory(entry: LocationSyncHistoryEntry): LocationSyncHistoryEntry[] {
  const prev = getLocationSyncHistory();
  const next = [entry, ...prev].slice(0, 25);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SYNC_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Non-blocking
    }
  }
  return next;
}

export async function getFirestoreLocationCounts(): Promise<{
  counts: Record<LocationLevelKey, number>;
  manifest: FirestoreLocationSyncManifest | null;
  error?: string;
}> {
  const counts: Record<LocationLevelKey, number> = {
    divisions: 0,
    districts: 0,
    upazilas: 0,
    unions: 0,
    villages: 0,
    cities: 0,
    wards: 0,
  };
  try {
    await Promise.all(
      LOCATION_SYNC_LEVEL_ORDER.map(async (level) => {
        const colRef = collection(db, LOCATION_COLLECTION_MAP[level]);
        const snap = await getCountFromServer(colRef);
        counts[level] = snap.data().count;
      })
    );
    let manifest: FirestoreLocationSyncManifest | null = null;
    const manifestSnap = await getDoc(doc(db, LOCATION_SYNC_META_COLLECTION, LOCATION_SYNC_MANIFEST_DOC)).catch(
      () => null
    );
    if (manifestSnap && manifestSnap.exists()) {
      manifest = manifestSnap.data() as FirestoreLocationSyncManifest;
    }
    return { counts, manifest };
  } catch (err) {
    return {
      counts,
      manifest: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function fetchLocationsByParentFromFirestore(
  level: LocationLevelKey,
  parentId: string
): Promise<LocationNode[]> {
  const colName = LOCATION_COLLECTION_MAP[level];
  try {
    const q = query(collection(db, colName), where('parent_id', '==', parentId), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: String(raw.id || d.id),
          nameBn: String(raw.name_bn || raw.name_en || d.id),
          nameEn: String(raw.name_en || raw.name_bn || d.id),
          locationType: raw.location_type as LocationNode['locationType'],
          parentId: (raw.parent_id as string | null) ?? null,
          divisionId: (raw.division_id as string | undefined) ?? undefined,
          districtId: (raw.district_id as string | null) ?? null,
          upazilaId: (raw.upazila_id as string | null) ?? null,
          unionId: (raw.union_id as string | null) ?? null,
          cityId: (raw.city_id as string | null) ?? null,
          wardId: (raw.ward_id as string | null) ?? null,
          officialCode: (raw.official_code as string | undefined) ?? undefined,
          postcode: (raw.postcode as string | undefined) ?? undefined,
          lat: typeof raw.lat === 'number' ? raw.lat : undefined,
          lon: typeof raw.lon === 'number' ? raw.lon : undefined,
          areaSqkm: typeof raw.area_sqkm === 'number' ? raw.area_sqkm : undefined,
          source: typeof raw.source === 'string' ? raw.source : undefined,
          sourceYear: typeof raw.source_year === 'number' ? raw.source_year : undefined,
          verificationStatus:
            raw.verification_status === 'unverified' ? 'unverified' : 'verified',
          verificationNote: (raw.verification_note as string | undefined) ?? undefined,
          isActive: raw.is_active !== false,
        } satisfies LocationNode;
      })
      .filter((node) => node.isActive);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export async function upsertSingleLocationNodeInFirestore(
  level: LocationLevelKey,
  node: LocationNode
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Super Central Admin Firebase session is required to modify Firestore locations.');
  }
  const colName = LOCATION_COLLECTION_MAP[level];
  const payload = toFirestoreLocationRecord(node, level);
  try {
    await setDoc(doc(db, colName, payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${colName}/${payload.id}`);
  }
}

export async function syncLocationDatasetToFirestore(params: {
  locationDb: BdLocationDatabase;
  auditReport?: LocationValidationAuditReport | null;
  levels?: LocationLevelKey[];
  batchSize?: number;
  resumeFromCheckpoint?: boolean;
  onProgress?: (progress: LocationBatchSyncProgress) => void;
  abortSignal?: AbortSignal;
}): Promise<LocationBatchSyncProgress> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Super Central Admin Firebase login is required to run Firestore batch sync.');
  }

  const levels = params.levels && params.levels.length > 0 ? params.levels : LOCATION_SYNC_LEVEL_ORDER;
  const safeBatchSize = Math.max(50, Math.min(400, params.batchSize ?? 400));
  const resume = params.resumeFromCheckpoint ? loadLocationSyncResumeState() : null;

  const totalItems = levels.reduce((acc, lvl) => acc + params.locationDb[lvl].length, 0);
  const startLevelIndex = resume ? Math.max(0, Math.min(levels.length - 1, resume.levelIndex)) : 0;
  const startItemIndex = resume ? Math.max(0, resume.itemIndex) : 0;

  let completedItems = 0;
  const levelProgress: Partial<Record<LocationLevelKey, { written: number; total: number }>> = {};
  levels.forEach((lvl, idx) => {
    const total = params.locationDb[lvl].length;
    if (resume && idx < startLevelIndex) {
      completedItems += total;
      levelProgress[lvl] = { written: total, total };
    } else if (resume && idx === startLevelIndex) {
      const prevWritten = Math.min(total, startItemIndex);
      completedItems += prevWritten;
      levelProgress[lvl] = { written: prevWritten, total };
    } else {
      levelProgress[lvl] = { written: 0, total };
    }
  });

  const progress: LocationBatchSyncProgress = {
    status: 'running',
    currentLevel: levels[startLevelIndex] ?? null,
    completedItems,
    totalItems,
    batchesCommitted: 0,
    errors: [],
    levelProgress,
  };
  params.onProgress?.({ ...progress });

  const manifestRef = doc(db, LOCATION_SYNC_META_COLLECTION, LOCATION_SYNC_MANIFEST_DOC);
  const pipelineVersion = params.auditReport?.pipeline_version || '2026.12.1';
  const referenceStandard =
    params.auditReport?.reference_standard || 'BBS Statistical Yearbook 2024 & UN OCHA COD-AB BGD';

  const existingManifestSnap = await getDoc(manifestRef).catch(() => null);
  const createdAtField =
    existingManifestSnap && existingManifestSnap.exists()
      ? existingManifestSnap.data()?.createdAt ?? serverTimestamp()
      : serverTimestamp();

  const writeManifest = async (status: 'syncing' | 'completed' | 'partial') => {
    await setDoc(manifestRef, {
      metaId: LOCATION_SYNC_MANIFEST_DOC,
      pipelineVersion,
      referenceStandard,
      sourceYear: 2024,
      counts: {
        divisions: params.locationDb.divisions.length,
        districts: params.locationDb.districts.length,
        upazilas: params.locationDb.upazilas.length,
        unions: params.locationDb.unions.length,
        villages: params.locationDb.villages.length,
        cities: params.locationDb.cities.length,
        wards: params.locationDb.wards.length,
        syncedItems: progress.completedItems,
        totalItems,
      },
      verificationBreakdown: params.auditReport?.verification_breakdown ?? {},
      syncedByUid: user.uid,
      status,
      createdAt: createdAtField,
      updatedAt: serverTimestamp(),
    });
  };

  try {
    await writeManifest('syncing');

    for (let li = startLevelIndex; li < levels.length; li++) {
      const level = levels[li];
      const allItems = params.locationDb[level];
      const offset = li === startLevelIndex ? startItemIndex : 0;
      const colName = LOCATION_COLLECTION_MAP[level];
      progress.currentLevel = level;
      params.onProgress?.({ ...progress });

      for (let i = offset; i < allItems.length; i += safeBatchSize) {
        if (params.abortSignal?.aborted) {
          saveLocationSyncResumeState({
            startedAt: resume?.startedAt ?? new Date().toISOString(),
            levels,
            levelIndex: li,
            itemIndex: i,
            writtenCount: progress.completedItems,
            totalCount: totalItems,
          });
          progress.status = 'paused';
          await writeManifest('partial').catch(() => {});
          params.onProgress?.({ ...progress });
          return progress;
        }

        const chunk = allItems.slice(i, i + safeBatchSize);
        const batch = writeBatch(db);
        for (const node of chunk) {
          const rec = toFirestoreLocationRecord(node, level);
          batch.set(doc(db, colName, rec.id), rec);
        }
        await batch.commit();

        progress.batchesCommitted += 1;
        progress.completedItems += chunk.length;
        const nextOffset = i + chunk.length;
        levelProgress[level] = { written: nextOffset, total: allItems.length };

        saveLocationSyncResumeState({
          startedAt: resume?.startedAt ?? new Date().toISOString(),
          levels,
          levelIndex: nextOffset < allItems.length ? li : li + 1,
          itemIndex: nextOffset < allItems.length ? nextOffset : 0,
          writtenCount: progress.completedItems,
          totalCount: totalItems,
        });
        params.onProgress?.({ ...progress, levelProgress: { ...levelProgress } });
      }
    }

    clearLocationSyncResumeState();
    await writeManifest('completed');
    progress.status = 'completed';
    progress.currentLevel = null;
    appendLocationSyncHistory({
      id: `sync-${Date.now()}`,
      syncedAt: new Date().toISOString(),
      actorUid: user.uid,
      actorEmail: user.email || '',
      mode: resume ? 'resume_batch_sync' : 'full_batch_sync',
      pipelineVersion,
      counts: {
        divisions: params.locationDb.divisions.length,
        districts: params.locationDb.districts.length,
        upazilas: params.locationDb.upazilas.length,
        unions: params.locationDb.unions.length,
        villages: params.locationDb.villages.length,
        cities: params.locationDb.cities.length,
        wards: params.locationDb.wards.length,
      },
      status: 'completed',
    });
    params.onProgress?.({ ...progress });
    return progress;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    progress.status = 'error';
    progress.errors = [...progress.errors, msg];
    await writeManifest('partial').catch(() => {});
    appendLocationSyncHistory({
      id: `sync-${Date.now()}`,
      syncedAt: new Date().toISOString(),
      actorUid: user.uid,
      actorEmail: user.email || '',
      mode: 'full_batch_sync',
      pipelineVersion,
      counts: { synced: progress.completedItems, total: totalItems },
      status: 'error',
      note: msg.slice(0, 200),
    });
    params.onProgress?.({ ...progress });
    return progress;
  }
}

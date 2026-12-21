import type {
  AddressAreaMode,
  AddressSelection,
  BdLocationDatabase,
  BdLocationDatasetBundle,
  BdLocationType,
  BdPostcodeRecord,
  Language,
  LocationNode,
  LocationSyncHistoryEntry,
  LocationValidationAuditReport,
} from '../types';
import { INITIAL_BD_LOCATIONS } from '../config/bdLocations';

export const BD_LOCATION_HISTORY_STORAGE_KEY = 'psms_bd_location_sync_history_v1';
export const BD_LOCATION_OVERRIDES_STORAGE_KEY = 'psms_bd_location_overrides_v1';
const BD_LOCATION_IDB_NAME = 'psms_bd_locations_store';
const BD_LOCATION_IDB_STORE = 'bundles';
const BD_LOCATION_IDB_KEY = 'official_bd_v2024';

export interface RawPipelineLocationRecord {
  id: string;
  name_bn: string;
  name_en: string;
  location_type: BdLocationType;
  parent_id: string | null;
  division_id: string;
  district_id: string | null;
  upazila_id: string | null;
  union_id: string | null;
  city_id?: string | null;
  ward_id?: string | null;
  official_code?: string;
  postcode?: string;
  lat?: number;
  lon?: number;
  area_sqkm?: number;
  source?: string;
  source_year?: number;
  verification_status?: 'verified' | 'unverified';
  verification_note?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LocationOverrideEntry {
  level: keyof BdLocationDatabase;
  node: LocationNode;
  action: 'upsert' | 'toggle';
  updatedAt: string;
  updatedBy: string;
}

export interface ClientLocationAuditSummary {
  counts: {
    divisions: number;
    districts: number;
    upazilas: number;
    unions: number;
    villages: number;
    cityCorporations: number;
    paurashavas: number;
    metroThanas: number;
    wards: number;
    verifiedTotal: number;
    unverifiedTotal: number;
  };
  referenceCounts: {
    divisions: number;
    districts: number;
    upazilas: number;
    unionsBbs2024: number;
    cityCorporations: number;
  };
  duplicateIds: Array<{ level: string; id: string; nameEn: string }>;
  duplicateOfficialCodes: Array<{ level: string; officialCode: string; id: string }>;
  orphanParents: Array<{ level: string; id: string; nameEn: string; parentId: string | null }>;
  missingBanglaLabels: Array<{ level: string; id: string; nameEn: string }>;
  encodingIssues: Array<{ level: string; id: string; nameEn: string; nameBn: string }>;
  unionsMissingVillagesCount: number;
}

/**
 * Legacy seed ID -> official BBS P-code ID mapping so saved schools/teachers/students/parents
 * from earlier app versions stay 100% compatible with the full official hierarchy.
 */
export const LEGACY_LOCATION_ID_MAP: Record<string, string> = {
  // Divisions
  'div-bar': 'div-bd10',
  'div-ctg': 'div-bd20',
  'div-dhk': 'div-bd30',
  'div-khl': 'div-bd40',
  'div-mym': 'div-bd45',
  'div-raj': 'div-bd50',
  'div-rng': 'div-bd55',
  'div-syl': 'div-bd60',
  // Districts
  'dist-bar': 'dist-bd1006',
  'dist-ctg': 'dist-bd2015',
  'dist-cox': 'dist-bd2022',
  'dist-dhk': 'dist-bd3026',
  'dist-gaz': 'dist-bd3033',
  'dist-nar': 'dist-bd3068',
  'dist-khl': 'dist-bd4047',
  'dist-mym': 'dist-bd4561',
  'dist-raj': 'dist-bd5081',
  'dist-bog': 'dist-bd5010',
  'dist-rng': 'dist-bd5585',
  'dist-syl': 'dist-bd6091',
  // Upazilas (rural / sadar legacy IDs)
  'upz-savar': 'upz-bd30260072',
  'upz-gaz-sadar': 'upz-bd30330030',
  'upz-raipura': 'upz-bd30680064',
  'upz-bar-sadar': 'upz-bd10060051',
  'upz-syl-sadar': 'upz-bd60910062',
  'upz-rng-sadar': 'upz-bd55850049',
  'upz-mym-sadar': 'upz-bd45610052',
  // Legacy metro thana / ward-like entries mapped to official metro thana / city corp
  'upz-mirpur': 'city-thana-bd30260048',
  'upz-dhanmondi': 'city-thana-bd30260016',
  'upz-uttara': 'city-thana-bd30260095',
  'upz-kotwali': 'city-thana-bd20150041',
  'upz-panchlaish': 'city-thana-bd20150057',
  'upz-boalia': 'city-thana-bd50810022',
  'upz-sonadanga': 'city-thana-bd40470085',
};

export function normalizePipelineLocationRecord(raw: RawPipelineLocationRecord): LocationNode {
  return {
    id: raw.id,
    parentId: raw.parent_id ?? null,
    nameBn: (raw.name_bn || raw.name_en || '').trim(),
    nameEn: (raw.name_en || raw.name_bn || '').trim(),
    isActive: raw.is_active !== false,
    locationType: raw.location_type,
    officialCode: raw.official_code,
    divisionId: raw.division_id,
    districtId: raw.district_id ?? null,
    upazilaId: raw.upazila_id ?? null,
    unionId: raw.union_id ?? null,
    cityId: raw.city_id ?? null,
    wardId: raw.ward_id ?? null,
    postcode: raw.postcode,
    lat: raw.lat,
    lon: raw.lon,
    areaSqkm: raw.area_sqkm,
    source: raw.source,
    sourceYear: raw.source_year,
    verificationStatus: raw.verification_status,
    verificationNote: raw.verification_note,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

export function toPipelineLocationRecord(
  node: LocationNode,
  fallbackType: BdLocationType
): RawPipelineLocationRecord {
  const nowIso = new Date().toISOString();
  return {
    id: node.id,
    name_bn: node.nameBn,
    name_en: node.nameEn,
    location_type: node.locationType ?? fallbackType,
    parent_id: node.parentId ?? null,
    division_id: node.divisionId ?? (fallbackType === 'division' ? node.id : ''),
    district_id: node.districtId ?? (fallbackType === 'district' ? node.id : null),
    upazila_id: node.upazilaId ?? (fallbackType === 'upazila' ? node.id : null),
    union_id: node.unionId ?? (fallbackType === 'union' ? node.id : null),
    city_id: node.cityId ?? null,
    ward_id: node.wardId ?? null,
    official_code: node.officialCode,
    postcode: node.postcode,
    lat: node.lat,
    lon: node.lon,
    area_sqkm: node.areaSqkm,
    source: node.source ?? 'PSMS Admin Registry',
    source_year: node.sourceYear ?? 2024,
    verification_status: node.verificationStatus ?? 'unverified',
    verification_note: node.verificationNote,
    is_active: node.isActive,
    created_at: node.createdAt ?? nowIso,
    updated_at: node.updatedAt ?? nowIso,
  };
}

export function resolveCanonicalId(id: string): string {
  const trimmed = (id || '').trim();
  if (!trimmed) return '';
  return LEGACY_LOCATION_ID_MAP[trimmed] || trimmed;
}

function sortNodes(nodes: LocationNode[], lang: Language = 'bn'): LocationNode[] {
  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  return [...nodes].sort((a, b) => {
    const primaryA = (lang === 'bn' ? a.nameBn || a.nameEn : a.nameEn || a.nameBn).trim();
    const primaryB = (lang === 'bn' ? b.nameBn || b.nameEn : b.nameEn || b.nameBn).trim();
    return primaryA.localeCompare(primaryB, locale, { sensitivity: 'base' });
  });
}

export function searchLocationNodes(
  nodes: LocationNode[],
  query: string,
  lang: Language = 'bn',
  includeInactive = false
): LocationNode[] {
  const activePool = includeInactive ? nodes : nodes.filter((n) => n.isActive);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? activePool.filter((n) => {
        const bn = n.nameBn.toLowerCase();
        const en = n.nameEn.toLowerCase();
        const code = (n.officialCode || '').toLowerCase();
        const pc = (n.postcode || '').toLowerCase();
        return bn.includes(q) || en.includes(q) || code.includes(q) || pc.includes(q);
      })
    : activePool;
  return sortNodes(filtered, lang);
}

export function getActiveDivisions(db: BdLocationDatabase, lang: Language = 'bn'): LocationNode[] {
  return sortNodes(
    db.divisions.filter((d) => d.isActive),
    lang
  );
}

function matchesCanonicalRef(
  candidate: string | null | undefined,
  rawTarget: string,
  canonTarget: string
): boolean {
  if (!candidate) return false;
  return (
    candidate === rawTarget ||
    candidate === canonTarget ||
    resolveCanonicalId(candidate) === canonTarget
  );
}

export function getDistrictsByDivision(
  db: BdLocationDatabase,
  divisionId: string,
  lang: Language = 'bn'
): LocationNode[] {
  const canonDivId = resolveCanonicalId(divisionId);
  if (!canonDivId) return [];
  return sortNodes(
    db.districts.filter(
      (d) =>
        d.isActive &&
        (matchesCanonicalRef(d.parentId, divisionId, canonDivId) ||
          matchesCanonicalRef(d.divisionId, divisionId, canonDivId))
    ),
    lang
  );
}

/**
 * Strictly returns administrative Upazilas (495 reference) belonging to the given District.
 * Metropolitan police stations (Thanas) live in db.cities (`locationType === 'metro_thana'`)
 * and are kept strictly separate.
 */
export function getUpazilasByDistrict(
  db: BdLocationDatabase,
  districtId: string,
  lang: Language = 'bn'
): LocationNode[] {
  const canonDistId = resolveCanonicalId(districtId);
  if (!canonDistId) return [];
  return sortNodes(
    db.upazilas.filter(
      (u) =>
        u.isActive &&
        u.locationType !== 'metro_thana' &&
        (matchesCanonicalRef(u.parentId, districtId, canonDistId) ||
          matchesCanonicalRef(u.districtId, districtId, canonDistId))
    ),
    lang
  );
}

export function getCityCorporationsByDistrict(
  db: BdLocationDatabase,
  districtId: string,
  lang: Language = 'bn'
): LocationNode[] {
  const canonDistId = resolveCanonicalId(districtId);
  if (!canonDistId) return [];
  return sortNodes(
    (db.cities || []).filter(
      (c) =>
        c.isActive &&
        c.locationType === 'city_corporation' &&
        (matchesCanonicalRef(c.parentId, districtId, canonDistId) ||
          matchesCanonicalRef(c.districtId, districtId, canonDistId))
    ),
    lang
  );
}

export function getMetroThanasByCityCorp(
  db: BdLocationDatabase,
  cityCorporationId: string,
  lang: Language = 'bn'
): LocationNode[] {
  if (!cityCorporationId) return [];
  return sortNodes(
    (db.cities || []).filter(
      (c) => c.isActive && c.locationType === 'metro_thana' && c.parentId === cityCorporationId
    ),
    lang
  );
}

export function getPaurashavasByUpazilaOrDistrict(
  db: BdLocationDatabase,
  upazilaId: string,
  districtId: string,
  lang: Language = 'bn'
): LocationNode[] {
  const canonUpzId = resolveCanonicalId(upazilaId);
  const canonDistId = resolveCanonicalId(districtId);
  return sortNodes(
    (db.cities || []).filter((c) => {
      if (!c.isActive || c.locationType !== 'paurashava') return false;
      if (canonUpzId) {
        return (
          matchesCanonicalRef(c.parentId, upazilaId, canonUpzId) ||
          matchesCanonicalRef(c.upazilaId, upazilaId, canonUpzId)
        );
      }
      if (canonDistId) {
        return matchesCanonicalRef(c.districtId, districtId, canonDistId);
      }
      return false;
    }),
    lang
  );
}

export function getUnionsByUpazila(
  db: BdLocationDatabase,
  upazilaId: string,
  lang: Language = 'bn'
): LocationNode[] {
  const canonUpzId = resolveCanonicalId(upazilaId);
  if (!canonUpzId) return [];
  return sortNodes(
    db.unions.filter(
      (u) =>
        u.isActive &&
        (matchesCanonicalRef(u.parentId, upazilaId, canonUpzId) ||
          matchesCanonicalRef(u.upazilaId, upazilaId, canonUpzId))
    ),
    lang
  );
}

export function getWardsByUrbanParent(
  db: BdLocationDatabase,
  parentId: string,
  lang: Language = 'bn'
): LocationNode[] {
  if (!parentId) return [];
  return sortNodes(
    (db.wards || []).filter(
      (w) => w.isActive && (w.parentId === parentId || w.cityId === parentId || w.upazilaId === parentId)
    ),
    lang
  );
}

export function getVillagesByParent(
  db: BdLocationDatabase,
  parentId: string,
  lang: Language = 'bn'
): LocationNode[] {
  const canonParentId = resolveCanonicalId(parentId);
  if (!canonParentId) return [];
  return sortNodes(
    db.villages.filter(
      (v) =>
        v.isActive &&
        (matchesCanonicalRef(v.parentId, parentId, canonParentId) ||
          matchesCanonicalRef(v.unionId, parentId, canonParentId) ||
          matchesCanonicalRef(v.wardId, parentId, canonParentId))
    ),
    lang
  );
}

export function getPostcodesForSelection(
  postcodes: BdPostcodeRecord[],
  opts: { districtId?: string; upazilaId?: string; cityId?: string }
): BdPostcodeRecord[] {
  const canonDist = resolveCanonicalId(opts.districtId || '');
  const canonUpz = resolveCanonicalId(opts.upazilaId || '');
  return postcodes
    .filter((p) => {
      if (opts.cityId && p.city_id === opts.cityId) return true;
      if (canonUpz && p.upazila_id === canonUpz) return true;
      if (!opts.cityId && !canonUpz && canonDist && p.district_id === canonDist) return true;
      return false;
    })
    .sort((a, b) => a.postcode.localeCompare(b.postcode));
}

export function formatFullBdAddress(selection: Partial<AddressSelection>, lang: Language = 'bn'): string {
  if (selection.addressSource === 'MANUAL') {
    const parts = [
      selection.villageName,
      selection.unionName || selection.wardName,
      selection.upazilaName || selection.metroThanaName || selection.cityCorporationName,
      selection.districtName,
      selection.divisionName,
    ]
      .map((s) => (s || '').trim())
      .filter(Boolean);
    const customLine = (selection.fullAddress || '').trim();
    if (customLine && parts.length > 0 && !customLine.includes(parts[0])) {
      return `${customLine}, ${parts.join(', ')}`;
    }
    return customLine || parts.join(', ');
  }

  const mode: AddressAreaMode = selection.areaMode || 'rural';
  const orderedParts: string[] = [];
  if (selection.villageName) orderedParts.push(selection.villageName);
  if (mode === 'city_corporation') {
    if (selection.wardName) orderedParts.push(selection.wardName);
    if (selection.metroThanaName) orderedParts.push(selection.metroThanaName);
    if (selection.cityCorporationName) orderedParts.push(selection.cityCorporationName);
  } else if (mode === 'paurashava') {
    if (selection.wardName) orderedParts.push(selection.wardName);
    if (selection.paurashavaName) orderedParts.push(selection.paurashavaName);
    if (selection.upazilaName) orderedParts.push(selection.upazilaName);
  } else {
    if (selection.unionName) orderedParts.push(selection.unionName);
    if (selection.upazilaName) orderedParts.push(selection.upazilaName);
  }
  if (selection.districtName) orderedParts.push(selection.districtName);
  if (selection.divisionName) orderedParts.push(selection.divisionName);
  if (selection.postcode) {
    orderedParts.push(lang === 'bn' ? `পোস্টকোড: ${selection.postcode}` : `Post: ${selection.postcode}`);
  }
  const deduped: string[] = [];
  for (const part of orderedParts) {
    const clean = part.trim();
    if (clean && !deduped.includes(clean)) deduped.push(clean);
  }
  return deduped.join(', ');
}

export function resolveAddressSelectionToCanonical(
  selection: AddressSelection,
  db: BdLocationDatabase
): AddressSelection {
  if (selection.addressSource === 'MANUAL') return selection;
  const divId = resolveCanonicalId(selection.divisionId);
  const distId = resolveCanonicalId(selection.districtId);
  const upzId = resolveCanonicalId(selection.upazilaId);
  const uniId = resolveCanonicalId(selection.unionId);
  const vilId = resolveCanonicalId(selection.villageId);

  const div =
    db.divisions.find((d) => d.id === divId) ||
    db.divisions.find(
      (d) =>
        d.nameEn.toLowerCase() === selection.divisionName.trim().toLowerCase() ||
        d.nameBn === selection.divisionName.trim()
    );
  const dist =
    db.districts.find((d) => d.id === distId) ||
    db.districts.find(
      (d) =>
        (!div || d.parentId === div.id) &&
        (d.nameEn.toLowerCase() === selection.districtName.trim().toLowerCase() ||
          d.nameBn === selection.districtName.trim())
    );
  const upz =
    db.upazilas.find((u) => u.id === upzId) ||
    db.upazilas.find(
      (u) =>
        (!dist || u.parentId === dist.id) &&
        (u.nameEn.toLowerCase() === selection.upazilaName.trim().toLowerCase() ||
          u.nameBn === selection.upazilaName.trim())
    );
  const uni =
    db.unions.find((u) => u.id === uniId) ||
    db.unions.find(
      (u) =>
        (!upz || u.parentId === upz.id) &&
        (u.nameEn.toLowerCase() === selection.unionName.trim().toLowerCase() ||
          u.nameBn === selection.unionName.trim())
    );
  const vil =
    db.villages.find((v) => v.id === vilId) ||
    db.villages.find(
      (v) =>
        (!uni || v.parentId === uni.id) &&
        (v.nameEn.toLowerCase() === selection.villageName.trim().toLowerCase() ||
          v.nameBn === selection.villageName.trim())
    );

  return {
    ...selection,
    divisionId: div?.id || selection.divisionId,
    districtId: dist?.id || selection.districtId,
    upazilaId: upz?.id || selection.upazilaId,
    unionId: uni?.id || selection.unionId,
    villageId: vil?.id || selection.villageId,
  };
}

export function loadSavedLocationOverrides(): LocationOverrideEntry[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BD_LOCATION_OVERRIDES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocationOverrideEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveLocationOverride(entry: LocationOverrideEntry): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const current = loadSavedLocationOverrides();
    const filtered = current.filter(
      (item) => !(item.level === entry.level && item.node.id === entry.node.id)
    );
    localStorage.setItem(
      BD_LOCATION_OVERRIDES_STORAGE_KEY,
      JSON.stringify([entry, ...filtered].slice(0, 500))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function applyLocationOverrides(
  db: BdLocationDatabase,
  overrides: LocationOverrideEntry[]
): BdLocationDatabase {
  if (!overrides.length) return db;
  const next: BdLocationDatabase = {
    divisions: [...db.divisions],
    districts: [...db.districts],
    upazilas: [...db.upazilas],
    unions: [...db.unions],
    villages: [...db.villages],
    cities: [...db.cities],
    wards: [...db.wards],
  };
  for (const ov of overrides) {
    const list = next[ov.level];
    const idx = list.findIndex((item) => item.id === ov.node.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...ov.node };
    } else {
      list.unshift(ov.node);
    }
  }
  return next;
}

export function loadLocationSyncHistory(): LocationSyncHistoryEntry[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BD_LOCATION_HISTORY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocationSyncHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendLocationSyncHistory(entry: LocationSyncHistoryEntry): LocationSyncHistoryEntry[] {
  const prev = loadLocationSyncHistory();
  const next = [entry, ...prev].slice(0, 40);
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(BD_LOCATION_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

async function openLocationIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(BD_LOCATION_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BD_LOCATION_IDB_STORE)) {
          db.createObjectStore(BD_LOCATION_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadLocationBundleFromIndexedDb(): Promise<BdLocationDatasetBundle | null> {
  const idb = await openLocationIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(BD_LOCATION_IDB_STORE, 'readonly');
      const store = tx.objectStore(BD_LOCATION_IDB_STORE);
      const req = store.get(BD_LOCATION_IDB_KEY);
      req.onsuccess = () => resolve((req.result as BdLocationDatasetBundle | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocationBundleToIndexedDb(bundle: BdLocationDatasetBundle): Promise<void> {
  const idb = await openLocationIdb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(BD_LOCATION_IDB_STORE, 'readwrite');
      const store = tx.objectStore(BD_LOCATION_IDB_STORE);
      store.put(bundle, BD_LOCATION_IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function loadCompleteBangladeshLocations(options?: {
  forceNetworkRefresh?: boolean;
  basePath?: string;
}): Promise<BdLocationDatasetBundle> {
  const overrides = loadSavedLocationOverrides();
  const runtimeBase =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const defaultBasePath = `${runtimeBase.endsWith('/') ? runtimeBase : `${runtimeBase}/`}data/bd-locations`;
  const baseUrl = (options?.basePath || defaultBasePath).replace(/\/$/, '');

  if (!options?.forceNetworkRefresh) {
    const cached = await loadLocationBundleFromIndexedDb();
    if (cached && cached.db.divisions.length >= 8 && cached.db.upazilas.length >= 490) {
      return {
        ...cached,
        db: applyLocationOverrides(cached.db, overrides),
        loadedSource: 'indexeddb_cache',
      };
    }
  }

  const [rawDivs, rawDists, rawUpzs, rawUnis, rawCities, rawWards, rawVils, rawPostcodes, auditReport] =
    await Promise.all([
      fetchJsonSafe<RawPipelineLocationRecord[]>(`${baseUrl}/divisions.json`),
      fetchJsonSafe<RawPipelineLocationRecord[]>(`${baseUrl}/districts.json`),
      fetchJsonSafe<RawPipelineLocationRecord[]>(`${baseUrl}/upazilas.json`),
      fetchJsonSafe<RawPipelineLocationRecord[]>(`${baseUrl}/unions.json`),
      fetchJsonSafe<RawPipelineLocationRecord[]>(`${baseUrl}/cities.json`),
      fetchJsonSafe<RawPipelineLocationRecord[]>(`${baseUrl}/wards.json`),
      fetchJsonSafe<RawPipelineLocationRecord[]>(`${baseUrl}/villages.json`),
      fetchJsonSafe<BdPostcodeRecord[]>(`${baseUrl}/postcodes.json`),
      fetchJsonSafe<LocationValidationAuditReport>(`${baseUrl}/validation_audit_report.json`),
    ]);

  if (rawDivs?.length && rawDists?.length && rawUpzs?.length) {
    const baseDb: BdLocationDatabase = {
      divisions: rawDivs.map(normalizePipelineLocationRecord),
      districts: rawDists.map(normalizePipelineLocationRecord),
      upazilas: rawUpzs.map(normalizePipelineLocationRecord),
      unions: (rawUnis ?? []).map(normalizePipelineLocationRecord),
      cities: (rawCities ?? []).map(normalizePipelineLocationRecord),
      wards: (rawWards ?? []).map(normalizePipelineLocationRecord),
      villages: (rawVils ?? []).map(normalizePipelineLocationRecord),
    };
    const bundle: BdLocationDatasetBundle = {
      db: baseDb,
      postcodes: rawPostcodes ?? [],
      auditReport: auditReport ?? null,
      loadedSource: 'official_json',
      loadedAt: new Date().toISOString(),
    };
    await saveLocationBundleToIndexedDb(bundle);
    return {
      ...bundle,
      db: applyLocationOverrides(baseDb, overrides),
    };
  }

  const cachedFallback = await loadLocationBundleFromIndexedDb();
  if (cachedFallback) {
    return {
      ...cachedFallback,
      db: applyLocationOverrides(cachedFallback.db, overrides),
      loadedSource: 'indexeddb_cache',
    };
  }

  return {
    db: applyLocationOverrides(INITIAL_BD_LOCATIONS, overrides),
    postcodes: [],
    auditReport: null,
    loadedSource: 'static_seed',
    loadedAt: new Date().toISOString(),
  };
}

export function runClientLocationAudit(db: BdLocationDatabase): ClientLocationAuditSummary {
  const duplicateIds: ClientLocationAuditSummary['duplicateIds'] = [];
  const duplicateOfficialCodes: ClientLocationAuditSummary['duplicateOfficialCodes'] = [];
  const orphanParents: ClientLocationAuditSummary['orphanParents'] = [];
  const missingBanglaLabels: ClientLocationAuditSummary['missingBanglaLabels'] = [];
  const encodingIssues: ClientLocationAuditSummary['encodingIssues'] = [];

  const divSet = new Set(db.divisions.map((d) => d.id));
  const distSet = new Set(db.districts.map((d) => d.id));
  const upzSet = new Set(db.upazilas.map((u) => u.id));
  const uniSet = new Set(db.unions.map((u) => u.id));
  const citySet = new Set((db.cities || []).map((c) => c.id));
  const wardSet = new Set((db.wards || []).map((w) => w.id));

  const validParentLookup: Record<keyof BdLocationDatabase, Set<string> | null> = {
    divisions: null,
    districts: divSet,
    upazilas: distSet,
    unions: new Set([...upzSet, ...citySet, ...distSet]),
    cities: new Set([...distSet, ...upzSet, ...citySet]),
    wards: new Set([...citySet, ...upzSet, ...distSet]),
    villages: new Set([...uniSet, ...wardSet, ...citySet, ...upzSet]),
  };

  let verifiedTotal = 0;
  let unverifiedTotal = 0;
  const globalIds = new Set<string>();
  const globalCodes = new Map<string, string>();
  const levels: Array<keyof BdLocationDatabase> = [
    'divisions',
    'districts',
    'upazilas',
    'unions',
    'cities',
    'wards',
    'villages',
  ];

  for (const level of levels) {
    const parentSet = validParentLookup[level];
    for (const node of db[level] || []) {
      if (node.verificationStatus === 'verified') verifiedTotal += 1;
      else unverifiedTotal += 1;

      if (globalIds.has(node.id)) {
        duplicateIds.push({ level, id: node.id, nameEn: node.nameEn });
      }
      globalIds.add(node.id);

      if (node.officialCode) {
        const key = `${level}:${node.officialCode}`;
        if (globalCodes.has(key)) {
          duplicateOfficialCodes.push({ level, officialCode: node.officialCode, id: node.id });
        }
        globalCodes.set(key, node.id);
      }

      if (parentSet && (!node.parentId || !parentSet.has(node.parentId))) {
        orphanParents.push({
          level,
          id: node.id,
          nameEn: node.nameEn,
          parentId: node.parentId,
        });
      }

      if (!/[\u0980-\u09FF]/.test(node.nameBn)) {
        missingBanglaLabels.push({ level, id: node.id, nameEn: node.nameEn });
      }
      if (/\uFFFD/.test(node.nameBn) || /\uFFFD/.test(node.nameEn)) {
        encodingIssues.push({ level, id: node.id, nameEn: node.nameEn, nameBn: node.nameBn });
      }
    }
  }

  const unionsWithVillages = new Set(db.villages.map((v) => v.unionId || v.parentId).filter(Boolean));
  const unionsMissingVillagesCount = db.unions.filter((u) => !unionsWithVillages.has(u.id)).length;
  const cityCorps = db.cities.filter((c) => c.locationType === 'city_corporation').length;
  const paurashavas = db.cities.filter((c) => c.locationType === 'paurashava').length;
  const metroThanas = db.cities.filter((c) => c.locationType === 'metro_thana').length;

  return {
    counts: {
      divisions: db.divisions.length,
      districts: db.districts.length,
      upazilas: db.upazilas.length,
      unions: db.unions.length,
      villages: db.villages.length,
      cityCorporations: cityCorps,
      paurashavas,
      metroThanas,
      wards: db.wards.length,
      verifiedTotal,
      unverifiedTotal,
    },
    referenceCounts: {
      divisions: 8,
      districts: 64,
      upazilas: 495,
      unionsBbs2024: 4577,
      cityCorporations: 12,
    },
    duplicateIds,
    duplicateOfficialCodes,
    orphanParents,
    missingBanglaLabels,
    encodingIssues,
    unionsMissingVillagesCount,
  };
}

export function exportLocationNodesCsv(nodes: LocationNode[]): string {
  const headers = [
    'id',
    'name_bn',
    'name_en',
    'location_type',
    'parent_id',
    'division_id',
    'district_id',
    'upazila_id',
    'union_id',
    'official_code',
    'verification_status',
    'is_active',
    'source',
    'source_year',
  ];
  const escapeCell = (val: unknown): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const lines = [headers.join(',')];
  for (const n of nodes) {
    lines.push(
      [
        n.id,
        n.nameBn,
        n.nameEn,
        n.locationType || '',
        n.parentId || '',
        n.divisionId || '',
        n.districtId || '',
        n.upazilaId || '',
        n.unionId || '',
        n.officialCode || '',
        n.verificationStatus || 'unverified',
        n.isActive ? 'true' : 'false',
        n.source || '',
        n.sourceYear || 2024,
      ]
        .map(escapeCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\n')}`;
}

export function createEmptyAddressSelection(
  overrides: Partial<AddressSelection> = {}
): AddressSelection {
  return {
    addressSource: 'AUTOMATIC',
    areaMode: 'rural',
    divisionId: '',
    districtId: '',
    upazilaId: '',
    unionId: '',
    villageId: '',
    cityCorporationId: '',
    cityCorporationName: '',
    metroThanaId: '',
    metroThanaName: '',
    paurashavaId: '',
    paurashavaName: '',
    wardId: '',
    wardName: '',
    postcode: '',
    divisionName: '',
    districtName: '',
    upazilaName: '',
    unionName: '',
    villageName: '',
    fullAddress: '',
    ...overrides,
  };
}

export function hydrateAddressSelectionFromRecord(
  db: BdLocationDatabase,
  params: {
    addressSource?: 'AUTOMATIC' | 'MANUAL';
    divisionId?: string;
    districtId?: string;
    upazilaId?: string;
    unionId?: string;
    villageId?: string;
    divisionName?: string;
    districtName?: string;
    upazilaName?: string;
    unionName?: string;
    villageName?: string;
    fullAddress?: string;
  }
): AddressSelection {
  const findMatch = (list: LocationNode[], rawId?: string, rawName?: string): LocationNode | undefined => {
    const canon = resolveCanonicalId(rawId || '');
    if (canon) {
      const byId = list.find((n) => n.id === canon || n.id === rawId);
      if (byId) return byId;
    }
    const clean = (rawName || '').trim().toLowerCase();
    if (!clean || clean === '-') return undefined;
    return list.find(
      (n) => n.nameBn.trim().toLowerCase() === clean || n.nameEn.trim().toLowerCase() === clean
    );
  };

  const div = findMatch(db.divisions, params.divisionId, params.divisionName);
  const distCandidates = div ? db.districts.filter((d) => d.parentId === div.id) : db.districts;
  const dist = findMatch(distCandidates, params.districtId, params.districtName);
  const upzCandidates = dist ? db.upazilas.filter((u) => u.parentId === dist.id) : db.upazilas;
  const upz = findMatch(upzCandidates, params.upazilaId, params.upazilaName);
  const uniCandidates = upz ? db.unions.filter((u) => u.parentId === upz.id) : db.unions;
  const uni = findMatch(uniCandidates, params.unionId, params.unionName);
  const vilCandidates = uni ? db.villages.filter((v) => v.parentId === uni.id) : db.villages;
  const vil = findMatch(vilCandidates, params.villageId, params.villageName);

  const cityCandidates = dist ? db.cities.filter((c) => c.districtId === dist.id || c.parentId === dist.id) : db.cities;
  const cityMatch = !upz ? findMatch(cityCandidates, params.upazilaId, params.upazilaName) : undefined;
  const areaMode: AddressAreaMode =
    cityMatch?.locationType === 'city_corporation'
      ? 'city_corporation'
      : cityMatch?.locationType === 'paurashava'
        ? 'paurashava'
        : 'rural';

  return createEmptyAddressSelection({
    addressSource: params.addressSource || 'AUTOMATIC',
    areaMode,
    divisionId: div?.id || params.divisionId || '',
    districtId: dist?.id || params.districtId || '',
    upazilaId: upz?.id || params.upazilaId || '',
    unionId: uni?.id || params.unionId || '',
    villageId: vil?.id || params.villageId || '',
    cityCorporationId: areaMode === 'city_corporation' ? cityMatch?.id || '' : '',
    cityCorporationName: areaMode === 'city_corporation' ? cityMatch?.nameBn || '' : '',
    paurashavaId: areaMode === 'paurashava' ? cityMatch?.id || '' : '',
    paurashavaName: areaMode === 'paurashava' ? cityMatch?.nameBn || '' : '',
    divisionName: div?.nameBn || params.divisionName || '',
    districtName: dist?.nameBn || params.districtName || '',
    upazilaName: upz?.nameBn || params.upazilaName || '',
    unionName: uni?.nameBn || (params.unionName && params.unionName !== '-' ? params.unionName : ''),
    villageName: vil?.nameBn || (params.villageName && params.villageName !== '-' ? params.villageName : ''),
    fullAddress: params.fullAddress || '',
  });
}

export function matchesLocationFilter(
  filterVal: string,
  entityName: string | undefined,
  entityId: string | undefined,
  nodes: LocationNode[]
): boolean {
  if (!filterVal || filterVal === 'ALL') return true;
  const cleanFilter = filterVal.trim().toLowerCase();
  const cleanName = (entityName || '').trim().toLowerCase();
  const cleanId = resolveCanonicalId(entityId || '').toLowerCase();
  if (cleanName === cleanFilter || (cleanId && cleanId === resolveCanonicalId(filterVal).toLowerCase())) {
    return true;
  }
  const matchedNode = nodes.find(
    (n) =>
      n.id.toLowerCase() === cleanFilter ||
      n.nameBn.trim().toLowerCase() === cleanFilter ||
      n.nameEn.trim().toLowerCase() === cleanFilter
  );
  if (!matchedNode) return false;
  return (
    cleanId === matchedNode.id.toLowerCase() ||
    cleanName === matchedNode.nameBn.trim().toLowerCase() ||
    cleanName === matchedNode.nameEn.trim().toLowerCase()
  );
}


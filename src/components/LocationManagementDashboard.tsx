import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  History,
  Loader2,
  Map as MapIcon,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  BdLocationDatabase,
  BdPostcodeRecord,
  Language,
  LocationLevelKey,
  LocationNode,
  LocationValidationAuditReport,
} from '../types';
import {
  exportLocationNodesCsv,
  runClientLocationAudit,
  searchLocationNodes,
} from '../utils/bdLocationEngine';
import {
  clearLocationSyncResumeState,
  createLocationBackupPayload,
  getFirestoreLocationCounts,
  getLocationSyncHistory,
  loadLocationSyncResumeState,
  LOCATION_SYNC_LEVEL_ORDER,
  syncLocationDatasetToFirestore,
  upsertSingleLocationNodeInFirestore,
  type FirestoreLocationSyncManifest,
  type LocationBatchSyncProgress,
} from '../utils/firebaseLocationSync';
import { getFirebaseIdToken } from '../firebase';
import { resolveApiUrl } from '../utils/deploymentConfig';
import { BangladeshLocationMap } from './BangladeshLocationMap';

export interface LocationManagementDashboardProps {
  lang: Language;
  locationDb: BdLocationDatabase;
  postcodes?: BdPostcodeRecord[];
  auditReport?: LocationValidationAuditReport | null;
  loadedSource?: 'static_seed' | 'official_json' | 'indexeddb_cache' | 'firestore_merged';
  onAddLocationNode: (level: keyof BdLocationDatabase, node: LocationNode) => void;
  onToggleLocationActive: (level: keyof BdLocationDatabase, nodeId: string) => void;
  onRefreshLocationBundle?: () => Promise<void>;
}

type DashboardSubTab = 'explorer' | 'audit' | 'sync' | 'override';

const LEVEL_META: Array<{
  id: LocationLevelKey;
  labelBn: string;
  labelEn: string;
  parentLevel?: LocationLevelKey;
}> = [
  { id: 'divisions', labelBn: 'বিভাগ', labelEn: 'Divisions' },
  { id: 'districts', labelBn: 'জেলা', labelEn: 'Districts', parentLevel: 'divisions' },
  { id: 'upazilas', labelBn: 'উপজেলা', labelEn: 'Upazilas', parentLevel: 'districts' },
  { id: 'unions', labelBn: 'ইউনিয়ন', labelEn: 'Unions', parentLevel: 'upazilas' },
  { id: 'cities', labelBn: 'সিটি / পৌরসভা / থানা', labelEn: 'Cities & Municipalities', parentLevel: 'districts' },
  { id: 'wards', labelBn: 'ওয়ার্ড', labelEn: 'Wards', parentLevel: 'cities' },
  { id: 'villages', labelBn: 'গ্রাম / এলাকা', labelEn: 'Villages & Areas', parentLevel: 'unions' },
];

const b = (bn: string, en: string, lang: Language) => (lang === 'bn' ? bn : en);

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LocationManagementDashboard: React.FC<LocationManagementDashboardProps> = ({
  lang,
  locationDb,
  postcodes = [],
  auditReport,
  loadedSource = 'official_json',
  onAddLocationNode,
  onToggleLocationActive,
  onRefreshLocationBundle,
}) => {
  const [subTab, setSubTab] = useState<DashboardSubTab>('explorer');
  const [activeLevel, setActiveLevel] = useState<LocationLevelKey>('divisions');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterVerification, setFilterVerification] = useState<'all' | 'verified' | 'unverified'>('all');
  const [parentFilterId, setParentFilterId] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 40;

  // Map sync selection state
  const [mapDivisionId, setMapDivisionId] = useState('');
  const [mapDistrictId, setMapDistrictId] = useState('');
  const [mapUpazilaId, setMapUpazilaId] = useState('');

  // Firestore Sync & Counts state
  const [firestoreCounts, setFirestoreCounts] = useState<Record<LocationLevelKey, number> | null>(null);
  const [firestoreManifest, setFirestoreManifest] = useState<FirestoreLocationSyncManifest | null>(null);
  const [checkingCounts, setCheckingCounts] = useState(false);
  const [syncProgress, setSyncProgress] = useState<LocationBatchSyncProgress | null>(null);
  const [pipelineRefreshing, setPipelineRefreshing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [syncHistory, setSyncHistory] = useState(() => getLocationSyncHistory());
  const [hasResumeCheckpoint, setHasResumeCheckpoint] = useState(() => Boolean(loadLocationSyncResumeState()));
  const abortControllerRef = useRef<AbortController | null>(null);

  // Manual override form
  const [overrideLevel, setOverrideLevel] = useState<LocationLevelKey>('unions');
  const [overrideParentId, setOverrideParentId] = useState('');
  const [overrideNameBn, setOverrideNameBn] = useState('');
  const [overrideNameEn, setOverrideNameEn] = useState('');
  const [overrideCode, setOverrideCode] = useState('');
  const [overrideNote, setOverrideNote] = useState('');
  const [overrideStatusMsg, setOverrideStatusMsg] = useState<string | null>(null);

  const clientAudit = useMemo(() => runClientLocationAudit(locationDb), [locationDb]);

  useEffect(() => {
    setPage(1);
  }, [activeLevel, searchQuery, filterVerification, parentFilterId]);

  const currentLevelMeta = useMemo(
    () => LEVEL_META.find((l) => l.id === activeLevel) || LEVEL_META[0],
    [activeLevel]
  );

  const parentLookupMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const lvl of LOCATION_SYNC_LEVEL_ORDER) {
      for (const n of locationDb[lvl]) {
        map.set(n.id, lang === 'bn' ? n.nameBn : n.nameEn);
      }
    }
    return map;
  }, [locationDb, lang]);

  const filteredNodes = useMemo(() => {
    const base = searchLocationNodes(locationDb[activeLevel], searchQuery, lang, true);
    return base.filter((n) => {
      if (filterVerification === 'verified' && n.verificationStatus !== 'verified') return false;
      if (filterVerification === 'unverified' && n.verificationStatus === 'verified') return false;
      if (parentFilterId && n.parentId !== parentFilterId && n.districtId !== parentFilterId && n.divisionId !== parentFilterId) {
        return false;
      }
      return true;
    });
  }, [locationDb, activeLevel, searchQuery, lang, filterVerification, parentFilterId]);

  const totalPages = Math.max(1, Math.ceil(filteredNodes.length / pageSize));
  const pagedNodes = useMemo(
    () => filteredNodes.slice((page - 1) * pageSize, page * pageSize),
    [filteredNodes, page]
  );

  const handleCheckFirestoreCounts = async () => {
    setCheckingCounts(true);
    setSyncFeedback(null);
    const res = await getFirestoreLocationCounts();
    setFirestoreCounts(res.counts);
    setFirestoreManifest(res.manifest);
    if (res.error) {
      setSyncFeedback(res.error);
    }
    setCheckingCounts(false);
  };

  const handleDownloadBackup = () => {
    const payload = createLocationBackupPayload(locationDb, auditReport);
    triggerDownload(
      `psms-bd-locations-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleExportLevelCsv = () => {
    const csv = exportLocationNodesCsv(filteredNodes);
    triggerDownload(
      `psms-bd-${activeLevel}-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleExportLevelJson = () => {
    triggerDownload(
      `psms-bd-${activeLevel}-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(filteredNodes, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleStartBatchSync = async (resume: boolean) => {
    setSyncFeedback(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      const result = await syncLocationDatasetToFirestore({
        locationDb,
        auditReport,
        batchSize: 400,
        resumeFromCheckpoint: resume,
        abortSignal: controller.signal,
        onProgress: (p) => setSyncProgress({ ...p }),
      });
      setSyncProgress(result);
      setHasResumeCheckpoint(Boolean(loadLocationSyncResumeState()));
      setSyncHistory(getLocationSyncHistory());
      if (result.status === 'completed') {
        await handleCheckFirestoreCounts();
        setSyncFeedback(
          b(
            `সফলভাবে ${result.completedItems.toLocaleString()}টি লোকেশন Firestore-এ সিঙ্ক হয়েছে।`,
            `Successfully synced ${result.completedItems.toLocaleString()} locations to Firestore.`,
            lang
          )
        );
      } else if (result.status === 'paused') {
        setSyncFeedback(
          b(
            `সিঙ্ক বিরতি দেওয়া হয়েছে (${result.completedItems}/${result.totalItems})। পরে Resume বোতামে ক্লিক করে চালু করতে পারবেন।`,
            `Sync paused cleanly at ${result.completedItems}/${result.totalItems}. Use Resume to continue.`,
            lang
          )
        );
      } else if (result.errors.length > 0) {
        setSyncFeedback(result.errors[0]);
      }
    } catch (err) {
      setSyncFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handlePipelineRefresh = async () => {
    setPipelineRefreshing(true);
    setSyncFeedback(null);
    try {
      const token = await getFirebaseIdToken();
      if (!token) {
        setSyncFeedback(
          b(
            'সার্ভার পাইপলাইন চালাতে যাচাইকৃত Super Central Admin লগইন প্রয়োজন।',
            'Verified Super Central Admin Firebase login required to refresh pipeline.',
            lang
          )
        );
        setPipelineRefreshing(false);
        return;
      }
      const res = await fetch(resolveApiUrl('/api/locations/pipeline/refresh'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setSyncFeedback(json?.error || `HTTP ${res.status}`);
      } else {
        if (onRefreshLocationBundle) {
          await onRefreshLocationBundle();
        }
        setSyncFeedback(
          b(
            'অফিসিয়াল BBS / UN OCHA পাইপলাইন পুনরায় রান এবং ডেটাবেজ রিফ্রেশ সম্পন্ন হয়েছে।',
            'Official BBS / UN OCHA pipeline refreshed and reloaded into PSMS.',
            lang
          )
        );
      }
    } catch (err) {
      setSyncFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      setPipelineRefreshing(false);
    }
  };

  const handleManualOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOverrideStatusMsg(null);
    if (!overrideNameBn.trim() || !overrideNameEn.trim()) return;
    const overrideMeta = LEVEL_META.find((l) => l.id === overrideLevel);
    if (overrideMeta?.parentLevel && !overrideParentId) {
      setOverrideStatusMsg(b('অভিভাবক (Parent) লোকেশন নির্বাচন করুন।', 'Select parent location.', lang));
      return;
    }

    const nowIso = new Date().toISOString();
    const newNode: LocationNode = {
      id: `ovr-${overrideLevel.slice(0, 3)}-${Date.now().toString(36)}`,
      parentId: overrideMeta?.parentLevel ? overrideParentId : null,
      nameBn: overrideNameBn.trim(),
      nameEn: overrideNameEn.trim(),
      officialCode: overrideCode.trim() || undefined,
      source: 'PSMS Central Admin Override',
      sourceYear: 2024,
      verificationStatus: 'verified',
      verificationNote: overrideNote.trim() || 'central_admin_manual_addition',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onAddLocationNode(overrideLevel, newNode);
    try {
      await upsertSingleLocationNodeInFirestore(overrideLevel, newNode);
      setOverrideStatusMsg(
        b('লোকাল ও Firestore ডাটাবেজে লোকেশন সংরক্ষিত হয়েছে।', 'Saved to local registry and Firestore.', lang)
      );
    } catch {
      setOverrideStatusMsg(
        b(
          'লোকাল রেজিস্ট্রিতে যুক্ত হয়েছে (Firestore-এ পাঠাতে verified admin সেশন লাগবে)।',
          'Added to local registry (Firestore upsert skipped without active admin token).',
          lang
        )
      );
    }
    setOverrideNameBn('');
    setOverrideNameEn('');
    setOverrideCode('');
    setOverrideNote('');
  };

  const kpiCards = [
    {
      label: b('বিভাগ (Divisions)', 'Divisions', lang),
      value: `${clientAudit.counts.divisions} / ${clientAudit.referenceCounts.divisions}`,
      sub: 'BBS 2024 100%',
    },
    {
      label: b('জেলা (Districts)', 'Districts', lang),
      value: `${clientAudit.counts.districts} / ${clientAudit.referenceCounts.districts}`,
      sub: 'BBS 2024 100%',
    },
    {
      label: b('উপজেলা (Upazilas)', 'Upazilas', lang),
      value: `${clientAudit.counts.upazilas} / ${clientAudit.referenceCounts.upazilas}`,
      sub: b('থানা ব্যতীত প্রশাসনিক', 'Admin Only (Excl. Thana)', lang),
    },
    {
      label: b('ইউনিয়ন পরিষদ', 'Union Parishads', lang),
      value: `${auditReport?.actual_counts.unions_verified_bbs ?? clientAudit.counts.unions} / 4,577`,
      sub: b(
        `+${auditReport?.actual_counts.unions_legacy_unmatched ?? 0} লিগ্যাসি অযাচাইকৃত`,
        `+${auditReport?.actual_counts.unions_legacy_unmatched ?? 0} legacy unverified`,
        lang
      ),
    },
    {
      label: b('সিটি কর্পো · পৌরসভা · থানা', 'Cities · Pourashava · Thana', lang),
      value: `${clientAudit.counts.cityCorporations} · ${clientAudit.counts.paurashavas} · ${clientAudit.counts.metroThanas}`,
      sub: b(`${clientAudit.counts.wards}টি ওয়ার্ড`, `${clientAudit.counts.wards} Wards`, lang),
    },
    {
      label: b('যাচাইকৃত গ্রাম / এলাকা', 'Villages & Areas', lang),
      value: clientAudit.counts.villages.toLocaleString(),
      sub: b(`${postcodes.length} পোস্টকোড`, `${postcodes.length} Postcodes`, lang),
    },
  ];

  const overrideParentOptions = useMemo(() => {
    const meta = LEVEL_META.find((l) => l.id === overrideLevel);
    if (!meta?.parentLevel) return [];
    return searchLocationNodes(locationDb[meta.parentLevel], '', lang, true).slice(0, 600);
  }, [overrideLevel, locationDb, lang]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <MapPin className="h-5 w-5 text-emerald-600" />
            {b(
              'বাংলাদেশ প্রশাসনিক লোকেশন ডাটাবেজ ও জিও-সিস্টেম',
              'Bangladesh Location Database & Geo-Registry',
              lang
            )}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {b(
              `সূত্র: BBS Statistical Yearbook 2024 & UN OCHA COD-AB · সক্রিয় উৎস: ${loadedSource}`,
              `Source: BBS Statistical Yearbook 2024 & UN OCHA COD-AB · Active store: ${loadedSource}`,
              lang
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={handleExportLevelCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            CSV ({activeLevel})
          </button>
          <button
            type="button"
            onClick={handleExportLevelJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileJson className="h-3.5 w-3.5 text-sky-600" />
            JSON ({activeLevel})
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {card.value}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 text-xs dark:border-slate-800 dark:bg-slate-900">
        {(
          [
            { id: 'explorer', icon: MapIcon, bn: 'মানচিত্র ও ডিরেক্টরি', en: 'Map & Explorer' },
            { id: 'audit', icon: ShieldCheck, bn: 'ভ্যালিডেশন অডিট ও ঘাটতি', en: 'Validation Audit & Gaps' },
            { id: 'sync', icon: CloudUpload, bn: 'Firebase ব্যাচ সিঙ্ক ও ব্যাকআপ', en: 'Firebase Batch Sync & Backup' },
            { id: 'override', icon: Plus, bn: 'বিশেষায়িত ম্যানুয়াল সংযোজন', en: 'Exceptional Manual Override' },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const isActive = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 font-semibold transition-colors ${
                isActive
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {b(t.bn, t.en, lang)}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MAP & DIRECTORY EXPLORER */}
      {subTab === 'explorer' && (
        <div className="space-y-5">
          <BangladeshLocationMap
            locationDb={locationDb}
            lang={lang}
            selectedDivisionId={mapDivisionId}
            selectedDistrictId={mapDistrictId}
            selectedUpazilaId={mapUpazilaId}
            onSelectNode={(node, lvl) => {
              if (lvl === 'division') {
                setMapDivisionId(node.id);
                setMapDistrictId('');
                setMapUpazilaId('');
                setActiveLevel('districts');
                setParentFilterId(node.id);
              } else if (lvl === 'district') {
                setMapDistrictId(node.id);
                setMapUpazilaId('');
                setActiveLevel('upazilas');
                setParentFilterId(node.id);
              } else if (lvl === 'upazila') {
                setMapUpazilaId(node.id);
                setActiveLevel('unions');
                setParentFilterId(node.id);
              } else if (lvl === 'city_corporation') {
                setMapUpazilaId(node.id);
                setActiveLevel('cities');
                setParentFilterId(node.id);
              } else if (lvl === 'union') {
                setActiveLevel('villages');
                setParentFilterId(node.id);
              }
            }}
          />

          {/* Level Selector & Filter Toolbar */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex flex-wrap gap-1.5">
                {LEVEL_META.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      setActiveLevel(lvl.id);
                      setParentFilterId('');
                    }}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      activeLevel === lvl.id
                        ? 'bg-slate-900 text-white dark:bg-sky-600'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {b(lvl.labelBn, lvl.labelEn, lang)}{' '}
                    <span className="ml-1 tabular-nums opacity-75">({locationDb[lvl.id].length})</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {parentFilterId && (
                  <button
                    type="button"
                    onClick={() => setParentFilterId('')}
                    className="rounded border border-sky-300 bg-sky-50 px-2 py-1 text-sky-800 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
                  >
                    {b('ফিল্টার মুছুন: ', 'Clear parent: ', lang)}
                    {parentLookupMap.get(parentFilterId) || parentFilterId} ×
                  </button>
                )}

                <select
                  value={filterVerification}
                  onChange={(e) => setFilterVerification(e.target.value as 'all' | 'verified' | 'unverified')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="all">{b('সব স্ট্যাটাস', 'All Status', lang)}</option>
                  <option value="verified">{b('যাচাইকৃত (Verified)', 'Verified Only', lang)}</option>
                  <option value="unverified">{b('অযাচাইকৃত (Unverified)', 'Unverified Only', lang)}</option>
                </select>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={b('বাংলা / English / কোড...', 'Search Bn / En / Code...', lang)}
                    className="w-52 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                    <th className="px-3 py-2.5 font-semibold">Code / ID</th>
                    <th className="px-3 py-2.5 font-semibold">{b('বাংলা ও ইংরেজি নাম', 'Location Name', lang)}</th>
                    {currentLevelMeta.parentLevel && (
                      <th className="px-3 py-2.5 font-semibold">{b('অভিভাবক (Parent)', 'Parent', lang)}</th>
                    )}
                    <th className="px-3 py-2.5 font-semibold">{b('যাচাই ও উৎস', 'Verification & Source', lang)}</th>
                    <th className="px-3 py-2.5 font-semibold">{b('অবস্থা', 'Active', lang)}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{b('অ্যাকশন', 'Action', lang)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedNodes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        {b('কোনো লোকেশন রেকর্ড পাওয়া যায়নি।', 'No matching location records found.', lang)}
                      </td>
                    </tr>
                  ) : (
                    pagedNodes.map((node) => (
                      <tr key={node.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-slate-500">
                          <div>{node.officialCode || node.id}</div>
                          {node.officialCode && (
                            <div className="text-[10px] text-slate-400">{node.id}</div>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900 dark:text-white">{node.nameBn}</div>
                          <div className="text-[11px] text-slate-500">{node.nameEn}</div>
                        </td>
                        {currentLevelMeta.parentLevel && (
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                            {node.parentId ? parentLookupMap.get(node.parentId) || node.parentId : '—'}
                          </td>
                        )}
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block border px-1.5 py-0.5 text-[10px] font-semibold ${
                              node.verificationStatus === 'verified'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300'
                            }`}
                          >
                            {node.verificationStatus || 'verified'}
                          </span>
                          <div className="mt-0.5 max-w-[200px] truncate text-[10px] text-slate-400">
                            {node.source || 'BBS / COD-AB'}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`font-semibold ${
                              node.isActive
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {node.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => onToggleLocationActive(activeLevel, node.id)}
                            className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {node.isActive
                              ? b('নিষ্ক্রিয় করুন', 'Deactivate', lang)
                              : b('সক্রিয় করুন', 'Activate', lang)}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <span className="tabular-nums">
                  {b(
                    `মোট ${filteredNodes.length.toLocaleString()}টির মধ্যে পৃষ্ঠা ${page} / ${totalPages}`,
                    `Page ${page} of ${totalPages} (${filteredNodes.length.toLocaleString()} records)`,
                    lang
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
                  >
                    {b('পূর্ববর্তী', 'Prev', lang)}
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
                  >
                    {b('পরবর্তী', 'Next', lang)}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VALIDATION AUDIT REPORT & GAPS */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                {b('অখণ্ডতা ও মান যাচাই রিপোর্ট (Integrity Check)', 'Live Data Integrity & Reference Audit', lang)}
              </h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                  <dt className="text-slate-500">{b('ডুপ্লিকেট ID (Duplicate IDs)', 'Duplicate IDs', lang)}</dt>
                  <dd className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {clientAudit.duplicateIds.length}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                  <dt className="text-slate-500">{b('ডুপ্লিকেট BBS কোড', 'Duplicate Official Codes', lang)}</dt>
                  <dd className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {clientAudit.duplicateOfficialCodes.length}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                  <dt className="text-slate-500">{b('অরফান প্যারেন্ট (Orphan Records)', 'Orphan Parent Records', lang)}</dt>
                  <dd className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {clientAudit.orphanParents.length}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                  <dt className="text-slate-500">{b('এনকোডিং ত্রুটি (UTF-8 Errors)', 'UTF-8 Encoding Errors', lang)}</dt>
                  <dd className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {clientAudit.encodingIssues.length}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                  <dt className="text-slate-500">{b('যাচাইকৃত মোট রেকর্ড', 'Total Verified Records', lang)}</dt>
                  <dd className="font-bold tabular-nums text-slate-900 dark:text-white">
                    {clientAudit.counts.verifiedTotal.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">{b('অযাচাইকৃত / লিগ্যাসি পতাকাঙ্কিত', 'Unverified / Flagged Records', lang)}</dt>
                  <dd className="font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {clientAudit.counts.unverifiedTotal.toLocaleString()}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                {b('ওপেন-ডেটা ঘাটতি ও স্বচ্ছতা নোট', 'Open-Data Coverage & Honesty Notes', lang)}
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {(auditReport?.coverage_gaps.notes || [
                  'All 8 Divisions, 64 Districts, 495 Upazilas, and 12 City Corporations match BBS Statistical Yearbook 2024.',
                  `Unions lacking open village microdata rows: ${clientAudit.unionsMissingVillagesCount} (Fallback text input & Manual Fallback remain available).`,
                ]).map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          </div>

          {auditReport?.coverage_gaps.affected_divisions_summary && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                {b('বিভাগভিত্তিক পরিসংখ্যান ও গ্রাম-ডেটা ঘাটতি তালিকা', 'Division-by-Division Coverage & Village Gap Breakdown', lang)}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                      <th className="px-3 py-2 font-semibold">{b('বিভাগ', 'Division', lang)}</th>
                      <th className="px-3 py-2 font-semibold text-right">{b('জেলা', 'Districts', lang)}</th>
                      <th className="px-3 py-2 font-semibold text-right">{b('উপজেলা', 'Upazilas', lang)}</th>
                      <th className="px-3 py-2 font-semibold text-right">{b('যাচাইকৃত ইউনিয়ন', 'Verified Unions', lang)}</th>
                      <th className="px-3 py-2 font-semibold text-right">{b('লিগ্যাসি ইউনিয়ন', 'Unverified Unions', lang)}</th>
                      <th className="px-3 py-2 font-semibold text-right">{b('সিটি/পৌরসভা/থানা', 'Urban Cities', lang)}</th>
                      <th className="px-3 py-2 font-semibold text-right">{b('গ্রাম/এলাকা', 'Villages/Areas', lang)}</th>
                      <th className="px-3 py-2 font-semibold text-right">{b('গ্রাম-ডেটাহীন ইউনিয়ন', 'Unions Missing Villages', lang)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {auditReport.coverage_gaps.affected_divisions_summary.map((row) => (
                      <tr key={row.division_id}>
                        <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">
                          {lang === 'bn' ? row.division_name_bn : row.division_name_en}
                        </td>
                        <td className="px-3 py-2 text-right">{row.districts}</td>
                        <td className="px-3 py-2 text-right">{row.upazilas}</td>
                        <td className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-400">
                          {row.unions_verified}
                        </td>
                        <td className="px-3 py-2 text-right text-amber-700 dark:text-amber-400">
                          {row.unions_unverified}
                        </td>
                        <td className="px-3 py-2 text-right">{row.cities_and_paurashavas}</td>
                        <td className="px-3 py-2 text-right">{row.villages.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right text-slate-500">{row.unions_without_villages}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FIREBASE BATCH SYNC & BACKUP */}
      {subTab === 'sync' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Database className="h-4 w-4 text-sky-600" />
                  {b(
                    'নিরাপদ Firestore ব্যাচ ইমপোর্ট ও ব্যাকআপ',
                    'Safe Resumable Firestore Batch Sync & Backup',
                    lang
                  )}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {b(
                    'প্রতি ব্যাচে ৪০০টি রেকর্ড করে আইডেম্পোটেন্ট (idempotent) সিঙ্ক; রিজিউম ও ব্যাকআপ সমর্থিত।',
                    'Idempotent 400-doc batches across all 7 locations_* collections with pause/resume checkpoints.',
                    lang
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  {b('প্রি-সিঙ্ক JSON ব্যাকআপ', 'Pre-Sync JSON Backup', lang)}
                </button>

                <button
                  type="button"
                  disabled={checkingCounts}
                  onClick={handleCheckFirestoreCounts}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {checkingCounts ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {b('লাইভ Firestore সংখ্যা যাচাই', 'Verify Live Firestore Counts', lang)}
                </button>

                <button
                  type="button"
                  disabled={pipelineRefreshing}
                  onClick={handlePipelineRefresh}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  {pipelineRefreshing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {b('BBS / COD-AB পাইপলাইন রিফ্রেশ', 'Refresh BBS / COD-AB Pipeline', lang)}
                </button>
              </div>
            </div>

            {/* Sync Action Buttons */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
              {syncProgress?.status === 'running' ? (
                <button
                  type="button"
                  onClick={() => abortControllerRef.current?.abort()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 font-semibold text-white hover:bg-amber-700"
                >
                  <PauseCircle className="h-4 w-4" />
                  {b('সিঙ্ক বিরতি দিন (Pause)', 'Pause Sync', lang)}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleStartBatchSync(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 font-semibold text-white hover:bg-sky-800"
                  >
                    <CloudUpload className="h-4 w-4" />
                    {b('পূর্ণ Firestore ব্যাচ সিঙ্ক শুরু করুন', 'Start Full Firestore Batch Sync', lang)}
                  </button>

                  {hasResumeCheckpoint && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStartBatchSync(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 font-semibold text-white hover:bg-emerald-800"
                      >
                        <PlayCircle className="h-4 w-4" />
                        {b('আগের জায়গা থেকে চালু করুন (Resume)', 'Resume Last Checkpoint', lang)}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearLocationSyncResumeState();
                          setHasResumeCheckpoint(false);
                        }}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        {b('চেকপয়েন্ট মুছুন', 'Clear Checkpoint', lang)}
                      </button>
                    </>
                  )}
                </>
              )}
            </div>

            {syncFeedback && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{syncFeedback}</span>
              </div>
            )}

            {syncProgress && (
              <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>
                    {syncProgress.currentLevel
                      ? `${b('চলমান স্তর:', 'Syncing level:', lang)} ${syncProgress.currentLevel}`
                      : b('অবস্থা:', 'Status:', lang)}{' '}
                    ({syncProgress.status})
                  </span>
                  <span className="tabular-nums">
                    {syncProgress.completedItems.toLocaleString()} / {syncProgress.totalItems.toLocaleString()} (
                    {Math.round(
                      (syncProgress.completedItems / Math.max(1, syncProgress.totalItems)) * 100
                    )}
                    %)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full bg-sky-600 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (syncProgress.completedItems / Math.max(1, syncProgress.totalItems)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {firestoreCounts && (
              <div className="mt-4 overflow-x-auto">
                <h3 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  {b('লোকাল বনাম Firestore লাইভ ডকুমেন্ট সংখ্যা', 'Local Registry vs Live Firestore Counts', lang)}
                  {firestoreManifest?.pipelineVersion && (
                    <span className="ml-2 font-normal text-slate-400">
                      (Manifest v{firestoreManifest.pipelineVersion} · {firestoreManifest.status})
                    </span>
                  )}
                </h3>
                <table className="w-full border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                      <th className="px-3 py-2">Collection</th>
                      <th className="px-3 py-2 text-right">{b('লোকাল (Verified + Legacy)', 'Local Bundle', lang)}</th>
                      <th className="px-3 py-2 text-right">{b('Firestore লাইভ', 'Live Firestore', lang)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {LOCATION_SYNC_LEVEL_ORDER.map((lvl) => (
                      <tr key={lvl}>
                        <td className="px-3 py-2 font-mono">locations_{lvl}</td>
                        <td className="px-3 py-2 text-right">{locationDb[lvl].length.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right font-semibold text-sky-700 dark:text-sky-400">
                          {firestoreCounts[lvl].toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Sync History */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
              <History className="h-3.5 w-3.5 text-slate-500" />
              {b('সিঙ্ক ইতিহাস (Import History)', 'Sync & Import History', lang)}
            </h3>
            {syncHistory.length === 0 ? (
              <p className="text-xs text-slate-500">
                {b('এখনো কোনো Firestore ব্যাচ সিঙ্ক রেকর্ড নেই।', 'No Firestore batch sync entries recorded yet.', lang)}
              </p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {syncHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 px-3 py-2 dark:border-slate-800"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {h.mode || h.action || 'sync'}
                      </span>
                      <span className="ml-2 text-slate-400">
                        {(h.syncedAt || h.timestamp || '').slice(0, 19).replace('T', ' ')}
                      </span>
                      {(h.note || h.summary) && (
                        <span className="ml-2 text-amber-600">{h.note || h.summary}</span>
                      )}
                    </div>
                    <span
                      className={`font-semibold ${
                        h.status === 'completed' ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {h.status || 'completed'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: EXCEPTIONAL MANUAL OVERRIDE */}
      {subTab === 'override' && (
        <form
          onSubmit={handleManualOverrideSubmit}
          className="max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {b(
              'বিশেষায়িত লোকেশন সংশোধন / গেজেটেড সংযোজন',
              'Exceptional Verified Location Override',
              lang
            )}
          </h2>
          <p className="text-slate-500">
            {b(
              'সাধারণ ব্যবহারকারীদের ম্যানুয়ালি অবস্থান তৈরি করতে হয় না। শুধু নতুন সরকারি গেজেট বা অপ্রতুল গ্রামের তথ্য অ্যাডমিন কর্তৃক যুক্ত করার জন্য এই ফর্ম।',
              'Standard users do not manually create administrative locations. Use this strictly for newly gazetted BBS boundaries or missing village records.',
              lang
            )}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">{b('স্তর (Level) *', 'Level *', lang)}</label>
              <select
                value={overrideLevel}
                onChange={(e) => {
                  const nextLvl = e.target.value as LocationLevelKey;
                  setOverrideLevel(nextLvl);
                  setOverrideParentId('');
                }}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {LEVEL_META.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {b(lvl.labelBn, lvl.labelEn, lang)}
                  </option>
                ))}
              </select>
            </div>

            {LEVEL_META.find((l) => l.id === overrideLevel)?.parentLevel && (
              <div>
                <label className="mb-1 block font-semibold">{b('Parent নির্বাচন করুন *', 'Select Parent *', lang)}</label>
                <select
                  value={overrideParentId}
                  onChange={(e) => setOverrideParentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">{b('-- নির্বাচন করুন --', '-- Select Parent --', lang)}</option>
                  {overrideParentOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameBn} ({p.nameEn})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block font-semibold">{b('বাংলা নাম *', 'Bangla Name *', lang)}</label>
              <input
                type="text"
                required
                value={overrideNameBn}
                onChange={(e) => setOverrideNameBn(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold">{b('ইংরেজি নাম *', 'English Name *', lang)}</label>
              <input
                type="text"
                required
                value={overrideNameEn}
                onChange={(e) => setOverrideNameEn(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold">{b('BBS / অফিসিয়াল কোড', 'Official BBS Code', lang)}</label>
              <input
                type="text"
                value={overrideCode}
                onChange={(e) => setOverrideCode(e.target.value)}
                placeholder="e.g., BD3026..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold">{b('মন্তব্য / গেজেট সূত্র', 'Gazette / Source Note', lang)}</label>
              <input
                type="text"
                value={overrideNote}
                onChange={(e) => setOverrideNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {overrideStatusMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              {overrideStatusMsg}
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 font-semibold text-white hover:bg-sky-800"
          >
            <Plus className="h-3.5 w-3.5" />
            {b('লোকেশন ডাটাবেজে যুক্ত করুন', 'Add to Location Database', lang)}
          </button>
        </form>
      )}
    </div>
  );
};

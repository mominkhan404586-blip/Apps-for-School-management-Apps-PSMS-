/**
 * Canonical Firebase Realtime Database (RTDB) Primary Architecture Schema & Migration Engine.
 * Pure TypeScript — zero React or Firebase SDK imports, fully unit-testable via `node:test`.
 *
 * Covers every PSMS module (Schools, Admins, Teachers, Parents, Students, Admissions/Enrollments,
 * Classes, Subjects, Academic Years, Teacher Assignments, Attendance, Exams, Exam Routines,
 * Results, Result Publications/Versions, Routines, Homework/Lessons, Fees, Notices, Certificates,
 * Document Settings/Applications, Leave Requests, Guardian Messages, Benefit Programs,
 * Applications, Activity Logs, Notifications, Account Lifecycle, Recycle Bin, Media Assets /
 * External File URLs, Presence, Offline Queue Meta, and Migration Meta).
 */

import { isBase64DataUrl } from './hybridMediaEngine';

export const RTDB_SCHEMA_VERSION = '2.0.0';

export const RTDB_ROOT_PATHS = {
  admins: 'admins',
  users: 'users',
  userLifecycle: 'user_lifecycle',
  recycleBinAccounts: 'recycle_bin_accounts',
  securitySessions: 'security_sessions',
  applications: 'applications',
  activityLogs: 'activity_logs',
  notifications: 'notifications',
  mediaAssets: 'media_assets',
  appSettings: 'app_settings',
  accountSnapshots: 'account_snapshots',
  userChangeLogs: 'user_change_logs',
  presence: 'presence',
  rtdbSyncTests: 'rtdb_sync_tests',
  migrationMeta: 'migration_meta',
  locationsMeta: 'locations_meta',
  schools: 'schools',
} as const;

export const RTDB_SCHOOL_MODULES = [
  'profile',
  'teachers',
  'students',
  'parents',
  'enrollments',
  'classes',
  'subjects',
  'academic_years',
  'teacher_assignments',
  'routines',
  'lessons',
  'exams',
  'exam_routines',
  'attendance',
  'results',
  'result_publications',
  'result_versions',
  'fees',
  'notices',
  'certificates',
  'document_applications',
  'document_settings',
  'leave_requests',
  'guardian_messages',
  'benefit_programs',
  'beneficiaries',
  'benefit_distributions',
  'school_config',
  'activity_logs',
] as const;

export type RtdbSchoolModule = (typeof RTDB_SCHOOL_MODULES)[number];

export interface FirestoreToRtdbCollectionSpec {
  firestoreCollection: string;
  targetType: 'root' | 'school';
  rtdbNode: string;
  labelBn: string;
  labelEn: string;
  idField?: string;
}

export const FIRESTORE_TO_RTDB_COLLECTION_SPECS: readonly FirestoreToRtdbCollectionSpec[] = [
  { firestoreCollection: 'admins', targetType: 'root', rtdbNode: 'admins', labelBn: 'অ্যাডমিন', labelEn: 'Admins', idField: 'uid' },
  { firestoreCollection: 'users', targetType: 'root', rtdbNode: 'users', labelBn: 'ব্যবহারকারী অ্যাকাউন্ট', labelEn: 'Users', idField: 'uid' },
  { firestoreCollection: 'user_account_lifecycle', targetType: 'root', rtdbNode: 'user_lifecycle', labelBn: 'অ্যাকাউন্ট লাইফসাইকেল', labelEn: 'Account Lifecycle', idField: 'uid' },
  { firestoreCollection: 'recycle_bin_accounts', targetType: 'root', rtdbNode: 'recycle_bin_accounts', labelBn: 'রিসাইকেল বিন', labelEn: 'Recycle Bin', idField: 'recycleId' },
  { firestoreCollection: 'applications', targetType: 'root', rtdbNode: 'applications', labelBn: 'আবেদনসমূহ', labelEn: 'Applications', idField: 'applicationId' },
  { firestoreCollection: 'activity_logs', targetType: 'root', rtdbNode: 'activity_logs', labelBn: 'অ্যাক্টিভিটি লগ', labelEn: 'Activity Logs', idField: 'logId' },
  { firestoreCollection: 'notifications', targetType: 'root', rtdbNode: 'notifications', labelBn: 'নোটিফিকেশন', labelEn: 'Notifications', idField: 'notificationId' },
  { firestoreCollection: 'media_assets', targetType: 'root', rtdbNode: 'media_assets', labelBn: 'মিডিয়া ও External URL', labelEn: 'Media & External URLs', idField: 'assetId' },
  { firestoreCollection: 'app_settings', targetType: 'root', rtdbNode: 'app_settings', labelBn: 'অ্যাপ সেটিংস', labelEn: 'App Settings' },
  { firestoreCollection: 'schools', targetType: 'school', rtdbNode: 'profile', labelBn: 'বিদ্যালয় প্রোফাইল', labelEn: 'Schools', idField: 'schoolId' },
  { firestoreCollection: 'teachers', targetType: 'school', rtdbNode: 'teachers', labelBn: 'শিক্ষক', labelEn: 'Teachers', idField: 'teacherId' },
  { firestoreCollection: 'students', targetType: 'school', rtdbNode: 'students', labelBn: 'শিক্ষার্থী', labelEn: 'Students', idField: 'studentId' },
  { firestoreCollection: 'parents', targetType: 'school', rtdbNode: 'parents', labelBn: 'অভিভাবক', labelEn: 'Parents', idField: 'parentId' },
  { firestoreCollection: 'enrollments', targetType: 'school', rtdbNode: 'enrollments', labelBn: 'ভর্তি / এনরোলমেন্ট', labelEn: 'Admissions / Enrollments', idField: 'enrollmentId' },
  { firestoreCollection: 'classes', targetType: 'school', rtdbNode: 'classes', labelBn: 'শ্রেণি', labelEn: 'Classes', idField: 'classId' },
  { firestoreCollection: 'subjects', targetType: 'school', rtdbNode: 'subjects', labelBn: 'বিষয়', labelEn: 'Subjects', idField: 'subjectId' },
  { firestoreCollection: 'academic_years', targetType: 'school', rtdbNode: 'academic_years', labelBn: 'শিক্ষাবর্ষ', labelEn: 'Academic Years', idField: 'yearId' },
  { firestoreCollection: 'teacher_assignments', targetType: 'school', rtdbNode: 'teacher_assignments', labelBn: 'শিক্ষক দায়িত্ব', labelEn: 'Teacher Assignments', idField: 'assignmentId' },
  { firestoreCollection: 'routines', targetType: 'school', rtdbNode: 'routines', labelBn: 'রুটিন', labelEn: 'Routines', idField: 'routineId' },
  { firestoreCollection: 'lessons', targetType: 'school', rtdbNode: 'lessons', labelBn: 'পাঠ ও বাড়ির কাজ', labelEn: 'Lessons & Homework', idField: 'lessonId' },
  { firestoreCollection: 'exams', targetType: 'school', rtdbNode: 'exams', labelBn: 'পরীক্ষা', labelEn: 'Exams', idField: 'examId' },
  { firestoreCollection: 'exam_routines', targetType: 'school', rtdbNode: 'exam_routines', labelBn: 'পরীক্ষার রুটিন', labelEn: 'Exam Routines', idField: 'routineId' },
  { firestoreCollection: 'attendance', targetType: 'school', rtdbNode: 'attendance', labelBn: 'হাজিরা', labelEn: 'Attendance', idField: 'recordId' },
  { firestoreCollection: 'results', targetType: 'school', rtdbNode: 'results', labelBn: 'ফলাফল', labelEn: 'Results', idField: 'recordId' },
  { firestoreCollection: 'result_publications', targetType: 'school', rtdbNode: 'result_publications', labelBn: 'ফলাফল প্রকাশ', labelEn: 'Result Publications', idField: 'publicationId' },
  { firestoreCollection: 'result_versions', targetType: 'school', rtdbNode: 'result_versions', labelBn: 'ফলাফল সংস্করণ', labelEn: 'Result Versions', idField: 'versionId' },
  { firestoreCollection: 'fees', targetType: 'school', rtdbNode: 'fees', labelBn: 'ফি ও হিসাব', labelEn: 'Fees', idField: 'feeId' },
  { firestoreCollection: 'notices', targetType: 'school', rtdbNode: 'notices', labelBn: 'নোটিশ', labelEn: 'Notices', idField: 'noticeId' },
  { firestoreCollection: 'issued_documents', targetType: 'school', rtdbNode: 'certificates', labelBn: 'সার্টিফিকেট ও প্রত্যয়ন', labelEn: 'Certificates', idField: 'documentId' },
  { firestoreCollection: 'document_applications', targetType: 'school', rtdbNode: 'document_applications', labelBn: 'সার্টিফিকেট আবেদন', labelEn: 'Document Applications', idField: 'applicationId' },
  { firestoreCollection: 'document_settings', targetType: 'school', rtdbNode: 'document_settings', labelBn: 'ডকুমেন্ট সেটিংস', labelEn: 'Document Settings', idField: 'schoolId' },
  { firestoreCollection: 'student_leave_requests', targetType: 'school', rtdbNode: 'leave_requests', labelBn: 'ছুটির আবেদন', labelEn: 'Leave Requests', idField: 'requestId' },
  { firestoreCollection: 'guardian_messages', targetType: 'school', rtdbNode: 'guardian_messages', labelBn: 'অভিভাবক বার্তা', labelEn: 'Guardian Messages', idField: 'messageId' },
  { firestoreCollection: 'benefit_programs', targetType: 'school', rtdbNode: 'benefit_programs', labelBn: 'উপবৃত্তি ও সহায়তা', labelEn: 'Benefit Programs', idField: 'programId' },
  { firestoreCollection: 'beneficiaries', targetType: 'school', rtdbNode: 'beneficiaries', labelBn: 'উপকারভোগী', labelEn: 'Beneficiaries', idField: 'beneficiaryId' },
  { firestoreCollection: 'benefit_distributions', targetType: 'school', rtdbNode: 'benefit_distributions', labelBn: 'সহায়তা বিতরণ', labelEn: 'Benefit Distributions', idField: 'distributionId' },
  { firestoreCollection: 'school_configs', targetType: 'school', rtdbNode: 'school_config', labelBn: 'বিদ্যালয় কনফিগারেশন', labelEn: 'School Config', idField: 'configId' },
];

export interface LegacyFirestoreRemovalItem {
  path: string;
  roleBn: string;
  roleEn: string;
  requiresApproval: true;
  status: 'kept_until_approved';
}

/**
 * Explicit list of legacy Firestore files & artifacts preserved safely until the user verifies
 * live RTDB operation and approves deletion separately.
 */
export const LEGACY_FIRESTORE_REMOVAL_CHECKLIST: readonly LegacyFirestoreRemovalItem[] = [
  {
    path: 'src/firebaseCollections.ts',
    roleBn: 'পুরোনো Firestore কালেকশন CRUD ও লিসেনার লেয়ার',
    roleEn: 'Legacy Firestore collections CRUD & listener layer',
    requiresApproval: true,
    status: 'kept_until_approved',
  },
  {
    path: 'src/utils/firebaseLocationSync.ts',
    roleBn: 'পুরোনো Firestore বাংলাদেশ লোকেশন সিঙ্ক',
    roleEn: 'Legacy Firestore Bangladesh location batch sync',
    requiresApproval: true,
    status: 'kept_until_approved',
  },
  {
    path: 'src/firebase.ts (Firestore db export)',
    roleBn: 'Firestore SDK ইনিশিয়ালাইজেশন ও প্রোফাইল ব্যাকআপ পড়া',
    roleEn: 'Firestore SDK initialization & legacy profile read fallback',
    requiresApproval: true,
    status: 'kept_until_approved',
  },
  {
    path: 'src/firebaseStorage.ts (Firestore metadata fallback)',
    roleBn: 'media_assets Firestore ব্যাকআপ সিঙ্ক (RTDB-এর পাশাপাশি)',
    roleEn: 'Legacy Firestore media_assets metadata mirror alongside RTDB',
    requiresApproval: true,
    status: 'kept_until_approved',
  },
  {
    path: 'firestore.rules & firestore.indexes.json',
    roleBn: 'পুরোনো Firestore সিকিউরিটি রুলস ও ইনডেক্স কনফিগারেশন',
    roleEn: 'Legacy Firestore security rules & index configuration',
    requiresApproval: true,
    status: 'kept_until_approved',
  },
  {
    path: 'firebase-blueprint.json',
    roleBn: 'পুরোনো Firestore স্কিমা ব্লুপ্রিন্ট',
    roleEn: 'Legacy Firestore schema blueprint',
    requiresApproval: true,
    status: 'kept_until_approved',
  },
];

/**
 * Sanitizes any string into a Firebase Realtime Database-safe path key.
 * Firebase RTDB forbids `.`, `#`, `$`, `[`, `]`, `/` and ASCII control chars in keys.
 */
export function sanitizeRtdbKey(raw: string, fallback = 'item'): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[.#$[\]/\u0000-\u001F\u007F]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || fallback).slice(0, 128);
}

/**
 * Recursively sanitizes any payload for Realtime Database storage:
 * - Removes `undefined` properties & sparse holes (RTDB rejects `undefined`)
 * - Converts Date / Firestore Timestamp-like objects to epoch ms numbers
 * - Converts `NaN`/`Infinity` to `null`
 * - Rejects Base64 data URIs inside media_assets to preserve Free Plan bandwidth
 */
export function sanitizeRtdbPayload<T = Record<string, unknown>>(
  value: unknown,
  options?: { forbidBase64?: boolean; depth?: number }
): T {
  const depth = options?.depth ?? 0;
  if (depth > 16) return null as T;

  if (value === undefined) return undefined as unknown as T;
  if (value === null) return null as T;
  if (typeof value === 'boolean') return value as T;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : null) as T;
  }
  if (typeof value === 'string') {
    if (options?.forbidBase64 && isBase64DataUrl(value)) {
      throw new Error('Base64 data URLs are prohibited in Realtime Database media records.');
    }
    return value as T;
  }
  if (value instanceof Date) {
    return value.getTime() as T;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.toDate === 'function') {
      try {
        const d = (obj.toDate as () => Date)();
        if (d instanceof Date && Number.isFinite(d.getTime())) {
          return d.getTime() as T;
        }
      } catch {
        // fallback below
      }
    }
    if (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number') {
      return Math.round(obj.seconds * 1000 + obj.nanoseconds / 1e6) as T;
    }
    if (Array.isArray(value)) {
      const cleanArr = value
        .map((item) => sanitizeRtdbPayload(item, { forbidBase64: options?.forbidBase64, depth: depth + 1 }))
        .filter((item) => item !== undefined);
      return cleanArr as T;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      if (typeof v === 'function') continue;
      const safeKey = sanitizeRtdbKey(k, '');
      if (!safeKey) continue;
      const sanitizedVal = sanitizeRtdbPayload(v, {
        forbidBase64: options?.forbidBase64,
        depth: depth + 1,
      });
      if (sanitizedVal !== undefined) {
        out[safeKey] = sanitizedVal;
      }
    }
    return out as T;
  }
  return null as T;
}

/**
 * Resolves the canonical RTDB path for any PSMS entity across all 30+ modules.
 */
export function buildRtdbModulePath(
  collectionName: string,
  docId: string,
  schoolId?: string
): string | null {
  const safeDocId = sanitizeRtdbKey(docId, '');
  if (!safeDocId) return null;
  const spec = FIRESTORE_TO_RTDB_COLLECTION_SPECS.find(
    (s) => s.firestoreCollection === collectionName || s.rtdbNode === collectionName
  );
  if (!spec) return null;
  if (spec.targetType === 'root') {
    return `${spec.rtdbNode}/${safeDocId}`;
  }
  if (spec.firestoreCollection === 'schools') {
    return `schools/${safeDocId}/profile`;
  }
  const safeSchool = sanitizeRtdbKey(schoolId || '', '');
  if (!safeSchool) return null;
  return `schools/${safeSchool}/${spec.rtdbNode}/${safeDocId}`;
}

/**
 * Deterministic lightweight checksum (FNV-1a 32-bit hex) for backup integrity verification.
 */
export function computeBackupChecksum(jsonText: string): string {
  let h = 2166136261;
  for (let i = 0; i < jsonText.length; i += 1) {
    h ^= jsonText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export interface RtdbMigrationBackupEnvelope {
  format: 'psms_rtdb_migration_backup_v2';
  schemaVersion: string;
  exportedAtIso: string;
  sourceDatabase: string;
  targetDatabase: 'firebase_rtdb';
  counts: Record<string, number>;
  totalRecords: number;
  checksum: string;
  data: Record<string, Array<{ id: string; record: Record<string, unknown> }>>;
}

export function buildMigrationBackupEnvelope(
  sourceDatabase: string,
  collectionsData: Record<string, Array<{ id: string; record: Record<string, unknown> }>>
): RtdbMigrationBackupEnvelope {
  const cleanData: Record<string, Array<{ id: string; record: Record<string, unknown> }>> = {};
  const counts: Record<string, number> = {};
  let totalRecords = 0;

  for (const [col, rows] of Object.entries(collectionsData)) {
    const safeRows = rows.map((row) => ({
      id: sanitizeRtdbKey(row.id, 'doc'),
      record: sanitizeRtdbPayload<Record<string, unknown>>(row.record, { forbidBase64: col === 'media_assets' }),
    }));
    cleanData[col] = safeRows;
    counts[col] = safeRows.length;
    totalRecords += safeRows.length;
  }

  const canonical = JSON.stringify(cleanData);
  return {
    format: 'psms_rtdb_migration_backup_v2',
    schemaVersion: RTDB_SCHEMA_VERSION,
    exportedAtIso: new Date().toISOString(),
    sourceDatabase,
    targetDatabase: 'firebase_rtdb',
    counts,
    totalRecords,
    checksum: computeBackupChecksum(canonical),
    data: cleanData,
  };
}

export function verifyMigrationBackupChecksum(envelope: RtdbMigrationBackupEnvelope): boolean {
  if (!envelope || envelope.format !== 'psms_rtdb_migration_backup_v2' || !envelope.data) {
    return false;
  }
  return computeBackupChecksum(JSON.stringify(envelope.data)) === envelope.checksum;
}

export interface MigrationParityRow {
  collection: string;
  rtdbNode: string;
  sourceCount: number;
  migratedCount: number;
  status: 'matched' | 'partial' | 'empty' | 'skipped';
}

export function computeMigrationParityReport(
  sourceCounts: Record<string, number>,
  migratedCounts: Record<string, number>
): {
  rows: MigrationParityRow[];
  totalSource: number;
  totalMigrated: number;
  matchedCollections: number;
  allMatched: boolean;
} {
  let totalSource = 0;
  let totalMigrated = 0;
  let matchedCollections = 0;

  const rows: MigrationParityRow[] = FIRESTORE_TO_RTDB_COLLECTION_SPECS.map((spec) => {
    const src = Math.max(0, Math.trunc(Number(sourceCounts[spec.firestoreCollection]) || 0));
    const mig = Math.max(0, Math.trunc(Number(migratedCounts[spec.firestoreCollection]) || 0));
    totalSource += src;
    totalMigrated += mig;

    let status: MigrationParityRow['status'] = 'empty';
    if (src === 0 && mig === 0) {
      status = 'empty';
      matchedCollections += 1;
    } else if (mig >= src) {
      status = 'matched';
      matchedCollections += 1;
    } else if (mig > 0) {
      status = 'partial';
    } else {
      status = 'skipped';
    }
    return {
      collection: spec.firestoreCollection,
      rtdbNode: spec.targetType === 'school' ? `schools/{schoolId}/${spec.rtdbNode}` : spec.rtdbNode,
      sourceCount: src,
      migratedCount: mig,
      status,
    };
  });

  return {
    rows,
    totalSource,
    totalMigrated,
    matchedCollections,
    allMatched: rows.every((r) => r.status === 'matched' || r.status === 'empty'),
  };
}

export interface OfflineRtdbOperation {
  opId: string;
  path: string;
  method: 'set' | 'update' | 'remove';
  payload?: Record<string, unknown> | null;
  createdAtMs: number;
  attempts: number;
  lastError?: string;
}

export function enqueueOfflineRtdbOp(
  queue: readonly OfflineRtdbOperation[],
  op: Omit<OfflineRtdbOperation, 'attempts' | 'createdAtMs'>
): OfflineRtdbOperation[] {
  const cleanPath = op.path.trim().replace(/^\/+/, '');
  if (!cleanPath) return [...queue];
  // Deduplicate identical path updates so the latest state wins and quota stays low
  const filtered = queue.filter((existing) => existing.path !== cleanPath);
  return [
    ...filtered,
    {
      ...op,
      path: cleanPath,
      createdAtMs: Date.now(),
      attempts: 0,
    },
  ].slice(-200);
}

export function markOfflineOpFailed(
  queue: readonly OfflineRtdbOperation[],
  opId: string,
  errorMsg: string
): OfflineRtdbOperation[] {
  return queue.map((op) =>
    op.opId === opId
      ? {
          ...op,
          attempts: op.attempts + 1,
          lastError: errorMsg.slice(0, 200),
        }
      : op
  );
}

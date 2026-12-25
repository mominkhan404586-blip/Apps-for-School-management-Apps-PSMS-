import type {
  ApprovalRequest,
  SchoolRecord,
  StudentRecord,
  TeacherRecord,
} from '../types';
import {
  deriveVerificationStatus,
  detectDuplicateRecords,
} from './governanceAndVerification';

export function reconcileFirestoreBackedItems<T extends { id: string }>(
  prevItems: T[],
  remoteItems: T[],
  isFirestoreBacked: (item: T) => boolean,
  deletedIds?: ReadonlySet<string>
): T[] {
  const safeRemote = deletedIds
    ? remoteItems.filter((item) => !deletedIds.has(item.id))
    : remoteItems;
  const remoteIds = new Set(safeRemote.map((item) => item.id));
  const nonFirestoreLocals = prevItems.filter(
    (item) =>
      !isFirestoreBacked(item) &&
      !remoteIds.has(item.id) &&
      !(deletedIds?.has(item.id))
  );
  return [...safeRemote, ...nonFirestoreLocals];
}

export function isApprovalRequestFirestoreBacked(req: ApprovalRequest): boolean {
  return req.type === 'school' || req.type === 'guardian';
}

export function isTeacherRequestFirestoreBacked(req: { category?: string }): boolean {
  return req.category === 'new_registration';
}

export function isResolvedRequestStatus(status: string): boolean {
  return (
    status === 'verified' ||
    status === 'approved' ||
    status === 'rejected' ||
    status === 'suspended'
  );
}

export function selectClearableRequestIds<T extends { id: string; status: string }>(
  items: T[],
  scope: 'all' | 'resolved'
): string[] {
  if (scope === 'all') {
    return items.map((item) => item.id);
  }
  return items.filter((item) => isResolvedRequestStatus(item.status)).map((item) => item.id);
}

export interface LiveVerificationMetric {
  id: 'schools' | 'teachers' | 'students' | 'documents' | 'duplicates' | 'location';
  percent: number;
  detailText: string;
}

function pct(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

export function computeLiveVerificationProgress(input: {
  schools: SchoolRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
}): Record<LiveVerificationMetric['id'], LiveVerificationMetric> {
  const { schools, teachers, students } = input;

  const schoolsVerified = schools.filter((s) => deriveVerificationStatus(s) === 'verified').length;
  const teachersVerified = teachers.filter((t) => deriveVerificationStatus(t) === 'verified').length;
  const studentsVerified = students.filter((s) => deriveVerificationStatus(s) === 'verified').length;

  const totalDocs =
    teachers.reduce((sum, t) => sum + (t.documents?.length ?? 0), 0) +
    students.reduce((sum, s) => sum + (s.documents?.length ?? 0), 0);
  const verifiedDocs =
    teachers.reduce(
      (sum, t) =>
        sum + (deriveVerificationStatus(t) === 'verified' ? t.documents?.length ?? 0 : 0),
      0
    ) +
    students.reduce(
      (sum, s) => sum + (s.documents?.filter((d) => d.verified).length ?? 0),
      0
    );

  const totalEntities = schools.length + teachers.length + students.length;
  const duplicateCount = detectDuplicateRecords(schools, teachers, students).length;
  const cleanPct =
    totalEntities === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(((totalEntities - Math.min(duplicateCount, totalEntities)) / totalEntities) * 100)));

  const schoolsWithValidLocation = schools.filter(
    (s) =>
      Boolean(s.division && s.district && s.upazila && s.addressSource !== 'MANUAL') ||
      s.addressVerified === true
  ).length;

  return {
    schools: {
      id: 'schools',
      percent: pct(schoolsVerified, schools.length),
      detailText: `${schoolsVerified} / ${schools.length}`,
    },
    teachers: {
      id: 'teachers',
      percent: pct(teachersVerified, teachers.length),
      detailText: `${teachersVerified} / ${teachers.length}`,
    },
    students: {
      id: 'students',
      percent: pct(studentsVerified, students.length),
      detailText: `${studentsVerified} / ${students.length}`,
    },
    documents: {
      id: 'documents',
      percent: pct(verifiedDocs, totalDocs),
      detailText: totalDocs > 0 ? `${verifiedDocs} / ${totalDocs}` : '0 / 0',
    },
    duplicates: {
      id: 'duplicates',
      percent: cleanPct,
      detailText: totalEntities > 0 ? `${cleanPct}% (${duplicateCount})` : '0%',
    },
    location: {
      id: 'location',
      percent: pct(schoolsWithValidLocation, schools.length),
      detailText: `${schoolsWithValidLocation} / ${schools.length}`,
    },
  };
}

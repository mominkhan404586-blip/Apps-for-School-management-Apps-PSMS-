import type {
  ParentAccountRecord,
  ProfileVerificationStatus,
  Role,
  SchoolRecord,
  StudentRecord,
} from '../types';
import { resolveGenderAwareAvatar } from './userAccountProfileEngine';

export type ParentStatusFilter =
  | 'ALL'
  | 'active'
  | 'inactive'
  | 'suspended'
  | 'pending'
  | 'rejected'
  | 'verified'
  | 'deactivated';

export interface ParentSectorChildSummary {
  student: StudentRecord;
  school?: SchoolRecord;
  isInActorSchool: boolean;
}

export interface ParentSectorSummary {
  totalChildrenCount: number;
  inScopeChildrenCount: number;
  outOfScopeChildrenCount: number;
  linkedChildren: ParentSectorChildSummary[];
  schoolIds: string[];
}

export interface ParentAccessEvaluation {
  allowed: boolean;
  errorBn?: string;
  errorEn?: string;
}

export interface ParentDirectoryMetrics {
  totalParents: number;
  activeParents: number;
  inactiveParents: number;
  suspendedParents: number;
  pendingParents: number;
  rejectedParents: number;
  totalChildrenLinked: number;
}

export interface ParentProfileEditPatch {
  name?: string;
  mobile?: string;
  email?: string;
  address?: string;
  gender?: 'Male' | 'Female' | 'Other';
  photoUrl?: string;
}

function normalizePhone(raw?: string): string {
  return (raw ?? '').replace(/\s+/g, '').trim().toLowerCase();
}

export function isParentActiveStatus(status?: string | null): boolean {
  const s = (status ?? '').trim().toLowerCase();
  return s === 'verified' || s === 'active' || s === 'approved';
}

export function isParentInactiveStatus(status?: string | null): boolean {
  const s = (status ?? '').trim().toLowerCase();
  return s === 'deactivated' || s === 'inactive';
}

export function isParentPendingStatus(status?: string | null): boolean {
  const s = (status ?? '').trim().toLowerCase();
  return !s || s === 'pending' || s === 'reverification_required';
}

export function isParentSuspendedStatus(status?: string | null): boolean {
  return (status ?? '').trim().toLowerCase() === 'suspended';
}

export function isParentRejectedStatus(status?: string | null): boolean {
  return (status ?? '').trim().toLowerCase() === 'rejected';
}

export function getLinkedChildrenForParent(
  parent: ParentAccountRecord,
  students: StudentRecord[]
): StudentRecord[] {
  const seen = new Set<string>();
  const result: StudentRecord[] = [];
  for (const childId of parent.linkedChildIds ?? []) {
    const match = students.find((s) => s.id === childId);
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      result.push(match);
    }
  }
  for (const st of students) {
    if (st.guardianUserId === parent.id && !seen.has(st.id)) {
      seen.add(st.id);
      result.push(st);
    }
  }
  return result;
}

export function computeParentSectorSummary(
  parent: ParentAccountRecord,
  students: StudentRecord[],
  schools: SchoolRecord[],
  scopedSchoolId?: string
): ParentSectorSummary {
  const children = getLinkedChildrenForParent(parent, students);
  const cleanScope = (scopedSchoolId ?? '').trim();
  const linkedChildren: ParentSectorChildSummary[] = children.map((student) => ({
    student,
    school: schools.find((sc) => sc.id === student.schoolId),
    isInActorSchool: !cleanScope || student.schoolId === cleanScope,
  }));
  const inScopeChildrenCount = linkedChildren.filter((c) => c.isInActorSchool).length;
  const schoolIds = Array.from(new Set(children.map((c) => c.schoolId).filter(Boolean)));
  return {
    totalChildrenCount: linkedChildren.length,
    inScopeChildrenCount,
    outOfScopeChildrenCount: linkedChildren.length - inScopeChildrenCount,
    linkedChildren,
    schoolIds,
  };
}

export function computeParentDirectoryMetrics(
  parents: ParentAccountRecord[],
  students: StudentRecord[],
  actorRole: Role,
  schoolId?: string
): ParentDirectoryMetrics {
  const scopedParents = filterParentsForActor({
    parents,
    students,
    actorRole,
    schoolId,
    statusFilter: 'ALL',
  });
  const cleanScope = actorRole === 'school_admin' ? (schoolId ?? '').trim() : '';
  const uniqueChildIds = new Set<string>();
  for (const p of scopedParents) {
    const children = getLinkedChildrenForParent(p, students);
    for (const c of children) {
      if (!cleanScope || c.schoolId === cleanScope) {
        uniqueChildIds.add(c.id);
      }
    }
  }
  return {
    totalParents: scopedParents.length,
    activeParents: scopedParents.filter((p) => isParentActiveStatus(p.verificationStatus)).length,
    inactiveParents: scopedParents.filter((p) => isParentInactiveStatus(p.verificationStatus)).length,
    suspendedParents: scopedParents.filter((p) => isParentSuspendedStatus(p.verificationStatus)).length,
    pendingParents: scopedParents.filter((p) => isParentPendingStatus(p.verificationStatus)).length,
    rejectedParents: scopedParents.filter((p) => isParentRejectedStatus(p.verificationStatus)).length,
    totalChildrenLinked: uniqueChildIds.size,
  };
}

export function findParentForStudent(
  student: StudentRecord,
  parents: ParentAccountRecord[]
): ParentAccountRecord | undefined {
  if (!parents || parents.length === 0) return undefined;
  if (student.guardianUserId) {
    const byUid = parents.find((p) => p.id === student.guardianUserId);
    if (byUid) return byUid;
  }
  const byLinkedId = parents.find((p) => (p.linkedChildIds ?? []).includes(student.id));
  if (byLinkedId) return byLinkedId;
  const studentMob = normalizePhone(student.guardianMobile);
  if (studentMob.length >= 6) {
    return parents.find((p) => normalizePhone(p.mobile) === studentMob);
  }
  return undefined;
}

export function filterParentsForActor(params: {
  parents: ParentAccountRecord[];
  students: StudentRecord[];
  actorRole: Role;
  schoolId?: string;
  search?: string;
  statusFilter?: ParentStatusFilter;
}): ParentAccountRecord[] {
  const cleanSchoolId = (params.schoolId ?? '').trim();
  const q = (params.search ?? '').trim().toLowerCase();
  const statusFilter = params.statusFilter ?? 'ALL';

  const schoolStudentIds = new Set(
    cleanSchoolId
      ? params.students.filter((s) => s.schoolId === cleanSchoolId).map((s) => s.id)
      : []
  );

  return params.parents.filter((p) => {
    if (params.actorRole === 'school_admin') {
      if (!cleanSchoolId) return false;
      const hasLinkedChildInSchool =
        (p.linkedChildIds ?? []).some((cid) => schoolStudentIds.has(cid)) ||
        params.students.some((s) => s.schoolId === cleanSchoolId && s.guardianUserId === p.id);
      const hasMatchingSchoolId = Boolean(p.schoolId && p.schoolId === cleanSchoolId);
      if (!hasLinkedChildInSchool && !hasMatchingSchoolId) {
        return false;
      }
    }

    if (statusFilter !== 'ALL') {
      if (statusFilter === 'pending') {
        if (!isParentPendingStatus(p.verificationStatus)) return false;
      } else if (statusFilter === 'active' || statusFilter === 'verified') {
        if (!isParentActiveStatus(p.verificationStatus)) return false;
      } else if (statusFilter === 'inactive' || statusFilter === 'deactivated') {
        if (!isParentInactiveStatus(p.verificationStatus)) return false;
      } else if (statusFilter === 'suspended') {
        if (!isParentSuspendedStatus(p.verificationStatus)) return false;
      } else if (statusFilter === 'rejected') {
        if (!isParentRejectedStatus(p.verificationStatus)) return false;
      }
    }

    if (q) {
      const children = getLinkedChildrenForParent(p, params.students);
      const visibleChildren =
        params.actorRole === 'school_admin' && cleanSchoolId
          ? children.filter((c) => c.schoolId === cleanSchoolId)
          : children;
      const hay = [
        p.name,
        p.username,
        p.uniqueIdCode,
        p.mobile,
        p.email ?? '',
        p.address ?? '',
        ...visibleChildren.map((c) => `${c.nameBn} ${c.nameEn} ${c.permanentId} ${c.className}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function editParentAccountProfile(
  parent: ParentAccountRecord,
  patch: ParentProfileEditPatch,
  actorName: string
): ParentAccountRecord {
  const nowIso = new Date().toISOString();
  const nextGender =
    patch.gender === 'Male' || patch.gender === 'Female' || patch.gender === 'Other'
      ? patch.gender
      : parent.gender;
  const nextName = patch.name !== undefined ? patch.name.trim() || parent.name : parent.name;
  const nextMobile = patch.mobile !== undefined ? patch.mobile.trim() || parent.mobile : parent.mobile;
  const nextEmail = patch.email !== undefined ? patch.email.trim() || undefined : parent.email;
  const nextAddress = patch.address !== undefined ? patch.address.trim() || undefined : parent.address;
  const explicitPhoto = patch.photoUrl !== undefined ? patch.photoUrl.trim() : parent.photoUrl;
  const resolvedPhoto = explicitPhoto
    ? explicitPhoto
    : resolveGenderAwareAvatar({ photoUrl: undefined, gender: nextGender, role: 'guardian' });

  return {
    ...parent,
    name: nextName,
    mobile: nextMobile,
    email: nextEmail,
    address: nextAddress,
    gender: nextGender,
    photoUrl: resolvedPhoto,
    lastStatusAction: 'edited',
    lastStatusUpdatedBy: actorName,
    lastStatusUpdatedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function applyParentStatusTransition(
  parent: ParentAccountRecord,
  nextStatus: ProfileVerificationStatus,
  actorName: string,
  reason: string
): ParentAccountRecord {
  const nowIso = new Date().toISOString();
  const cleanReason = reason.trim();
  const prevStatus = parent.verificationStatus;

  let action: ParentAccountRecord['lastStatusAction'] = 'pending';
  const nextActive = isParentActiveStatus(nextStatus);
  const nextInactive = isParentInactiveStatus(nextStatus);
  const nextSuspended = isParentSuspendedStatus(nextStatus);
  const nextRejected = isParentRejectedStatus(nextStatus);

  if (nextActive) {
    if (isParentSuspendedStatus(prevStatus)) {
      action = 'unsuspended';
    } else if (isParentInactiveStatus(prevStatus)) {
      action = 'reactivated';
    } else {
      action = 'approved';
    }
  } else if (nextSuspended) {
    action = 'suspended';
  } else if (nextInactive) {
    action = 'deactivated';
  } else if (nextRejected) {
    action = 'rejected';
  }

  return {
    ...parent,
    verificationStatus: nextStatus,
    suspensionReason: nextSuspended
      ? cleanReason || parent.suspensionReason || 'Suspended by administrator'
      : undefined,
    deactivationReason: nextInactive
      ? cleanReason || parent.deactivationReason || 'Deactivated by administrator'
      : undefined,
    rejectionReason: nextRejected
      ? cleanReason || parent.rejectionReason || 'Rejected by administrator'
      : undefined,
    approvedBy: nextActive ? actorName : parent.approvedBy,
    approvedAt: nextActive ? nowIso : parent.approvedAt,
    suspendedAt: nextSuspended ? nowIso : parent.suspendedAt,
    deactivatedAt: nextInactive ? nowIso : parent.deactivatedAt,
    rejectedAt: nextRejected ? nowIso : parent.rejectedAt,
    lastStatusReason: cleanReason || undefined,
    lastStatusAction: action,
    lastStatusUpdatedBy: actorName,
    lastStatusUpdatedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function evaluateParentAccountAccess(
  parent: Pick<ParentAccountRecord, 'verificationStatus'>
): ParentAccessEvaluation {
  if (isParentPendingStatus(parent.verificationStatus)) {
    return {
      allowed: false,
      errorBn: 'আপনার অভিভাবক অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।',
      errorEn: 'Your Parent account is pending admin approval.',
    };
  }
  if (isParentSuspendedStatus(parent.verificationStatus)) {
    return {
      allowed: false,
      errorBn: 'আপনার অভিভাবক অ্যাকাউন্টটি সাময়িকভাবে স্থগিত (Suspended) করা হয়েছে।',
      errorEn: 'Your Parent account has been suspended by an administrator.',
    };
  }
  if (isParentInactiveStatus(parent.verificationStatus)) {
    return {
      allowed: false,
      errorBn: 'আপনার অভিভাবক অ্যাকাউন্টটি অ্যাডমিন কর্তৃক নিষ্ক্রিয় (Inactive/Deactivated) করা হয়েছে।',
      errorEn: 'Your Parent account has been deactivated by an administrator.',
    };
  }
  if (isParentRejectedStatus(parent.verificationStatus)) {
    return {
      allowed: false,
      errorBn: 'আপনার অভিভাবক অ্যাকাউন্টের আবেদনটি প্রত্যাখ্যান (Rejected) করা হয়েছে।',
      errorEn: 'Your Parent account application was rejected by an administrator.',
    };
  }
  return { allowed: true };
}

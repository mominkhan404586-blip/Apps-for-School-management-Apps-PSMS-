import type { Role } from '../types';

export interface ScopedUserPatchInput {
  actorRole: Role;
  isBootAdmin: boolean;
  targetUid: string;
  email: string;
  displayName: string;
  assignedRole: Role | 'pending';
  status: 'active' | 'pending' | 'suspended' | 'rejected' | 'deactivated';
  isActive: boolean;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
}

export interface ScopedUserPatchResult {
  mode: 'upsert' | 'update_only';
  fields: Record<string, unknown>;
}

/**
 * Builds a Firestore `/users/{uid}` patch strictly matching `firestore.rules`.
 *
 * School Admins may only update a narrow allow-list of fields on existing
 * teacher/guardian profiles (`role`, `status`, `isActive`, `schoolId`, and
 * `teacherId` or `parentId` + `updatedAt`). Sending `uid`, `email`,
 * `displayName`, or `createdAt` causes `PERMISSION_DENIED`.
 */
export function buildScopedUserPatchForApproval(
  input: ScopedUserPatchInput
): ScopedUserPatchResult {
  const isSchoolAdminActor = input.actorRole === 'school_admin' && !input.isBootAdmin;
  const isTeacherTarget =
    input.assignedRole === 'teacher' || (input.assignedRole === 'pending' && Boolean(input.teacherId));
  const isGuardianTarget =
    input.assignedRole === 'guardian' || (input.assignedRole === 'pending' && Boolean(input.parentId));

  if (isSchoolAdminActor && (isTeacherTarget || isGuardianTarget)) {
    const allowedPatch: Record<string, unknown> = {
      role: input.assignedRole,
      status: input.status,
      isActive: input.isActive,
    };
    if (input.schoolId) {
      allowedPatch.schoolId = input.schoolId;
    }
    if (isTeacherTarget && !isGuardianTarget && input.teacherId) {
      allowedPatch.teacherId = input.teacherId;
    } else if (isGuardianTarget && !isTeacherTarget && input.parentId) {
      allowedPatch.parentId = input.parentId;
    }
    return { mode: 'update_only', fields: allowedPatch };
  }

  const fullPatch: Record<string, unknown> = {
    uid: input.targetUid,
    email: input.email,
    displayName: input.displayName,
    role: input.assignedRole,
    status: input.status,
    isActive: input.isActive,
  };
  if (input.schoolId) {
    fullPatch.schoolId = input.schoolId;
  }
  if (input.teacherId) {
    fullPatch.teacherId = input.teacherId;
  }
  if (input.parentId) {
    fullPatch.parentId = input.parentId;
  }
  return { mode: 'upsert', fields: fullPatch };
}

/**
 * Normalizes email lookup candidates so Firestore exact-match queries find
 * user profiles stored in either lowercase or original case.
 */
export function normalizeEmailLookupCandidates(email?: string): string[] {
  const trimmed = (email ?? '').trim();
  if (!trimmed) return [];
  const lower = trimmed.toLowerCase();
  return lower === trimmed ? [lower] : [lower, trimmed];
}

export interface RtdbWarningMessage {
  code: 'PERMISSION_DENIED' | 'TIMEOUT' | 'NETWORK' | 'WRITE_FAILED';
  bn: string;
  en: string;
}

/**
 * Maps raw Firebase Realtime Database error strings to clear user-facing diagnostics.
 */
export function classifyRtdbSyncWarning(rawMessage: string): RtdbWarningMessage {
  const lower = (rawMessage || '').toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('permission denied')) {
    return {
      code: 'PERMISSION_DENIED',
      bn: 'Firestore-এ সংরক্ষণ হয়েছে, কিন্তু Realtime Database Rules অনুমোদন দেয়নি। Firebase Console → Realtime Database → Rules-এ database.rules.json প্রকাশ করুন।',
      en: 'Saved to Firestore, but Realtime Database Rules denied the write. Publish database.rules.json in Firebase Console → Realtime Database → Rules.',
    };
  }
  if (lower.includes('timeout')) {
    return {
      code: 'TIMEOUT',
      bn: 'Firestore-এ সংরক্ষণ হয়েছে, কিন্তু Realtime Database থেকে সময়মতো সাড়া পাওয়া যায়নি।',
      en: 'Saved to Firestore, but Realtime Database write timed out.',
    };
  }
  if (lower.includes('network') || lower.includes('offline') || lower.includes('unavailable')) {
    return {
      code: 'NETWORK',
      bn: 'Firestore-এ সংরক্ষণ হয়েছে, কিন্তু নেটওয়ার্ক সমস্যার কারণে Realtime Database সিঙ্ক হয়নি।',
      en: 'Saved to Firestore, but Realtime Database sync failed due to network connectivity.',
    };
  }
  return {
    code: 'WRITE_FAILED',
    bn: `Firestore-এ সংরক্ষণ হয়েছে, কিন্তু Realtime Database আপডেট হয়নি: ${rawMessage}`,
    en: `Saved to Firestore, but Realtime Database update failed: ${rawMessage}`,
  };
}

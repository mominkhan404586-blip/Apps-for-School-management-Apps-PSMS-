import type {
  AdminAccount,
  ParentAccountRecord,
  Role,
  SchoolRecord,
  TeacherRecord,
} from '../types';

export type ManagedAccountRole = 'admin' | 'teacher' | 'parent';

export type AccountAuthSyncStatus =
  | 'synced'
  | 'pending_cloud_function'
  | 'not_applicable';

export interface UnifiedManagedAccountItem {
  accountId: string;
  uid?: string;
  name: string;
  email?: string;
  mobile?: string;
  role: ManagedAccountRole;
  roleLabelBn: string;
  roleLabelEn: string;
  schoolId?: string;
  schoolName?: string;
  status: 'active' | 'suspended' | 'pending' | 'rejected' | 'deactivated';
  photoUrl?: string;
  isMainOwner: boolean;
  canManage: boolean;
  lockReasonBn?: string;
  lockReasonEn?: string;
}

export interface RecycledAccountRecord {
  recycleId: string;
  accountId: string;
  uid?: string;
  name: string;
  email?: string;
  mobile?: string;
  role: ManagedAccountRole;
  subRole?: string;
  schoolId?: string;
  schoolName?: string;
  photoUrl?: string;
  previousStatus: string;
  deletedAt: string;
  deletedByUid: string;
  deletedByName: string;
  deletedByRole: Role;
  deletionReason: string;
  authSyncStatus: AccountAuthSyncStatus;
  snapshot: Record<string, unknown>;
}

export interface ActorPermissionContext {
  actorRole: Role;
  actorId?: string;
  actorEmail?: string;
  actorIsMainOwner?: boolean;
  actorSchoolId?: string;
}

export interface TargetAccountContext {
  targetRole: ManagedAccountRole;
  targetId: string;
  targetUid?: string;
  targetEmail?: string;
  targetSchoolId?: string;
  targetIsMainOwner?: boolean;
}

export interface AccountPermissionCheckResult {
  allowed: boolean;
  reasonCode?:
    | 'OK'
    | 'UNAUTHORIZED_ROLE'
    | 'CANNOT_MODIFY_MAIN_OWNER'
    | 'CANNOT_MODIFY_SELF'
    | 'SCHOOL_ADMIN_CANNOT_MANAGE_ADMIN'
    | 'CROSS_SCHOOL_DENIED'
    | 'SUB_ADMIN_CANNOT_MANAGE_ADMIN';
  reasonBn?: string;
  reasonEn?: string;
}

export const BOOT_SUPER_ADMIN_EMAIL = 'mominkhan404586@gmail.com';

export function isProtectedMainOwnerAccount(account: {
  email?: string;
  username?: string;
  isPrimaryOwner?: boolean;
  isMainOwner?: boolean;
  permissions?: string[];
  accessLevel?: string;
}): boolean {
  const email = String(account.email ?? '').trim().toLowerCase();
  if (email === BOOT_SUPER_ADMIN_EMAIL) return true;
  if (account.isPrimaryOwner === true || account.isMainOwner === true) return true;
  if (
    account.accessLevel === 'Super Central Admin' &&
    Array.isArray(account.permissions) &&
    account.permissions.includes('*')
  ) {
    return true;
  }
  return false;
}

/**
 * Pure server/client RBAC guard for Suspend, Reactivate, Soft Delete, Restore, and Permanent Delete.
 */
export function canActorManageAccount(
  actor: ActorPermissionContext,
  target: TargetAccountContext
): AccountPermissionCheckResult {
  const actorEmail = String(actor.actorEmail ?? '').trim().toLowerCase();
  const targetEmail = String(target.targetEmail ?? '').trim().toLowerCase();

  // Never allow modifying the Main System Owner account
  if (target.targetIsMainOwner || targetEmail === BOOT_SUPER_ADMIN_EMAIL) {
    return {
      allowed: false,
      reasonCode: 'CANNOT_MODIFY_MAIN_OWNER',
      reasonBn: 'মূল Super Admin অ্যাকাউন্ট সুরক্ষিত — এটি স্থগিত বা মুছে ফেলা যাবে না।',
      reasonEn: 'Primary Super Admin account is protected and cannot be suspended or deleted.',
    };
  }

  // Never allow self-deletion / self-suspension from Account Management
  if (
    (actor.actorId && target.targetId && actor.actorId === target.targetId) ||
    (actor.actorId && target.targetUid && actor.actorId === target.targetUid) ||
    (actorEmail && targetEmail && actorEmail === targetEmail)
  ) {
    return {
      allowed: false,
      reasonCode: 'CANNOT_MODIFY_SELF',
      reasonBn: 'নিজের সক্রিয় অ্যাকাউন্ট এখান থেকে স্থগিত বা মুছে ফেলা যাবে না।',
      reasonEn: 'You cannot suspend or delete your own active account from Account Management.',
    };
  }

  if (actor.actorRole === 'central_admin') {
    const isMainOwner = Boolean(actor.actorIsMainOwner || actorEmail === BOOT_SUPER_ADMIN_EMAIL);
    if (target.targetRole === 'admin' && !isMainOwner) {
      return {
        allowed: false,
        reasonCode: 'SUB_ADMIN_CANNOT_MANAGE_ADMIN',
        reasonBn: 'কেবল মূল Super Admin অন্যান্য Admin অ্যাকাউন্ট পরিচালনা করতে পারবেন।',
        reasonEn: 'Only the Primary Super Admin can manage other Admin accounts.',
      };
    }
    return { allowed: true, reasonCode: 'OK' };
  }

  if (actor.actorRole === 'school_admin') {
    if (target.targetRole === 'admin') {
      return {
        allowed: false,
        reasonCode: 'SCHOOL_ADMIN_CANNOT_MANAGE_ADMIN',
        reasonBn: 'School Admin কোনো Admin অ্যাকাউন্ট পরিচালনা করতে পারবেন না।',
        reasonEn: 'School Admin cannot manage Admin accounts.',
      };
    }
    if (!actor.actorSchoolId || !target.targetSchoolId || actor.actorSchoolId !== target.targetSchoolId) {
      return {
        allowed: false,
        reasonCode: 'CROSS_SCHOOL_DENIED',
        reasonBn: 'অন্য বিদ্যালয়ের অ্যাকাউন্ট পরিচালনা করার অনুমতি নেই।',
        reasonEn: 'Cannot manage accounts belonging to another school.',
      };
    }
    return { allowed: true, reasonCode: 'OK' };
  }

  return {
    allowed: false,
    reasonCode: 'UNAUTHORIZED_ROLE',
    reasonBn: 'এই অ্যাকাউন্ট পরিচালনার অনুমতি আপনার নেই।',
    reasonEn: 'Your role does not have permission to manage accounts.',
  };
}

export function normalizeAccountStatus(
  rawStatus?: string
): 'active' | 'suspended' | 'pending' | 'rejected' | 'deactivated' {
  const s = String(rawStatus ?? 'active').toLowerCase();
  if (s === 'suspended' || s === 'blocked') return 'suspended';
  if (s === 'pending' || s === 'under_review' || s === 'revision_requested') return 'pending';
  if (s === 'rejected') return 'rejected';
  if (s === 'deactivated' || s === 'archived' || s === 'inactive') return 'deactivated';
  return 'active';
}

export function buildUnifiedAccountDirectory(input: {
  admins: AdminAccount[];
  teachers: TeacherRecord[];
  parents: ParentAccountRecord[];
  schools: SchoolRecord[];
  actor: ActorPermissionContext;
}): UnifiedManagedAccountItem[] {
  const schoolNameById = new Map<string, string>();
  for (const s of input.schools) {
    schoolNameById.set(s.id, s.nameBn || s.nameEn || s.code || s.id);
  }

  const items: UnifiedManagedAccountItem[] = [];

  if (input.actor.actorRole === 'central_admin') {
    for (const adm of input.admins) {
      const isMainOwner = isProtectedMainOwnerAccount(adm);
      const check = canActorManageAccount(input.actor, {
        targetRole: 'admin',
        targetId: adm.id,
        targetEmail: adm.email,
        targetIsMainOwner: isMainOwner,
      });
      items.push({
        accountId: adm.id,
        uid: (adm as unknown as { uid?: string }).uid,
        name: adm.name || adm.username,
        email: adm.email,
        mobile: adm.mobile,
        role: 'admin',
        roleLabelBn: isMainOwner ? 'Super Admin' : adm.accessLevel || 'Sub-Admin',
        roleLabelEn: isMainOwner ? 'Super Admin' : adm.accessLevel || 'Sub-Admin',
        schoolId: 'CENTRAL',
        schoolName: 'Central Portal',
        status: normalizeAccountStatus(adm.status),
        photoUrl: adm.photoUrl,
        isMainOwner,
        canManage: check.allowed,
        lockReasonBn: check.reasonBn,
        lockReasonEn: check.reasonEn,
      });
    }
  }

  for (const t of input.teachers) {
    if (
      input.actor.actorRole === 'school_admin' &&
      (!input.actor.actorSchoolId || t.schoolId !== input.actor.actorSchoolId)
    ) {
      continue;
    }
    const check = canActorManageAccount(input.actor, {
      targetRole: 'teacher',
      targetId: t.id,
      targetUid: (t as unknown as { ownerUid?: string; uid?: string }).uid ?? (t as unknown as { ownerUid?: string }).ownerUid,
      targetEmail: t.email,
      targetSchoolId: t.schoolId,
    });
    items.push({
      accountId: t.id,
      uid: (t as unknown as { uid?: string }).uid,
      name: t.nameBn || t.nameEn || t.id,
      email: t.email,
      mobile: t.mobile,
      role: 'teacher',
      roleLabelBn: t.designation || 'শিক্ষক',
      roleLabelEn: t.designation || 'Teacher',
      schoolId: t.schoolId,
      schoolName: t.schoolNameBn || schoolNameById.get(t.schoolId) || t.schoolId,
      status: normalizeAccountStatus(t.status),
      photoUrl: t.photoUrl,
      isMainOwner: false,
      canManage: check.allowed,
      lockReasonBn: check.reasonBn,
      lockReasonEn: check.reasonEn,
    });
  }

  for (const p of input.parents) {
    const parentSchoolId = p.schoolId || '';
    if (
      input.actor.actorRole === 'school_admin' &&
      (!input.actor.actorSchoolId || parentSchoolId !== input.actor.actorSchoolId)
    ) {
      continue;
    }
    const check = canActorManageAccount(input.actor, {
      targetRole: 'parent',
      targetId: p.id,
      targetUid: p.ownerUid,
      targetEmail: p.email,
      targetSchoolId: parentSchoolId || undefined,
    });
    items.push({
      accountId: p.id,
      uid: p.ownerUid,
      name: p.name || p.mobile || p.id,
      email: p.email,
      mobile: p.mobile,
      role: 'parent',
      roleLabelBn: 'অভিভাবক',
      roleLabelEn: 'Parent',
      schoolId: parentSchoolId || undefined,
      schoolName:
        (parentSchoolId ? schoolNameById.get(parentSchoolId) : undefined) || '—',
      status: normalizeAccountStatus(p.verificationStatus),
      photoUrl: p.photoUrl,
      isMainOwner: false,
      canManage: check.allowed,
      lockReasonBn: check.reasonBn,
      lockReasonEn: check.reasonEn,
    });
  }

  return items;
}

export function buildRecycledAccountRecord(input: {
  accountId: string;
  uid?: string;
  name: string;
  email?: string;
  mobile?: string;
  role: ManagedAccountRole;
  subRole?: string;
  schoolId?: string;
  schoolName?: string;
  photoUrl?: string;
  previousStatus: string;
  deletedByUid: string;
  deletedByName: string;
  deletedByRole: Role;
  deletionReason: string;
  authSyncStatus?: AccountAuthSyncStatus;
  snapshot: Record<string, unknown>;
  nowIso?: string;
}): RecycledAccountRecord {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const safeId = input.accountId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  const stamp = Date.parse(nowIso) || Date.now();
  const recycleId = `rcy_${input.role}_${safeId}_${stamp}`;

  return {
    recycleId,
    accountId: input.accountId,
    ...(input.uid ? { uid: input.uid } : {}),
    name: String(input.name || input.accountId).slice(0, 140),
    ...(input.email ? { email: String(input.email).trim().slice(0, 180) } : {}),
    ...(input.mobile ? { mobile: String(input.mobile).trim().slice(0, 32) } : {}),
    role: input.role,
    ...(input.subRole ? { subRole: String(input.subRole).slice(0, 80) } : {}),
    ...(input.schoolId ? { schoolId: String(input.schoolId).slice(0, 64) } : {}),
    ...(input.schoolName ? { schoolName: String(input.schoolName).slice(0, 160) } : {}),
    ...(input.photoUrl && !input.photoUrl.startsWith('data:')
      ? { photoUrl: String(input.photoUrl).slice(0, 2048) }
      : {}),
    previousStatus: String(input.previousStatus || 'active').slice(0, 40),
    deletedAt: nowIso,
    deletedByUid: String(input.deletedByUid || 'unknown').slice(0, 128),
    deletedByName: String(input.deletedByName || 'Admin').slice(0, 120),
    deletedByRole: input.deletedByRole,
    deletionReason: String(input.deletionReason || 'Moved to Recycle Bin by Admin').trim().slice(0, 300),
    authSyncStatus: input.authSyncStatus ?? 'pending_cloud_function',
    snapshot: { ...input.snapshot },
  };
}

export function filterRecycledAccountsForActor(
  records: RecycledAccountRecord[],
  actor: ActorPermissionContext
): RecycledAccountRecord[] {
  const sorted = [...records].sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
  if (actor.actorRole === 'central_admin') return sorted;
  if (actor.actorRole === 'school_admin' && actor.actorSchoolId) {
    return sorted.filter(
      (r) => r.role !== 'admin' && r.schoolId === actor.actorSchoolId
    );
  }
  return [];
}

export function validateRestoreCandidate(
  record: RecycledAccountRecord,
  existingAccountIds: Set<string>
): { ok: boolean; errorBn?: string; errorEn?: string } {
  if (!record || !record.snapshot || typeof record.snapshot !== 'object') {
    return {
      ok: false,
      errorBn: 'পুনরুদ্ধারযোগ্য অ্যাকাউন্ট ডেটা পাওয়া যায়নি।',
      errorEn: 'Restorable account snapshot is missing.',
    };
  }
  if (existingAccountIds.has(record.accountId)) {
    return {
      ok: false,
      errorBn: 'একই User ID-এর একটি অ্যাকাউন্ট ইতিমধ্যেই সক্রিয় তালিকায় রয়েছে।',
      errorEn: 'An account with this User ID already exists in the active directory.',
    };
  }
  return { ok: true };
}

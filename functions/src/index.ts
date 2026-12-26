import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import * as functionsV1 from 'firebase-functions/v1';

const PROJECT_ID = 'school-management-apk';
const FIRESTORE_DATABASE_ID = 'ai-studio-schoolmanagement-5d63cd27-f6ca-432e-badb-c7d2f2e7d66d';
const RTDB_URL = 'https://school-management-apk-default-rtdb.asia-southeast1.firebasedatabase.app';
const STORAGE_BUCKET = 'school-management-apk.firebasestorage.app';
const BOOT_ADMIN_EMAIL = 'mominkhan404586@gmail.com';
const GRACE_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

const app = getApps().length ? getApps()[0] : initializeApp({
  projectId: PROJECT_ID,
  databaseURL: RTDB_URL,
  storageBucket: STORAGE_BUCKET,
});

const adminAuth = getAuth(app);
const adminDb = getFirestore(app, FIRESTORE_DATABASE_ID);
const adminRtdb = getDatabase(app);
const adminStorage = getStorage(app);

async function assertSuperAdminOrSchoolAdmin(
  callerUid: string | undefined,
  callerEmail: string | undefined,
  emailVerified: boolean | undefined,
  requiredSchoolId?: string,
  allowSchoolAdmin = false
): Promise<{ actorRole: 'central_admin' | 'school_admin'; schoolId?: string }> {
  if (!callerUid || !emailVerified) {
    throw new HttpsError('unauthenticated', 'Verified Firebase Authentication is required.');
  }

  if ((callerEmail ?? '').trim().toLowerCase() === BOOT_ADMIN_EMAIL.toLowerCase()) {
    return { actorRole: 'central_admin' };
  }

  const adminSnap = await adminDb.doc(`admins/${callerUid}`).get();
  if (adminSnap.exists && adminSnap.data()?.accessLevel === 'Super Central Admin') {
    return { actorRole: 'central_admin' };
  }

  if (allowSchoolAdmin && requiredSchoolId) {
    const userSnap = await adminDb.doc(`users/${callerUid}`).get();
    const u = userSnap.data();
    if (
      u &&
      u.role === 'school_admin' &&
      u.status === 'active' &&
      u.isActive !== false &&
      u.schoolId === requiredSchoolId
    ) {
      return { actorRole: 'school_admin', schoolId: requiredSchoolId };
    }
  }

  throw new HttpsError('permission-denied', 'Insufficient privileges for this operation.');
}

/**
 * Approves, rejects, suspends, or deactivates a user/application and syncs custom claims + RTDB + activityLogs.
 */
export const approveOrUpdateUserApplication = onCall({ region: 'asia-southeast1' }, async (request) => {
  const data = (request.data ?? {}) as {
    targetUid?: string;
    applicationId?: string;
    decision?: 'approve' | 'reject' | 'suspend' | 'deactivate' | 'reactivate';
    role?: 'central_admin' | 'school_admin' | 'teacher' | 'guardian' | 'pending';
    schoolId?: string;
    note?: string;
  };

  const targetUid = String(data.targetUid ?? '').trim();
  const decision = data.decision ?? 'approve';
  const requestedRole = data.role ?? 'teacher';
  const schoolId = String(data.schoolId ?? '').trim();

  if (!targetUid) {
    throw new HttpsError('invalid-argument', 'targetUid is required.');
  }

  const caller = await assertSuperAdminOrSchoolAdmin(
    request.auth?.uid,
    request.auth?.token?.email,
    request.auth?.token?.email_verified,
    schoolId,
    requestedRole === 'teacher' || requestedRole === 'guardian'
  );

  const isApprove = decision === 'approve' || decision === 'reactivate';
  const nextStatus =
    isApprove
      ? 'active'
      : decision === 'reject'
        ? 'rejected'
        : decision === 'suspend'
          ? 'suspended'
          : 'deactivated';
  const nextIsActive = isApprove;
  const effectiveRole = isApprove ? (requestedRole === 'pending' ? 'teacher' : requestedRole) : requestedRole;

  const userPatch: Record<string, unknown> = {
    role: effectiveRole,
    status: nextStatus,
    isActive: nextIsActive,
    ...(schoolId ? { schoolId } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await adminDb.doc(`users/${targetUid}`).set(userPatch, { merge: true });

  await adminAuth.setCustomUserClaims(targetUid, {
    role: effectiveRole,
    isActive: nextIsActive,
    ...(schoolId ? { schoolId } : {}),
  });

  await adminRtdb.ref(`users/${targetUid}`).update({
    role: effectiveRole,
    status: nextStatus,
    isActive: nextIsActive,
    ...(schoolId ? { schoolId } : {}),
    updatedByUid: request.auth?.uid ?? 'system',
    updatedAt: Date.now(),
  });

  if (data.applicationId) {
    await adminDb.doc(`applications/${String(data.applicationId).trim()}`).set(
      {
        status: isApprove ? 'approved' : decision === 'suspend' ? 'suspended' : 'rejected',
        reviewedByUid: request.auth?.uid ?? 'system',
        reviewNote: String(data.note ?? decision).slice(0, 300),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  await adminDb.collection('activityLogs').add({
    actorUid: request.auth?.uid ?? 'system',
    actorRole: caller.actorRole,
    actionType: `DECISION_${decision.toUpperCase()}`,
    targetType: 'user',
    targetId: targetUid,
    summary: `${decision} applied -> role=${effectiveRole}, status=${nextStatus}`,
    ...(schoolId ? { schoolId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  return {
    ok: true,
    targetUid,
    role: effectiveRole,
    status: nextStatus,
    isActive: nextIsActive,
  };
});

/**
 * Self-service account lifecycle transition: temporary deactivation or 30-day scheduled permanent deletion.
 * Protects shared institutional data (schools, teachers, students, attendance, exams, results) and enforces succession handover.
 */
export const processSelfAccountLifecycle = onCall({ region: 'asia-southeast1' }, async (request) => {
  const uid = request.auth?.uid;
  const email = String(request.auth?.token?.email ?? '').trim().toLowerCase();
  const emailVerified = Boolean(request.auth?.token?.email_verified);
  if (!uid || !emailVerified || !email) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }

  const data = (request.data ?? {}) as {
    action?: 'temporarily_deactivate' | 'request_permanent_deletion';
    replacementAdminEmail?: string;
    reason?: string;
  };
  const action = data.action;
  if (action !== 'temporarily_deactivate' && action !== 'request_permanent_deletion') {
    throw new HttpsError('invalid-argument', 'Valid lifecycle action is required.');
  }

  const userSnap = await adminDb.doc(`users/${uid}`).get();
  const userData = userSnap.data() ?? {};
  const role = String(userData.role ?? 'guardian') as 'central_admin' | 'school_admin' | 'teacher' | 'guardian';
  const schoolId = typeof userData.schoolId === 'string' ? userData.schoolId : undefined;
  const replacementEmail = String(data.replacementAdminEmail ?? '').trim().toLowerCase();

  if (email === BOOT_ADMIN_EMAIL.toLowerCase()) {
    throw new HttpsError('failed-precondition', 'Primary Super Admin cannot self-deactivate without root transfer.');
  }

  if (role === 'central_admin') {
    const adminsSnap = await adminDb.collection('admins').where('accessLevel', '==', 'Super Central Admin').get();
    const otherSuperAdmins = adminsSnap.docs.filter((d) => d.id !== uid).length;
    if (otherSuperAdmins === 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replacementEmail)) {
      throw new HttpsError('failed-precondition', 'Designated replacement Super Admin email is required before leaving.');
    }
  }

  if (role === 'school_admin' && schoolId) {
    const otherSchoolAdminsSnap = await adminDb
      .collection('users')
      .where('schoolId', '==', schoolId)
      .where('role', '==', 'school_admin')
      .where('status', '==', 'active')
      .get();
    const otherCount = otherSchoolAdminsSnap.docs.filter((d) => d.id !== uid).length;
    if (otherCount === 0 && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replacementEmail) || replacementEmail === email)) {
      throw new HttpsError(
        'failed-precondition',
        'A replacement active School Admin email is required before deactivating or deleting the sole School Admin.'
      );
    }
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const deletionScheduledAt =
    action === 'request_permanent_deletion' ? new Date(nowMs + GRACE_PERIOD_MS).toISOString() : null;
  const nextStatus = action === 'temporarily_deactivate' ? 'temporarily_deactivated' : 'pending_deletion';

  const lcRef = adminDb.doc(`user_account_lifecycle/${uid}`);
  const lcSnap = await lcRef.get();
  const prevEpoch = Number(lcSnap.data()?.sessionEpoch ?? userData.sessionEpoch ?? 1);
  const nextEpoch = prevEpoch + 1;

  const lifecyclePayload: Record<string, unknown> = {
    userId: uid,
    email,
    role,
    ...(schoolId ? { schoolId } : {}),
    status: nextStatus,
    deactivatedAt: action === 'temporarily_deactivate' ? nowIso : null,
    reactivatedAt: null,
    deletionRequestedAt: action === 'request_permanent_deletion' ? nowIso : null,
    deletionScheduledAt,
    deletionCancelledAt: null,
    reason: data.reason ? String(data.reason).trim().slice(0, 300) : null,
    replacementAdminEmail: replacementEmail || null,
    sessionEpoch: nextEpoch,
    createdAt: lcSnap.exists ? lcSnap.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await lcRef.set(lifecyclePayload);
  await adminDb.doc(`users/${uid}`).set(
    {
      accountLifecycleStatus: nextStatus,
      ...(action === 'request_permanent_deletion'
        ? { deletionRequestedAt: nowIso, deletionScheduledAt }
        : {}),
      sessionEpoch: nextEpoch,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await adminDb.doc(`user_security_sessions/${uid}`).set(
    {
      userId: uid,
      sessionEpoch: nextEpoch,
      lastLogoutAllAt: nowIso,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  const devicesSnap = await adminDb.collection(`user_security_sessions/${uid}/devices`).get();
  await Promise.allSettled(
    devicesSnap.docs.map((d) => d.ref.update({ status: 'revoked', updatedAt: FieldValue.serverTimestamp() }))
  );

  await adminAuth.revokeRefreshTokens(uid).catch(() => {});

  await adminDb.collection('activityLogs').add({
    actorUid: uid,
    actorRole: role,
    actionType: action === 'temporarily_deactivate' ? 'SELF_ACCOUNT_DEACTIVATED' : 'SELF_DELETION_SCHEDULED',
    targetType: 'user',
    targetId: uid,
    summary:
      action === 'temporarily_deactivate'
        ? 'Account temporarily deactivated by owner (institutional records preserved)'
        : `Account scheduled for permanent deletion on ${deletionScheduledAt} (30-day grace window)`,
    ...(schoolId ? { schoolId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  return {
    ok: true,
    status: nextStatus,
    sessionEpoch: nextEpoch,
    deletionRequestedAt: action === 'request_permanent_deletion' ? nowIso : undefined,
    deletionScheduledAt: deletionScheduledAt ?? undefined,
  };
});

/**
 * Self-service account reactivation or 30-day deletion cancellation.
 */
export const recoverSelfAccountLifecycle = onCall({ region: 'asia-southeast1' }, async (request) => {
  const uid = request.auth?.uid;
  const email = String(request.auth?.token?.email ?? '').trim().toLowerCase();
  const emailVerified = Boolean(request.auth?.token?.email_verified);
  if (!uid || !emailVerified || !email) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }

  const data = (request.data ?? {}) as { action?: 'reactivate' | 'cancel_deletion' };
  if (data.action !== 'reactivate' && data.action !== 'cancel_deletion') {
    throw new HttpsError('invalid-argument', 'Valid recovery action is required.');
  }

  const lcRef = adminDb.doc(`user_account_lifecycle/${uid}`);
  const lcSnap = await lcRef.get();
  const lcData = lcSnap.data();
  if (!lcSnap.exists || !lcData) {
    return { ok: true, status: 'active' };
  }

  if (lcData.status === 'permanently_deleted') {
    throw new HttpsError('failed-precondition', 'Account has already been permanently deleted.');
  }

  if (
    (lcData.status === 'pending_deletion' || lcData.status === 'deletion_requested') &&
    typeof lcData.deletionScheduledAt === 'string' &&
    Date.now() >= Date.parse(lcData.deletionScheduledAt)
  ) {
    await lcRef.update({ status: 'permanently_deleted', updatedAt: FieldValue.serverTimestamp() });
    throw new HttpsError('deadline-exceeded', 'The 30-day deletion cancellation window has expired.');
  }

  const nowIso = new Date().toISOString();
  const nextEpoch = Number(lcData.sessionEpoch ?? 1) + 1;
  const role = String(lcData.role ?? 'guardian');

  await lcRef.set(
    {
      status: 'active',
      ...(data.action === 'reactivate' ? { reactivatedAt: nowIso } : { deletionCancelledAt: nowIso }),
      deletionRequestedAt: null,
      deletionScheduledAt: null,
      sessionEpoch: nextEpoch,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await adminDb.doc(`users/${uid}`).set(
    {
      accountLifecycleStatus: 'active',
      deletionRequestedAt: FieldValue.delete(),
      deletionScheduledAt: FieldValue.delete(),
      ...(data.action === 'cancel_deletion' ? { deletionCancelledAt: nowIso } : {}),
      sessionEpoch: nextEpoch,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await adminDb.collection('activityLogs').add({
    actorUid: uid,
    actorRole: role,
    actionType: data.action === 'reactivate' ? 'SELF_ACCOUNT_REACTIVATED' : 'SELF_DELETION_CANCELLED',
    targetType: 'user',
    targetId: uid,
    summary:
      data.action === 'reactivate'
        ? 'Account reactivated by verified owner'
        : 'Scheduled permanent deletion cancelled within 30-day grace period',
    ...(typeof lcData.schoolId === 'string' ? { schoolId: lcData.schoolId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, status: 'active', sessionEpoch: nextEpoch };
});

/**
 * Scheduled daily finalizer: permanently deletes expired personal login accounts after the 30-day grace window
 * while keeping shared school, teacher, student, attendance, exam, and result records completely intact.
 */
export const finalizeExpiredScheduledDeletions = onSchedule(
  { schedule: 'every 24 hours', region: 'asia-southeast1' },
  async () => {
    const nowIso = new Date().toISOString();
    const expiredSnap = await adminDb
      .collection('user_account_lifecycle')
      .where('status', 'in', ['pending_deletion', 'deletion_requested'])
      .get();

    const bucket = adminStorage.bucket();

    for (const docSnap of expiredSnap.docs) {
      const data = docSnap.data();
      const scheduledAt = typeof data.deletionScheduledAt === 'string' ? data.deletionScheduledAt : '';
      if (!scheduledAt || Date.parse(scheduledAt) > Date.now()) {
        continue;
      }
      const uid = docSnap.id;
      const role = String(data.role ?? 'guardian');
      const schoolId = typeof data.schoolId === 'string' ? data.schoolId : undefined;

      await Promise.allSettled([
        adminDb.doc(`users/${uid}/private/preferences`).delete(),
        adminDb.doc(`users/${uid}`).delete(),
        adminDb.doc(`cloud_backups/${uid}`).delete(),
        adminDb.doc(`admins/${uid}`).delete(),
        adminDb.doc(`user_onboarding/${uid}`).delete(),
        adminDb.doc(`user_security_sessions/${uid}`).delete(),
        adminRtdb.ref(`users/${uid}`).remove(),
        adminRtdb.ref(`account_snapshots/${uid}`).remove(),
        adminRtdb.ref(`presence/${uid}`).remove(),
        bucket.deleteFiles({ prefix: `profile_photos/${uid}/` }),
        adminAuth.deleteUser(uid),
      ]);

      await docSnap.ref.set(
        {
          status: 'permanently_deleted',
          email: `deleted-${uid.slice(0, 8)}@redacted.local`,
          reason: '30-day grace period expired; personal account anonymized and auth removed.',
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      await adminDb.collection('activityLogs').add({
        actorUid: 'system',
        actorRole: 'central_admin',
        actionType: 'SCHEDULED_PERMANENT_DELETION_FINALIZED',
        targetType: 'user',
        targetId: uid,
        summary: `Finalized 30-day scheduled deletion at ${nowIso} for role=${role} (institutional records preserved)`,
        ...(schoolId ? { schoolId } : {}),
        createdAt: FieldValue.serverTimestamp(),
      });
    }
  }
);

/**
 * Permanently deletes an entity (user, school, teacher, student) across Auth, Firestore, RTDB, and Storage.
 */
export const permanentDeleteAccountCascade = onCall({ region: 'asia-southeast1' }, async (request) => {
  await assertSuperAdminOrSchoolAdmin(
    request.auth?.uid,
    request.auth?.token?.email,
    request.auth?.token?.email_verified
  );

  const data = (request.data ?? {}) as {
    targetType?: 'user' | 'school' | 'teacher' | 'student';
    targetId?: string;
    schoolId?: string;
    reason?: string;
  };

  const targetType = data.targetType ?? 'user';
  const targetId = String(data.targetId ?? '').trim();
  const schoolId = String(data.schoolId ?? '').trim();
  if (!targetId) {
    throw new HttpsError('invalid-argument', 'targetId is required.');
  }

  const bucket = adminStorage.bucket();

  if (targetType === 'user') {
    await Promise.allSettled([
      adminDb.doc(`users/${targetId}/private/preferences`).delete(),
      adminDb.doc(`users/${targetId}`).delete(),
      adminDb.doc(`cloud_backups/${targetId}`).delete(),
      adminDb.doc(`admins/${targetId}`).delete(),
      adminDb.doc(`user_onboarding/${targetId}`).delete(),
      adminDb.doc(`user_account_lifecycle/${targetId}`).delete(),
      adminDb.doc(`user_security_sessions/${targetId}`).delete(),
      adminRtdb.ref(`users/${targetId}`).remove(),
      adminRtdb.ref(`account_snapshots/${targetId}`).remove(),
      adminRtdb.ref(`user_change_logs/${targetId}`).remove(),
      adminRtdb.ref(`rtdb_sync_tests/${targetId}`).remove(),
      adminRtdb.ref(`presence/${targetId}`).remove(),
      bucket.deleteFiles({ prefix: `profile_photos/${targetId}/` }),
      bucket.deleteFiles({ prefix: `documents/${targetId}/` }),
      adminAuth.deleteUser(targetId),
    ]);
  } else if (targetType === 'school') {
    await Promise.allSettled([
      adminDb.doc(`schools/${targetId}`).delete(),
      adminRtdb.ref(`schools/${targetId}`).remove(),
      bucket.deleteFiles({ prefix: `school_covers/${targetId}/` }),
      bucket.deleteFiles({ prefix: `documents/${targetId}/` }),
    ]);
  } else if (targetType === 'teacher') {
    await Promise.allSettled([
      adminDb.doc(`teachers/${targetId}`).delete(),
      ...(schoolId ? [adminRtdb.ref(`schools/${schoolId}/teachers/${targetId}`).remove()] : []),
      bucket.deleteFiles({ prefix: `profile_photos/${targetId}/` }),
    ]);
  } else if (targetType === 'student') {
    await Promise.allSettled([
      adminDb.doc(`students/${targetId}`).delete(),
      ...(schoolId ? [adminRtdb.ref(`schools/${schoolId}/students/${targetId}`).remove()] : []),
      bucket.deleteFiles({ prefix: `profile_photos/${targetId}/` }),
    ]);
  }

  await adminDb.collection('activityLogs').add({
    actorUid: request.auth?.uid ?? 'system',
    actorRole: 'central_admin',
    actionType: 'PERMANENT_CASCADE_DELETE',
    targetType,
    targetId,
    summary: `Permanent delete (${targetType}:${targetId}): ${String(data.reason ?? 'Admin cleanup').slice(0, 180)}`,
    ...(schoolId ? { schoolId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, targetType, targetId };
});

/**
 * Soft deletes an Admin, Teacher, or Parent account:
 * disables Firebase Auth sign-in, revokes tokens, saves full lossless snapshot to recycle_bin_accounts,
 * and marks Firestore/RTDB user records as deleted (preserving all institutional data).
 */
export const softDeleteAccountCascade = onCall({ region: 'asia-southeast1' }, async (request) => {
  const data = (request.data ?? {}) as {
    recycleId?: string;
    targetRole?: 'admin' | 'teacher' | 'parent';
    accountId?: string;
    targetUid?: string;
    schoolId?: string;
    name?: string;
    email?: string;
    reason?: string;
    previousStatus?: string;
    snapshot?: Record<string, unknown>;
  };

  const targetRole = data.targetRole;
  const accountId = String(data.accountId ?? '').trim();
  const targetUid = String(data.targetUid ?? '').trim();
  const schoolId = String(data.schoolId ?? '').trim();

  if (!accountId || (targetRole !== 'admin' && targetRole !== 'teacher' && targetRole !== 'parent')) {
    throw new HttpsError('invalid-argument', 'Valid targetRole and accountId are required.');
  }
  if (String(data.email ?? '').trim().toLowerCase() === BOOT_ADMIN_EMAIL.toLowerCase()) {
    throw new HttpsError('permission-denied', 'Primary Super Admin cannot be deleted.');
  }
  if (targetUid && request.auth?.uid === targetUid) {
    throw new HttpsError('failed-precondition', 'You cannot delete your own active account.');
  }

  const caller = await assertSuperAdminOrSchoolAdmin(
    request.auth?.uid,
    request.auth?.token?.email,
    request.auth?.token?.email_verified,
    schoolId,
    targetRole !== 'admin'
  );

  const recycleId = String(data.recycleId ?? `rcy_${targetRole}_${accountId}_${Date.now()}`).trim();
  const nowIso = new Date().toISOString();
  let authDisabled = false;

  if (targetUid) {
    try {
      await adminAuth.updateUser(targetUid, { disabled: true });
      await adminAuth.revokeRefreshTokens(targetUid);
      authDisabled = true;
    } catch {
      authDisabled = false;
    }
    await adminDb.doc(`users/${targetUid}`).set(
      {
        status: 'deleted',
        isActive: false,
        recycleId,
        deletedAt: nowIso,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await adminRtdb.ref(`users/${targetUid}`).update({
      status: 'deleted',
      isActive: false,
      updatedByUid: request.auth?.uid ?? 'system',
      updatedAt: Date.now(),
    });
  }

  const entityPath =
    targetRole === 'admin'
      ? `admins/${accountId}`
      : targetRole === 'teacher'
        ? `teachers/${accountId}`
        : `parents/${accountId}`;

  const entitySnap = await adminDb.doc(entityPath).get();
  const fullSnapshot = (data.snapshot && Object.keys(data.snapshot).length > 0)
    ? data.snapshot
    : (entitySnap.exists ? entitySnap.data() ?? {} : {});

  await adminDb.doc(`recycle_bin_accounts/${recycleId}`).set({
    recycleId,
    accountId,
    ...(targetUid ? { uid: targetUid } : {}),
    name: String(data.name ?? accountId).slice(0, 140),
    ...(data.email ? { email: String(data.email).slice(0, 180) } : {}),
    role: targetRole,
    ...(schoolId ? { schoolId } : {}),
    previousStatus: String(data.previousStatus ?? 'active').slice(0, 40),
    deletedAt: nowIso,
    deletedByUid: request.auth?.uid ?? 'system',
    deletedByName: String(request.auth?.token?.email ?? 'Admin').slice(0, 120),
    deletedByRole: caller.actorRole,
    deletionReason: String(data.reason ?? 'Moved to Recycle Bin by Admin').slice(0, 300),
    authSyncStatus: authDisabled ? 'synced' : 'not_applicable',
    snapshot: fullSnapshot,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  if (entitySnap.exists) {
    await adminDb.doc(entityPath).delete();
  }

  await adminDb.collection('activityLogs').add({
    actorUid: request.auth?.uid ?? 'system',
    actorRole: caller.actorRole,
    actionType: 'ACCOUNT_SOFT_DELETED',
    targetType: targetRole,
    targetId: accountId,
    summary: `Moved ${targetRole}:${accountId} to Recycle Bin (authDisabled=${authDisabled})`,
    ...(schoolId ? { schoolId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, recycleId, authSyncStatus: authDisabled ? 'synced' : 'not_applicable' };
});

/**
 * Restores a recycled account: re-enables Firebase Auth user, restores entity & user profile docs, and deletes recycle entry.
 */
export const restoreDeletedAccount = onCall({ region: 'asia-southeast1' }, async (request) => {
  const recycleId = String((request.data as { recycleId?: string })?.recycleId ?? '').trim();
  if (!recycleId) {
    throw new HttpsError('invalid-argument', 'recycleId is required.');
  }

  const rcyRef = adminDb.doc(`recycle_bin_accounts/${recycleId}`);
  const rcySnap = await rcyRef.get();
  if (!rcySnap.exists) {
    throw new HttpsError('not-found', 'Recycled account record not found.');
  }
  const rec = rcySnap.data() ?? {};
  const targetRole = String(rec.role ?? 'parent') as 'admin' | 'teacher' | 'parent';
  const accountId = String(rec.accountId ?? '').trim();
  const targetUid = typeof rec.uid === 'string' ? rec.uid.trim() : '';
  const schoolId = typeof rec.schoolId === 'string' ? rec.schoolId.trim() : '';

  const caller = await assertSuperAdminOrSchoolAdmin(
    request.auth?.uid,
    request.auth?.token?.email,
    request.auth?.token?.email_verified,
    schoolId,
    targetRole !== 'admin'
  );

  let authRestored = false;
  if (targetUid) {
    try {
      await adminAuth.updateUser(targetUid, { disabled: false });
      authRestored = true;
    } catch {
      authRestored = false;
    }
    const nextStatus = rec.previousStatus === 'suspended' ? 'suspended' : 'active';
    await adminDb.doc(`users/${targetUid}`).set(
      {
        status: nextStatus,
        isActive: nextStatus === 'active',
        recycleId: FieldValue.delete(),
        deletedAt: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await adminRtdb.ref(`users/${targetUid}`).update({
      status: nextStatus,
      isActive: nextStatus === 'active',
      updatedByUid: request.auth?.uid ?? 'system',
      updatedAt: Date.now(),
    });
  }

  const snapshot = (rec.snapshot ?? {}) as Record<string, unknown>;
  if (accountId && Object.keys(snapshot).length > 0) {
    const entityPath =
      targetRole === 'admin'
        ? `admins/${accountId}`
        : targetRole === 'teacher'
          ? `teachers/${accountId}`
          : `parents/${accountId}`;
    await adminDb.doc(entityPath).set(
      {
        ...snapshot,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  await rcyRef.delete();

  await adminDb.collection('activityLogs').add({
    actorUid: request.auth?.uid ?? 'system',
    actorRole: caller.actorRole,
    actionType: 'ACCOUNT_RESTORED',
    targetType: targetRole,
    targetId: accountId,
    summary: `Restored ${targetRole}:${accountId} from Recycle Bin (authRestored=${authRestored})`,
    ...(schoolId ? { schoolId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, recycleId, accountId, authSyncStatus: authRestored ? 'synced' : 'not_applicable' };
});

/**
 * Permanently deletes an account from the Recycle Bin AND removes its Firebase Auth user.
 */
export const permanentDeleteRecycledAccount = onCall({ region: 'asia-southeast1' }, async (request) => {
  const data = (request.data ?? {}) as { recycleId?: string; confirmPermanent?: boolean };
  const recycleId = String(data.recycleId ?? '').trim();
  if (!recycleId || data.confirmPermanent !== true) {
    throw new HttpsError('invalid-argument', 'recycleId and confirmPermanent=true are required.');
  }

  const rcyRef = adminDb.doc(`recycle_bin_accounts/${recycleId}`);
  const rcySnap = await rcyRef.get();
  if (!rcySnap.exists) {
    throw new HttpsError('not-found', 'Recycled account record not found.');
  }
  const rec = rcySnap.data() ?? {};
  const targetRole = String(rec.role ?? 'parent') as 'admin' | 'teacher' | 'parent';
  const accountId = String(rec.accountId ?? '').trim();
  const targetUid = typeof rec.uid === 'string' ? rec.uid.trim() : '';
  const schoolId = typeof rec.schoolId === 'string' ? rec.schoolId.trim() : '';

  if (String(rec.email ?? '').trim().toLowerCase() === BOOT_ADMIN_EMAIL.toLowerCase()) {
    throw new HttpsError('permission-denied', 'Primary Super Admin cannot be permanently deleted.');
  }

  const caller = await assertSuperAdminOrSchoolAdmin(
    request.auth?.uid,
    request.auth?.token?.email,
    request.auth?.token?.email_verified,
    schoolId,
    targetRole !== 'admin'
  );

  let authDeleted = false;
  if (targetUid) {
    await Promise.allSettled([
      adminDb.doc(`users/${targetUid}/private/preferences`).delete(),
      adminDb.doc(`users/${targetUid}`).delete(),
      adminDb.doc(`user_account_lifecycle/${targetUid}`).delete(),
      adminDb.doc(`user_security_sessions/${targetUid}`).delete(),
      adminRtdb.ref(`users/${targetUid}`).remove(),
      adminRtdb.ref(`account_snapshots/${targetUid}`).remove(),
      adminRtdb.ref(`presence/${targetUid}`).remove(),
    ]);
    try {
      await adminAuth.deleteUser(targetUid);
      authDeleted = true;
    } catch {
      authDeleted = false;
    }
  }

  await rcyRef.delete();

  await adminDb.collection('activityLogs').add({
    actorUid: request.auth?.uid ?? 'system',
    actorRole: caller.actorRole,
    actionType: 'ACCOUNT_PERMANENT_DELETED',
    targetType: targetRole,
    targetId: accountId,
    summary: `Permanently deleted ${targetRole}:${accountId} (authDeleted=${authDeleted})`,
    ...(schoolId ? { schoolId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, recycleId, accountId, authSyncStatus: authDeleted ? 'synced' : 'not_applicable' };
});

/**
 * Firestore trigger: records immutable activity log whenever a new registration application is submitted.
 */
export const onApplicationCreated = onDocumentCreated(
  {
    document: 'applications/{applicationId}',
    database: FIRESTORE_DATABASE_ID,
    region: 'asia-southeast1',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const appData = snap.data();
    await adminDb.collection('activityLogs').add({
      actorUid: String(appData.applicantUid ?? 'system'),
      actorRole: String(appData.requestedRole ?? 'teacher'),
      actionType: 'APPLICATION_SUBMITTED',
      targetType: 'application',
      targetId: event.params.applicationId,
      summary: `Application submitted by ${String(appData.applicantName ?? 'Applicant')} (${String(appData.applicationType ?? 'general')})`,
      ...(appData.schoolId ? { schoolId: String(appData.schoolId) } : {}),
      createdAt: FieldValue.serverTimestamp(),
    });
  }
);

/**
 * Firestore trigger: mirrors notice lifecycle updates into activityLogs.
 */
export const onNoticeWritten = onDocumentWritten(
  {
    document: 'notices/{noticeId}',
    database: FIRESTORE_DATABASE_ID,
    region: 'asia-southeast1',
  },
  async (event) => {
    const afterData = event.data?.after?.data();
    if (!afterData) return;
    await adminDb.collection('activityLogs').add({
      actorUid: String(afterData.createdByUid ?? 'system'),
      actorRole: 'central_admin',
      actionType: event.data?.before?.exists ? 'NOTICE_UPDATED' : 'NOTICE_PUBLISHED',
      targetType: 'notice',
      targetId: event.params.noticeId,
      summary: `Notice: ${String(afterData.title ?? 'Announcement').slice(0, 180)}`,
      ...(afterData.schoolId ? { schoolId: String(afterData.schoolId) } : {}),
      createdAt: FieldValue.serverTimestamp(),
    });
  }
);

/**
 * Auth deletion cleanup trigger: removes personal user documents when a Firebase Auth user is deleted,
 * while preserving institutional records (schools, students, teachers, attendance, exams, results).
 */
export const onAuthUserDeletedCleanup = functionsV1.auth.user().onDelete(async (user) => {
  const uid = user.uid;
  const bucket = adminStorage.bucket();
  await Promise.allSettled([
    adminDb.doc(`users/${uid}/private/preferences`).delete(),
    adminDb.doc(`users/${uid}`).delete(),
    adminDb.doc(`cloud_backups/${uid}`).delete(),
    adminDb.doc(`admins/${uid}`).delete(),
    adminDb.doc(`user_onboarding/${uid}`).delete(),
    adminDb.doc(`user_security_sessions/${uid}`).delete(),
    adminRtdb.ref(`users/${uid}`).remove(),
    adminRtdb.ref(`account_snapshots/${uid}`).remove(),
    adminRtdb.ref(`presence/${uid}`).remove(),
    bucket.deleteFiles({ prefix: `profile_photos/${uid}/` }),
  ]);
});

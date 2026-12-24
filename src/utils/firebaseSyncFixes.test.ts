import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreSchoolPayload,
  buildNormalizedUpsertDocument,
} from './firebaseDataSync';

test('buildFirestoreSchoolPayload omits oversized inline base64 headTeacherPhotoUrl and normalizes approved status', () => {
  const largeWebp = `data:image/webp;base64,${'A'.repeat(20000)}`;
  const payload = buildFirestoreSchoolPayload(
    {
      id: '119373',
      ownerUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1',
      code: '119373',
      nameBn: 'মডেল কিন্ডারগার্টেন',
      nameEn: 'Model Kindergarten',
      eiin: '119373',
      schoolType: 'KINDERGARTEN',
      mobile: '01700000000',
      email: 'mokaddeshossain7138@gmail.com',
      cluster: 'Central',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Savar',
      union: 'Savar',
      village: 'Savar',
      fullAddress: 'Savar, Dhaka',
      addressSource: 'AUTOMATIC',
      headTeacher: 'Mokaddes Hossain',
      adminUsername: 'school119373',
      classRange: 'Playgroup - Class 5',
      approvedClasses: ['Playgroup', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
      academicYear: '2026',
      registrationMethod: 'ONLINE',
      registrationDate: '2026-12-08',
      verifiedDate: '2026-12-08',
      verificationStatus: 'verified',
      approvalStatus: 'approved',
      resultPublishAllowed: true,
      studentCount: 120,
      teacherCount: 8,
      attendanceRate: 96,
      documents: ['trade_license.pdf'],
      coverImageUrl: '/src/assets/images/school_cover_campus_day_1795252299653.jpg',
      headTeacherPhotoUrl: largeWebp,
      status: 'approved' as never,
    },
    'Dm5STk9H2QXwpBydyR7MlBBaerp1'
  );

  assert.equal(payload.schoolId, '119373');
  assert.equal(payload.status, 'active');
  assert.equal(payload.resultPublishAllowed, true);
  assert.equal('headTeacherPhotoUrl' in payload, false);
  assert.equal(
    payload.coverImageUrl,
    '/src/assets/images/school_cover_campus_day_1795252299653.jpg'
  );
  assert.deepEqual(payload.approvedClasses, [
    'Playgroup',
    'Nursery',
    'KG',
    'Class 1',
    'Class 2',
    'Class 3',
    'Class 4',
    'Class 5',
  ]);
});

test('buildNormalizedUpsertDocument uses full replace when getDoc resolves to strip stale keys and oversized photos', () => {
  const payload = buildFirestoreSchoolPayload(
    {
      id: '119373',
      ownerUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1',
      code: '119373',
      nameBn: 'মডেল স্কুল',
      nameEn: 'Model School',
      eiin: '119373',
      schoolType: 'KINDERGARTEN',
      mobile: '01700000000',
      email: 'mokaddeshossain7138@gmail.com',
      cluster: 'Central',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Savar',
      union: 'Savar',
      village: 'Savar',
      fullAddress: 'Savar',
      addressSource: 'AUTOMATIC',
      headTeacher: 'Mokaddes Hossain',
      adminUsername: 'school119373',
      classRange: 'Playgroup - Class 5',
      approvedClasses: ['Playgroup', 'Nursery', 'KG', 'Class 1'],
      academicYear: '2026',
      registrationMethod: 'ONLINE',
      registrationDate: '2026-12-08',
      verifiedDate: '2026-12-08',
      verificationStatus: 'verified',
      approvalStatus: 'approved',
      studentCount: 0,
      teacherCount: 0,
      attendanceRate: 0,
      documents: [],
      headTeacherPhotoUrl: `data:image/webp;base64,${'B'.repeat(5000)}`,
      status: 'active',
    },
    'Dm5STk9H2QXwpBydyR7MlBBaerp1'
  );

  const createdTs = { seconds: 1700000000 };
  const updatedTs = { seconds: 1700000999 };
  const result = buildNormalizedUpsertDocument({
    payload,
    existingData: {
      schoolId: '119373',
      ownerUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1',
      headTeacherPhotoUrl: `data:image/webp;base64,${'C'.repeat(20000)}`,
      legacyExtraField: 'should-be-removed',
      createdAt: createdTs,
    },
    getDocResolved: true,
    currentUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1',
    isBootAdmin: false,
    createdAtFallback: { seconds: 1700000555 },
    updatedAtValue: updatedTs,
  });

  assert.equal(result.mergeWrite, false);
  assert.equal(result.document.createdAt, createdTs);
  assert.equal(result.document.updatedAt, updatedTs);
  assert.equal(result.document.ownerUid, 'Dm5STk9H2QXwpBydyR7MlBBaerp1');
  assert.equal('headTeacherPhotoUrl' in result.document, false);
  assert.equal('legacyExtraField' in result.document, false);
});

test('buildNormalizedUpsertDocument preserves real ownerUid, replaces placeholders, and allows Super Admin assignment', () => {
  const placeholderClaim = buildNormalizedUpsertDocument({
    payload: { schoolId: '119373', ownerUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1' },
    existingData: { schoolId: '119373', ownerUid: 'pending' },
    getDocResolved: true,
    currentUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1',
    isBootAdmin: false,
    createdAtFallback: 'created-fb',
    updatedAtValue: 'updated-now',
  });
  assert.equal(placeholderClaim.document.ownerUid, 'Dm5STk9H2QXwpBydyR7MlBBaerp1');
  assert.equal(placeholderClaim.document.createdAt, 'created-fb');

  const superAdminAssign = buildNormalizedUpsertDocument({
    payload: { schoolId: '119373', ownerUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1' },
    existingData: { schoolId: '119373', ownerUid: 'oldOwnerUid', createdAt: 'orig-ts' },
    getDocResolved: true,
    currentUid: 'bootAdminUid',
    isBootAdmin: true,
    createdAtFallback: 'created-fb',
    updatedAtValue: 'updated-now',
  });
  assert.equal(superAdminAssign.document.ownerUid, 'Dm5STk9H2QXwpBydyR7MlBBaerp1');
  assert.equal(superAdminAssign.document.createdAt, 'orig-ts');

  const unresolvedFallback = buildNormalizedUpsertDocument({
    payload: { schoolId: '119373', ownerUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1' },
    existingData: null,
    getDocResolved: false,
    currentUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1',
    isBootAdmin: false,
    createdAtFallback: 'created-fb',
    updatedAtValue: 'updated-now',
  });
  assert.equal(unresolvedFallback.mergeWrite, true);
});

import {
  isTransientNetworkSyncError,
  resolvePersistMutationOutcome,
} from './offlineSyncQueue';
import { mapFirebaseAuthErrorMessage } from './authGuard';
import { mergeFirebaseAndDbCallerIdentity } from './serverSecurity';

test('buildFirestoreSchoolPayload omits undefined resultPublishAllowed and preserves explicit false', () => {
  const baseSchool = {
    id: '119373',
    ownerUid: 'Dm5STk9H2QXwpBydyR7MlBBaerp1',
    code: '119373',
    nameBn: 'মডেল স্কুল',
    nameEn: 'Model School',
    eiin: '119373',
    schoolType: 'PRIMARY' as const,
    mobile: '01700000000',
    email: 'mokaddeshossain7138@gmail.com',
    cluster: 'Central',
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: 'Savar',
    union: 'Savar',
    village: 'Savar',
    fullAddress: 'Savar',
    addressSource: 'AUTOMATIC' as const,
    headTeacher: 'Mokaddes Hossain',
    adminUsername: 'school119373',
    classRange: 'Class 1 - Class 5',
    approvedClasses: ['Class 1'],
    academicYear: '2026',
    registrationMethod: 'ONLINE' as const,
    registrationDate: '2026-12-08',
    verifiedDate: '2026-12-08',
    verificationStatus: 'verified' as const,
    approvalStatus: 'approved' as const,
    studentCount: 0,
    teacherCount: 0,
    attendanceRate: 0,
    documents: [],
    status: 'active' as const,
  };

  const omittedPayload = buildFirestoreSchoolPayload(baseSchool, 'Dm5STk9H2QXwpBydyR7MlBBaerp1');
  assert.equal('resultPublishAllowed' in omittedPayload, false);

  const explicitFalsePayload = buildFirestoreSchoolPayload(
    { ...baseSchool, resultPublishAllowed: false },
    'Dm5STk9H2QXwpBydyR7MlBBaerp1'
  );
  assert.equal(explicitFalsePayload.resultPublishAllowed, false);
});

test('isTransientNetworkSyncError classifies fetch/timeout failures cleanly without masking permissions', () => {
  assert.equal(isTransientNetworkSyncError('NETWORK_ERROR', 'HTTP 500'), true);
  assert.equal(isTransientNetworkSyncError('WRITE_FAILED', 'Failed to fetch'), true);
  assert.equal(isTransientNetworkSyncError('WRITE_FAILED', 'Load failed'), true);
  assert.equal(isTransientNetworkSyncError('WRITE_FAILED', 'Request timed out'), true);
  assert.equal(isTransientNetworkSyncError('PERMISSION_DENIED', 'Missing or insufficient permissions.'), false);
  assert.equal(isTransientNetworkSyncError('WRITE_FAILED', 'Role "authenticated_user" denied'), false);
});

test('buildNormalizedUpsertDocument omits createdAt on unresolved read when requested so existing docs are not clobbered', () => {
  const safeMerge = buildNormalizedUpsertDocument({
    payload: { schoolId: '119373', nameBn: 'নতুন নাম' },
    existingData: null,
    getDocResolved: false,
    currentUid: 'uid-1',
    omitCreatedAtWhenUnresolved: true,
    createdAtFallback: 'server-ts-create',
    updatedAtValue: 'server-ts-update',
  });
  assert.equal(safeMerge.mergeWrite, true);
  assert.equal('createdAt' in safeMerge.document, false);
  assert.equal(safeMerge.document.updatedAt, 'server-ts-update');
});

test('resolvePersistMutationOutcome keeps confirmed Firestore writes intact even when Express mirror fails', () => {
  const mirrorNonTransientFail = resolvePersistMutationOutcome({
    hasVerifiedFirebaseUser: true,
    hasFirestoreSync: true,
    fsOutcome: { ok: true },
    srvOutcome: { ok: false, errorCode: 'WRITE_FAILED', errorMessage: 'HTTP 404' },
  });
  assert.equal(mirrorNonTransientFail.returnOk, true);
  assert.equal(mirrorNonTransientFail.shouldRollback, false);
  assert.equal(mirrorNonTransientFail.status, 'synced_firestore_authoritative');

  const mirrorTransientFail = resolvePersistMutationOutcome({
    hasVerifiedFirebaseUser: true,
    hasFirestoreSync: true,
    fsOutcome: { ok: true },
    srvOutcome: { ok: false, errorCode: 'NETWORK_ERROR', errorMessage: 'Failed to fetch' },
  });
  assert.equal(mirrorTransientFail.returnOk, true);
  assert.equal(mirrorTransientFail.shouldRollback, false);
  assert.equal(mirrorTransientFail.shouldQueueOffline, true);
  assert.equal(mirrorTransientFail.queueNeedsFirestoreSync, false);

  const fsPermDenied = resolvePersistMutationOutcome({
    hasVerifiedFirebaseUser: true,
    hasFirestoreSync: true,
    fsOutcome: { ok: false, errorCode: 'PERMISSION_DENIED', errorMessage: 'Missing or insufficient permissions.' },
    srvOutcome: { ok: true },
  });
  assert.equal(fsPermDenied.returnOk, false);
  assert.equal(fsPermDenied.shouldRollback, true);
  assert.equal(fsPermDenied.status, 'failed');

  const mirrorUnavailableAuth = resolvePersistMutationOutcome({
    hasVerifiedFirebaseUser: true,
    hasFirestoreSync: true,
    fsOutcome: { ok: true },
    srvOutcome: { ok: false, errorCode: 'MIRROR_UNAVAILABLE', errorMessage: 'PREVIEW_AUTH_GATE' },
  });
  assert.equal(mirrorUnavailableAuth.returnOk, true);
  assert.equal(mirrorUnavailableAuth.shouldRollback, false);
  assert.equal(mirrorUnavailableAuth.shouldQueueOffline, false);
  assert.equal(mirrorUnavailableAuth.queueNeedsFirestoreSync, false);
  assert.equal(mirrorUnavailableAuth.status, 'synced_firestore_authoritative');

  const portalMirrorFail = resolvePersistMutationOutcome({
    hasVerifiedFirebaseUser: false,
    hasFirestoreSync: true,
    fsOutcome: { ok: true },
    srvOutcome: { ok: false, errorCode: 'PERMISSION_DENIED', errorMessage: 'Forbidden' },
  });
  assert.equal(portalMirrorFail.returnOk, false);
  assert.equal(portalMirrorFail.shouldRollback, true);
});

test('mapFirebaseAuthErrorMessage extracts clean guidance from FirestoreErrorInfo JSON payloads', () => {
  const msgEn = mapFirebaseAuthErrorMessage(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'teachers/tch-1',
    }),
    'en'
  );
  assert.equal(msgEn.includes('{'), false);
  assert.equal(msgEn.includes('teachers/tch-1'), true);
  assert.equal(msgEn.toLowerCase().includes('permission denied'), true);
});

test('mergeFirebaseAndDbCallerIdentity preserves Firestore linkedStudentIds for guardians', () => {
  const merged = mergeFirebaseAndDbCallerIdentity(
    {
      role: 'guardian',
      parentId: 'par-1',
      schoolId: 'sch-1',
      linkedStudentIds: ['stu-1', 'stu-2'],
    },
    {}
  );
  assert.equal(merged.role, 'guardian');
  assert.deepEqual(merged.linkedStudentIds, ['stu-1', 'stu-2']);
});



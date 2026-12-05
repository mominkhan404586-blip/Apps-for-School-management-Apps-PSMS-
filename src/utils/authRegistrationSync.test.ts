import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOT_ADMIN_EMAIL,
  reconcileAuthSessionWithFirebase,
  resolveGoogleUserRole,
  validateStoredSessionPayload,
} from './authGuard';
import {
  buildFirestoreParentPayload,
  buildFirestoreSchoolPayload,
  buildFirestoreTeacherPayload,
  isAccountLoginBlocked,
} from './firebaseDataSync';
import { resolveUnifiedPortalLogin } from './unifiedLoginEngine';
import type { ParentAccountRecord, SchoolRecord, TeacherRecord } from '../types';
import { INITIAL_SCHOOLS, INITIAL_STUDENTS, INITIAL_TEACHERS } from './testFixtures';

function makeSchool(overrides: Partial<SchoolRecord> = {}): SchoolRecord {
  return {
    ...INITIAL_SCHOOLS[0],
    id: 'SCH-TEST-1',
    code: 'SCH-TEST-1',
    schoolPublicId: 'SCH-2026-99901',
    adminUsername: 'head_test1',
    email: 'head.test1@psms.bd',
    status: 'active',
    verificationStatus: 'verified',
    approvalStatus: 'approved',
    ...overrides,
  };
}

function makeTeacher(overrides: Partial<TeacherRecord> = {}): TeacherRecord {
  return {
    ...INITIAL_TEACHERS[0],
    id: 'tch-test-1',
    teacherCode: 'TCH-TEST-01',
    username: 'tch_test_01',
    mobile: '01790001122',
    email: 'teacher.test1@psms.bd',
    status: 'active',
    verificationStatus: 'verified',
    approvalStatus: 'approved',
    ...overrides,
  };
}

function makeParent(overrides: Partial<ParentAccountRecord> = {}): ParentAccountRecord {
  return {
    id: 'par-test-1',
    name: 'Test Guardian',
    username: 'par_test_1',
    uniqueIdCode: 'PAR-2026-9001',
    gender: 'Male',
    mobile: '01780001122',
    email: 'parent.test1@psms.bd',
    password: 'parent@123',
    linkedChildIds: ['stu-rahim'],
    verificationStatus: 'verified',
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('resolveUnifiedPortalLogin blocks pending, suspended, rejected, and deactivated Schools, Teachers, and Parents', () => {
  const blockedSchoolStatuses: SchoolRecord['status'][] = [
    'pending',
    'under_review',
    'revision_requested',
    'suspended',
    'rejected',
    'deactivated',
    'archived',
  ];
  for (const status of blockedSchoolStatuses) {
    const res = resolveUnifiedPortalLogin({
      identifier: 'head_test1',
      password: 'school@123',
      schools: [makeSchool({ status, ownerUid: 'uid-sch-1' })],
      teachers: [],
      students: [],
    });
    assert.equal(res.kind, 'error', `Expected school status "${status}" to block login`);
  }

  const blockedTeacherStatuses: TeacherRecord['status'][] = [
    'pending',
    'under_review',
    'suspended',
    'rejected',
    'deactivated',
    'archived',
  ];
  for (const status of blockedTeacherStatuses) {
    const res = resolveUnifiedPortalLogin({
      identifier: 'tch_test_01',
      password: 'teacher@123',
      schools: [],
      teachers: [makeTeacher({ status, ownerUid: 'uid-tch-1' })],
      students: [],
    });
    assert.equal(res.kind, 'error', `Expected teacher status "${status}" to block login`);
  }

  const blockedParentStatuses: ParentAccountRecord['verificationStatus'][] = [
    'pending',
    'reverification_required',
    'suspended',
  ];
  for (const verificationStatus of blockedParentStatuses) {
    const res = resolveUnifiedPortalLogin({
      identifier: 'par_test_1',
      password: 'parent@123',
      schools: [],
      teachers: [],
      students: [],
      parents: [makeParent({ verificationStatus, ownerUid: 'uid-par-1' })],
    });
    assert.equal(res.kind, 'error', `Expected parent verificationStatus "${verificationStatus}" to block login`);
  }
});

test('resolveUnifiedPortalLogin routes active ownerUid+email accounts to Firebase Auth, routes Super Admin, and disables Student login', () => {
  const activeSchool = resolveUnifiedPortalLogin({
    identifier: 'head_test1',
    password: 'AnyPassword123',
    schools: [makeSchool({ status: 'active', ownerUid: 'uid-sch-1' })],
    teachers: [],
    students: [],
  });
  assert.deepEqual(activeSchool, {
    kind: 'firebase_email',
    email: 'head.test1@psms.bd',
  });

  const activeTeacher = resolveUnifiedPortalLogin({
    identifier: 'TCH-TEST-01',
    password: 'AnyPassword123',
    schools: [],
    teachers: [makeTeacher({ status: 'active', ownerUid: 'uid-tch-1' })],
    students: [],
  });
  assert.deepEqual(activeTeacher, {
    kind: 'firebase_email',
    email: 'teacher.test1@psms.bd',
  });

  const verifiedParent = resolveUnifiedPortalLogin({
    identifier: 'PAR-2026-9001',
    password: 'AnyPassword123',
    schools: [],
    teachers: [],
    students: [],
    parents: [makeParent({ verificationStatus: 'verified', ownerUid: 'uid-par-1' })],
  });
  assert.deepEqual(verifiedParent, {
    kind: 'firebase_email',
    email: 'parent.test1@psms.bd',
  });

  const superAdmin = resolveUnifiedPortalLogin({
    identifier: BOOT_ADMIN_EMAIL,
    password: 'AnyPassword123',
    schools: INITIAL_SCHOOLS,
    teachers: INITIAL_TEACHERS,
    students: INITIAL_STUDENTS,
  });
  assert.deepEqual(superAdmin, {
    kind: 'firebase_email',
    email: BOOT_ADMIN_EMAIL,
  });

  const studentAttempt = resolveUnifiedPortalLogin({
    identifier: INITIAL_STUDENTS[0].permanentId,
    password: 'any-password',
    schools: INITIAL_SCHOOLS,
    teachers: INITIAL_TEACHERS,
    students: INITIAL_STUDENTS,
  });
  assert.equal(studentAttempt.kind, 'error');
});

test('Public central_admin privilege escalation is blocked and pending/under_review accounts are blocked before login', () => {
  assert.equal(
    resolveGoogleUserRole('random.public@gmail.com', true, 'teacher', false),
    'teacher'
  );
  assert.equal(
    resolveGoogleUserRole('random.public@gmail.com', true, undefined, false),
    null
  );
  assert.equal(
    resolveGoogleUserRole(BOOT_ADMIN_EMAIL, true, undefined, false),
    'central_admin'
  );
  assert.equal(
    resolveGoogleUserRole(BOOT_ADMIN_EMAIL, false, undefined, false),
    null
  );

  assert.equal(isAccountLoginBlocked({ status: 'pending', isActive: true }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'under_review', isActive: true }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'suspended', isActive: true }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'rejected', isActive: true }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'deactivated', isActive: true }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'active', isActive: false }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'active', isActive: true }).blocked, false);
});

test('validateStoredSessionPayload preserves parentId/schoolId/teacherId and reconcileAuthSessionWithFirebase blocks unverified Firebase sessions', () => {
  const validStored = validateStoredSessionPayload({
    uid: 'uid-par-1',
    role: 'guardian',
    displayName: 'Test Guardian',
    email: 'parent.test1@psms.bd',
    provider: 'firebase_email',
    parentId: 'par-test-1',
    guardianMobile: '01780001122',
    linkedStudentIds: ['stu-rahim'],
    signedInAtIso: '2026-12-05T00:00:00.000Z',
  });
  assert.ok(validStored);
  assert.equal(validStored.parentId, 'par-test-1');
  assert.deepEqual(validStored.linkedStudentIds, ['stu-rahim']);

  // Tampered student role rejected
  assert.equal(
    validateStoredSessionPayload({
      uid: 'u-1',
      role: 'student',
      displayName: 'Student',
      provider: 'institutional_portal',
      signedInAtIso: '2026-12-05T00:00:00.000Z',
    }),
    null
  );

  // Firebase session requires matching verified user
  const unverifiedCheck = reconcileAuthSessionWithFirebase(
    { uid: 'uid-par-1', email: 'parent.test1@psms.bd', emailVerified: false },
    validStored
  );
  assert.equal(unverifiedCheck.status, 'unauthenticated');
  assert.equal(unverifiedCheck.clearStored, true);

  const verifiedCheck = reconcileAuthSessionWithFirebase(
    { uid: 'uid-par-1', email: 'parent.test1@psms.bd', emailVerified: true },
    validStored
  );
  assert.equal(verifiedCheck.status, 'authenticated');
  assert.equal(verifiedCheck.session?.parentId, 'par-test-1');
});

test('Firestore entity payload builders preserve ownerUid and parent suspended/verified/pending statuses accurately', () => {
  const schoolPayload = buildFirestoreSchoolPayload(
    makeSchool({ ownerUid: 'uid-school-owner', status: 'pending' }),
    'fallback-uid'
  );
  assert.equal(schoolPayload.ownerUid, 'uid-school-owner');
  assert.equal(schoolPayload.status, 'pending');

  const teacherPayload = buildFirestoreTeacherPayload(
    makeTeacher({ ownerUid: 'uid-teacher-owner', status: 'suspended' }),
    'fallback-uid'
  );
  assert.equal(teacherPayload.ownerUid, 'uid-teacher-owner');
  assert.equal(teacherPayload.status, 'suspended');
  assert.equal(teacherPayload.isActive, false);

  const suspendedParentPayload = buildFirestoreParentPayload(
    makeParent({ ownerUid: 'uid-parent-owner', verificationStatus: 'suspended' }),
    'fallback-uid',
    'GPS-1042'
  );
  assert.equal(suspendedParentPayload.ownerUid, 'uid-parent-owner');
  assert.equal(suspendedParentPayload.verificationStatus, 'suspended');
  assert.equal(suspendedParentPayload.schoolId, 'GPS-1042');
});

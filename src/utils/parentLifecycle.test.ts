import assert from 'node:assert/strict';
import test from 'node:test';
import type { ParentAccountRecord, SchoolRecord, StudentRecord } from '../types';
import { sanitizeTabForRole } from './authGuard';
import {
  applyParentStatusTransition,
  computeParentDirectoryMetrics,
  computeParentSectorSummary,
  editParentAccountProfile,
  evaluateParentAccountAccess,
  filterParentsForActor,
  findParentForStudent,
} from './parentLifecycle';

function makeSchool(overrides: Partial<SchoolRecord> = {}): SchoolRecord {
  return {
    id: 'SCH-001',
    code: 'SCH1',
    registrationId: 'REG-SCH1',
    eiin: '100001',
    nameBn: 'আদর্শ প্রাথমিক বিদ্যালয়',
    nameEn: 'Ideal Primary School',
    schoolType: 'PRIMARY',
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: 'Mirpur',
    cluster: 'Mirpur',
    union: 'Ward 2',
    village: 'Mirpur-10',
    fullAddress: 'Mirpur-10, Dhaka',
    addressSource: 'MANUAL',
    email: 'school1@example.com',
    mobile: '01700000001',
    headTeacher: 'Md. Rahman',
    adminUsername: 'sch1.admin',
    loginPassword: 'secret',
    status: 'active',
    classRange: '1-5',
    approvedClasses: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
    academicYear: '2026',
    registrationDate: '2025-01-01',
    registrationMethod: 'ONLINE',
    documents: [],
    verifiedDate: '2025-01-02',
    attendanceRate: 95,
    studentCount: 120,
    teacherCount: 10,
    ...overrides,
  };
}

function makeStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  return {
    id: 'stu-test-1',
    permanentId: 'STU-2026-100001',
    activationCode: 'ACT-0001',
    guardianLinkCode: 'GLC-SCH1-0001',
    schoolId: 'SCH-001',
    schoolNameBn: 'আদর্শ প্রাথমিক বিদ্যালয়',
    nameBn: 'সাদিয়া আফরিন',
    nameEn: 'Sadia Afrin',
    dob: '2015-03-15',
    birthRegNo: '20151234567890123',
    gender: 'Female',
    fatherName: 'আব্দুল করিম',
    motherName: 'রাহেলা বেগম',
    guardianMobile: '01711223344',
    bloodGroup: 'A+',
    className: 'Class 5',
    section: 'A',
    roll: 1,
    status: 'active',
    attendancePct: 96,
    heightCm: 130,
    weightKg: 30,
    stipendStatus: 'not_applied',
    admissionHistory: [],
    approvalHistory: [],
    ...overrides,
  };
}

function makeParent(overrides: Partial<ParentAccountRecord> = {}): ParentAccountRecord {
  return {
    id: 'par-100',
    name: 'Md. Karim Uddin',
    username: 'karim.parent',
    uniqueIdCode: 'PAR-100',
    email: 'karim.parent@gmail.com',
    mobile: '01711223344',
    gender: 'Male',
    password: 'hashed_password',
    linkedChildIds: ['stu-1', 'stu-2'],
    verificationStatus: 'verified',
    createdAt: '2026-01-15',
    ...overrides,
  };
}

test('computeParentSectorSummary counts all linked children and per-school children accurately', () => {
  const schools = [
    makeSchool({ id: 'SCH-001', code: 'SCH1' }),
    makeSchool({ id: 'SCH-002', code: 'SCH2', nameEn: 'Second School' }),
  ];
  const s1 = makeStudent({ id: 'stu-1', schoolId: 'SCH-001' });
  const s2 = makeStudent({ id: 'stu-2', schoolId: 'SCH-002', permanentId: 'STU-2026-100002' });
  const students = [s1, s2];
  const parent = makeParent({
    linkedChildIds: [s1.id, s2.id],
  });

  const summaryCentral = computeParentSectorSummary(parent, students, schools);
  assert.equal(summaryCentral.totalChildrenCount, 2);
  assert.equal(summaryCentral.inScopeChildrenCount, 2);
  assert.equal(summaryCentral.outOfScopeChildrenCount, 0);

  const summarySchool = computeParentSectorSummary(parent, students, schools, s1.schoolId);
  assert.equal(summarySchool.totalChildrenCount, 2);
  assert.equal(summarySchool.inScopeChildrenCount, 1);
  assert.equal(summarySchool.outOfScopeChildrenCount, 1);
});

test('filterParentsForActor enforces school boundary for school_admin and shows all for central_admin', () => {
  const s1 = makeStudent({ id: 'stu-1', schoolId: 'SCH-001' });
  const s2 = makeStudent({ id: 'stu-2', schoolId: 'SCH-002', permanentId: 'STU-2026-100002' });
  const students = [s1, s2];

  const pInSchool = makeParent({ id: 'par-in', linkedChildIds: [s1.id], address: 'Mirpur-10, Dhaka' });
  const pOtherSchool = makeParent({
    id: 'par-out',
    username: 'other.parent',
    uniqueIdCode: 'PAR-200',
    mobile: '01899887766',
    linkedChildIds: [s2.id],
    address: 'Uttara, Dhaka',
  });

  const forSchool = filterParentsForActor({
    parents: [pInSchool, pOtherSchool],
    students,
    actorRole: 'school_admin',
    schoolId: 'SCH-001',
  });
  assert.deepEqual(
    forSchool.map((p) => p.id),
    ['par-in']
  );

  // Missing schoolId for school_admin must never fall back to showing all schools
  const noSchoolScope = filterParentsForActor({
    parents: [pInSchool, pOtherSchool],
    students,
    actorRole: 'school_admin',
    schoolId: '',
  });
  assert.equal(noSchoolScope.length, 0);

  // Search by address works cleanly
  const byAddress = filterParentsForActor({
    parents: [pInSchool, pOtherSchool],
    students,
    actorRole: 'central_admin',
    search: 'Uttara',
  });
  assert.deepEqual(
    byAddress.map((p) => p.id),
    ['par-out']
  );

  const forCentral = filterParentsForActor({
    parents: [pInSchool, pOtherSchool],
    students,
    actorRole: 'central_admin',
  });
  assert.equal(forCentral.length, 2);
});

test('applyParentStatusTransition handles suspend -> unsuspend, deactivate -> reactivate, and reject cleanly', () => {
  const base = makeParent({ verificationStatus: 'verified' });

  const suspended = applyParentStatusTransition(base, 'suspended', 'School Admin', 'Document review');
  assert.equal(suspended.verificationStatus, 'suspended');
  assert.equal(suspended.lastStatusAction, 'suspended');
  assert.equal(suspended.suspensionReason, 'Document review');
  assert.equal(evaluateParentAccountAccess(suspended).allowed, false);

  const unsuspended = applyParentStatusTransition(suspended, 'verified', 'School Admin', 'Issue resolved');
  assert.equal(unsuspended.verificationStatus, 'verified');
  assert.equal(unsuspended.lastStatusAction, 'unsuspended');
  assert.equal(unsuspended.suspensionReason, undefined);
  assert.equal(evaluateParentAccountAccess(unsuspended).allowed, true);

  const deactivated = applyParentStatusTransition(unsuspended, 'deactivated', 'Central Admin', 'Inactive term');
  assert.equal(deactivated.verificationStatus, 'deactivated');
  assert.equal(deactivated.lastStatusAction, 'deactivated');
  assert.equal(deactivated.deactivationReason, 'Inactive term');
  assert.equal(evaluateParentAccountAccess(deactivated).allowed, false);

  const reactivated = applyParentStatusTransition(deactivated, 'verified', 'Central Admin', 'Restored');
  assert.equal(reactivated.verificationStatus, 'verified');
  assert.equal(reactivated.lastStatusAction, 'reactivated');
  assert.equal(reactivated.deactivationReason, undefined);
  assert.equal(evaluateParentAccountAccess(reactivated).allowed, true);

  const pendingParent = makeParent({ id: 'par-pen', verificationStatus: 'pending' });
  const rejected = applyParentStatusTransition(pendingParent, 'rejected', 'School Admin', 'Invalid info');
  assert.equal(rejected.verificationStatus, 'rejected');
  assert.equal(rejected.lastStatusAction, 'rejected');
  assert.equal(rejected.rejectionReason, 'Invalid info');
  assert.equal(evaluateParentAccountAccess(rejected).allowed, false);

  // Active & approved aliases allow access, inactive alias blocks access
  assert.equal(evaluateParentAccountAccess(makeParent({ verificationStatus: 'active' })).allowed, true);
  assert.equal(evaluateParentAccountAccess(makeParent({ verificationStatus: 'approved' })).allowed, true);
  assert.equal(evaluateParentAccountAccess(makeParent({ verificationStatus: 'inactive' })).allowed, false);
});

test('findParentForStudent matches by guardianUserId, linkedChildIds, or guardianMobile', () => {
  const s1 = makeStudent({ id: 'stu-1', schoolId: 'SCH-001', guardianMobile: '01755667788' });
  const parent = makeParent({
    id: 'par-match',
    linkedChildIds: [s1.id],
    mobile: '01755667788',
  });
  assert.equal(findParentForStudent(s1, [parent])?.id, 'par-match');

  const mobileOnlyStudent = makeStudent({
    id: 'stu-mobile-only',
    guardianUserId: undefined,
    guardianMobile: '01755667788',
  });
  assert.equal(findParentForStudent(mobileOnlyStudent, [parent])?.id, 'par-match');
});

test('computeParentDirectoryMetrics computes 6 deduplicated KPI counts and respects school scope', () => {
  const s1 = makeStudent({ id: 'stu-1', schoolId: 'SCH-001', guardianUserId: 'par-active' });
  const s2 = makeStudent({ id: 'stu-2', schoolId: 'SCH-001', permanentId: 'STU-2026-100002' });
  const s3 = makeStudent({ id: 'stu-3', schoolId: 'SCH-002', permanentId: 'STU-2026-100003' });
  const parents = [
    makeParent({ id: 'par-active', verificationStatus: 'verified', linkedChildIds: ['stu-1', 'stu-3'], schoolId: 'SCH-001' }),
    makeParent({ id: 'par-inactive', verificationStatus: 'inactive', linkedChildIds: ['stu-2'], schoolId: 'SCH-001' }),
    makeParent({ id: 'par-susp', verificationStatus: 'suspended', linkedChildIds: ['stu-2'], schoolId: 'SCH-001' }),
    makeParent({ id: 'par-pend', verificationStatus: 'pending', linkedChildIds: ['stu-3'], schoolId: 'SCH-002' }),
    makeParent({ id: 'par-rej', verificationStatus: 'rejected', linkedChildIds: ['stu-3'], schoolId: 'SCH-002' }),
  ];

  const allMetrics = computeParentDirectoryMetrics(parents, [s1, s2, s3], 'central_admin');
  assert.equal(allMetrics.totalParents, 5);
  assert.equal(allMetrics.activeParents, 1);
  assert.equal(allMetrics.inactiveParents, 1);
  assert.equal(allMetrics.suspendedParents, 1);
  assert.equal(allMetrics.pendingParents, 1);
  assert.equal(allMetrics.rejectedParents, 1);
  assert.equal(allMetrics.totalChildrenLinked, 3);

  const sch1Metrics = computeParentDirectoryMetrics(parents, [s1, s2, s3], 'school_admin', 'SCH-001');
  assert.equal(sch1Metrics.totalParents, 3);
  assert.equal(sch1Metrics.totalChildrenLinked, 2); // stu-1 & stu-2 in SCH-001 only, deduplicated
});

test('editParentAccountProfile updates profile fields and tracks profile_updated metadata', () => {
  const base = makeParent({ name: 'Old Name', mobile: '01700000000', address: 'Old Addr', gender: 'Male' });
  const updatedParent = editParentAccountProfile(
    base,
    { name: 'New Name', address: 'Mirpur-2, Dhaka', gender: 'Other', mobile: '01711112222' },
    'Super Admin'
  );
  assert.equal(updatedParent.name, 'New Name');
  assert.equal(updatedParent.address, 'Mirpur-2, Dhaka');
  assert.equal(updatedParent.gender, 'Other');
  assert.equal(updatedParent.mobile, '01711112222');
  assert.equal(updatedParent.lastStatusAction, 'edited');
  assert.equal(updatedParent.lastStatusUpdatedBy, 'Super Admin');
  assert.ok(updatedParent.updatedAt);
});

test('sanitizeTabForRole authorizes parents directory tab for central_admin and school_admin only', () => {
  assert.equal(sanitizeTabForRole('central_admin', 'parents'), 'parents');
  assert.equal(sanitizeTabForRole('school_admin', 'parents'), 'parents');
  assert.equal(sanitizeTabForRole('teacher', 'parents'), 'dashboard');
  assert.equal(sanitizeTabForRole('guardian', 'parents'), 'dashboard');
});


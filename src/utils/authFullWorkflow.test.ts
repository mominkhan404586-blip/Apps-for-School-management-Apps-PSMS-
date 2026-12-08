import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreApplicationPayload,
  buildFirestoreParentPayload,
  buildFirestoreSchoolPayload,
  buildFirestoreTeacherPayload,
  clampBoundedText,
  findRecoveryTargetByIdentifier,
  isAccountLoginBlocked,
  mapFirestoreParentToRecord,
  mapFirestoreSchoolToRecord,
  mapFirestoreStudentToRecord,
  mapFirestoreTeacherToRecord,
  maskEmailAddress,
  reconcileApprovedPortalEntity,
  resolveApprovalTransition,
  resolveInitialLanguagePreference,
  resolveInitialThemePreference,
  shouldAdoptRemotePreference,
  shouldBypassLocalBlockForEmailLogin,
} from './firebaseDataSync';
import { resolveUnifiedPortalLogin } from './unifiedLoginEngine';
import { resolveGenderAwareAvatar } from './userAccountProfileEngine';
import { AVATARS } from '../config/systemDefaults';
import { INITIAL_SCHOOLS, INITIAL_STUDENTS, INITIAL_TEACHERS } from './testFixtures';
import type { ApprovalRequest, ParentAccountRecord, SchoolRecord, TeacherRecord } from '../types';

test('clampBoundedText restores fallback when text is empty or whitespace-only', () => {
  assert.equal(clampBoundedText('', 120, 'Teacher'), 'Teacher');
  assert.equal(clampBoundedText('   ', 200, 'PSMS School'), 'PSMS School');
  assert.equal(clampBoundedText('Valid Name', 5, 'Fallback'), 'Valid');
});

test('Firestore registration entity payloads comply with firestore.rules length and non-empty constraints', () => {
  const teacherSample: TeacherRecord = {
    ...INITIAL_TEACHERS[0],
    id: 'tch-new-123',
    teacherCode: '',
    nameBn: 'মোঃ করিম উদ্দিন',
    nameEn: '',
    mobile: '01711223344',
    email: 'karim.teacher@gmail.com',
    status: 'pending',
  };
  const tPayload = buildFirestoreTeacherPayload(teacherSample, 'uid-teacher-123');
  assert.ok(tPayload.nameEn.length >= 1 && tPayload.nameEn.length <= 120);
  assert.ok(tPayload.teacherCode.length >= 1 && tPayload.teacherCode.length <= 64);
  assert.equal(tPayload.status, 'pending');
  assert.equal(tPayload.isActive, false);

  const schoolSample: SchoolRecord = {
    ...INITIAL_SCHOOLS[0],
    id: 'SCH-NEW-999',
    nameEn: '',
    status: 'approved',
  };
  const sPayload = buildFirestoreSchoolPayload(schoolSample, 'uid-school-999');
  assert.equal(sPayload.status, 'active');
  assert.ok(sPayload.nameEn.length >= 1 && sPayload.nameEn.length <= 200);
  assert.ok(sPayload.schoolId.length <= 64);

  const parentSample: ParentAccountRecord = {
    id: 'par-101',
    ownerUid: 'uid-parent-101',
    name: 'Rahima Begum',
    username: 'rahima_parent',
    uniqueIdCode: 'PAR-2026-101',
    gender: 'Female',
    mobile: '01811223344',
    email: 'rahima.parent@gmail.com',
    password: '',
    linkedChildIds: ['stu-1'],
    verificationStatus: 'pending',
    createdAt: '2026-12-06',
  };
  const pPayload = buildFirestoreParentPayload(parentSample, 'uid-parent-101', 'GPS-1042');
  assert.equal(pPayload.verificationStatus, 'pending');
  assert.equal(pPayload.schoolId, 'GPS-1042');
  assert.ok(pPayload.username.length <= 80);

  const approvalReqSample: ApprovalRequest = {
    id: 'REQ-SCH-999',
    type: 'school',
    typeLabelBn: 'নতুন বিদ্যালয়',
    typeLabelEn: 'New School',
    applicantName: '',
    schoolName: 'Test School',
    schoolId: 'SCH-NEW-999',
    targetEntityId: 'SCH-NEW-999',
    submittedAt: '2026-12-06',
    status: 'pending',
    priority: 'normal',
    details: 'd'.repeat(800),
  };
  const appPayload = buildFirestoreApplicationPayload(
    approvalReqSample,
    'u'.repeat(160),
    'school_admin'
  );
  assert.equal(appPayload.applicantUid.length, 128);
  assert.equal(appPayload.applicantName, 'Applicant');
  assert.equal(appPayload.details.length, 600);
});

test('resolveApprovalTransition maps Admin decisions consistently for School, Teacher, and Parent', () => {
  const schoolApprove = resolveApprovalTransition({
    decision: 'approve',
    requestedRole: 'school_admin',
    schoolId: 'GPS-1042',
  });
  assert.equal(schoolApprove.nextUserStatus, 'active');
  assert.equal(schoolApprove.assignedRole, 'school_admin');
  assert.equal(schoolApprove.nextIsActive, true);
  assert.equal(schoolApprove.assignedSchoolId, 'GPS-1042');

  const teacherSuspend = resolveApprovalTransition({
    decision: 'suspend',
    requestedRole: 'teacher',
    schoolId: 'GPS-1042',
  });
  assert.equal(teacherSuspend.nextUserStatus, 'suspended');
  assert.equal(teacherSuspend.nextIsActive, false);

  const parentReject = resolveApprovalTransition({
    decision: 'reject',
    requestedRole: 'guardian',
  });
  assert.equal(parentReject.nextUserStatus, 'rejected');
  assert.equal(parentReject.assignedRole, 'pending');
  assert.equal(parentReject.nextIsActive, false);
});

test('resolveUnifiedPortalLogin routes Firestore-hydrated School, Teacher, and Parent accounts to Firebase Auth', () => {
  const firestoreSchool: SchoolRecord = {
    ...INITIAL_SCHOOLS[0],
    id: 'SCH-FS-1',
    code: 'SCH-FS-1',
    adminUsername: 'fs_headmaster',
    email: 'headmaster.fs@gmail.com',
    ownerUid: 'uid-fs-school',
    loginPassword: '',
    status: 'active',
  };
  const pendingSchool: SchoolRecord = {
    ...firestoreSchool,
    id: 'SCH-FS-PENDING',
    code: 'SCH-FS-PENDING',
    adminUsername: 'fs_pending',
    email: 'pending.fs@gmail.com',
    status: 'pending',
  };
  const firestoreTeacher: TeacherRecord = {
    ...INITIAL_TEACHERS[0],
    id: 'TCH-FS-1',
    teacherCode: 'TCH-FS-1',
    username: 'fs_teacher',
    email: 'teacher.fs@gmail.com',
    ownerUid: 'uid-fs-teacher',
    status: 'active',
  };
  const firestoreParent: ParentAccountRecord = {
    id: 'PAR-FS-1',
    ownerUid: 'uid-fs-parent',
    name: 'Verified Parent',
    username: 'fs_parent',
    uniqueIdCode: 'PAR-FS-1',
    gender: 'Male',
    mobile: '01911223344',
    email: 'parent.fs@gmail.com',
    password: '',
    linkedChildIds: ['stu-1'],
    verificationStatus: 'verified',
    createdAt: '2026-12-06',
  };

  const schoolByUser = resolveUnifiedPortalLogin({
    identifier: 'fs_headmaster',
    password: 'StrongPassword123',
    schools: [firestoreSchool, pendingSchool],
    teachers: [firestoreTeacher],
    students: INITIAL_STUDENTS,
    parents: [firestoreParent],
  });
  assert.deepEqual(schoolByUser, {
    kind: 'firebase_email',
    email: 'headmaster.fs@gmail.com',
  });

  const pendingBlock = resolveUnifiedPortalLogin({
    identifier: 'pending.fs@gmail.com',
    password: 'StrongPassword123',
    schools: [firestoreSchool, pendingSchool],
    teachers: [firestoreTeacher],
    students: INITIAL_STUDENTS,
    parents: [firestoreParent],
  });
  assert.equal(pendingBlock.kind, 'error');

  const teacherByCode = resolveUnifiedPortalLogin({
    identifier: 'TCH-FS-1',
    password: 'StrongPassword123',
    schools: [firestoreSchool],
    teachers: [firestoreTeacher],
    students: INITIAL_STUDENTS,
    parents: [firestoreParent],
  });
  assert.deepEqual(teacherByCode, {
    kind: 'firebase_email',
    email: 'teacher.fs@gmail.com',
  });

  const parentByMobile = resolveUnifiedPortalLogin({
    identifier: '01911223344',
    password: 'StrongPassword123',
    schools: [firestoreSchool],
    teachers: [firestoreTeacher],
    students: INITIAL_STUDENTS,
    parents: [firestoreParent],
  });
  assert.deepEqual(parentByMobile, {
    kind: 'firebase_email',
    email: 'parent.fs@gmail.com',
  });
});

test('shouldBypassLocalBlockForEmailLogin defers @ email logins to Firebase Auth except student-disabled blocks', () => {
  assert.equal(
    shouldBypassLocalBlockForEmailLogin('teacher@gmail.com', 'ACCOUNT_BLOCKED', 'Account is pending approval'),
    true
  );
  assert.equal(
    shouldBypassLocalBlockForEmailLogin('school@gmail.com', 'INVALID_CREDENTIALS', 'Invalid credentials'),
    true
  );
  assert.equal(
    shouldBypassLocalBlockForEmailLogin('student@gmail.com', 'STUDENT_LOGIN_DISABLED', 'Separate Student login is disabled.'),
    false
  );
  assert.equal(
    shouldBypassLocalBlockForEmailLogin(
      'student@gmail.com',
      undefined,
      'Separate Student login is disabled. Ask Guardian to login.'
    ),
    false
  );
  assert.equal(
    shouldBypassLocalBlockForEmailLogin('GPS-1042', 'ACCOUNT_BLOCKED', 'Pending approval'),
    false
  );
});

test('Firestore record mappers preserve all critical portal fields and non-destructively merge existing data', () => {
  const mappedSchool = mapFirestoreSchoolToRecord(
    {
      schoolId: 'SCH-MAP-1',
      ownerUid: 'uid-sch-1',
      nameBn: 'উদাহরণ বিদ্যালয়',
      nameEn: 'Example School',
      code: 'SCH-MAP-1',
      email: 'example.school@gmail.com',
      mobile: '01700001111',
      adminUsername: 'example_admin',
      headTeacher: 'Md. Karim',
      approvalStatus: 'approved',
      verificationStatus: 'verified',
      status: 'active',
    },
    {
      ...INITIAL_SCHOOLS[0],
      id: 'SCH-MAP-1',
      district: 'Bogura',
      documents: ['reg.pdf'],
    }
  );
  assert.ok(mappedSchool);
  assert.equal(mappedSchool.email, 'example.school@gmail.com');
  assert.equal(mappedSchool.adminUsername, 'example_admin');
  assert.equal(mappedSchool.headTeacher, 'Md. Karim');
  assert.equal(mappedSchool.approvalStatus, 'approved');
  assert.equal(mappedSchool.district, 'Bogura');

  const mappedTeacher = mapFirestoreTeacherToRecord(
    {
      teacherId: 'TCH-MAP-1',
      schoolId: 'SCH-MAP-1',
      ownerUid: 'uid-tch-1',
      teacherCode: 'TCH-CODE-9',
      username: 'tch_karim',
      nameBn: 'শিক্ষক করিম',
      nameEn: 'Teacher Karim',
      email: 'karim.tch@gmail.com',
      mobile: '01800002222',
      subjects: ['Bangla', 'Math'],
      assignedClasses: ['Class 3', 'Class 4'],
      status: 'active',
    },
    {
      ...INITIAL_TEACHERS[0],
      id: 'TCH-MAP-1',
      qualification: 'M.Ed',
    }
  );
  assert.ok(mappedTeacher);
  assert.equal(mappedTeacher.teacherCode, 'TCH-CODE-9');
  assert.equal(mappedTeacher.username, 'tch_karim');
  assert.deepEqual(mappedTeacher.subjects, ['Bangla', 'Math']);
  assert.deepEqual(mappedTeacher.assignedClasses, ['Class 3', 'Class 4']);
  assert.equal(mappedTeacher.qualification, 'M.Ed');

  const mappedStudent = mapFirestoreStudentToRecord({
    studentId: 'STU-MAP-1',
    permanentId: 'PERM-101',
    guardianUid: 'uid-par-1',
    guardianLinkCode: 'LINK-777',
    schoolId: 'SCH-MAP-1',
    nameBn: 'ছাত্র',
    nameEn: 'Student One',
    className: 'Class 5',
    section: 'A',
    roll: 3,
    guardianMobile: '01900003333',
    status: 'active',
  });
  assert.ok(mappedStudent);
  assert.equal(mappedStudent.permanentId, 'PERM-101');
  assert.equal(mappedStudent.guardianUserId, 'uid-par-1');
  assert.equal(mappedStudent.guardianLinkCode, 'LINK-777');
});

test('reconcileApprovedPortalEntity resolves approved teachers, schools, and parents even when users/{uid} is pending or missing', () => {
  // Teacher approved in teachers collection while users/{uid} remained pending
  const teacherReconciled = reconcileApprovedPortalEntity({
    uid: 'uid-tch-approved',
    email: 'Approved.Teacher@Gmail.com',
    existingUserProfile: {
      role: 'pending',
      status: 'pending',
      isActive: false,
    },
    teachers: [
      {
        teacherId: 'TCH-901',
        schoolId: 'SCH-100',
        nameEn: 'Karim Teacher',
        email: 'approved.teacher@gmail.com',
        status: 'active',
        approvalStatus: 'approved',
      },
    ],
  });
  assert.equal(teacherReconciled.matched, true);
  assert.equal(teacherReconciled.blocked, false);
  assert.equal(teacherReconciled.role, 'teacher');
  assert.equal(teacherReconciled.teacherId, 'TCH-901');
  assert.equal(teacherReconciled.schoolId, 'SCH-100');

  // School missing users/{uid} profile, matched by ownerUid
  const schoolReconciled = reconcileApprovedPortalEntity({
    uid: 'uid-sch-approved',
    email: 'head.school@gmail.com',
    existingUserProfile: null,
    schools: [
      {
        schoolId: 'SCH-200',
        ownerUid: 'uid-sch-approved',
        headTeacher: 'Salma Head',
        email: 'head.school@gmail.com',
        status: 'active',
      },
    ],
  });
  assert.equal(schoolReconciled.matched, true);
  assert.equal(schoolReconciled.blocked, false);
  assert.equal(schoolReconciled.role, 'school_admin');
  assert.equal(schoolReconciled.schoolId, 'SCH-200');

  // Parent verified in parents collection while users/{uid} was missing
  const parentReconciled = reconcileApprovedPortalEntity({
    uid: 'uid-par-approved',
    email: 'parent.verified@gmail.com',
    existingUserProfile: null,
    parents: [
      {
        parentId: 'PAR-501',
        name: 'Rahima Begum',
        email: 'parent.verified@gmail.com',
        verificationStatus: 'verified',
        linkedChildIds: ['stu-1'],
      },
    ],
  });
  assert.equal(parentReconciled.matched, true);
  assert.equal(parentReconciled.blocked, false);
  assert.equal(parentReconciled.role, 'guardian');
  assert.equal(parentReconciled.parentId, 'PAR-501');

  // Hard-suspended users/{uid} must remain blocked even if entity exists
  const hardBlocked = reconcileApprovedPortalEntity({
    uid: 'uid-suspended',
    email: 'suspended.teacher@gmail.com',
    existingUserProfile: {
      role: 'teacher',
      status: 'suspended',
      isActive: false,
    },
    teachers: [
      {
        teacherId: 'TCH-902',
        email: 'suspended.teacher@gmail.com',
        status: 'active',
      },
    ],
  });
  assert.equal(hardBlocked.blocked, true);

  // Truly pending teacher remains blocked with pendingApproval=true
  const trulyPending = reconcileApprovedPortalEntity({
    uid: 'uid-pending',
    email: 'waiting.teacher@gmail.com',
    existingUserProfile: null,
    teachers: [
      {
        teacherId: 'TCH-903',
        nameBn: 'অপেক্ষমাণ শিক্ষক',
        email: 'waiting.teacher@gmail.com',
        status: 'pending',
      },
    ],
  });
  assert.equal(trulyPending.blocked, true);
  assert.equal(trulyPending.pendingApproval, true);
});

test('findRecoveryTargetByIdentifier and maskEmailAddress resolve institutional IDs and hide full email strings', () => {
  assert.equal(maskEmailAddress('mominkhan404586@gmail.com'), 'mo***86@gmail.com');
  assert.equal(maskEmailAddress('ab@edu.bd'), 'a*@edu.bd');

  const schoolMatch = findRecoveryTargetByIdentifier({
    identifier: 'GPS-1042',
    schools: INITIAL_SCHOOLS,
    teachers: INITIAL_TEACHERS,
    parents: [],
  });
  assert.equal(schoolMatch.found, true);
  assert.equal(schoolMatch.role, 'school_admin');
  assert.equal(schoolMatch.hasEmail, true);
  assert.ok(schoolMatch.maskedEmail?.includes('@'));

  const teacherCodeMatch = findRecoveryTargetByIdentifier({
    identifier: INITIAL_TEACHERS[1].teacherCode,
    schools: INITIAL_SCHOOLS,
    teachers: INITIAL_TEACHERS,
    parents: [],
  });
  assert.equal(teacherCodeMatch.found, true);
  assert.equal(teacherCodeMatch.role, 'teacher');

  const missingMatch = findRecoveryTargetByIdentifier({
    identifier: 'UNKNOWN-ID-9999',
    schools: INITIAL_SCHOOLS,
    teachers: INITIAL_TEACHERS,
    parents: [],
  });
  assert.equal(missingMatch.found, false);
  assert.equal(missingMatch.hasEmail, false);
});

test('preference helpers persist theme and language choices across reloads and guard against stale remote reverts', () => {
  assert.equal(
    resolveInitialThemePreference({ urlTheme: null, storedTheme: 'dark', settingsTheme: 'light' }),
    'dark'
  );
  assert.equal(
    resolveInitialThemePreference({ urlTheme: 'light', storedTheme: 'dark', settingsTheme: 'dark' }),
    'light'
  );
  assert.equal(
    resolveInitialLanguagePreference({ urlLang: null, storedLang: 'en', settingsLang: 'bn' }),
    'en'
  );
  assert.equal(shouldAdoptRemotePreference(5000, 3000), false);
  assert.equal(shouldAdoptRemotePreference(2000, 5000), true);
  assert.equal(shouldAdoptRemotePreference(0, 5000), true);
});

test('resolveUnifiedPortalLogin authenticates School Admin via unique school mobile number', () => {
  const uniqueSchool: SchoolRecord = {
    ...INITIAL_SCHOOLS[0],
    id: 'SCH-MOB-99',
    code: 'SCH-MOB-99',
    mobile: '01888776655',
    adminUsername: 'mob_school_admin',
    email: 'mob.school@gmail.com',
    ownerUid: undefined,
    loginPassword: 'schoolMob@2026',
    status: 'active',
  };
  const mobileRes = resolveUnifiedPortalLogin({
    identifier: '01888776655',
    password: 'schoolMob@2026',
    schools: [uniqueSchool],
    teachers: INITIAL_TEACHERS,
    students: INITIAL_STUDENTS,
  });
  assert.equal(mobileRes.kind, 'portal_authenticated');
    if (mobileRes.kind === 'portal_authenticated') {
    assert.equal(mobileRes.role, 'school_admin');
    assert.equal(mobileRes.schoolId, 'SCH-MOB-99');
  }
});

test('resolveGenderAwareAvatar selects gender-appropriate defaults without female bias', () => {
  assert.equal(resolveGenderAwareAvatar({ gender: 'Male', role: 'school_admin' }), AVATARS.maleUser);
  assert.equal(resolveGenderAwareAvatar({ gender: 'Female', role: 'teacher' }), AVATARS.headTeacher);
  assert.equal(resolveGenderAwareAvatar({ gender: 'Other', role: 'guardian' }), AVATARS.neutralUser);
  assert.equal(resolveGenderAwareAvatar({ gender: 'Male', role: 'central_admin' }), AVATARS.centralAdmin);
  assert.equal(
    resolveGenderAwareAvatar({ photoUrl: 'https://cdn.example.com/custom.jpg', gender: 'Male', role: 'teacher' }),
    'https://cdn.example.com/custom.jpg'
  );
});

test('isAccountLoginBlocked, mapFirestoreParentToRecord, and reconcileApprovedPortalEntity handle active/inactive/rejected Parent states', () => {
  assert.equal(isAccountLoginBlocked({ status: 'inactive', isActive: true }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'rejected', isActive: true }).blocked, true);
  assert.equal(isAccountLoginBlocked({ status: 'active', isActive: true }).blocked, false);

  const mappedParent = mapFirestoreParentToRecord({
    parentId: 'PAR-FS-9',
    name: 'Salma Akter',
    username: 'salma_parent',
    uniqueIdCode: 'PAR-2026-9',
    gender: 'Other',
    mobile: '01722334455',
    address: 'Sector 7, Uttara, Dhaka',
    verificationStatus: 'rejected',
    rejectionReason: 'Incomplete NID',
    linkedChildIds: ['stu-1'],
  });
  assert.ok(mappedParent);
  assert.equal(mappedParent.address, 'Sector 7, Uttara, Dhaka');
  assert.equal(mappedParent.gender, 'Other');
  assert.equal(mappedParent.rejectionReason, 'Incomplete NID');

  const inactiveBlocked = reconcileApprovedPortalEntity({
    uid: 'uid-par-inactive',
    email: 'inactive.parent@gmail.com',
    existingUserProfile: null,
    parents: [
      {
        parentId: 'PAR-INACT',
        name: 'Inactive Parent',
        email: 'inactive.parent@gmail.com',
        verificationStatus: 'inactive',
      },
    ],
  });
  assert.equal(inactiveBlocked.blocked, true);

  const rejectedBlocked = reconcileApprovedPortalEntity({
    uid: 'uid-par-rejected',
    email: 'rejected.parent@gmail.com',
    existingUserProfile: null,
    parents: [
      {
        parentId: 'PAR-REJ',
        name: 'Rejected Parent',
        email: 'rejected.parent@gmail.com',
        verificationStatus: 'rejected',
      },
    ],
  });
  assert.equal(rejectedBlocked.blocked, true);

  const activeApproved = reconcileApprovedPortalEntity({
    uid: 'uid-par-active',
    email: 'active.parent@gmail.com',
    existingUserProfile: null,
    parents: [
      {
        parentId: 'PAR-ACT',
        name: 'Active Parent',
        email: 'active.parent@gmail.com',
        verificationStatus: 'active',
      },
    ],
  });
  assert.equal(activeApproved.blocked, false);
  assert.equal(activeApproved.role, 'guardian');
});



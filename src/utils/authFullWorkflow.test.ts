import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreApplicationPayload,
  buildFirestoreParentPayload,
  buildFirestoreSchoolPayload,
  buildFirestoreTeacherPayload,
  clampBoundedText,
  mapFirestoreSchoolToRecord,
  mapFirestoreStudentToRecord,
  mapFirestoreTeacherToRecord,
  resolveApprovalTransition,
  shouldBypassLocalBlockForEmailLogin,
} from './firebaseDataSync';
import { resolveUnifiedPortalLogin } from './unifiedLoginEngine';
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


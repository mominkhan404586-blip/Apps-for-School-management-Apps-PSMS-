import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canActorManageTeacher,
  executeTeacherStatusChange,
  removeTeacherFromCollections,
  transitionTeacherStatusSafely,
} from './teacherLifecycle';
import {
  TeacherChangeRequest,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSubjectAssignment,
} from '../types';

function makeTeacher(overrides: Partial<TeacherRecord> = {}): TeacherRecord {
  return {
    id: 'tch-test-1',
    teacherCode: 'TCH-2026-0001',
    schoolId: 'SCH-001',
    schoolNameBn: 'টেস্ট সরকারি প্রাথমিক বিদ্যালয়',
    nameBn: 'মোঃ রফিকুল ইসলাম',
    nameEn: 'Md. Rafiqul Islam',
    designation: 'Assistant Teacher',
    qualification: 'M.A, B.Ed',
    joiningDate: '2022-01-10',
    subjects: ['Bangla'],
    assignedClasses: ['Class 5'],
    mobile: '01711000001',
    status: 'pending',
    performanceScore: 88,
    approvalHistory: [],
    ...overrides,
  };
}

test('teacherLifecycle separates suspensionReason and deactivationReason and clears on active/pending', () => {
  const t1 = makeTeacher({ status: 'active' });
  const suspended = executeTeacherStatusChange(t1, 'suspended', 'Temporary audit check', 'Admin', '2026-11-30');
  assert.equal(suspended.status, 'suspended');
  assert.equal(suspended.suspensionReason, 'Temporary audit check');
  assert.equal(suspended.deactivationReason, undefined);

  const banned = executeTeacherStatusChange(suspended, 'rejected', 'Policy violation', 'Admin', '2026-11-30');
  assert.equal(banned.status, 'rejected');
  assert.equal(banned.deactivationReason, 'Policy violation');
  assert.equal(banned.suspensionReason, undefined);

  const restored = executeTeacherStatusChange(banned, 'active', 'Reinstated after review', 'Admin', '2026-11-30');
  assert.equal(restored.status, 'active');
  assert.equal(restored.approvalStatus, 'approved');
  assert.equal(restored.suspensionReason, undefined);
  assert.equal(restored.deactivationReason, undefined);

  const backToPending = executeTeacherStatusChange(restored, 'pending', 'Returned to pending queue', 'Admin', '2026-11-30');
  assert.equal(backToPending.status, 'pending');
  assert.equal(backToPending.approvalStatus, 'pending');
});

test('transitionTeacherStatusSafely enforces school boundary and prevents duplicate transitions', () => {
  const teacher = makeTeacher({ schoolId: 'SCH-001', status: 'pending' });

  const wrongSchool = transitionTeacherStatusSafely({
    teacher,
    newStatus: 'active',
    reason: 'Approve',
    actor: 'Other School Admin',
    actorRole: 'school_admin',
    actorSchoolId: 'SCH-999',
    dateIso: '2026-11-30',
  });
  assert.equal(wrongSchool.allowed, false);
  assert.equal(wrongSchool.changed, false);

  const sameSchool = transitionTeacherStatusSafely({
    teacher,
    newStatus: 'active',
    reason: 'Approved by School Admin',
    actor: 'Head Teacher',
    actorRole: 'school_admin',
    actorSchoolId: 'SCH-001',
    dateIso: '2026-11-30',
  });
  assert.equal(sameSchool.allowed, true);
  assert.equal(sameSchool.changed, true);
  assert.equal(sameSchool.updatedTeacher.status, 'active');

  // Idempotent repeat click on same status
  const repeat = transitionTeacherStatusSafely({
    teacher: sameSchool.updatedTeacher,
    newStatus: 'active',
    reason: 'Duplicate click',
    actor: 'Head Teacher',
    actorRole: 'school_admin',
    actorSchoolId: 'SCH-001',
    dateIso: '2026-11-30',
  });
  assert.equal(repeat.allowed, true);
  assert.equal(repeat.changed, false);
  assert.equal(repeat.updatedTeacher.approvalHistory?.length, sameSchool.updatedTeacher.approvalHistory?.length);
});

test('canActorManageTeacher restricts roles appropriately', () => {
  assert.equal(canActorManageTeacher('central_admin', 'SCH-1', 'SCH-2'), true);
  assert.equal(canActorManageTeacher('school_admin', 'SCH-1', 'SCH-1'), true);
  assert.equal(canActorManageTeacher('school_admin', 'SCH-1', 'SCH-2'), false);
  assert.equal(canActorManageTeacher('teacher', 'SCH-1', 'SCH-1'), false);
  assert.equal(canActorManageTeacher('guardian', 'SCH-1', 'SCH-1'), false);
});

test('removeTeacherFromCollections cascades removal across teacher arrays', () => {
  const teacherA = makeTeacher({ id: 't-a' });
  const teacherB = makeTeacher({ id: 't-b' });
  const reqs: TeacherChangeRequest[] = [
    {
      id: 'r1',
      teacherId: 't-a',
      teacherCode: 'C1',
      teacherNameBn: 'A',
      schoolId: 'SCH-1',
      schoolNameBn: 'S1',
      category: 'new_registration',
      titleBn: 'T',
      titleEn: 'T',
      requestedBy: 'A',
      submittedAt: '2026-11-30',
      status: 'pending',
      currentValue: 'pending',
      proposedValue: 'active',
      reason: 'Join',
    },
    {
      id: 'r2',
      teacherId: 't-b',
      teacherCode: 'C2',
      teacherNameBn: 'B',
      schoolId: 'SCH-1',
      schoolNameBn: 'S1',
      category: 'new_registration',
      titleBn: 'T',
      titleEn: 'T',
      requestedBy: 'B',
      submittedAt: '2026-11-30',
      status: 'pending',
      currentValue: 'pending',
      proposedValue: 'active',
      reason: 'Join',
    },
  ];
  const schoolAssignments: TeacherSchoolAssignment[] = [
    {
      id: 'sa1',
      teacherId: 't-a',
      teacherCode: 'C1',
      schoolId: 'SCH-1',
      schoolNameBn: 'S1',
      designation: 'AT',
      joiningDate: '2026-01-01',
      department: 'General',
      assignedClasses: [],
      assignedSubjects: [],
      sections: [],
      room: '101',
      employmentStatus: 'Active',
      approvalStatus: 'approved',
      appliedAt: '2026-01-01',
      permissions: { addStudent: true, createNotice: true, generateDocs: true, takeAttendance: true },
    },
  ];
  const subjectAssignments: TeacherSubjectAssignment[] = [
    {
      id: 'sub1',
      academicYear: '2026',
      teacherId: 't-a',
      teacherName: 'A',
      subjectCode: '101',
      subjectBn: 'বাংলা',
      subjectEn: 'Bangla',
      className: 'Class 5',
      section: 'A',
      weeklyPeriods: 5,
      room: '101',
      assignedBy: 'Admin',
      assignedDate: '2026-01-01',
    },
    {
      id: 'sub2',
      academicYear: '2026',
      teacherId: 't-b',
      teacherName: 'B',
      subjectCode: '102',
      subjectBn: 'গণিত',
      subjectEn: 'Math',
      className: 'Class 5',
      section: 'A',
      weeklyPeriods: 5,
      room: '102',
      assignedBy: 'Admin',
      assignedDate: '2026-01-01',
    },
  ];

  const result = removeTeacherFromCollections({
    teacherId: 't-a',
    teachers: [teacherA, teacherB],
    teacherRequests: reqs,
    teacherSchoolAssignments: schoolAssignments,
    teacherAssignments: subjectAssignments,
  });

  assert.deepEqual(result.teachers.map((t) => t.id), ['t-b']);
  assert.deepEqual(result.teacherRequests.map((r) => r.id), ['r2']);
  assert.equal(result.teacherSchoolAssignments.length, 0);
  assert.deepEqual(result.teacherAssignments.map((a) => a.id), ['sub2']);
});

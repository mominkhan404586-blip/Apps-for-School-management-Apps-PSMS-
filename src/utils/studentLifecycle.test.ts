import assert from 'node:assert/strict';
import test from 'node:test';
import {
  executeStudentStatusChange,
  removeStudentFromCollections,
  transitionStudentStatusSafely,
} from './studentLifecycle';
import { StudentChangeRequest, StudentRecord } from '../types';

function makeStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  return {
    id: 'stu-test-1',
    permanentId: 'STU-2026-100001',
    activationCode: 'ACT-0001',
    guardianLinkCode: 'GLC-SCH1-0001',
    schoolId: 'SCH-001',
    schoolNameBn: 'টেস্ট বিদ্যালয়',
    nameBn: 'সাদিয়া আফরিন',
    nameEn: 'Sadia Afrin',
    dob: '2015-03-15',
    birthRegNo: '20151234567890123',
    gender: 'Female',
    fatherName: 'আব্দুল করিম',
    motherName: 'রাহেলা বেগম',
    guardianMobile: '01711111111',
    bloodGroup: 'A+',
    className: 'Class 5',
    section: 'A',
    roll: 1,
    status: 'pending',
    attendancePct: 100,
    heightCm: 130,
    weightKg: 30,
    stipendStatus: 'not_applied',
    admissionHistory: [],
    approvalHistory: [],
    ...overrides,
  };
}

test('executeStudentStatusChange cleanly switches between pending, active, suspended, deactivated/rejected', () => {
  const base = makeStudent({ status: 'pending' });
  const approved = executeStudentStatusChange(base, 'active', 'Verified docs', 'School Admin', '2026-11-30');
  assert.equal(approved.status, 'active');
  assert.equal(approved.approvalStatus, 'approved');
  assert.equal(approved.suspensionReason, undefined);
  assert.equal(approved.deactivationReason, undefined);

  const suspended = executeStudentStatusChange(approved, 'suspended', 'Disciplinary hold', 'School Admin', '2026-11-30');
  assert.equal(suspended.status, 'suspended');
  assert.equal(suspended.suspensionReason, 'Disciplinary hold');
  assert.equal(suspended.deactivationReason, undefined);

  const banned = executeStudentStatusChange(suspended, 'deactivated', 'Permanent ban', 'School Admin', '2026-11-30');
  assert.equal(banned.status, 'deactivated');
  assert.equal(banned.deactivationReason, 'Permanent ban');
  assert.equal(banned.suspensionReason, undefined);

  const restoredToPending = executeStudentStatusChange(banned, 'pending', 'Re-opened admission', 'School Admin', '2026-11-30');
  assert.equal(restoredToPending.status, 'pending');
  assert.equal(restoredToPending.approvalStatus, 'pending');
  assert.equal(restoredToPending.suspensionReason, undefined);
  assert.equal(restoredToPending.deactivationReason, undefined);
});

test('transitionStudentStatusSafely enforces school boundary, central_admin admission block, and idempotency', () => {
  const pendingStudent = makeStudent({ status: 'pending', schoolId: 'SCH-001' });

  // Central Admin cannot approve/reject pending new admission
  const centralAttempt = transitionStudentStatusSafely({
    student: pendingStudent,
    nextStatus: 'active',
    reason: 'Approve',
    actor: 'Central Admin',
    actorRole: 'central_admin',
    dateStr: '2026-11-30',
  });
  assert.equal(centralAttempt.allowed, false);

  // School Admin from another school blocked
  const crossSchool = transitionStudentStatusSafely({
    student: pendingStudent,
    nextStatus: 'active',
    reason: 'Approve',
    actor: 'Other School Admin',
    actorRole: 'school_admin',
    actorSchoolId: 'SCH-999',
    dateStr: '2026-11-30',
  });
  assert.equal(crossSchool.allowed, false);

  // Valid School Admin approval
  const schoolApprove = transitionStudentStatusSafely({
    student: pendingStudent,
    nextStatus: 'active',
    reason: 'Admission verified',
    actor: 'Head Teacher',
    actorRole: 'school_admin',
    actorSchoolId: 'SCH-001',
    dateStr: '2026-11-30',
  });
  assert.equal(schoolApprove.allowed, true);
  assert.equal(schoolApprove.changed, true);
  assert.equal(schoolApprove.updatedStudent.status, 'active');

  // Idempotent click
  const repeat = transitionStudentStatusSafely({
    student: schoolApprove.updatedStudent,
    nextStatus: 'active',
    reason: 'Again',
    actor: 'Head Teacher',
    actorRole: 'school_admin',
    actorSchoolId: 'SCH-001',
    dateStr: '2026-11-30',
  });
  assert.equal(repeat.allowed, true);
  assert.equal(repeat.changed, false);

  // Central Admin CAN suspend or deactivate an already-active student
  const centralSuspend = transitionStudentStatusSafely({
    student: schoolApprove.updatedStudent,
    nextStatus: 'suspended',
    reason: 'Audit flag',
    actor: 'Central Admin',
    actorRole: 'central_admin',
    dateStr: '2026-11-30',
  });
  assert.equal(centralSuspend.allowed, true);
  assert.equal(centralSuspend.updatedStudent.status, 'suspended');
});

test('removeStudentFromCollections cascades deletion from students and studentRequests', () => {
  const s1 = makeStudent({ id: 's-1' });
  const s2 = makeStudent({ id: 's-2' });
  const reqs: StudentChangeRequest[] = [
    {
      id: 'sr-1',
      studentId: 's-1',
      permanentId: 'STU-1',
      studentNameBn: 'A',
      schoolId: 'SCH-1',
      schoolNameBn: 'S1',
      category: 'new_registration',
      titleBn: 'T',
      titleEn: 'T',
      requestedBy: 'Admin',
      requestedByRole: 'school_admin',
      submittedAt: '2026-11-30',
      status: 'pending',
      currentValue: 'pending',
      proposedValue: 'active',
      reason: 'Apply',
    },
    {
      id: 'sr-2',
      studentId: 's-2',
      permanentId: 'STU-2',
      studentNameBn: 'B',
      schoolId: 'SCH-1',
      schoolNameBn: 'S1',
      category: 'new_registration',
      titleBn: 'T',
      titleEn: 'T',
      requestedBy: 'Admin',
      requestedByRole: 'school_admin',
      submittedAt: '2026-11-30',
      status: 'pending',
      currentValue: 'pending',
      proposedValue: 'active',
      reason: 'Apply',
    },
  ];

  const out = removeStudentFromCollections({
    studentId: 's-1',
    students: [s1, s2],
    studentRequests: reqs,
  });
  assert.deepEqual(out.students.map((s) => s.id), ['s-2']);
  assert.deepEqual(out.studentRequests.map((r) => r.id), ['sr-2']);
});

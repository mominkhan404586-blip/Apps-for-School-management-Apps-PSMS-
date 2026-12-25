import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLiveVerificationProgress,
  isApprovalRequestFirestoreBacked,
  isTeacherRequestFirestoreBacked,
  reconcileFirestoreBackedItems,
  selectClearableRequestIds,
} from './requestSyncUtils.ts';
import type { ApprovalRequest, SchoolRecord, StudentRecord, TeacherRecord } from '../types.ts';

test('reconcileFirestoreBackedItems removes stale Firestore-backed requests when remote snapshot is empty', () => {
  const prev: ApprovalRequest[] = [
    {
      id: 'REQ-SCH-OLD',
      type: 'school',
      typeLabelBn: 'নতুন বিদ্যালয় নিবন্ধন',
      typeLabelEn: 'New School',
      applicantName: 'Old School',
      schoolName: 'Old School',
      schoolId: 'SCH-1',
      submittedAt: '2025-01-01',
      status: 'pending',
      priority: 'normal',
      details: 'old',
    },
    {
      id: 'REQ-TC-LOCAL',
      type: 'tc',
      typeLabelBn: 'TC',
      typeLabelEn: 'TC',
      applicantName: 'TC Student',
      schoolName: 'Local School',
      schoolId: 'SCH-2',
      submittedAt: '2025-01-02',
      status: 'pending',
      priority: 'normal',
      details: 'tc',
    },
  ];

  const next = reconcileFirestoreBackedItems(
    prev,
    [],
    isApprovalRequestFirestoreBacked
  );

  assert.deepEqual(
    next.map((r) => r.id),
    ['REQ-TC-LOCAL']
  );
});

test('reconcileFirestoreBackedItems filters out locally deleted IDs and preserves fresh remote items', () => {
  const prev = [
    { id: 'T-OLD', category: 'new_registration' },
    { id: 'T-PROFILE', category: 'profile_edit' },
  ];
  const remote = [
    { id: 'T-DELETED', category: 'new_registration' },
    { id: 'T-FRESH', category: 'new_registration' },
  ];

  const next = reconcileFirestoreBackedItems(
    prev,
    remote,
    isTeacherRequestFirestoreBacked,
    new Set(['T-DELETED'])
  );

  assert.deepEqual(
    next.map((r) => r.id),
    ['T-FRESH', 'T-PROFILE']
  );
});

test('selectClearableRequestIds distinguishes resolved vs all requests', () => {
  const items = [
    { id: 'r1', status: 'pending' },
    { id: 'r2', status: 'under_review' },
    { id: 'r3', status: 'verified' },
    { id: 'r4', status: 'approved' },
    { id: 'r5', status: 'rejected' },
    { id: 'r6', status: 'suspended' },
  ];

  assert.deepEqual(selectClearableRequestIds(items, 'resolved'), ['r3', 'r4', 'r5', 'r6']);
  assert.deepEqual(selectClearableRequestIds(items, 'all'), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6']);
});

test('computeLiveVerificationProgress returns honest zeroes when database is empty', () => {
  const metrics = computeLiveVerificationProgress({
    schools: [],
    teachers: [],
    students: [],
  });

  assert.equal(metrics.schools.percent, 0);
  assert.equal(metrics.schools.detailText, '0 / 0');
  assert.equal(metrics.teachers.percent, 0);
  assert.equal(metrics.teachers.detailText, '0 / 0');
  assert.equal(metrics.students.percent, 0);
  assert.equal(metrics.students.detailText, '0 / 0');
  assert.equal(metrics.documents.percent, 0);
  assert.equal(metrics.documents.detailText, '0 / 0');
  assert.equal(metrics.duplicates.percent, 0);
  assert.equal(metrics.duplicates.detailText, '0%');
  assert.equal(metrics.location.percent, 0);
  assert.equal(metrics.location.detailText, '0 / 0');
});

test('computeLiveVerificationProgress calculates exact ratios from live records', () => {
  const schools = [
    {
      id: 'S1',
      nameBn: 'ক',
      nameEn: 'A',
      eiin: '1001',
      verificationStatus: 'verified',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Mirpur',
      addressSource: 'DROPDOWN',
    },
    {
      id: 'S2',
      nameBn: 'খ',
      nameEn: 'B',
      eiin: '1002',
      verificationStatus: 'pending',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Savar',
      addressSource: 'MANUAL',
      addressVerified: false,
    },
  ] as unknown as SchoolRecord[];

  const teachers = [
    {
      id: 'T1',
      nameBn: 'শ',
      nameEn: 'T1',
      mobile: '01711111111',
      verificationStatus: 'verified',
      documents: ['NID', 'Certificate'],
    },
  ] as unknown as TeacherRecord[];

  const students = [
    {
      id: 'ST1',
      nameBn: 'ছা',
      nameEn: 'S1',
      birthRegNo: '12345678901234567',
      verificationStatus: 'pending',
      documents: [{ verified: true }],
    },
  ] as unknown as StudentRecord[];

  const metrics = computeLiveVerificationProgress({ schools, teachers, students });

  assert.equal(metrics.schools.percent, 50);
  assert.equal(metrics.schools.detailText, '1 / 2');
  assert.equal(metrics.teachers.percent, 100);
  assert.equal(metrics.teachers.detailText, '1 / 1');
  assert.equal(metrics.students.percent, 0);
  assert.equal(metrics.students.detailText, '0 / 1');
  assert.equal(metrics.documents.percent, 100);
  assert.equal(metrics.documents.detailText, '3 / 3');
  assert.equal(metrics.location.percent, 50);
  assert.equal(metrics.location.detailText, '1 / 2');
});

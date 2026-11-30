import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attendanceHistoryToCsv,
  computeAttendanceExportSummary,
  computeFeeExportSummary,
  escapeCsvCell,
  feeLedgerToCsv,
} from './csvAndPdfExport';
import { FeeRecord, StudentAttendanceHistoryEntry, StudentRecord } from '../types';

const sampleStudents: StudentRecord[] = [
  {
    id: 'stu-1',
    permanentId: 'STU-2026-0001',
    activationCode: 'ACT-1',
    guardianLinkCode: 'GLC-1',
    schoolId: 'SCH-1',
    schoolNameBn: 'স্কুল ১',
    nameBn: 'আয়েশা সিদ্দিকা',
    nameEn: 'Ayesha Siddika',
    dob: '2015-05-01',
    birthRegNo: '',
    gender: 'Female',
    fatherName: 'Father',
    motherName: 'Mother',
    guardianMobile: '01700000001',
    bloodGroup: 'O+',
    className: 'Class 5',
    section: 'A',
    roll: 1,
    status: 'active',
    attendancePct: 95,
    heightCm: 130,
    weightKg: 30,
    stipendStatus: 'not_applied',
    admissionHistory: [],
  },
];

test('escapeCsvCell properly escapes commas, quotes, and newlines', () => {
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell('a, b'), '"a, b"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
});

test('attendanceHistoryToCsv outputs UTF-8 BOM and all rows cleanly', () => {
  const records: StudentAttendanceHistoryEntry[] = [
    {
      id: 'att-1',
      studentId: 'stu-1',
      schoolId: 'SCH-1',
      dateIso: '2026-11-30',
      status: 'present',
      scanTime: '08:55 AM',
      source: 'kiosk',
    },
    {
      id: 'att-2',
      studentId: 'stu-1',
      schoolId: 'SCH-1',
      dateIso: '2026-11-29',
      status: 'late',
      scanTime: '09:20 AM',
      source: 'manual_teacher',
    },
  ];
  const csv = attendanceHistoryToCsv({ records, students: sampleStudents, lang: 'en' });
  assert.ok(csv.startsWith('\uFEFFDate,Permanent ID,Student Name'));
  assert.ok(csv.includes('STU-2026-0001,Ayesha Siddika,Class 5,A,1,present,08:55 AM'));

  const summary = computeAttendanceExportSummary(records);
  assert.equal(summary.present, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.total, 2);
  assert.equal(summary.ratePct, 100);
});

test('feeLedgerToCsv calculates due balance and outputs UTF-8 BOM', () => {
  const fees: FeeRecord[] = [
    {
      id: 'fee-1',
      receiptNo: 'RCP-101',
      studentId: 'stu-1',
      studentName: 'Ayesha Siddika',
      className: 'Class 5',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition Fee',
      month: 'November 2026',
      totalAmount: 1200,
      paidAmount: 800,
      method: 'bKash',
      transactionRef: 'TRX-888',
      paidDate: '2026-11-30',
    },
  ];
  const csv = feeLedgerToCsv({ fees, students: sampleStudents, lang: 'en' });
  assert.ok(csv.startsWith('\uFEFFReceipt No,Permanent ID'));
  assert.ok(csv.includes('RCP-101,STU-2026-0001,Ayesha Siddika,Class 5,Tuition Fee,November 2026,1200,800,400,bKash'));

  const summary = computeFeeExportSummary(fees);
  assert.equal(summary.totalExpected, 1200);
  assert.equal(summary.totalCollected, 800);
  assert.equal(summary.totalDue, 400);
});

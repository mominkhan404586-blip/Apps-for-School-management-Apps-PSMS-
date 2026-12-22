import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamRecord, ExamRoutineRecord, FeeRecord, StudentRecord } from '../types';
import {
  buildAdmitCardEntries,
  buildDueFeeDefaulterRows,
  buildStudentRosterRows,
  dueFeeDefaultersToCsv,
  studentRosterToCsv,
} from './schoolPrintPackEngine';

function makeStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  return {
    id: 'st-1',
    permanentId: 'PERM-1001',
    activationCode: 'ACT-1',
    guardianLinkCode: 'GL-1',
    schoolId: 'sch-1',
    schoolNameBn: 'টেস্ট স্কুল',
    nameBn: 'আহমেদ রাফি',
    nameEn: 'Ahmed Rafi',
    dob: '2014-01-01',
    birthRegNo: '123456',
    gender: 'Male',
    fatherName: 'মোঃ করিম',
    motherName: 'রহিমা বেগম',
    guardianMobile: '01700000001',
    emergencyContact: '01700000099',
    bloodGroup: 'O+',
    className: 'Class 5',
    section: 'A',
    roll: 2,
    status: 'active',
    attendancePct: 92,
    heightCm: 135,
    weightKg: 32,
    stipendStatus: 'not_applied',
    admissionHistory: [],
    ...overrides,
  };
}

function makeExam(overrides: Partial<ExamRecord> = {}): ExamRecord {
  return {
    id: 'ex-1',
    schoolId: 'sch-1',
    academicYear: '2026',
    titleBn: 'বার্ষিক পরীক্ষা ২০২৬',
    titleEn: 'Annual Exam 2026',
    className: 'Class 5',
    dateRange: '2026-12-01 to 2026-12-10',
    status: 'scheduled',
    entries: [],
    ...overrides,
  };
}

test('buildAdmitCardEntries scopes by school, excludes withdrawn/inactive students, and sorts routine slots', () => {
  const students = [
    makeStudent({ id: 'st-2', roll: 5, className: 'Class 5' }),
    makeStudent({ id: 'st-1', roll: 1, className: 'Class 5', nameBn: 'রাফি' }),
    makeStudent({ id: 'st-3', roll: 3, className: 'Class 5', status: 'withdrawn' }),
    makeStudent({ id: 'st-4', roll: 1, className: 'Class 5', schoolId: 'sch-2' }),
    makeStudent({ id: 'st-5', roll: 1, className: 'Class 4' }),
  ];

  const routines: ExamRoutineRecord[] = [
    {
      id: 'rt-1',
      schoolId: 'sch-1',
      academicYear: '2026',
      examId: 'ex-1',
      examTitleBn: 'বার্ষিক পরীক্ষা',
      examTitleEn: 'Annual Exam',
      className: 'Class 5',
      section: 'A',
      status: 'Published',
      createdBy: 'Head',
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01',
      slots: [
        {
          id: 'sl-2',
          subjectBn: 'গণিত',
          subjectEn: 'Math',
          examDate: '2026-12-03',
          startTime: '10:00',
          endTime: '12:00',
          durationMins: 120,
          fullMarks: 100,
          room: '102',
          seatAllocation: '1-30',
          invigilatorTeacherId: 't-1',
          invigilatorTeacherName: 'Sir',
          examType: 'Written',
        },
        {
          id: 'sl-1',
          subjectBn: 'বাংলা',
          subjectEn: 'Bangla',
          examDate: '2026-12-01',
          startTime: '10:00',
          endTime: '12:00',
          durationMins: 120,
          fullMarks: 100,
          room: '101',
          seatAllocation: '1-30',
          invigilatorTeacherId: 't-1',
          invigilatorTeacherName: 'Sir',
          examType: 'Written',
        },
      ],
    },
  ];

  const cards = buildAdmitCardEntries({
    students,
    exam: makeExam(),
    examRoutines: routines,
    schoolId: 'sch-1',
  });

  assert.equal(cards.length, 2);
  assert.deepEqual(
    cards.map((c) => c.student.id),
    ['st-1', 'st-2']
  );
  assert.deepEqual(
    cards[0].routineItems.map((r) => r.subjectEn),
    ['Bangla', 'Math']
  );
});

test('buildStudentRosterRows and studentRosterToCsv filter cleanly and include UTF-8 BOM', () => {
  const students = [
    makeStudent({ id: 'a', className: 'Class 5', section: 'B', roll: 1, nameEn: 'Bina, Jr.' }),
    makeStudent({ id: 'b', className: 'Class 5', section: 'A', roll: 3, nameEn: 'Rana' }),
    makeStudent({ id: 'c', className: 'Class 5', section: 'A', roll: 1, status: 'suspended' }),
    makeStudent({ id: 'd', schoolId: 'sch-other', className: 'Class 5', section: 'A', roll: 1 }),
  ];

  const rows = buildStudentRosterRows({
    students,
    schoolId: 'sch-1',
    classFilter: 'Class 5',
    statusFilter: 'active',
  });

  assert.deepEqual(
    rows.map((r) => r.studentId),
    ['b', 'a']
  );

  const csv = studentRosterToCsv(rows, 'en');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"Bina, Jr."'));
  assert.ok(csv.includes('01700000001'));
});

test('buildDueFeeDefaulterRows aggregates per student, sorts highest due first, and isolates schools', () => {
  const students = [
    makeStudent({ id: 'st-1', nameBn: 'রাফি', className: 'Class 5', roll: 1, guardianMobile: '01711111111' }),
    makeStudent({ id: 'st-2', nameBn: 'মীম', className: 'Class 5', roll: 2, guardianMobile: '01722222222' }),
    makeStudent({ id: 'st-other', schoolId: 'sch-2', nameBn: 'অন্য স্কুল' }),
  ];

  const fees: FeeRecord[] = [
    {
      id: 'f-1',
      receiptNo: 'R-1',
      studentId: 'st-1',
      studentName: 'রাফি',
      className: 'Class 5',
      categoryBn: 'মাসিক বেতন',
      categoryEn: 'Tuition',
      month: '2026-10',
      totalAmount: 1000,
      paidAmount: 400,
      method: 'Cash',
      transactionRef: 'T1',
      paidDate: '2026-10-05',
      schoolId: 'sch-1',
    },
    {
      id: 'f-2',
      receiptNo: 'R-2',
      studentId: 'st-1',
      studentName: 'রাফি',
      className: 'Class 5',
      categoryBn: 'পরীক্ষা ফি',
      categoryEn: 'Exam Fee',
      month: '2026-11',
      totalAmount: 500,
      paidAmount: 500,
      method: 'bKash',
      transactionRef: 'T2',
      paidDate: '2026-11-05',
      schoolId: 'sch-1',
    },
    {
      id: 'f-3',
      receiptNo: 'R-3',
      studentId: 'st-2',
      studentName: 'মীম',
      className: 'Class 5',
      categoryBn: 'মাসিক বেতন',
      categoryEn: 'Tuition',
      month: '2026-10',
      totalAmount: 1200,
      paidAmount: 0,
      method: 'Unpaid',
      transactionRef: 'T3',
      paidDate: '',
      schoolId: 'sch-1',
    },
    {
      id: 'f-4',
      receiptNo: 'R-4',
      studentId: 'st-2',
      studentName: 'মীম',
      className: 'Class 5',
      categoryBn: 'মাসিক বেতন',
      categoryEn: 'Tuition',
      month: '2026-11',
      totalAmount: 800,
      paidAmount: 200,
      method: 'Cash',
      transactionRef: 'T4',
      paidDate: '2026-11-02',
      schoolId: 'sch-1',
    },
    {
      id: 'f-other',
      receiptNo: 'R-9',
      studentId: 'st-other',
      studentName: 'অন্য স্কুল',
      className: 'Class 5',
      categoryBn: 'মাসিক বেতন',
      categoryEn: 'Tuition',
      month: '2026-11',
      totalAmount: 5000,
      paidAmount: 0,
      method: 'Unpaid',
      transactionRef: 'T9',
      paidDate: '',
      schoolId: 'sch-2',
    },
  ];

  const rows = buildDueFeeDefaulterRows({
    fees,
    students,
    schoolId: 'sch-1',
  });

  assert.equal(rows.length, 2);
  assert.equal(rows[0].studentId, 'st-2');
  assert.equal(rows[0].totalDue, 1800);
  assert.equal(rows[0].dueReceiptsCount, 2);
  assert.deepEqual(rows[0].months, ['2026-10', '2026-11']);
  assert.equal(rows[1].studentId, 'st-1');
  assert.equal(rows[1].totalDue, 600);
  assert.equal(rows[1].dueReceiptsCount, 1);

  const csv = dueFeeDefaultersToCsv(rows, 'bn');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('01722222222'));
  assert.ok(csv.includes('1800'));
});

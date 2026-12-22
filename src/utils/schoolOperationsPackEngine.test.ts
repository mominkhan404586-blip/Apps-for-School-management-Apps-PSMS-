import test from 'node:test';
import assert from 'node:assert/strict';
import type { StudentRecord, TeacherAttendanceLog, TeacherRecord } from '../types';
import {
  buildExamSeatPlanRooms,
  buildIncomeVsExpenseSummary,
  buildTeacherMonthlyAttendanceMatrix,
  feeWaiversToCsv,
  schoolExpensesToCsv,
  teacherAttendanceMatrixToCsv,
} from './schoolOperationsPackEngine';

test('buildIncomeVsExpenseSummary isolates school and month and calculates net balance', () => {
  const summary = buildIncomeVsExpenseSummary({
    schoolId: 'sch-1',
    monthFilter: '2026-12',
    collectedFees: [
      { schoolId: 'sch-1', month: '2026-12', paidAmount: 5000 },
      { schoolId: 'sch-1', month: '2026-11', paidAmount: 9000 },
      { schoolId: 'sch-2', month: '2026-12', paidAmount: 7000 },
    ],
    expenses: [
      {
        id: 'e1',
        schoolId: 'sch-1',
        date: '2026-12-05',
        month: '2026-12',
        category: 'utility',
        title: 'Electricity',
        amount: 1200,
        voucherNo: 'V-1',
        createdAtIso: '2026-12-05T00:00:00Z',
      },
      {
        id: 'e2',
        schoolId: 'sch-1',
        date: '2026-12-10',
        month: '2026-12',
        category: 'stationery',
        title: 'Paper',
        amount: 800,
        voucherNo: 'V-2',
        createdAtIso: '2026-12-10T00:00:00Z',
      },
      {
        id: 'e3',
        schoolId: 'sch-2',
        date: '2026-12-10',
        month: '2026-12',
        category: 'salary',
        title: 'Other school',
        amount: 4000,
        voucherNo: 'V-3',
        createdAtIso: '2026-12-10T00:00:00Z',
      },
    ],
    waivers: [
      {
        id: 'w1',
        schoolId: 'sch-1',
        studentId: 's1',
        studentName: 'Rafi',
        className: 'Class 5',
        month: '2026-12',
        reason: 'Merit',
        amount: 500,
        approvedBy: 'Head',
        createdAtIso: '2026-12-01T00:00:00Z',
      },
    ],
  });

  assert.equal(summary.totalIncome, 5000);
  assert.equal(summary.totalExpense, 2000);
  assert.equal(summary.totalWaivers, 500);
  assert.equal(summary.netBalance, 3000);
  assert.equal(summary.byCategory.utility, 1200);
  assert.equal(summary.byCategory.stationery, 800);

  assert.ok(
    schoolExpensesToCsv(
      [
        {
          id: 'e1',
          schoolId: 'sch-1',
          date: '2026-12-05',
          month: '2026-12',
          category: 'utility',
          title: 'Electricity, Main',
          amount: 1200,
          voucherNo: 'V-1',
          createdAtIso: '2026-12-05T00:00:00Z',
        },
      ],
      'en'
    ).startsWith('\uFEFF')
  );
  assert.ok(
    feeWaiversToCsv(
      [
        {
          id: 'w1',
          schoolId: 'sch-1',
          studentId: 's1',
          studentName: 'Rafi',
          className: 'Class 5',
          month: '2026-12',
          reason: 'Merit',
          amount: 500,
          approvedBy: 'Head',
          createdAtIso: '2026-12-01T00:00:00Z',
        },
      ],
      'bn'
    ).startsWith('\uFEFF')
  );

  // Formula-injection regression checks
  const maliciousExpenseCsv = schoolExpensesToCsv(
    [
      {
        id: 'e-inj',
        schoolId: 'sch-1',
        date: '2026-12-05',
        month: '2026-12',
        category: 'other',
        title: '=HYPERLINK("http://evil.example","click")',
        paidTo: '+cmd|calc',
        note: '@SUM(A1:A2)',
        amount: 100,
        voucherNo: '-V1',
        createdAtIso: '2026-12-05T00:00:00Z',
      },
    ],
    'en'
  );
  assert.ok(maliciousExpenseCsv.includes("'-V1"));
  assert.ok(maliciousExpenseCsv.includes(`"'=HYPERLINK(""http://evil.example"",""click"")"`));
  assert.ok(maliciousExpenseCsv.includes("'+cmd|calc"));
  assert.ok(maliciousExpenseCsv.includes("'@SUM(A1:A2)"));
});

test('buildTeacherMonthlyAttendanceMatrix merges logs and manual overrides per school', () => {
  const teachers = [
    { id: 't-1', schoolId: 'sch-1', teacherCode: 'T1', nameBn: 'করিম', nameEn: 'Karim', designation: 'Assistant' },
    { id: 't-2', schoolId: 'sch-2', teacherCode: 'T2', nameBn: 'অন্য', nameEn: 'Other', designation: 'Head' },
  ] as TeacherRecord[];

  const logs: TeacherAttendanceLog[] = [
    { id: 'l-1', teacherId: 't-1', date: '2026-12-01', status: 'present' },
    { id: 'l-2', teacherId: 't-1', date: '2026-12-02', status: 'late' },
  ];

  const matrix = buildTeacherMonthlyAttendanceMatrix({
    schoolId: 'sch-1',
    teachers,
    logs,
    overrides: {
      't-1:2026-12-03': 'LV',
      't-1:2026-12-04': 'A',
    },
    year: 2026,
    month: 12,
  });

  assert.equal(matrix.rows.length, 1);
  assert.equal(matrix.rows[0].presentCount, 1);
  assert.equal(matrix.rows[0].lateCount, 1);
  assert.equal(matrix.rows[0].leaveCount, 1);
  assert.equal(matrix.rows[0].absentCount, 1);
  assert.equal(matrix.rows[0].ratePct, 50);
  assert.ok(teacherAttendanceMatrixToCsv(matrix, 'bn').startsWith('\uFEFF'));
});

test('buildExamSeatPlanRooms allocates eligible students across rooms by capacity', () => {
  const students = [
    { id: 's1', schoolId: 'sch-1', className: 'Class 5', section: 'A', roll: 1, status: 'active' },
    { id: 's2', schoolId: 'sch-1', className: 'Class 5', section: 'A', roll: 2, status: 'active' },
    { id: 's3', schoolId: 'sch-1', className: 'Class 5', section: 'A', roll: 3, status: 'active' },
    { id: 's4', schoolId: 'sch-1', className: 'Class 5', section: 'A', roll: 4, status: 'withdrawn' },
    { id: 's5', schoolId: 'sch-2', className: 'Class 5', section: 'A', roll: 1, status: 'active' },
  ] as StudentRecord[];

  const rooms = buildExamSeatPlanRooms({
    students,
    schoolId: 'sch-1',
    classFilter: 'Class 5',
    roomLabels: ['101', '102'],
    seatsPerRoom: 2,
  });

  assert.equal(rooms.length, 2);
  assert.equal(rooms[0].roomLabel, '101');
  assert.equal(rooms[0].students.length, 2);
  assert.equal(rooms[1].roomLabel, '102');
  assert.equal(rooms[1].students.length, 1);
  assert.equal(rooms[1].startRoll, 3);
});

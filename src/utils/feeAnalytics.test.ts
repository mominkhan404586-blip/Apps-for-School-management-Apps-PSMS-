import assert from 'node:assert/strict';
import test from 'node:test';
import type { FeeRecord, StudentRecord } from '../types';
import { buildFeeAnalyticsSummary } from './feeAnalytics';

test('buildFeeAnalyticsSummary handles empty fee lists safely', () => {
  const summary = buildFeeAnalyticsSummary([], []);
  assert.equal(summary.totalAssessed, 0);
  assert.equal(summary.totalCollected, 0);
  assert.equal(summary.totalPending, 0);
  assert.equal(summary.collectionRatePct, 0);
  assert.equal(summary.defaulterStudentCount, 0);
  assert.deepEqual(summary.monthlyTrends, []);
  assert.deepEqual(summary.topDefaulterClasses, []);
});

test('buildFeeAnalyticsSummary aggregates KPIs, chronological months, status counts, and top defaulter classes', () => {
  const students: Pick<StudentRecord, 'id' | 'className' | 'status'>[] = [
    { id: 'stu-1', className: 'Class 5', status: 'active' },
    { id: 'stu-2', className: 'Class 5', status: 'active' },
    { id: 'stu-3', className: 'Class 4', status: 'active' },
    { id: 'stu-4', className: 'Class 3', status: 'active' },
  ];

  const fees: FeeRecord[] = [
    {
      id: 'f-1',
      receiptNo: 'RCP-001',
      studentId: 'stu-1',
      studentName: 'Student 1',
      className: 'Class 5',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition',
      month: 'March 2026',
      totalAmount: 1000,
      paidAmount: 0,
      method: 'Cash',
      transactionRef: 'T1',
      paidDate: '2026-03-10',
    },
    {
      id: 'f-2',
      receiptNo: 'RCP-002',
      studentId: 'stu-1',
      studentName: 'Student 1',
      className: 'Class 5',
      categoryBn: 'পরীক্ষা ফি',
      categoryEn: 'Exam Fee',
      month: 'January 2026',
      totalAmount: 500,
      paidAmount: 200,
      method: 'bKash',
      transactionRef: 'T2',
      paidDate: '2026-01-12',
    },
    {
      id: 'f-3',
      receiptNo: 'RCP-003',
      studentId: 'stu-2',
      studentName: 'Student 2',
      className: 'Class 5',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition',
      month: 'February 2026',
      totalAmount: 1000,
      paidAmount: 1000,
      method: 'Nagad',
      transactionRef: 'T3',
      paidDate: '2026-02-08',
    },
    {
      id: 'f-4',
      receiptNo: 'RCP-004',
      studentId: 'stu-3',
      studentName: 'Student 3',
      className: 'Class 4',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition',
      month: 'February 2026',
      totalAmount: 800,
      paidAmount: 300,
      method: 'Cash',
      transactionRef: 'T4',
      paidDate: '2026-02-09',
    },
    {
      id: 'f-5',
      receiptNo: 'RCP-005',
      studentId: 'stu-4',
      studentName: 'Student 4',
      className: 'Class 3',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition',
      month: '2026-04',
      totalAmount: 600,
      paidAmount: 600,
      method: 'Bank',
      transactionRef: 'T5',
      paidDate: '2026-04-01',
    },
  ];

  const summary = buildFeeAnalyticsSummary(fees, students);

  assert.equal(summary.totalAssessed, 3900);
  assert.equal(summary.totalCollected, 2100);
  assert.equal(summary.totalPending, 1800);
  assert.equal(summary.collectionRatePct, 54);
  assert.equal(summary.paidRecordCount, 2);
  assert.equal(summary.partialRecordCount, 2);
  assert.equal(summary.unpaidRecordCount, 1);
  // stu-1 has 2 unpaid/partial records, stu-3 has 1 => 2 unique defaulter students
  assert.equal(summary.defaulterStudentCount, 2);

  // Chronological order: Jan 2026 -> Feb 2026 -> Mar 2026 -> 2026-04
  assert.deepEqual(
    summary.monthlyTrends.map((m) => m.monthLabel),
    ['January 2026', 'February 2026', 'March 2026', '2026-04']
  );

  // Top defaulter classes sorted by pending descending: Class 5 (1300), Class 4 (500), Class 3 (0)
  assert.equal(summary.topDefaulterClasses[0].className, 'Class 5');
  assert.equal(summary.topDefaulterClasses[0].pending, 1300);
  assert.equal(summary.topDefaulterClasses[0].defaulterCount, 1);
  assert.equal(summary.topDefaulterClasses[1].className, 'Class 4');
  assert.equal(summary.topDefaulterClasses[1].pending, 500);
  assert.equal(summary.topDefaulterClasses[2].className, 'Class 3');
  assert.equal(summary.topDefaulterClasses[2].pending, 0);
});

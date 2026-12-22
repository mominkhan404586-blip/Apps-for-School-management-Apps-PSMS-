import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGuardianSummaryCsv,
  buildMonthlyAttendanceMatrix,
  buildSchoolOfflineBackupEnvelope,
  decryptBackupJsonWithPassphrase,
  encryptBackupJsonWithPassphrase,
  getDaysInMonth,
  getSchoolBackupReminderStatus,
  monthlyAttendanceMatrixToCsv,
  verifySchoolOfflineBackupEnvelope,
} from './schoolBackupAndExport';
import type {
  ExamRecord,
  FeeRecord,
  NoticeItem,
  SchoolRecord,
  StudentAttendanceHistoryEntry,
  StudentRecord,
  TeacherRecord,
} from '../types';

const sampleSchool: SchoolRecord = {
  id: 'sch-1',
  code: 'SCH-001',
  nameBn: 'আদর্শ প্রাথমিক বিদ্যালয়',
  nameEn: 'Adarsha Primary School',
} as SchoolRecord;

const students: StudentRecord[] = [
  { id: 'stu-1', schoolId: 'sch-1', roll: 2, nameBn: 'রাফি', nameEn: 'Rafi', className: 'Class 5', section: 'A' } as StudentRecord,
  { id: 'stu-2', schoolId: 'sch-1', roll: 1, nameBn: 'সাদিয়া', nameEn: 'Sadia', className: 'Class 5', section: 'A' } as StudentRecord,
  { id: 'stu-other', schoolId: 'sch-2', roll: 1, nameBn: 'অন্য স্কুল', nameEn: 'Other School', className: 'Class 5', section: 'A' } as StudentRecord,
];

const attendanceHistory: StudentAttendanceHistoryEntry[] = [
  { id: 'a1', studentId: 'stu-2', schoolId: 'sch-1', dateIso: '2026-02-01', status: 'present', source: 'manual_teacher' },
  { id: 'a2', studentId: 'stu-2', schoolId: 'sch-1', dateIso: '2026-02-02', status: 'late', source: 'manual_teacher' },
  { id: 'a3', studentId: 'stu-1', schoolId: 'sch-1', dateIso: '2026-02-01', status: 'absent', source: 'manual_teacher' },
  { id: 'a4', studentId: 'stu-other', schoolId: 'sch-2', dateIso: '2026-02-01', status: 'present', source: 'manual_teacher' },
];

test('getDaysInMonth handles leap years accurately', () => {
  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2026, 2), 28);
  assert.equal(getDaysInMonth(2026, 12), 31);
});

test('buildMonthlyAttendanceMatrix isolates schoolId, sorts by roll, and computes P/A/L totals', () => {
  const matrix = buildMonthlyAttendanceMatrix({
    students,
    attendanceHistory,
    schoolId: 'sch-1',
    year: 2026,
    month: 2,
    classFilter: 'Class 5',
  });

  assert.equal(matrix.daysInMonth, 28);
  assert.equal(matrix.rows.length, 2);
  assert.equal(matrix.rows[0].studentId, 'stu-2'); // roll 1 first
  assert.equal(matrix.rows[0].presentCount, 1);
  assert.equal(matrix.rows[0].lateCount, 1);
  assert.equal(matrix.rows[0].attendanceRatePct, 100);
  assert.equal(matrix.rows[1].studentId, 'stu-1'); // roll 2 second
  assert.equal(matrix.rows[1].absentCount, 1);
  assert.equal(matrix.rows[1].attendanceRatePct, 0);
  assert.equal(matrix.totalPresent, 1);
  assert.equal(matrix.totalAbsent, 1);
  assert.equal(matrix.totalLate, 1);
  assert.equal(matrix.overallRatePct, 67);
});

test('monthlyAttendanceMatrixToCsv includes UTF-8 BOM for Bengali Excel compatibility', () => {
  const matrix = buildMonthlyAttendanceMatrix({
    students,
    attendanceHistory,
    schoolId: 'sch-1',
    year: 2026,
    month: 2,
  });
  const csv = monthlyAttendanceMatrixToCsv(matrix, 'bn');
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /সাদিয়া/);
  assert.match(csv, /উপস্থিত \(P\)/);
  assert.doesNotMatch(csv, /অন্য স্কুল/);
});

test('buildSchoolOfflineBackupEnvelope strictly scopes records to one school with deterministic checksum', () => {
  const envelope = buildSchoolOfflineBackupEnvelope({
    school: sampleSchool,
    students,
    teachers: [{ id: 't1', schoolId: 'sch-1' } as TeacherRecord, { id: 't2', schoolId: 'sch-2' } as TeacherRecord],
    attendanceHistory,
    fees: [{ id: 'f1', schoolId: 'sch-1', studentId: 'stu-1' } as FeeRecord, { id: 'f2', schoolId: 'sch-2', studentId: 'stu-other' } as FeeRecord],
    notices: [{ id: 'n1', schoolId: 'sch-1' } as NoticeItem, { id: 'n2', audience: 'all' } as NoticeItem, { id: 'n3', schoolId: 'sch-2', audience: 'teachers' } as NoticeItem],
    exams: [{ id: 'e1', schoolId: 'sch-1' } as ExamRecord],
    exportedAtIso: '2026-12-21T00:00:00.000Z',
  });

  assert.equal(envelope.counts.students, 2);
  assert.equal(envelope.counts.teachers, 1);
  assert.equal(envelope.counts.attendance, 3);
  assert.equal(envelope.counts.fees, 1);
  assert.equal(envelope.counts.notices, 2);
  assert.equal(envelope.counts.exams, 1);
  assert.match(envelope.checksum, /^[0-9a-f]{8}$/);
});

test('verifySchoolOfflineBackupEnvelope accepts valid backup and rejects school mismatch or tampering', () => {
  const envelope = buildSchoolOfflineBackupEnvelope({
    school: sampleSchool,
    students,
    teachers: [],
    attendanceHistory,
    fees: [],
    notices: [],
    exams: [],
    exportedAtIso: '2026-12-21T00:00:00.000Z',
  });

  const valid = verifySchoolOfflineBackupEnvelope(JSON.stringify(envelope), 'sch-1');
  assert.equal(valid.ok, true);

  const wrongSchool = verifySchoolOfflineBackupEnvelope(JSON.stringify(envelope), 'sch-2');
  assert.equal(wrongSchool.ok, false);
  if (!wrongSchool.ok) assert.equal(wrongSchool.code, 'SCHOOL_MISMATCH');

  const tampered = { ...envelope, data: { ...envelope.data, students: [] } };
  const badChecksum = verifySchoolOfflineBackupEnvelope(JSON.stringify(tampered), 'sch-1');
  assert.equal(badChecksum.ok, false);
  if (!badChecksum.ok) assert.equal(badChecksum.code, 'CHECKSUM_MISMATCH');
});

test('buildGuardianSummaryCsv emits UTF-8 BOM CSV with only the selected child rows', () => {
  const csv = buildGuardianSummaryCsv({
    child: students[1],
    attendanceHistory,
    fees: [
      { id: 'f1', studentId: 'stu-2', receiptNo: 'RCP-1', categoryBn: 'বেতন', categoryEn: 'Tuition', month: '2026-02', totalAmount: 500, paidAmount: 300, method: 'bKash' } as FeeRecord,
      { id: 'f2', studentId: 'stu-1', receiptNo: 'RCP-OTHER', categoryBn: 'বেতন', categoryEn: 'Tuition', month: '2026-02', totalAmount: 500, paidAmount: 500, method: 'Cash' } as FeeRecord,
    ],
    lang: 'bn',
  });
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /সাদিয়া/);
  assert.match(csv, /RCP-1/);
  assert.doesNotMatch(csv, /RCP-OTHER/);
});

test('getSchoolBackupReminderStatus flags never backed up and >= 7 days overdue backups cleanly', () => {
  const nowMs = Date.parse('2026-12-22T00:00:00.000Z');
  assert.equal(getSchoolBackupReminderStatus(null, nowMs).reason, 'never');
  assert.equal(
    getSchoolBackupReminderStatus({ exportedAtIso: '2026-12-20T00:00:00.000Z', checksum: 'abc12345', totalRecords: 5 }, nowMs).isDue,
    false
  );
  const overdue = getSchoolBackupReminderStatus(
    { exportedAtIso: '2026-12-14T00:00:00.000Z', checksum: 'abc12345', totalRecords: 5 },
    nowMs
  );
  assert.equal(overdue.isDue, true);
  assert.equal(overdue.reason, 'overdue');
  assert.equal(overdue.daysSinceBackup, 8);
});

test('encryptBackupJsonWithPassphrase and decryptBackupJsonWithPassphrase round-trip cleanly and reject wrong passphrase', async () => {
  const sample = JSON.stringify({ schoolId: 'sch-1', count: 42 });
  const env = await encryptBackupJsonWithPassphrase(sample, 'Secret#2026', 'sch-1');
  assert.equal(env.format, 'psms-school-backup-encrypted-v1');

  const okRes = await decryptBackupJsonWithPassphrase(JSON.stringify(env), 'Secret#2026');
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.plainJson, sample);
    assert.equal(okRes.schoolId, 'sch-1');
  }

  const badRes = await decryptBackupJsonWithPassphrase(JSON.stringify(env), 'WrongPass');
  assert.equal(badRes.ok, false);
});

test('buildSchoolOfflineBackupEnvelope includes expenses, feeWaivers, and teacherAttendanceOverrides scoped to schoolId', () => {
  const envelope = buildSchoolOfflineBackupEnvelope({
    school: sampleSchool,
    students,
    teachers: [{ id: 't-1', schoolId: 'sch-1' } as TeacherRecord, { id: 't-2', schoolId: 'sch-2' } as TeacherRecord],
    attendanceHistory,
    fees: [],
    notices: [],
    exams: [],
    expenses: [
      { id: 'ex-1', schoolId: 'sch-1', date: '2026-02-05', month: '2026-02', category: 'stationery', title: 'Chalk', amount: 300, voucherNo: 'V-001', createdAtIso: '2026-02-05T00:00:00.000Z' },
      { id: 'ex-2', schoolId: 'sch-2', date: '2026-02-05', month: '2026-02', category: 'stationery', title: 'Other', amount: 900, voucherNo: 'V-002', createdAtIso: '2026-02-05T00:00:00.000Z' },
    ],
    feeWaivers: [
      { id: 'w-1', schoolId: 'sch-1', studentId: 'stu-1', studentName: 'রাফি', className: 'Class 5', month: '2026-02', amount: 200, reason: 'Scholarship', approvedBy: 'Head Teacher', createdAtIso: '2026-02-05T00:00:00.000Z' },
      { id: 'w-2', schoolId: 'sch-2', studentId: 'stu-other', studentName: 'অন্য', className: 'Class 5', month: '2026-02', amount: 500, reason: 'Other', approvedBy: 'Head Teacher', createdAtIso: '2026-02-05T00:00:00.000Z' },
    ],
    teacherAttendanceOverrides: {
      't-1:2026-02-01': 'P',
      't-2:2026-02-01': 'A',
    },
    exportedAtIso: '2026-12-22T00:00:00.000Z',
  });

  assert.equal(envelope.counts.expenses, 1);
  assert.equal(envelope.counts.feeWaivers, 1);
  assert.equal(envelope.counts.teacherAttendanceOverrides, 1);
  assert.equal(envelope.data.expenses?.[0].id, 'ex-1');
  assert.equal(envelope.data.feeWaivers?.[0].id, 'w-1');
  assert.deepEqual(envelope.data.teacherAttendanceOverrides, { 't-1:2026-02-01': 'P' });

  const verified = verifySchoolOfflineBackupEnvelope(JSON.stringify(envelope), 'sch-1');
  assert.equal(verified.ok, true);
});


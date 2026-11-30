import assert from 'node:assert/strict';
import test from 'node:test';
import { computeLast30DaysAttendanceTrends } from './attendanceTrends';
import { KioskScanEvent, StudentAttendanceHistoryEntry } from '../types';

test('computeLast30DaysAttendanceTrends always returns exactly 30 sorted buckets and honest empty state', () => {
  const empty = computeLast30DaysAttendanceTrends({
    attendanceHistory: [],
    kioskScans: [],
    schoolId: 'SCH-1',
    referenceDateIso: '2026-11-30',
  });
  assert.equal(empty.days.length, 30);
  assert.equal(empty.days[0].dateIso, '2026-11-01');
  assert.equal(empty.days[29].dateIso, '2026-11-30');
  assert.equal(empty.hasAnyRecords, false);
  assert.equal(empty.totalRecordedMarks, 0);
  assert.equal(empty.averageRatePct, 0);
});

test('computeLast30DaysAttendanceTrends merges attendanceHistory and kioskScans without double-counting', () => {
  const history: StudentAttendanceHistoryEntry[] = [
    { id: 'h1', studentId: 's1', schoolId: 'SCH-1', dateIso: '2026-11-30', status: 'present', source: 'manual_teacher' },
    { id: 'h2', studentId: 's2', schoolId: 'SCH-1', dateIso: '2026-11-30', status: 'absent', source: 'manual_teacher' },
    { id: 'h3', studentId: 's3', schoolId: 'SCH-1', dateIso: '2026-11-29', status: 'late', source: 'kiosk' },
    // Different school should be excluded
    { id: 'h4', studentId: 's9', schoolId: 'SCH-2', dateIso: '2026-11-30', status: 'present', source: 'kiosk' },
    // Older than 30 days should be excluded
    { id: 'h5', studentId: 's1', schoolId: 'SCH-1', dateIso: '2026-10-15', status: 'present', source: 'kiosk' },
  ];

  const scans: KioskScanEvent[] = [
    // Duplicate of h1 on 2026-11-30 should NOT double-count
    { id: 'k1', studentId: 's1', studentName: 'S1', className: '5', roll: 1, scanTime: '08:50', type: 'entry', attendanceState: 'present', schoolId: 'SCH-1', dateIso: '2026-11-30' },
    // Extra student scanned via kiosk on 2026-11-30
    { id: 'k2', studentId: 's4', studentName: 'S4', className: '5', roll: 4, scanTime: '09:05', type: 'entry', attendanceState: 'late', schoolId: 'SCH-1', dateIso: '2026-11-30' },
  ];

  const summary = computeLast30DaysAttendanceTrends({
    attendanceHistory: history,
    kioskScans: scans,
    schoolId: 'SCH-1',
    referenceDateIso: '2026-11-30',
  });

  assert.equal(summary.hasAnyRecords, true);
  assert.equal(summary.activeDaysCount, 2);
  assert.equal(summary.totalRecordedMarks, 4);

  const nov30 = summary.days[29];
  assert.equal(nov30.dateIso, '2026-11-30');
  assert.equal(nov30.present, 1);
  assert.equal(nov30.late, 1);
  assert.equal(nov30.absent, 1);
  assert.equal(nov30.total, 3);
  assert.equal(nov30.attendanceRatePct, 66.7);

  const nov29 = summary.days[28];
  assert.equal(nov29.late, 1);
  assert.equal(nov29.attendanceRatePct, 100);
});

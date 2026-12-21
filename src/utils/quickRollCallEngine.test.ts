import assert from 'node:assert/strict';
import test from 'node:test';
import type { StudentAttendanceHistoryEntry, StudentRecord } from '../types';
import {
  buildInitialRollCallMap,
  computeRollCallUpdates,
  cycleQuickAttendanceStatus,
  filterActiveStudentsForRollCall,
  listActiveClassSectionOptions,
  setAllRollCallStatus,
  summarizeRollCall,
} from './quickRollCallEngine';

const STUDENTS = [
  { id: 's1', schoolId: 'sch-1', className: 'Class 4', section: 'ক (A)', roll: 2, status: 'active', nameBn: 'করিম', nameEn: 'Karim' },
  { id: 's2', schoolId: 'sch-1', className: 'Class 4', section: 'A', roll: 1, status: 'active', nameBn: 'রহিম', nameEn: 'Rahim' },
  { id: 's3', schoolId: 'sch-1', className: 'Class 4', section: 'খ (B)', roll: 1, status: 'active', nameBn: 'সুমনা', nameEn: 'Sumona' },
  { id: 's4', schoolId: 'sch-1', className: 'Class 4', section: 'A', roll: 3, status: 'inactive', nameBn: 'পুরাতন', nameEn: 'Old' },
  { id: 's5', schoolId: 'sch-1', className: 'Class 5', section: 'A', roll: 1, status: 'active', nameBn: 'রানা', nameEn: 'Rana' },
] as unknown as StudentRecord[];

test('listActiveClassSectionOptions merges bilingual sections and respects allowedClasses', () => {
  const all = listActiveClassSectionOptions(STUDENTS);
  assert.equal(all.length, 3);
  assert.equal(all[0].className, 'Class 4');
  assert.equal(all[0].count, 2); // s1 + s2 merged, s4 inactive skipped

  const restricted = listActiveClassSectionOptions(STUDENTS, ['Class 5']);
  assert.equal(restricted.length, 1);
  assert.equal(restricted[0].className, 'Class 5');
});

test('filterActiveStudentsForRollCall sorts by roll and isolates section strictly', () => {
  const roster = filterActiveStudentsForRollCall(STUDENTS, 'Class 4', 'ক (A)');
  assert.deepEqual(
    roster.map((s) => s.id),
    ['s2', 's1']
  );
});

test('buildInitialRollCallMap defaults unmarked students to present and preserves existing saved status', () => {
  const roster = filterActiveStudentsForRollCall(STUDENTS, 'Class 4', 'A');
  const history = [
    { id: 'h1', studentId: 's1', schoolId: 'sch-1', dateIso: '2026-12-21', status: 'absent' },
  ] as unknown as StudentAttendanceHistoryEntry[];

  const map = buildInitialRollCallMap(roster, history, '2026-12-21');
  assert.deepEqual(map, { s2: 'present', s1: 'absent' });
});

test('cycleQuickAttendanceStatus cycles present -> absent -> late -> present', () => {
  assert.equal(cycleQuickAttendanceStatus('present'), 'absent');
  assert.equal(cycleQuickAttendanceStatus('absent'), 'late');
  assert.equal(cycleQuickAttendanceStatus('late'), 'present');
});

test('computeRollCallUpdates and summarizeRollCall emit only new or changed records to save Spark Free quota', () => {
  const roster = filterActiveStudentsForRollCall(STUDENTS, 'Class 4', 'A');
  const history = [
    { id: 'h1', studentId: 's1', schoolId: 'sch-1', dateIso: '2026-12-21', status: 'absent' },
    { id: 'h2', studentId: 's2', schoolId: 'sch-1', dateIso: '2026-12-21', status: 'present' },
  ] as unknown as StudentAttendanceHistoryEntry[];

  const unchangedMap = buildInitialRollCallMap(roster, history, '2026-12-21');
  assert.equal(computeRollCallUpdates(roster, unchangedMap, history, '2026-12-21').length, 0);

  const allPresent = setAllRollCallStatus(roster, 'present');
  const updates = computeRollCallUpdates(roster, allPresent, history, '2026-12-21');
  assert.deepEqual(
    updates.map((u) => ({ id: u.student.id, status: u.status })),
    [{ id: 's1', status: 'present' }]
  );
  assert.deepEqual(summarizeRollCall(roster, allPresent, history, '2026-12-21'), {
    total: 2,
    present: 2,
    absent: 0,
    late: 0,
    changed: 1,
  });
});

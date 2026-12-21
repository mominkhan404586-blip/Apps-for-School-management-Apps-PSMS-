import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterAssignmentsForStudent,
  filterClassworksForStudent,
  filterRoutineSlotsForStudent,
  filterTeacherAssignmentsForStudent,
  normalizeSectionToken,
} from './studentScopeFilter';

const CHILD_SCH1_A = {
  id: 'stu-1',
  schoolId: 'sch-1',
  className: 'Class 4',
  section: 'ক (A)',
};

const TEACHERS = [
  { id: 'tch-sch1', schoolId: 'sch-1' },
  { id: 'tch-sch2', schoolId: 'sch-2' },
];

test('normalizeSectionToken unifies Bengali, English, and bilingual section labels', () => {
  assert.equal(normalizeSectionToken('ক (A)'), 'a');
  assert.equal(normalizeSectionToken('A'), 'a');
  assert.equal(normalizeSectionToken('Section A'), 'a');
  assert.equal(normalizeSectionToken('শাখা ক'), 'a');
  assert.equal(normalizeSectionToken('খ (B)'), 'b');
  assert.equal(normalizeSectionToken('খ'), 'b');
  assert.equal(normalizeSectionToken('Section B'), 'b');
  assert.equal(normalizeSectionToken('All'), 'all');
  assert.equal(normalizeSectionToken('সকল'), 'all');
});

test('filterClassworksForStudent blocks other schools and other sections strictly', () => {
  const classworks = [
    // Exact match with explicit schoolId
    { id: 'cw-ok-1', schoolId: 'sch-1', className: 'Class 4', section: 'A', teacherId: 'tch-sch1' },
    // Match via teacher schoolId inference + bilingual section format
    { id: 'cw-ok-2', className: 'Class 4', section: 'ক', teacherId: 'tch-sch1' },
    // Legacy item without school/teacher but explicitly lists this student
    {
      id: 'cw-ok-legacy',
      className: 'Class 4',
      section: 'ক (A)',
      studentStatuses: [{ studentId: 'stu-1' }],
    },
    // Different section in SAME school -> MUST be blocked
    { id: 'cw-bad-sec', schoolId: 'sch-1', className: 'Class 4', section: 'খ (B)', teacherId: 'tch-sch1' },
    // Same class & section in DIFFERENT school (explicit) -> MUST be blocked
    { id: 'cw-bad-sch-exp', schoolId: 'sch-2', className: 'Class 4', section: 'ক (A)', teacherId: 'tch-sch2' },
    // Same class & section in DIFFERENT school (inferred via teacherId) -> MUST be blocked
    { id: 'cw-bad-sch-inf', className: 'Class 4', section: 'ক (A)', teacherId: 'tch-sch2' },
    // Unscoped item with no school, no teacher, and child NOT in studentStatuses -> MUST be blocked
    {
      id: 'cw-bad-unscoped',
      className: 'Class 4',
      section: 'ক (A)',
      studentStatuses: [{ studentId: 'stu-other' }],
    },
    // Different class in same school -> MUST be blocked
    { id: 'cw-bad-cls', schoolId: 'sch-1', className: 'Class 5', section: 'ক (A)', teacherId: 'tch-sch1' },
    // 'All' sections in same school -> allowed
    { id: 'cw-ok-all', schoolId: 'sch-1', className: 'Class 4', section: 'All', teacherId: 'tch-sch1' },
  ];

  const matchedIds = filterClassworksForStudent(classworks, CHILD_SCH1_A, TEACHERS).map((c) => c.id);
  assert.deepEqual(matchedIds, ['cw-ok-1', 'cw-ok-2', 'cw-ok-legacy', 'cw-ok-all']);
});

test('filterRoutineSlotsForStudent prevents cross-class, cross-section, and cross-school routine leakage', () => {
  const slots = [
    { id: 'sl-1', schoolId: 'sch-1', className: 'Class 4', section: 'A', teacherId: 'tch-sch1' },
    { id: 'sl-2', className: 'Class 4', section: 'ক', teacherId: 'tch-sch1' },
    { id: 'sl-3', schoolId: 'sch-1', className: 'Class 4', section: 'B', teacherId: 'tch-sch1' },
    { id: 'sl-4', schoolId: 'sch-2', className: 'Class 4', section: 'A', teacherId: 'tch-sch2' },
    { id: 'sl-5', schoolId: 'sch-1', className: 'Class 3', section: 'A', teacherId: 'tch-sch1' },
  ];
  assert.deepEqual(
    filterRoutineSlotsForStudent(slots, CHILD_SCH1_A, TEACHERS).map((s) => s.id),
    ['sl-1', 'sl-2']
  );
});

test('filterTeacherAssignmentsForStudent enforces schoolId and section boundaries', () => {
  const assigns = [
    { id: 'ta-1', className: 'Class 4', section: 'ক (A)', teacherId: 'tch-sch1' },
    { id: 'ta-2', className: 'Class 4', section: 'খ (B)', teacherId: 'tch-sch1' },
    { id: 'ta-3', className: 'Class 4', section: 'ক (A)', teacherId: 'tch-sch2' },
    { id: 'ta-4', schoolId: 'sch-1', className: 'Class 4', section: '', teacherId: 'tch-sch1' },
  ];
  assert.deepEqual(
    filterTeacherAssignmentsForStudent(assigns, CHILD_SCH1_A, TEACHERS).map((a) => a.id),
    ['ta-1', 'ta-4']
  );
});

test('filterAssignmentsForStudent restricts strictly to matching studentId and schoolId', () => {
  const items = [
    { id: 'a1', studentId: 'stu-1', schoolId: 'sch-1' },
    { id: 'a2', studentId: 'stu-1' }, // legacy without schoolId
    { id: 'a3', studentId: 'stu-1', schoolId: 'sch-2' }, // mismatched school -> blocked
    { id: 'a4', studentId: 'stu-2', schoolId: 'sch-1' }, // different student -> blocked
  ];
  assert.deepEqual(
    filterAssignmentsForStudent(items, CHILD_SCH1_A).map((a) => a.id),
    ['a1', 'a2']
  );
  assert.deepEqual(filterAssignmentsForStudent(items, null), []);
});

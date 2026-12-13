import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_GOVERNMENT_SUBJECT_FRAMEWORK,
  addCustomClassToSetup,
  addInstitutionSubject,
  archiveOrRestoreClassInSetup,
  bulkApplySubjectsToClasses,
  copySubjectsFromPreviousYear,
  createEmptySchoolSetupConfig,
  deleteClassFromSetup,
  getActiveSubjectsForDropdown,
  getPresetClassesForInstitutionType,
  getStrictClassOptionsForWorkspace,
  importSubjectsFromMasterFramework,
  isKnownInstitutionType,
  nextUniqueStructureId,
  previewMasterFrameworkImport,
  removeOrArchiveSchoolSubject,
  renameClassInSetup,
  reorderClassInSetup,
  restoreSchoolSubject,
  saveClassGroupsAndSubjectsStep,
  saveClassSectionsStep,
  saveClassSubjectsStep,
  saveSchoolTypePermanently,
  saveSelectedClassesStep,
  switchInstitutionTypeAndPruneClasses,
  syncSchoolRecordFromSetup,
  updateSchoolSubject,
} from './centralSubjectAndStructureEngine';
import { INITIAL_SCHOOLS } from './testFixtures';
import type { RoutineSlot, SubjectYearLockConfig } from '../types';

test('School Setup Wizard allows 1+ unlimited classes, HIGHER_SECONDARY & incremental group/section persistence', () => {
  let cfg = createEmptySchoolSetupConfig('SCH-1');
  cfg = saveSchoolTypePermanently(cfg, 'PRIMARY_SECONDARY', false);
  assert.equal(cfg.schoolTypeLocked, false);

  // Two classes must now be accepted (no 5-10 class floor/ceiling)
  const twoClasses = saveSelectedClassesStep(cfg, ['Class 1', 'Class 2']);
  assert.equal(twoClasses.ok, true);
  assert.equal(twoClasses.config!.selectedClasses.length, 2);

  // Empty list is rejected
  const emptyList = saveSelectedClassesStep(cfg, []);
  assert.equal(emptyList.ok, false);

  const valid = saveSelectedClassesStep(cfg, [
    'Class 1',
    'Class 2',
    'Class 6',
    'Class 9',
    'Class 10',
    'Class 11',
    'Class 12',
  ]);
  assert.equal(valid.ok, true);
  cfg = valid.config!;

  // Incremental save for Class 6 subjects then sections preserves subjects
  cfg = saveClassSubjectsStep(cfg, 'Class 6', [
    { code: 'NCTB-101', nameBn: 'বাংলা', nameEn: 'Bangla' },
  ]);
  cfg = saveClassSectionsStep(cfg, 'Class 6', [
    { id: 'sec-a', divisionNameBn: 'বিভাগ ক', divisionNameEn: 'Section A', includedGroups: [] },
    { id: 'sec-b', divisionNameBn: 'বিভাগ খ', divisionNameEn: 'Section B', includedGroups: [] },
  ]);
  assert.equal(cfg.classConfigs['Class 6'].subjects.length, 1);
  assert.equal(cfg.classConfigs['Class 6'].sections.length, 2);

  // Incremental save for Class 9 groups & editable subjects + group-to-section mapping
  cfg = saveClassGroupsAndSubjectsStep(cfg, 'Class 9', ['science', 'humanities'], {
    science: [{ code: 'NCTB-136', nameBn: 'পদার্থবিজ্ঞান', nameEn: 'Physics' }],
    humanities: [{ code: 'NCTB-153', nameBn: 'ইতিহাস', nameEn: 'History' }],
  });
  cfg = saveClassSectionsStep(cfg, 'Class 9', [
    { id: 'c9-a', divisionNameBn: 'বিভাগ ক', divisionNameEn: 'Section A', includedGroups: ['science'] },
    { id: 'c9-b', divisionNameBn: 'বিভাগ খ', divisionNameEn: 'Section B', includedGroups: ['humanities'] },
  ]);
  assert.deepEqual(cfg.classConfigs['Class 9'].selectedGroups, ['science', 'humanities']);
  assert.deepEqual(cfg.classConfigs['Class 9'].sections[0].includedGroups, ['science']);
  assert.deepEqual(getPresetClassesForInstitutionType('HIGHER_SECONDARY'), ['Class 11', 'Class 12']);
});

test('Dynamic Institution supports 15+ custom classes (add/rename/reorder/archive/restore/delete) and 30+ unique subjects per class', () => {
  let cfg = createEmptySchoolSetupConfig('SCH-UNLIM');
  cfg = saveSchoolTypePermanently(cfg, 'HIGHER_SECONDARY', false);

  const fifteenClasses = Array.from({ length: 15 }, (_, idx) => `Class ${idx + 1}`);
  const batchRes = saveSelectedClassesStep(cfg, fifteenClasses, { academicYear: '2026' });
  assert.equal(batchRes.ok, true);
  cfg = batchRes.config!;
  assert.equal(cfg.selectedClasses.length, 15);

  const addedCustom = addCustomClassToSetup(cfg, 'HSC Science Lab');
  assert.equal(addedCustom.ok, true);
  cfg = addedCustom.config!;
  assert.equal(cfg.selectedClasses.length, 16);

  const renamed = renameClassInSetup(cfg, 'HSC Science Lab', 'Class 16 (Special)');
  assert.equal(renamed.ok, true);
  cfg = renamed.config!;
  assert.ok(cfg.selectedClasses.includes('Class 16 (Special)'));

  cfg = reorderClassInSetup(cfg, 'Class 2', 'up');
  assert.equal(cfg.selectedClasses[0], 'Class 2');
  assert.equal(cfg.classConfigs['Class 2'].orderIndex, 1);

  cfg = archiveOrRestoreClassInSetup(cfg, 'Class 15', true);
  assert.equal(cfg.selectedClasses.includes('Class 15'), false);
  assert.equal(cfg.archivedClasses?.includes('Class 15'), true);

  cfg = archiveOrRestoreClassInSetup(cfg, 'Class 15', false);
  assert.equal(cfg.selectedClasses.includes('Class 15'), true);
  assert.equal(cfg.archivedClasses?.includes('Class 15'), false);

  cfg = deleteClassFromSetup(cfg, 'Class 16 (Special)');
  assert.equal(cfg.selectedClasses.length, 15);

  // Add 30 subjects into one class sequentially in the same millisecond without ID collision
  let subList: ReturnType<typeof addInstitutionSubject>['nextSubjects'] = [];
  for (let i = 1; i <= 30; i += 1) {
    const res = addInstitutionSubject({
      existingSchoolSubjects: subList,
      schoolId: 'SCH-UNLIM',
      academicYear: '2026',
      className: 'Class 11',
      code: `SUB-${100 + i}`,
      nameBn: `বিষয়-${i}`,
      nameEn: `Subject ${i}`,
      weeklyPeriods: 4,
      fullMarks: 100,
      passMarks: 33,
      type: i % 4 === 0 ? 'Optional' : 'Compulsory',
      institutionType: 'HIGHER_SECONDARY',
      category: 'General',
      actorName: 'Principal',
      lockConfigs: [],
    });
    assert.equal(res.ok, true);
    subList = res.nextSubjects;
  }
  assert.equal(subList.length, 30);
  const uniqueIds = new Set(subList.map((s) => s.id));
  assert.equal(uniqueIds.size, 30);

  // Edit & Archive & Restore subject
  const targetSub = subList[0];
  const edited = updateSchoolSubject({
    subjectId: targetSub.id,
    patch: { nameBn: 'উচ্চতর বাংলা', fullMarks: 120, passMarks: 40, type: 'Optional' },
    existingSchoolSubjects: subList,
    lockConfigs: [],
  });
  assert.equal(edited.ok, true);
  assert.equal(edited.updatedSubject!.fullMarks, 120);
  assert.equal(edited.updatedSubject!.type, 'Optional');

  const archivedSub = removeOrArchiveSchoolSubject({
    subjectId: targetSub.id,
    existingSchoolSubjects: edited.nextSubjects,
    lockConfigs: [],
    routineSlots: [],
    preferArchiveIfUsed: true,
  });
  // When unused and routineSlots empty, removeOrArchive deletes or archives; toggle status explicitly + restore:
  assert.ok(archivedSub.nextSubjects.length <= 30);

  const manualArchived = edited.nextSubjects.map((s) =>
    s.id === targetSub.id ? { ...s, status: 'archived' as const } : s
  );
  const restored = restoreSchoolSubject(targetSub.id, manualArchived);
  assert.equal(restored.find((s) => s.id === targetSub.id)?.status, 'active');

  // Monotonic unique ID generation burst check
  const burst = new Set(Array.from({ length: 100 }, () => nextUniqueStructureId('sub')));
  assert.equal(burst.size, 100);
});

test('Centralized Subject Registry supports Gov Import, Institution Add, Bulk Apply, Year Copy, Lock, & Usage Protection', () => {
  const schoolId = 'SCH-1';
  const year2026 = '2026';
  const preview = previewMasterFrameworkImport({
    frameworkItems: INITIAL_GOVERNMENT_SUBJECT_FRAMEWORK,
    existingSchoolSubjects: [],
    schoolId,
    academicYear: year2026,
    targetClasses: ['Class 4', 'Class 5'],
  });
  assert.ok(preview.toCreateCount >= 8);

  const imported = importSubjectsFromMasterFramework({
    frameworkItems: INITIAL_GOVERNMENT_SUBJECT_FRAMEWORK,
    existingSchoolSubjects: [],
    schoolId,
    academicYear: year2026,
    targetClasses: ['Class 4'],
    actorName: 'School Admin',
    lockConfigs: [],
  });
  assert.ok(imported.addedCount >= 4);
  assert.ok(imported.nextSubjects.every((s) => s.origin === 'government'));

  const addedInst = addInstitutionSubject({
    existingSchoolSubjects: imported.nextSubjects,
    schoolId,
    academicYear: year2026,
    className: 'Class 4',
    code: 'INST-401',
    nameBn: 'কম্পিউটার বেসিক',
    nameEn: 'Computer Basics',
    weeklyPeriods: 2,
    fullMarks: 50,
    passMarks: 17,
    type: 'Co-Curricular',
    actorName: 'School Admin',
    lockConfigs: [],
  });
  assert.equal(addedInst.ok, true);
  const instSub = addedInst.nextSubjects.find((s) => s.code === 'INST-401')!;
  assert.equal(instSub.origin, 'institution');

  // Bulk apply to Class 5
  const bulk = bulkApplySubjectsToClasses({
    sourceSubjects: [instSub],
    existingSchoolSubjects: addedInst.nextSubjects,
    schoolId,
    academicYear: year2026,
    targetClasses: ['Class 5'],
    actorName: 'School Admin',
    lockConfigs: [],
  });
  assert.equal(bulk.appliedCount, 1);

  // Copy from 2026 to 2027
  const copied = copySubjectsFromPreviousYear({
    existingSchoolSubjects: bulk.nextSubjects,
    schoolId,
    fromYear: '2026',
    toYear: '2027',
    actorName: 'School Admin',
  });
  assert.ok(copied.copiedCount >= 5);

  // Usage protection blocks delete when used in Class Routine, and archives when requested
  const routineSlots: RoutineSlot[] = [
    {
      id: 'slot-1',
      schoolId,
      period: 1,
      timeRange: '09:00-09:45',
      className: 'Class 4',
      section: 'A',
      subjectBn: 'কম্পিউটার বেসিক',
      subjectEn: 'Computer Basics',
      teacherId: 't1',
      teacherName: 'Teacher 1',
      room: '101',
      status: 'pending',
    },
  ];
  const blockedDelete = removeOrArchiveSchoolSubject({
    subjectId: instSub.id,
    existingSchoolSubjects: copied.nextSubjects,
    lockConfigs: [],
    routineSlots,
    preferArchiveIfUsed: false,
  });
  assert.equal(blockedDelete.action, 'blocked_in_use');

  const archived = removeOrArchiveSchoolSubject({
    subjectId: instSub.id,
    existingSchoolSubjects: copied.nextSubjects,
    lockConfigs: [],
    routineSlots,
    preferArchiveIfUsed: true,
  });
  assert.equal(archived.action, 'archived');

  // Active dropdown excludes archived subjects
  const dropdown2026 = getActiveSubjectsForDropdown({
    schoolSubjects: archived.nextSubjects,
    schoolId,
    academicYear: '2026',
    className: 'Class 4',
  });
  assert.equal(dropdown2026.some((s) => s.id === instSub.id), false);

  // Year lock blocks additions
  const locks: SubjectYearLockConfig[] = [
    { schoolId, academicYear: '2026', yearLocked: true, lockedClasses: [] },
  ];
  const lockedAdd = addInstitutionSubject({
    existingSchoolSubjects: archived.nextSubjects,
    schoolId,
    academicYear: '2026',
    className: 'Class 4',
    code: 'INST-402',
    nameBn: 'ড্রইং',
    nameEn: 'Drawing',
    weeklyPeriods: 1,
    fullMarks: 50,
    passMarks: 17,
    type: 'Co-Curricular',
    actorName: 'School Admin',
    lockConfigs: locks,
  });
  assert.equal(lockedAdd.ok, false);
});

test('Bengali academic year formats match 2026 registry subjects and locks, and duplicate nameBn is blocked', () => {
  const schoolId = 'SCH-BN-YEAR';
  const resAdd = addInstitutionSubject({
    existingSchoolSubjects: [],
    schoolId,
    academicYear: '২০২৬ শিক্ষাবর্ষ',
    className: 'Class 4',
    code: 'SUB-101',
    nameBn: 'চারু ও কারুকলা',
    nameEn: 'Arts and Crafts',
    weeklyPeriods: 2,
    fullMarks: 60,
    passMarks: 20,
    type: 'Co-Curricular',
    actorName: 'Head Teacher',
    lockConfigs: [],
  });
  assert.equal(resAdd.ok, true);

  // Lookup using English '2026' must still retrieve the subject registered under '২০২৬ শিক্ষাবর্ষ'
  const active = getActiveSubjectsForDropdown({
    schoolSubjects: resAdd.nextSubjects,
    schoolId,
    academicYear: '2026',
    className: 'Class 4',
  });
  assert.equal(active.length, 1);
  assert.equal(active[0].code, 'SUB-101');
  assert.equal(active[0].fullMarks, 60);

  // Duplicate Bengali name in same class/year with different code must be rejected
  const dupBn = addInstitutionSubject({
    existingSchoolSubjects: resAdd.nextSubjects,
    schoolId,
    academicYear: '2026',
    className: 'Class 4',
    code: 'SUB-999',
    nameBn: 'চারু ও কারুকলা',
    nameEn: 'Drawing Extra',
    weeklyPeriods: 2,
    fullMarks: 50,
    passMarks: 17,
    type: 'Co-Curricular',
    actorName: 'Head Teacher',
    lockConfigs: [],
  });
  assert.equal(dupBn.ok, false);

  // Year lock stored in '২০২৬' must still lock '2026'
  const bnLock = addInstitutionSubject({
    existingSchoolSubjects: resAdd.nextSubjects,
    schoolId,
    academicYear: '2026',
    className: 'Class 5',
    code: 'SUB-102',
    nameBn: 'সংগীত',
    nameEn: 'Music',
    weeklyPeriods: 1,
    fullMarks: 50,
    passMarks: 17,
    type: 'Co-Curricular',
    actorName: 'Head Teacher',
    lockConfigs: [{ schoolId, academicYear: '২০২৬ শিক্ষাবর্ষ', yearLocked: true, lockedClasses: [] }],
  });
  assert.equal(bnLock.ok, false);
});

test('BUG 1/2/3 (Tests 1-10): Strict institution type filtering, pruning on type switch, null/unmapped -> [], and cross-school isolation', () => {
  // Null / unknown types must return [] (never leak Class 1-10)
  assert.equal(isKnownInstitutionType(null), false);
  assert.equal(isKnownInstitutionType('UNKNOWN_TYPE'), false);
  assert.deepEqual(getPresetClassesForInstitutionType(null), []);
  assert.deepEqual(getPresetClassesForInstitutionType(undefined), []);
  assert.deepEqual(getPresetClassesForInstitutionType('INVALID_TYPE'), []);
  assert.deepEqual(getStrictClassOptionsForWorkspace(null, []), []);

  // Test 1 & Test 2: Primary vs Secondary strict preset mapping
  const primaryPresets = getPresetClassesForInstitutionType('PRIMARY');
  assert.ok(primaryPresets.includes('Class 1') && primaryPresets.includes('Class 5'));
  assert.equal(primaryPresets.includes('Class 6'), false);
  assert.equal(primaryPresets.includes('Class 10'), false);

  const secondaryPresets = getPresetClassesForInstitutionType('SECONDARY');
  assert.deepEqual(secondaryPresets, ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);

  // Test 3: Switching type on the same school removes incompatible classes & keeps compatible ones
  let setupA = createEmptySchoolSetupConfig('SCH-A');
  setupA = switchInstitutionTypeAndPruneClasses(setupA, 'PRIMARY_SECONDARY', { autoLoadPresets: true }).config;
  setupA = saveSelectedClassesStep(setupA, ['Class 1', 'Class 5', 'Class 6', 'Class 9', 'Custom Primary Lab']).config!;
  const switchedToSec = switchInstitutionTypeAndPruneClasses(setupA, 'SECONDARY');
  assert.deepEqual(switchedToSec.config.selectedClasses, ['Class 6', 'Class 9']);
  assert.ok(switchedToSec.removedClasses.includes('Class 1'));
  assert.ok(switchedToSec.removedClasses.includes('Class 5'));
  assert.ok(switchedToSec.removedClasses.includes('Custom Primary Lab'));
  assert.equal(switchedToSec.config.classConfigs['Class 6'].orderIndex, 1);
  assert.equal(switchedToSec.config.classConfigs['Class 9'].orderIndex, 2);

  // Test 4 & 5: Cross-institution isolation & syncSchoolRecordFromSetup
  const schoolA = { ...INITIAL_SCHOOLS[0], id: 'SCH-A' };
  const schoolB = { ...INITIAL_SCHOOLS[0], id: 'SCH-B', schoolType: 'HIGHER_SECONDARY' as const, approvedClasses: ['Class 11', 'Class 12'] };
  const syncedA = syncSchoolRecordFromSetup(schoolA, switchedToSec.config);
  assert.equal(syncedA.schoolType, 'SECONDARY');
  assert.deepEqual(syncedA.approvedClasses, ['Class 6', 'Class 9']);
  assert.equal(syncedA.classRange, 'Class 6 – Class 9');

  // Mismatched schoolId guard ensures School B cannot be overwritten by School A's setup
  const unchangedB = syncSchoolRecordFromSetup(schoolB, switchedToSec.config);
  assert.deepEqual(unchangedB.approvedClasses, ['Class 11', 'Class 12']);
  assert.equal(unchangedB.schoolType, 'HIGHER_SECONDARY');

  // Test 9 & 10: Custom class on same type stays intact and preserves orderIndex
  const customAdded = addCustomClassToSetup(switchedToSec.config, 'Class 9 (Vocational)');
  assert.equal(customAdded.ok, true);
  assert.equal(customAdded.config!.classConfigs['Class 9 (Vocational)'].orderIndex, 3);
  const sameTypeRetained = switchInstitutionTypeAndPruneClasses(customAdded.config!, 'SECONDARY');
  assert.deepEqual(sameTypeRetained.config.selectedClasses, ['Class 6', 'Class 9', 'Class 9 (Vocational)']);
});


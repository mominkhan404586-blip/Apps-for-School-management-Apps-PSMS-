import test from 'node:test';
import assert from 'node:assert/strict';
import {
  admitStudent6Part,
  buildStudentEnrollmentRecord,
  resolveSchoolActiveAdmissionStructure,
} from './adminAndTeacherIdentityEngine';
import { reconcileSchoolEntityCounts } from './schoolLifecycle';
import { INITIAL_SCHOOLS, INITIAL_TEACHERS } from './testFixtures';
import type { SchoolRecord, SchoolSetupConfig } from '../types';

const baseAddress = {
  addressSource: 'AUTOMATIC' as const,
  divisionId: 'div-dhk',
  districtId: 'dis-dhk',
  upazilaId: 'upa-svr',
  unionId: 'uni-bir',
  villageId: 'vil-khg',
  divisionName: 'Dhaka',
  districtName: 'Dhaka',
  upazilaName: 'Savar',
  unionName: 'Birulia',
  villageName: 'Khagan',
  fullAddress: 'Khagan, Birulia, Savar, Dhaka',
};

function makeAdmissionPayload(overrides: Partial<Parameters<typeof admitStudent6Part>[2]> = {}) {
  return {
    schoolId: 'sch-alpha',
    schoolNameBn: 'আলফা সরকারি প্রাথমিক বিদ্যালয়',
    nameBn: 'রাফি আহমেদ',
    nameEn: 'Rafi Ahmed',
    dob: '2016-05-10',
    birthRegNo: 'BR-2016-9901',
    gender: 'Male' as const,
    fatherName: 'করিম আহমেদ',
    motherName: 'সালমা বেগম',
    guardianMobile: '01712345678',
    emergencyContact: '01712345678',
    guardianRelation: 'Father',
    guardianNid: '1985123456789',
    bloodGroup: 'O+',
    className: 'Class 3',
    section: 'পদ্মা (Padma)',
    roll: 1,
    academicYear: '2026',
    admissionDate: '2026-12-12',
    presentAddress: baseAddress,
    permanentAddress: baseAddress,
    previousSchoolInfo: { notApplicable: true },
    documents: ['birth_cert.pdf'],
    autoActivate: true,
    ...overrides,
  };
}

const schoolAlpha: SchoolRecord = {
  ...INITIAL_SCHOOLS[0],
  id: 'sch-alpha',
  nameBn: 'আলফা সরকারি প্রাথমিক বিদ্যালয়',
  nameEn: 'Alpha Govt Primary School',
  schoolType: 'PRIMARY',
  approvedClasses: [],
  studentCount: 0,
};

const setupAlpha: SchoolSetupConfig = {
  schoolId: 'sch-alpha',
  academicYear: '2026',
  schoolType: 'PRIMARY',
  schoolTypeLocked: false,
  selectedClasses: ['Class 3', 'Class 5'],
  archivedClasses: [],
  classConfigs: {
    'Class 3': {
      className: 'Class 3',
      orderIndex: 1,
      subjects: [],
      selectedGroups: [],
      groupSubjects: {},
      sections: [
        { id: 's-3a', divisionNameBn: 'পদ্মা', divisionNameEn: 'Padma', includedGroups: [] },
        { id: 's-3b', divisionNameBn: 'মেঘনা', divisionNameEn: 'Meghna', includedGroups: [] },
      ],
    },
    'Class 5': {
      className: 'Class 5',
      orderIndex: 2,
      subjects: [],
      selectedGroups: [],
      groupSubjects: {},
      sections: [
        { id: 's-5a', divisionNameBn: 'শাপলা', divisionNameEn: 'Shapla', includedGroups: [] },
      ],
    },
  },
  updatedAt: '2026-12-12T00:00:00.000Z',
};

test('Student Admission Tests 1-6: strict class/section resolution, zero ALL_CLASSES fallback, and empty class blocking', () => {
  // School with 0 configured classes & 0 approvedClasses must return [] (no fallback to ALL_CLASSES or defaultClasses)
  const emptyStruct = resolveSchoolActiveAdmissionStructure(schoolAlpha, null);
  assert.deepEqual(emptyStruct.classes, []);

  // Attempting admission with 0 classes configured must fail explicitly
  const blockedNoClasses = admitStudent6Part([], schoolAlpha, makeAdmissionPayload(), null);
  assert.equal(blockedNoClasses.ok, false);
  assert.match(blockedNoClasses.errorEn ?? '', /No active classes configured/i);

  // When setup is saved for School Alpha, strictly its configured classes & sections appear
  const resolved = resolveSchoolActiveAdmissionStructure(schoolAlpha, setupAlpha);
  assert.deepEqual(resolved.classes, ['Class 3', 'Class 5']);
  assert.deepEqual(resolved.sectionsByClass['Class 3'], ['পদ্মা (Padma)', 'মেঘনা (Meghna)']);
  assert.deepEqual(resolved.sectionsByClass['Class 5'], ['শাপলা (Shapla)']);

  // Mismatched setup from another school is ignored
  const foreignSetup: SchoolSetupConfig = { ...setupAlpha, schoolId: 'sch-beta', selectedClasses: ['Class 11'] };
  const isolated = resolveSchoolActiveAdmissionStructure(schoolAlpha, foreignSetup);
  assert.deepEqual(isolated.classes, []);

  // Unconfigured class or unconfigured section is rejected
  const wrongClass = admitStudent6Part(
    [],
    schoolAlpha,
    makeAdmissionPayload({ className: 'Class 1' }),
    setupAlpha
  );
  assert.equal(wrongClass.ok, false);

  const wrongSection = admitStudent6Part(
    [],
    schoolAlpha,
    makeAdmissionPayload({ className: 'Class 3', section: 'NonExistent Section' }),
    setupAlpha
  );
  assert.equal(wrongSection.ok, false);
});

test('Student Admission Tests 7-12: active vs pending studentCount reconciliation, enrollment linkage, duplicate & cross-school guards', () => {
  const schoolBeta: SchoolRecord = {
    ...schoolAlpha,
    id: 'sch-beta',
    nameBn: 'বিটা হাই স্কুল',
    nameEn: 'Beta High School',
    approvedClasses: ['Class 6', 'Class 7'],
    studentCount: 0,
  };

  // Cross-school payload mismatch is rejected
  const crossSchool = admitStudent6Part(
    [],
    schoolAlpha,
    makeAdmissionPayload({ schoolId: 'sch-beta' }),
    setupAlpha
  );
  assert.equal(crossSchool.ok, false);

  // Admin active admission creates active student + enrollment and increments count to 1
  const adm1 = admitStudent6Part([], schoolAlpha, makeAdmissionPayload({ autoActivate: true }), setupAlpha);
  assert.equal(adm1.ok, true);
  assert.ok(adm1.student);
  assert.ok(adm1.enrollment);
  assert.equal(adm1.student!.status, 'active');
  assert.equal(adm1.enrollment!.status, 'active');
  assert.equal(adm1.enrollment!.schoolId, 'sch-alpha');
  assert.equal(adm1.enrollment!.className, 'Class 3');

  // Duplicate roll in same class/section or duplicate birthRegNo is rejected
  const dupRoll = admitStudent6Part(
    [adm1.student!],
    schoolAlpha,
    makeAdmissionPayload({ birthRegNo: 'BR-DIFF-2' }),
    setupAlpha
  );
  assert.equal(dupRoll.ok, false);

  // Teacher pending admission produces pending student + pending enrollment (does not inflate active studentCount)
  const teacherPending = admitStudent6Part(
    [adm1.student!],
    schoolAlpha,
    makeAdmissionPayload({
      roll: 2,
      birthRegNo: 'BR-2016-9902',
      autoActivate: false,
      admittedByTeacherId: 'tch-1',
      admittedByTeacherName: 'Teacher 1',
    }),
    setupAlpha
  );
  assert.equal(teacherPending.ok, true);
  assert.equal(teacherPending.student!.status, 'pending');
  assert.equal(teacherPending.enrollment!.admittedByRole, 'teacher');
  assert.equal(teacherPending.enrollment!.status, 'pending');

  const allStudents = [adm1.student!, teacherPending.student!];
  const reconciled = reconcileSchoolEntityCounts([schoolAlpha, schoolBeta], allStudents, INITIAL_TEACHERS);
  assert.equal(reconciled.find((s) => s.id === 'sch-alpha')?.studentCount, 1);
  assert.equal(reconciled.find((s) => s.id === 'sch-beta')?.studentCount, 0);

  // Approving pending student increments active studentCount from 1 -> 2 while School Beta stays 0
  const approvedStudents = allStudents.map((s) =>
    s.id === teacherPending.student!.id ? { ...s, status: 'active' as const } : s
  );
  const reconciledAfterApproval = reconcileSchoolEntityCounts([schoolAlpha, schoolBeta], approvedStudents, INITIAL_TEACHERS);
  assert.equal(reconciledAfterApproval.find((s) => s.id === 'sch-alpha')?.studentCount, 2);
  assert.equal(reconciledAfterApproval.find((s) => s.id === 'sch-beta')?.studentCount, 0);

  // Deleting 1 active student decrements count back to 1
  const afterDelete = approvedStudents.slice(1);
  const reconciledAfterDelete = reconcileSchoolEntityCounts([schoolAlpha, schoolBeta], afterDelete, INITIAL_TEACHERS);
  assert.equal(reconciledAfterDelete.find((s) => s.id === 'sch-alpha')?.studentCount, 1);

  const builtEnr = buildStudentEnrollmentRecord(afterDelete[0], 'school_admin');
  assert.equal(builtEnr.id, `ENR-${afterDelete[0].id}`);
  assert.equal(builtEnr.status, 'active');
});

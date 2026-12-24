import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REFERENCE_DOCUMENT_TEMPLATES,
  CERTIFICATE_VARIATION_TEMPLATES,
  toBnDigits,
  dateToBanglaWords,
  buildGradingLegendFromRules,
  formatDocumentSerialNumber,
  computeThreeTermMarksheetData,
  buildImmutableDocumentSnapshot,
  createOfficialRecordFromSnapshot,
  extractReferenceSnapshot,
  buildBulkDocumentBatch,
  validateDocumentPermission,
  buildPublicDocVerificationSummary,
  createDefaultSchoolDocumentSettings,
} from './documentManagementEngine';
import type { ExamRecord, SchoolRecord, StudentRecord } from '../types';

const sampleSchool: SchoolRecord = {
  id: 'sch-101',
  code: 'GPS101',
  eiin: '11223344',
  nameBn: 'উদাহরণ সরকারি প্রাথমিক বিদ্যালয়',
  nameEn: 'Example Govt Primary School',
  schoolType: 'PRIMARY',
  mobile: '01700000001',
  email: 'school@example.edu',
  cluster: 'North',
  division: 'Dhaka',
  district: 'ঢাকা',
  upazila: 'সাভার',
  union: 'সাভার সদর',
  village: 'উদাহরণগ্রাম',
  fullAddress: 'উদাহরণগ্রাম, সাভার, ঢাকা',
  addressSource: 'MANUAL',
  headTeacher: 'মো. আব্দুল করিম',
  adminUsername: 'admin101',
  studentCount: 2,
  teacherCount: 1,
  classRange: 'Pre-Primary to 5',
  approvedClasses: ['প্রথম', 'দ্বিতীয়', 'তৃতীয়', 'চতুর্থ', 'পঞ্চম'],
  academicYear: '2026',
  status: 'active',
  registrationMethod: 'MANUAL',
  documents: [],
  verifiedDate: '2026-01-01',
  attendanceRate: 95,
};

const studentA: StudentRecord = {
  id: 'stu-1',
  permanentId: 'STU-2026-001',
  activationCode: 'ACT1',
  guardianLinkCode: 'GL1',
  schoolId: 'sch-101',
  schoolNameBn: sampleSchool.nameBn,
  nameBn: 'শিক্ষার্থী ক',
  nameEn: 'Student A',
  dob: '2015-05-20',
  birthRegNo: '20151234567890123',
  gender: 'Male',
  fatherName: 'পিতা ক',
  motherName: 'মাতা ক',
  guardianMobile: '01711111111',
  bloodGroup: 'A+',
  className: 'পঞ্চম',
  section: 'ক',
  roll: 1,
  status: 'active',
  attendancePct: 96,
  heightCm: 130,
  weightKg: 30,
  stipendStatus: 'not_applied',
  admissionHistory: [],
  academicYear: '2026',
};

const studentB: StudentRecord = {
  ...studentA,
  id: 'stu-2',
  permanentId: 'STU-2026-002',
  nameBn: 'শিক্ষার্থী খ',
  nameEn: 'Student B',
  roll: 2,
  guardianMobile: '01722222222',
};

const otherSchoolStudent: StudentRecord = {
  ...studentA,
  id: 'stu-other',
  schoolId: 'sch-999',
  nameBn: 'অন্য বিদ্যালয়ের শিক্ষার্থী',
};

const sampleExams: ExamRecord[] = [
  {
    id: 'ex-1',
    schoolId: 'sch-101',
    titleBn: '১ম প্রান্তিক মূল্যায়ন',
    titleEn: '1st Term Evaluation',
    className: 'পঞ্চম',
    dateRange: '2026-04-01',
    status: 'published',
    centralPublished: true,
    fullMarks: 100,
    entries: [
      {
        studentId: 'stu-1',
        studentName: 'শিক্ষার্থী ক',
        roll: 1,
        subjectBn: 'বাংলা',
        subjectEn: 'Bangla',
        written: 40,
        mcq: 0,
        oral: 0,
        continuous: 45,
        fullMarks: 100,
        passMarks: 33,
      },
      {
        studentId: 'stu-2',
        studentName: 'শিক্ষার্থী খ',
        roll: 2,
        subjectBn: 'বাংলা',
        subjectEn: 'Bangla',
        written: 30,
        mcq: 0,
        oral: 0,
        continuous: 30,
        fullMarks: 100,
        passMarks: 33,
      },
    ],
  },
  {
    id: 'ex-2',
    schoolId: 'sch-101',
    titleBn: '২য় প্রান্তিক মূল্যায়ন',
    titleEn: '2nd Term Evaluation',
    className: 'পঞ্চম',
    dateRange: '2026-08-01',
    status: 'published',
    centralPublished: true,
    fullMarks: 100,
    entries: [
      {
        studentId: 'stu-1',
        studentName: 'শিক্ষার্থী ক',
        roll: 1,
        subjectBn: 'বাংলা',
        subjectEn: 'Bangla',
        written: 45,
        mcq: 0,
        oral: 0,
        continuous: 45,
        fullMarks: 100,
        passMarks: 33,
      },
    ],
  },
];

test('catalog includes all 9 exact reference templates and 5 certificate variations', () => {
  assert.equal(REFERENCE_DOCUMENT_TEMPLATES.length, 9);
  assert.equal(CERTIFICATE_VARIATION_TEMPLATES.length, 5);
  const ids = new Set(REFERENCE_DOCUMENT_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, 9);
  assert.ok(REFERENCE_DOCUMENT_TEMPLATES.every((t) => t.layoutLocked === true));
  assert.equal(
    REFERENCE_DOCUMENT_TEMPLATES.find((t) => t.id === 'marksheet_detailed_3term')?.orientation,
    'portrait'
  );
  assert.equal(
    REFERENCE_DOCUMENT_TEMPLATES.find((t) => t.id === 'transfer_cert_gold')?.orientation,
    'landscape'
  );
});

test('Bengali digits and date-in-words converter work accurately', () => {
  assert.equal(toBnDigits('2026-05-20'), '২০২৬-০৫-২০');
  assert.equal(dateToBanglaWords('2015-05-20'), 'বিশে মে দুই হাজার পনেরো');
  assert.equal(dateToBanglaWords('2016-02-01'), 'পহেলা ফেব্রুয়ারি দুই হাজার ষোলো');
});

test('serial number formatting produces unique deterministic codes', () => {
  const s1 = formatDocumentSerialNumber('GPS-101', '2026', 'CERT', 1);
  const s2 = formatDocumentSerialNumber('GPS-101', '2026', 'CERT', 2);
  assert.equal(s1, 'GPS101-2026-CERT-0001');
  assert.equal(s2, 'GPS101-2026-CERT-0002');
  assert.notEqual(s1, s2);
});

test('grading legend strictly derives from provided PSMS school grading rules', () => {
  const legend = buildGradingLegendFromRules([
    { id: 'r1', minPercent: 80, maxPercent: 100, letterGrade: 'A (ক)', gradePoint: 5, remarkBn: 'অতি উত্তম', remarkEn: 'Excellent' },
    { id: 'r2', minPercent: 0, maxPercent: 79, letterGrade: 'B (খ)', gradePoint: 4, remarkBn: 'ভালো', remarkEn: 'Good' },
  ]);
  assert.equal(legend.length, 2);
  assert.equal(legend[0].gradeLabel, 'A (ক)');
  assert.equal(legend[0].rangeLabelBn, '৮০%-১০০%');
});

test('3-term marksheet engine computes real totals, average, grade, and rank without fabricating marks', () => {
  const ms = computeThreeTermMarksheetData({
    student: studentA,
    schoolStudents: [studentA, studentB],
    exams: sampleExams,
    schoolId: 'sch-101',
  });
  assert.equal(ms.hasRealMarks, true);
  assert.equal(ms.subjects.length, 1);
  assert.equal(ms.termTotals.term1Total, 85);
  assert.equal(ms.termTotals.term2Total, 90);
  assert.equal(ms.termTotals.grandTotal, 175);
  assert.equal(ms.termTotals.average, 87.5);
  assert.equal(ms.termTotals.finalGrade, 'A+');
  assert.equal(ms.termTotals.meritRankLabelBn, '১ম');

  const noMarks = computeThreeTermMarksheetData({
    student: { ...studentA, id: 'stu-empty' },
    schoolStudents: [studentA, studentB],
    exams: sampleExams,
    schoolId: 'sch-101',
  });
  assert.equal(noMarks.hasRealMarks, false);
  assert.equal(noMarks.termTotals.grandTotal, 0);
  assert.equal(noMarks.termTotals.finalGrade, '—');
});

test('immutable snapshot resists later edits to source school and student objects', () => {
  const mutableSchool = { ...sampleSchool };
  const mutableStudent = { ...studentA };
  const settings = createDefaultSchoolDocumentSettings(mutableSchool, 'Admin');
  const snap = buildImmutableDocumentSnapshot({
    templateId: 'cert_v1_green_pill',
    school: mutableSchool,
    student: mutableStudent,
    settings,
    serialNumber: 'GPS101-2026-CERT-0001',
    issueDateIso: '2026-12-20',
    actorName: 'মো. আব্দুল করিম',
    actorRole: 'school_admin',
    exams: sampleExams,
    schoolStudents: [studentA, studentB],
  });
  const docRecord = createOfficialRecordFromSnapshot(snap, 'মো. আব্দুল করিম');

  // Mutate source records afterward
  mutableSchool.nameBn = 'পরিবর্তিত বিদ্যালয়';
  mutableStudent.nameBn = 'পরিবর্তিত নাম';

  const extracted = extractReferenceSnapshot(docRecord);
  assert.ok(extracted);
  assert.equal(extracted.school.schoolNameBn, 'উদাহরণ সরকারি প্রাথমিক বিদ্যালয়');
  assert.equal(extracted.student.nameBn, 'শিক্ষার্থী ক');
});

test('bulk generation assigns unique serials and isolates strictly by schoolId', () => {
  const settings = createDefaultSchoolDocumentSettings(sampleSchool);
  const batch = buildBulkDocumentBatch({
    templateId: 'cert_v3_navy_chevron',
    school: sampleSchool,
    students: [studentA, studentB, otherSchoolStudent],
    existingDocs: [],
    settings,
    issueDateIso: '2026-12-20',
    actorName: 'Admin',
    actorRole: 'school_admin',
  });
  assert.equal(batch.length, 2);
  assert.notEqual(batch[0].documentNumber, batch[1].documentNumber);
  assert.ok(batch.every((d) => d.schoolId === 'sch-101'));
});

test('RBAC prevents cross-school access and restricts Parent to read/apply on linked child only', () => {
  assert.equal(
    validateDocumentPermission({
      role: 'school_admin',
      action: 'issue_doc',
      actorSchoolId: 'sch-101',
      targetSchoolId: 'sch-101',
    }),
    true
  );
  assert.equal(
    validateDocumentPermission({
      role: 'school_admin',
      action: 'issue_doc',
      actorSchoolId: 'sch-101',
      targetSchoolId: 'sch-999',
    }),
    false
  );
  assert.equal(
    validateDocumentPermission({
      role: 'guardian',
      action: 'issue_doc',
      targetSchoolId: 'sch-101',
      linkedChildIds: ['stu-1'],
      targetStudentId: 'stu-1',
    }),
    false
  );
  assert.equal(
    validateDocumentPermission({
      role: 'guardian',
      action: 'download_own_child_doc',
      targetSchoolId: 'sch-101',
      linkedChildIds: ['stu-1'],
      targetStudentId: 'stu-1',
    }),
    true
  );
  assert.equal(
    validateDocumentPermission({
      role: 'guardian',
      action: 'download_own_child_doc',
      targetSchoolId: 'sch-101',
      linkedChildIds: ['stu-1'],
      targetStudentId: 'stu-2',
    }),
    false
  );
});

test('public QR verification summary hides sensitive PII and flags cancelled documents', () => {
  const settings = createDefaultSchoolDocumentSettings(sampleSchool);
  const snap = buildImmutableDocumentSnapshot({
    templateId: 'transfer_cert_gold',
    school: sampleSchool,
    student: studentA,
    settings,
    serialNumber: 'GPS101-2026-TC-0001',
    issueDateIso: '2026-12-20',
    actorName: 'Admin',
    actorRole: 'school_admin',
  });
  const docRecord = createOfficialRecordFromSnapshot(snap, 'Admin');
  const validSummary = buildPublicDocVerificationSummary(docRecord);
  assert.equal(validSummary.found, true);
  assert.equal(validSummary.valid, true);
  assert.equal(validSummary.status, 'Valid');
  assert.equal('fatherName' in validSummary, false);
  assert.equal('birthRegNo' in validSummary, false);

  const cancelledSummary = buildPublicDocVerificationSummary({
    ...docRecord,
    status: 'Cancelled',
  });
  assert.equal(cancelledSummary.valid, false);
  assert.equal(cancelledSummary.status, 'Cancelled');

  const draftSummary = buildPublicDocVerificationSummary({
    ...docRecord,
    status: 'Draft',
  });
  assert.equal(draftSummary.found, false);
  assert.equal(draftSummary.valid, false);
  assert.equal(draftSummary.status, 'Not Found');

  const reissuedSummary = buildPublicDocVerificationSummary({
    ...docRecord,
    status: 'Reissued',
  });
  assert.equal(reissuedSummary.found, true);
  assert.equal(reissuedSummary.valid, false);
  assert.equal(reissuedSummary.status, 'Reissued');
});

test('bulk generation produces unique IDs and ranks selected student against full class peers', () => {
  const settings = createDefaultSchoolDocumentSettings(sampleSchool);
  const batch = buildBulkDocumentBatch({
    templateId: 'marksheet_detailed_3term',
    school: sampleSchool,
    students: [studentB],
    schoolStudents: [studentA, studentB],
    existingDocs: [],
    settings,
    issueDateIso: '2026-12-20',
    actorName: 'Admin',
    actorRole: 'school_admin',
    exams: sampleExams,
  });
  assert.equal(batch.length, 1);
  const snap = extractReferenceSnapshot(batch[0]);
  assert.ok(snap?.marksheet);
  assert.equal(snap.marksheet.termTotals.meritRankLabelBn, '২য়');

  const pairBatch = buildBulkDocumentBatch({
    templateId: 'cert_v1_green_pill',
    school: sampleSchool,
    students: [studentA, studentB],
    existingDocs: [],
    settings,
    issueDateIso: '2026-12-20',
    actorName: 'Admin',
    actorRole: 'school_admin',
  });
  assert.equal(pairBatch.length, 2);
  assert.notEqual(pairBatch[0].id, pairBatch[1].id);
});

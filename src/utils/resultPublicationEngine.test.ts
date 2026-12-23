import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamRecord, SchoolRecord, StudentRecord } from '../types';
import {
  assignCompetitionRanks,
  buildAdminMarkEditAuditEntry,
  buildMasterResultSheet,
  buildMeritListReport,
  buildResultAnnouncementPayloads,
  buildStudentDigitalMarksheet,
  computeParentChildResultBundle,
  computeResultStatisticsReport,
  createDefaultResultPublicationSettings,
  createPublishedResultVersion,
  detectPostPublishMarkDiffs,
  exportMasterResultSheetToCsv,
  exportMeritListToCsv,
  exportStatisticsToCsv,
  isResultVisibleInPublicPortal,
  isResultVisibleToGuardian,
  lookupPublicResultByRollOrCode,
  sanitizeCsvCell,
  validateMarkRowAgainstExamSettings,
} from './resultPublicationEngine';

const SCHOOL: SchoolRecord = {
  id: 'sch-101',
  code: 'GPS101',
  eiin: '108452',
  nameBn: 'আদর্শ প্রাথমিক বিদ্যালয়',
  nameEn: 'Ideal Primary School',
  schoolType: 'PRIMARY',
  mobile: '01700000000',
  email: 'school@example.com',
  cluster: 'Central',
  division: 'Dhaka',
  district: 'Dhaka',
  upazila: 'Mirpur',
  union: 'Ward 1',
  village: 'Mirpur 10',
  fullAddress: 'Mirpur 10, Dhaka',
  addressSource: 'MANUAL',
  headTeacher: 'মো. করিম উদ্দিন',
  adminUsername: 'admin101',
  studentCount: 2,
  teacherCount: 2,
  classRange: '1-5',
  approvedClasses: ['Class 5'],
  academicYear: '2026',
  status: 'active',
  registrationMethod: 'ONLINE',
  documents: [],
  verifiedDate: '2026-01-01',
  attendanceRate: 95,
  logoUrl: 'data:image/png;base64,iVBORw0KGgo=',
};

const STUDENTS: StudentRecord[] = [
  {
    id: 'stu-1',
    permanentId: 'STD-001',
    activationCode: 'A1',
    guardianLinkCode: 'GL1',
    schoolId: 'sch-101',
    schoolNameBn: 'আদর্শ প্রাথমিক বিদ্যালয়',
    nameBn: 'রাফি আহমেদ',
    nameEn: 'Rafi Ahmed',
    dob: '2015-01-01',
    birthRegNo: '12345',
    gender: 'Male',
    fatherName: 'আলি আহমেদ',
    motherName: 'সালমা বেগম',
    guardianMobile: '01711111111',
    bloodGroup: 'O+',
    className: 'Class 5',
    section: 'ক (A)',
    roll: 2,
    status: 'active',
    attendancePct: 92,
    heightCm: 130,
    weightKg: 30,
    stipendStatus: 'not_applied',
    admissionHistory: [],
  },
  {
    id: 'stu-2',
    permanentId: 'STD-002',
    activationCode: 'A2',
    guardianLinkCode: 'GL2',
    schoolId: 'sch-101',
    schoolNameBn: 'আদর্শ প্রাথমিক বিদ্যালয়',
    nameBn: 'মিম আক্তার',
    nameEn: 'Mim Akter',
    dob: '2015-02-01',
    birthRegNo: '67890',
    gender: 'Female',
    fatherName: 'রফিকুল ইসলাম',
    motherName: 'নাসিমা আক্তার',
    guardianMobile: '01722222222',
    bloodGroup: 'A+',
    className: 'Class 5',
    section: 'ক (A)',
    roll: 1,
    status: 'active',
    attendancePct: 98,
    heightCm: 128,
    weightKg: 28,
    stipendStatus: 'approved',
    admissionHistory: [],
  },
];

const EXAM: ExamRecord = {
  id: 'exm-term1',
  schoolId: 'sch-101',
  academicYear: '2026',
  titleBn: 'প্রথম সাময়িক পরীক্ষা ২০২৬',
  titleEn: 'First Term Exam 2026',
  className: 'Class 5',
  dateRange: '2026-04-10',
  status: 'finalized',
  fullMarks: 100,
  entries: [
    { studentId: 'stu-1', studentName: 'রাফি আহমেদ', roll: 2, className: 'Class 5', subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 60, mcq: 10, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
    { studentId: 'stu-1', studentName: 'রাফি আহমেদ', roll: 2, className: 'Class 5', subjectBn: 'গণিত', subjectEn: 'Mathematics', written: 40, mcq: 5, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
    { studentId: 'stu-2', studentName: 'মিম আক্তার', roll: 1, className: 'Class 5', subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 80, mcq: 10, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
    { studentId: 'stu-2', studentName: 'মিম আক্তার', roll: 1, className: 'Class 5', subjectBn: 'গণিত', subjectEn: 'Mathematics', written: 75, mcq: 10, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
  ],
};

test('isResultVisibleToGuardian strictly hides unpublished, draft, approved, and future-scheduled results', () => {
  const settings = createDefaultResultPublicationSettings('sch-101');
  const pubBase = {
    id: 'respub_sch-101_exm-term1',
    schoolId: 'sch-101',
    examId: 'exm-term1',
    examTitleBn: EXAM.titleBn,
    examTitleEn: EXAM.titleEn,
    className: 'Class 5',
    academicYear: '2026',
    currentVersion: 0,
    versions: [],
    updatedAt: '2026-04-12T00:00:00.000Z',
  };

  assert.equal(isResultVisibleToGuardian({ ...pubBase, status: 'draft' }, EXAM), false);
  assert.equal(isResultVisibleToGuardian({ ...pubBase, status: 'approved' }, EXAM), false);
  assert.equal(isResultVisibleToGuardian({ ...pubBase, status: 'unpublished' }, EXAM), false);
  assert.equal(
    isResultVisibleToGuardian(
      { ...pubBase, status: 'scheduled', scheduledPublishAt: '2026-05-01T10:00:00.000Z' },
      EXAM,
      '2026-04-15T10:00:00.000Z'
    ),
    false
  );
  assert.equal(
    isResultVisibleToGuardian(
      { ...pubBase, status: 'scheduled', scheduledPublishAt: '2026-05-01T10:00:00.000Z' },
      EXAM,
      '2026-05-02T10:00:00.000Z'
    ),
    true
  );
  assert.equal(isResultVisibleToGuardian({ ...pubBase, status: 'published' }, EXAM), true);
  assert.equal(
    isResultVisibleInPublicPortal(
      { ...pubBase, status: 'published' },
      EXAM,
      { ...settings, publicPortalEnabled: false }
    ),
    false
  );
});

test('createPublishedResultVersion creates immutable v1 and requires reason for v2 republish', () => {
  const settings = createDefaultResultPublicationSettings('sch-101');
  const v1 = createPublishedResultVersion({
    school: SCHOOL,
    exam: EXAM,
    settings,
    actorName: 'মো. করিম উদ্দিন',
    actorRole: 'school_admin',
    revisionReason: '',
    nowIso: '2026-04-20T10:00:00.000Z',
  });
  assert.equal(v1.ok, true);
  assert.equal(v1.record?.currentVersion, 1);
  assert.equal(v1.record?.versions.length, 1);

  const revisedExam: ExamRecord = {
    ...EXAM,
    entries: EXAM.entries.map((e) =>
      e.studentId === 'stu-1' && e.subjectEn === 'Mathematics' ? { ...e, written: 55 } : e
    ),
  };

  // Missing reason must fail on republish
  const missingReason = createPublishedResultVersion({
    existing: v1.record,
    school: SCHOOL,
    exam: revisedExam,
    settings,
    actorName: 'মো. করিম উদ্দিন',
    actorRole: 'school_admin',
    revisionReason: '   ',
  });
  assert.equal(missingReason.ok, false);

  const v2 = createPublishedResultVersion({
    existing: v1.record,
    school: SCHOOL,
    exam: revisedExam,
    settings,
    actorName: 'মো. করিম উদ্দিন',
    actorRole: 'school_admin',
    revisionReason: 'পুনঃনিরীক্ষণে গণিতে ১৫ নম্বর বৃদ্ধি',
    nowIso: '2026-04-22T12:00:00.000Z',
  });
  assert.equal(v2.ok, true);
  assert.equal(v2.record?.status, 'republished');
  assert.equal(v2.record?.currentVersion, 2);
  assert.equal(v2.record?.versions.length, 2);
  // Ensure v1 snapshot stayed strictly immutable!
  const v1Math = v2.record?.versions[0].entries.find((e) => e.studentId === 'stu-1' && e.subjectEn === 'Mathematics');
  const v2Math = v2.record?.versions[1].entries.find((e) => e.studentId === 'stu-1' && e.subjectEn === 'Mathematics');
  assert.equal(v1Math?.written, 40);
  assert.equal(v2Math?.written, 55);
  assert.equal(v2.version?.changedCount, 1);
});

test('validateMarkRowAgainstExamSettings blocks negative and over-max marks but allows absent', () => {
  const scheme = {
    subjectEn: 'Bangla',
    subjectBn: 'বাংলা',
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 100,
    mcqMax: 100,
    oralMax: 100,
    continuousMax: 100,
  };
  assert.equal(
    validateMarkRowAgainstExamSettings({ studentId: 's1', written: 80, mcq: 30, oral: 0, continuous: 0, absent: false }, scheme).length > 0,
    true
  );
  assert.equal(
    validateMarkRowAgainstExamSettings({ studentId: 's1', written: -5, mcq: 0, oral: 0, continuous: 0, absent: false }, scheme).length > 0,
    true
  );
  assert.equal(
    validateMarkRowAgainstExamSettings({ studentId: 's1', written: 120, mcq: 0, oral: 0, continuous: 0, absent: true }, scheme).length,
    0
  );
});

test('buildAdminMarkEditAuditEntry requires a non-empty reason', () => {
  const denied = buildAdminMarkEditAuditEntry({
    schoolId: 'sch-101',
    examId: 'exm-term1',
    className: 'Class 5',
    subjectEn: 'Bangla',
    studentName: 'রাফি',
    roll: 2,
    oldTotal: 70,
    newTotal: 75,
    actorName: 'Admin',
    actorRole: 'school_admin',
    reason: '',
  });
  assert.equal(denied.ok, false);

  const ok = buildAdminMarkEditAuditEntry({
    schoolId: 'sch-101',
    examId: 'exm-term1',
    className: 'Class 5',
    subjectEn: 'Bangla',
    studentName: 'রাফি',
    roll: 2,
    oldTotal: 70,
    newTotal: 75,
    actorName: 'Admin',
    actorRole: 'school_admin',
    reason: 'খাতা পুনঃগণনা',
  });
  assert.equal(ok.ok, true);
  assert.match(ok.entry?.note ?? '', /70 → 75/);
});

test('Master result sheet sorts by roll, respects merit list toggle, and neutralizes CSV formulas', () => {
  const sheetWithMerit = buildMasterResultSheet({
    exam: EXAM,
    entries: EXAM.entries,
    students: STUDENTS,
    showMeritList: true,
  });
  assert.equal(sheetWithMerit.rows[0].roll, 1);
  assert.equal(sheetWithMerit.rows[0].position, 1);
  assert.equal(sheetWithMerit.rows[1].roll, 2);
  assert.equal(sheetWithMerit.rows[1].position, 2);

  const sheetNoMerit = buildMasterResultSheet({
    exam: EXAM,
    entries: EXAM.entries,
    students: STUDENTS,
    showMeritList: false,
  });
  assert.equal(sheetNoMerit.rows[0].position, null);

  assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`);
  const csv = exportMasterResultSheetToCsv(sheetNoMerit, false);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('"Position"'), false);
});

test('QR Verification ID lookup and Public Portal reject unpublished records and verify published versions', () => {
  const settings = createDefaultResultPublicationSettings('sch-101');
  const pub = createPublishedResultVersion({
    school: SCHOOL,
    exam: EXAM,
    settings,
    actorName: 'Admin',
    actorRole: 'school_admin',
    revisionReason: 'Initial publish',
    nowIso: '2026-04-20T09:00:00.000Z',
  }).record!;

  const ms = buildStudentDigitalMarksheet({
    school: SCHOOL,
    exam: EXAM,
    student: STUDENTS[1],
    allStudents: STUDENTS,
    publication: pub,
    settings,
    originUrl: 'https://school.example.com',
  });
  assert.ok(ms);
  assert.equal(ms.qrVerifyUrl.includes(encodeURIComponent(ms.verificationId)), true);

  const verified = lookupPublicResultByRollOrCode({
    queryVerificationId: ms.verificationId,
    schools: [SCHOOL],
    exams: [EXAM],
    students: STUDENTS,
    publications: [pub],
    settingsBySchool: { 'sch-101': settings },
  });
  assert.equal(verified.found, true);
  assert.equal(verified.marksheet?.studentId, 'stu-2');

  const hidden = lookupPublicResultByRollOrCode({
    schoolId: 'sch-101',
    examId: 'exm-term1',
    className: 'Class 5',
    roll: 1,
    schools: [SCHOOL],
    exams: [EXAM],
    students: STUDENTS,
    publications: [{ ...pub, status: 'unpublished' }],
    settingsBySchool: { 'sch-101': settings },
  });
  assert.equal(hidden.found, false);
});

test('Result statistics report, announcements, and parent multi-child isolation', () => {
  const stats = computeResultStatisticsReport({
    exam: EXAM,
    students: STUDENTS,
  });
  assert.equal(stats.totalExaminees, 2);
  assert.equal(stats.passedCount, 2);
  assert.equal(stats.passRatePct, 100);
  assert.equal(stats.highestMarks, 175);

  const settings = { ...createDefaultResultPublicationSettings('sch-101'), smsNotificationEnabled: true };
  const pub = createPublishedResultVersion({
    school: SCHOOL,
    exam: EXAM,
    settings,
    actorName: 'Admin',
    actorRole: 'school_admin',
    revisionReason: 'Publish',
  }).record!;

  const ann = buildResultAnnouncementPayloads({
    school: SCHOOL,
    exam: EXAM,
    publication: pub,
    settings,
    actorName: 'Admin',
    baseUrl: 'https://school.example.com',
  });
  assert.equal(ann.notifications.length, 3);
  assert.ok(ann.smsPreviewText);

  const hiddenBundle = computeParentChildResultBundle({
    child: STUDENTS[0],
    exams: [EXAM],
    allStudents: STUDENTS,
    publications: [{ ...pub, status: 'draft' }],
    settingsBySchool: { 'sch-101': settings },
  });
  assert.equal(hiddenBundle.publishedExams.length, 0);
  assert.equal(hiddenBundle.hiddenUnpublishedCount, 1);

  const diffs = detectPostPublishMarkDiffs(pub.versions[0].entries, pub.versions[0].entries);
  assert.equal(diffs.length, 0);
});

test('Competition Ranking produces 1, 2, 2, 4, 5 and NEVER breaks ties by roll number', () => {
  const rows = [
    { studentId: 'sA', passed: true, totalObtained: 180, gpa: 5.0, percentage: 90 },
    { studentId: 'sB', passed: true, totalObtained: 165, gpa: 4.5, percentage: 82.5 },
    { studentId: 'sC', passed: true, totalObtained: 165, gpa: 4.5, percentage: 82.5 },
    { studentId: 'sD', passed: true, totalObtained: 140, gpa: 4.0, percentage: 70 },
    { studentId: 'sE', passed: true, totalObtained: 120, gpa: 3.5, percentage: 60 },
    { studentId: 'sF', passed: false, totalObtained: 110, gpa: 0, percentage: 55 },
  ];
  const ranks = assignCompetitionRanks(rows, 'total_marks');
  assert.equal(ranks.get('sA'), 1);
  assert.equal(ranks.get('sB'), 2);
  assert.equal(ranks.get('sC'), 2);
  assert.equal(ranks.get('sD'), 4);
  assert.equal(ranks.get('sE'), 5);
  assert.equal(ranks.get('sF'), null);

  // Switch ranking criteria to GPA
  const gpaRows = [
    { studentId: 'g1', passed: true, totalObtained: 170, gpa: 5.0, percentage: 85 },
    { studentId: 'g2', passed: true, totalObtained: 175, gpa: 4.75, percentage: 87.5 },
  ];
  const gpaRanks = assignCompetitionRanks(gpaRows, 'gpa');
  assert.equal(gpaRanks.get('g1'), 1);
  assert.equal(gpaRanks.get('g2'), 2);
  const totalRanks = assignCompetitionRanks(gpaRows, 'total_marks');
  assert.equal(totalRanks.get('g2'), 1);
  assert.equal(totalRanks.get('g1'), 2);
});

test('Special mark statuses (exempted, not_applicable, absent vs zero) and 6 independent toggles', () => {
  const defaults = createDefaultResultPublicationSettings('sch-101');
  assert.equal(defaults.publishIndividualMarksheet, true);
  assert.equal(defaults.publishMasterResultSheet, true);
  assert.equal(defaults.publicPortalEnabled, true);
  assert.equal(defaults.publishStatistics, true);
  assert.equal(defaults.showMeritList, true);
  assert.equal(defaults.publishAnnouncement, true);
  assert.equal(defaults.rankingCriteria, 'total_marks');

  const specialStudents: StudentRecord[] = [
    STUDENTS[0], // roll 2
    STUDENTS[1], // roll 1
    { ...STUDENTS[0], id: 'stu-3', roll: 3, nameBn: 'শূন্য প্রাপ্ত', nameEn: 'Zero Mark' },
  ];

  const specialExam: ExamRecord = {
    ...EXAM,
    entries: [
      // stu-1 passes Bangla (80), exempted from Math -> must PASS with totalFull=100!
      { studentId: 'stu-1', studentName: 'রাফি আহমেদ', roll: 2, className: 'Class 5', subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 80, mcq: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
      { studentId: 'stu-1', studentName: 'রাফি আহমেদ', roll: 2, className: 'Class 5', subjectBn: 'গণিত', subjectEn: 'Mathematics', written: 0, mcq: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33, markStatus: 'exempted' } as ExamRecord['entries'][number],
      // stu-2 absent in Math -> Abs/F
      { studentId: 'stu-2', studentName: 'মিম আক্তার', roll: 1, className: 'Class 5', subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 80, mcq: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
      { studentId: 'stu-2', studentName: 'মিম আক্তার', roll: 1, className: 'Class 5', subjectBn: 'গণিত', subjectEn: 'Mathematics', written: 0, mcq: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33, absent: true, markStatus: 'absent' } as ExamRecord['entries'][number],
      // stu-3 scored 0 (present!) -> F, NOT Abs!
      { studentId: 'stu-3', studentName: 'শূন্য প্রাপ্ত', roll: 3, className: 'Class 5', subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 0, mcq: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33, markStatus: 'present' } as ExamRecord['entries'][number],
      { studentId: 'stu-3', studentName: 'শূন্য প্রাপ্ত', roll: 3, className: 'Class 5', subjectBn: 'গণিত', subjectEn: 'Mathematics', written: 0, mcq: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33, markStatus: 'not_applicable' } as ExamRecord['entries'][number],
    ],
  };

  const sheet = buildMasterResultSheet({
    exam: specialExam,
    entries: specialExam.entries as Array<ExamRecord['entries'][number] & { absent?: boolean; markStatus?: 'present' | 'absent' | 'exempted' | 'not_applicable' }>,
    students: specialStudents,
    showMeritList: false,
    alwaysComputeInternalMerit: true,
  });

  const r1 = sheet.rows.find((r) => r.studentId === 'stu-1')!;
  const r2 = sheet.rows.find((r) => r.studentId === 'stu-2')!;
  const r3 = sheet.rows.find((r) => r.studentId === 'stu-3')!;
  assert.equal(r1.passed, true);
  assert.equal(r1.totalFull, 100);
  assert.equal(r1.position, 1);
  assert.equal(r2.anyAbsent, true);
  assert.equal(r2.letterGrade, 'Abs/F');
  assert.equal(r2.position, null);
  assert.equal(r3.anyAbsent, false);
  assert.equal(r3.letterGrade, 'F');
  assert.equal(r3.position, null);
  assert.equal(sheet.summary.lowestTotal, 0);

  const merit = buildMeritListReport({
    exam: specialExam,
    entries: specialExam.entries as Array<ExamRecord['entries'][number] & { absent?: boolean; markStatus?: 'present' | 'absent' | 'exempted' | 'not_applicable' }>,
    students: specialStudents,
  });
  assert.equal(merit.entries.length, 1);
  assert.equal(merit.unrankedCount, 2);

  const meritCsv = exportMeritListToCsv({
    ...merit,
    entries: [{ ...merit.entries[0], studentName: '=CMD()' }],
  });
  assert.equal(meritCsv.includes(`"'=CMD()"`), true);

  const stats = computeResultStatisticsReport({ exam: specialExam, students: specialStudents });
  const statsCsv = exportStatisticsToCsv(stats, specialExam.titleEn);
  assert.equal(statsCsv.startsWith('\uFEFF'), true);
  assert.equal(statsCsv.includes('Mathematics'), true);
});


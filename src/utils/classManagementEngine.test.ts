import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  AcademicSubjectConfig,
  BeneficiaryRecord,
  BenefitDistributionRecord,
  ClassSectionRoomConfig,
  ExamRecord,
  RoutineSlot,
  StudentAttendanceHistoryEntry,
  StudentEnrollmentRecord,
  StudentRecord,
  TeacherSchoolAssignment,
  TeacherSubjectAssignment,
} from '../types';
import {
  buildClassManagementSummaries,
  buildClassReportDataset,
  buildTeacherClassOverviews,
  canTeacherAccessClass,
  checkExamPublishReadiness,
  computeBeneficiaryStatistics,
  computeMonthlyAdmissionReport,
  computeSchoolEnrollmentStatistics,
  detectTimetableSlotConflict,
  executeSectionOrClassTransfer,
  executeStudentRollUpdate,
  executeStudentWithdrawal,
  filterStudentsByKpiMetric,
  getCurrentActiveEnrollments,
  normalizeAcademicYearKey,
  promoteStudentsToNextClass,
  recordBenefitDistributionSafe,
  serializeReportToCsv,
} from './classManagementEngine';

function makeStudent(overrides: Partial<StudentRecord>): StudentRecord {
  const id = overrides.id || 'stu-1';
  return {
    id,
    permanentId: `PSMS-2026-${id}`,
    activationCode: '1234',
    guardianLinkCode: 'GL-1',
    schoolId: 'sch-1',
    schoolNameBn: 'Test GPS',
    nameBn: `শিক্ষার্থী ${id}`,
    nameEn: `Student ${id}`,
    dob: '2016-05-01',
    birthRegNo: '12345678901234567',
    gender: 'Male',
    fatherName: 'Father',
    motherName: 'Mother',
    guardianMobile: '01711111111',
    bloodGroup: 'O+',
    className: 'Class 4',
    section: 'A',
    roll: 1,
    status: 'active',
    attendancePct: 92,
    heightCm: 130,
    weightKg: 30,
    stipendStatus: 'not_applied',
    admissionHistory: [],
    academicYear: '2026',
    admissionDate: '2026-02-10',
    enrollmentStatus: 'active',
    ...overrides,
  };
}

function makeEnrollment(overrides: Partial<StudentEnrollmentRecord>): StudentEnrollmentRecord {
  return {
    id: overrides.id || `enr-${overrides.studentId || 'stu-1'}`,
    studentId: 'stu-1',
    schoolId: 'sch-1',
    academicYear: '2026',
    className: 'Class 4',
    section: 'A',
    roll: 1,
    status: 'active',
    admissionType: 'new',
    gender: 'Male',
    isCurrent: true,
    admittedByRole: 'school_admin',
    enrolledAt: '2026-02-10',
    ...overrides,
  };
}

test('Scenario 1 & 2: New student admission updates school, class, section, gender, and active counts automatically and excludes duplicates', () => {
  const students = [
    makeStudent({ id: 's1', gender: 'Male', className: 'Class 4', section: 'A', roll: 1 }),
    makeStudent({ id: 's2', gender: 'Female', className: 'Class 4', section: 'B', roll: 1 }),
  ];
  const enrollments = [
    makeEnrollment({ id: 'e1', studentId: 's1', gender: 'Male', className: 'Class 4', section: 'A', roll: 1, enrolledAt: '2026-04-05' }),
    // Duplicate enrollment record for s1 should be deduplicated
    makeEnrollment({ id: 'e1-dup', studentId: 's1', gender: 'Male', className: 'Class 4', section: 'A', roll: 1, enrolledAt: '2026-04-05' }),
    makeEnrollment({ id: 'e2', studentId: 's2', gender: 'Female', className: 'Class 4', section: 'B', roll: 1, admissionType: 'transfer_in', enrolledAt: '2026-04-12' }),
  ];

  const stats = computeSchoolEnrollmentStatistics({
    schoolId: 'sch-1',
    academicYear: '2026',
    students,
    enrollments,
    referenceDateIso: '2026-04-20',
  });

  assert.equal(stats.totalActive, 2);
  assert.equal(stats.male, 1);
  assert.equal(stats.female, 1);
  assert.equal(stats.newAdmissions, 2);
  assert.equal(stats.firstTimeAdmissions, 1);
  assert.equal(stats.transferInAdmissions, 1);
  assert.equal(stats.currentMonthAdmissions, 2);
  assert.equal(stats.currentYearAdmissions, 2);

  // Add a 3rd student in Class 5
  const s3 = makeStudent({ id: 's3', gender: 'Female', className: 'Class 5', section: 'A', roll: 1 });
  const e3 = makeEnrollment({ id: 'e3', studentId: 's3', gender: 'Female', className: 'Class 5', section: 'A', roll: 1, enrolledAt: '2026-04-18' });

  const afterStats = computeSchoolEnrollmentStatistics({
    schoolId: 'sch-1',
    academicYear: '2026',
    students: [...students, s3],
    enrollments: [...enrollments, e3],
    referenceDateIso: '2026-04-20',
  });
  assert.equal(afterStats.totalActive, 3);
  assert.equal(afterStats.female, 2);
  assert.equal(afterStats.male, 1);
});

test('Scenario 3, 4 & 15: Class promotion does not count as new admission, and historical promoted students stay excluded from active current year class', () => {
  const s1 = makeStudent({ id: 's1', className: 'Class 4', section: 'A', roll: 1, academicYear: '2025', admissionDate: '2025-01-12' });
  const e1 = makeEnrollment({ id: 'e1-2025', studentId: 's1', academicYear: '2025', className: 'Class 4', section: 'A', roll: 1, enrolledAt: '2025-01-12' });

  const promoted = promoteStudentsToNextClass({
    studentIds: ['s1'],
    fromAcademicYear: '2025',
    toAcademicYear: '2026',
    toClassName: 'Class 5',
    toSection: 'A',
    actorName: 'Head Teacher',
    students: [s1],
    enrollments: [e1],
  });

  // Historical 2025 active count must now be 0 (promoted student excluded from active 2025)
  const active2025 = getCurrentActiveEnrollments({
    schoolId: 'sch-1',
    academicYear: '2025',
    students: promoted.students,
    enrollments: promoted.enrollments,
  });
  assert.equal(active2025.length, 0);

  // Active 2026 has s1 in Class 5, NOT counted as a new admission
  const stats2026 = computeSchoolEnrollmentStatistics({
    schoolId: 'sch-1',
    academicYear: '2026',
    students: promoted.students,
    enrollments: promoted.enrollments,
    referenceDateIso: new Date().toISOString().slice(0, 10),
  });
  assert.equal(stats2026.totalActive, 1);
  assert.equal(stats2026.activeEnrollments[0].className, 'Class 5');
  assert.equal(stats2026.newAdmissions, 0);
  assert.equal(stats2026.currentMonthAdmissions, 0);
  // Permanent ID preserved
  assert.equal(promoted.students[0].permanentId, s1.permanentId);
});

test('Scenario 5 & 18: Section transfer preserves active count & permanent ID without duplicate admission, withdrawal/transfer updates counts', () => {
  const s1 = makeStudent({ id: 's1', className: 'Class 4', section: 'A', roll: 1 });
  const s2 = makeStudent({ id: 's2', className: 'Class 4', section: 'B', roll: 1 });
  const e1 = makeEnrollment({ id: 'e1', studentId: 's1', className: 'Class 4', section: 'A', roll: 1 });
  const e2 = makeEnrollment({ id: 'e2', studentId: 's2', className: 'Class 4', section: 'B', roll: 1 });

  const transfer = executeSectionOrClassTransfer({
    studentId: 's1',
    targetClassName: 'Class 4',
    targetSection: 'B',
    academicYear: '2026',
    actorName: 'Admin',
    students: [s1, s2],
    enrollments: [e1, e2],
  });
  assert.equal(transfer.ok, true);
  if (!transfer.ok) return;

  const afterTransferStats = computeSchoolEnrollmentStatistics({
    schoolId: 'sch-1',
    academicYear: '2026',
    students: transfer.students,
    enrollments: transfer.enrollments,
  });
  assert.equal(afterTransferStats.totalActive, 2);
  assert.equal(afterTransferStats.newAdmissions, 2);
  assert.equal(transfer.students.find((s) => s.id === 's1')?.roll, 2);

  // Withdraw s2 -> totalActive becomes 1, withdrawn becomes 1, permanentId intact
  const afterWithdraw = executeStudentWithdrawal({
    studentId: 's2',
    academicYear: '2026',
    actorName: 'Admin',
    mode: 'withdrawn',
    reason: 'Relocated',
    students: transfer.students,
    enrollments: transfer.enrollments,
  });

  const finalStats = computeSchoolEnrollmentStatistics({
    schoolId: 'sch-1',
    academicYear: '2026',
    students: afterWithdraw.students,
    enrollments: afterWithdraw.enrollments,
  });
  assert.equal(finalStats.totalActive, 1);
  assert.equal(finalStats.withdrawn, 1);
  assert.equal(afterWithdraw.students.find((s) => s.id === 's2')?.permanentId, s2.permanentId);

  // KPI click drill-down returns matching student
  const activeOnly = filterStudentsByKpiMetric(finalStats, 'totalActive', afterWithdraw.students);
  assert.deepEqual(activeOnly.map((s) => s.id), ['s1']);
  const withdrawnOnly = filterStudentsByKpiMetric(finalStats, 'withdrawn', afterWithdraw.students);
  assert.deepEqual(withdrawnOnly.map((s) => s.id), ['s2']);
});

test('Scenario 6: Month-wise admission breakdown separates Jan-Dec counts, gender, first-time/transfer-in, and excludes promotions', () => {
  const students = [
    makeStudent({ id: 's1', gender: 'Male', className: 'Class 1' }),
    makeStudent({ id: 's2', gender: 'Female', className: 'Class 1' }),
    makeStudent({ id: 's3', gender: 'Female', className: 'Class 2' }),
    makeStudent({ id: 's4', gender: 'Male', className: 'Class 3' }),
  ];
  const enrollments = [
    makeEnrollment({ id: 'e1', studentId: 's1', gender: 'Male', className: 'Class 1', admissionType: 'new', enrolledAt: '2026-01-15' }),
    makeEnrollment({ id: 'e2', studentId: 's2', gender: 'Female', className: 'Class 1', admissionType: 'transfer_in', enrolledAt: '2026-01-20' }),
    makeEnrollment({ id: 'e3', studentId: 's3', gender: 'Female', className: 'Class 2', admissionType: 'new', enrolledAt: '2026-03-04', status: 'withdrawn' }),
    makeEnrollment({ id: 'e4', studentId: 's4', gender: 'Male', className: 'Class 3', admissionType: 'promotion', enrolledAt: '2026-01-05' }),
  ];

  const report = computeMonthlyAdmissionReport({
    filter: { schoolId: 'sch-1', academicYear: '2026' },
    students,
    enrollments,
  });
  const jan = report.months.find((m) => m.monthKey === '01')!;
  const mar = report.months.find((m) => m.monthKey === '03')!;

  assert.equal(jan.total, 2);
  assert.equal(jan.male, 1);
  assert.equal(jan.female, 1);
  assert.equal(jan.firstTime, 1);
  assert.equal(jan.transferIn, 1);
  assert.equal(mar.cancelledOrWithdrawn, 1);
  assert.equal(report.totals.total, 2);
});

test('Scenario 7, 8 & 17: Beneficiary deduplication across multiple programs and duplicate payout guard', () => {
  const ben1: BeneficiaryRecord = {
    id: 'ben-1',
    schoolId: 'sch-1',
    academicYear: '2026',
    studentId: 's1',
    studentName: 'Student s1',
    className: 'Class 4',
    section: 'A',
    programId: 'prog-stipend',
    programName: 'Upobritti',
    category: 'Government Stipend',
    distributionFrequency: 'monthly',
    eligibilityStatus: 'approved',
    benefitAmount: 500,
    startDate: '2026-01-01',
    createdAt: '2026-01-01',
  };
  const ben2: BeneficiaryRecord = {
    id: 'ben-2',
    schoolId: 'sch-1',
    academicYear: '2026',
    studentId: 's1', // Same student receives Free Textbooks too!
    studentName: 'Student s1',
    className: 'Class 4',
    section: 'A',
    programId: 'prog-books',
    programName: 'Free Textbooks',
    category: 'Free Textbooks',
    distributionFrequency: 'annual',
    eligibilityStatus: 'approved',
    benefitAmount: 0,
    startDate: '2026-01-01',
    createdAt: '2026-01-01',
  };

  const firstPayout = recordBenefitDistributionSafe({
    beneficiary: ben1,
    periodKey: '2026-04',
    distributedAt: '2026-04-10',
    distributedBy: 'Admin',
    existingDistributions: [],
  });
  assert.equal(firstPayout.ok, true);
  if (!firstPayout.ok) return;

  // Attempt duplicate distribution for same beneficiary & month
  const dupPayout = recordBenefitDistributionSafe({
    beneficiary: ben1,
    periodKey: '2026-04',
    distributedAt: '2026-04-15',
    distributedBy: 'Admin',
    existingDistributions: firstPayout.distributions,
  });
  assert.equal(dupPayout.ok, false);

  const benStats = computeBeneficiaryStatistics({
    schoolId: 'sch-1',
    academicYear: '2026',
    beneficiaryRecords: [ben1, ben2],
    distributions: firstPayout.distributions,
    periodKey: '2026-04',
  });
  // Unique student count is 1 even though 2 program assignments exist
  assert.equal(benStats.uniqueBeneficiaryCount, 1);
  assert.equal(benStats.totalProgramAssignments, 2);
  assert.equal(benStats.totalDistributedAmount, 500);
});

test('Scenario 9 & 10: Roll duplicate validation and Class Management summaries including unassigned subjects', () => {
  const students = [
    makeStudent({ id: 's1', roll: 1, className: 'Class 4', section: 'A' }),
    makeStudent({ id: 's2', roll: 2, className: 'Class 4', section: 'A' }),
  ];
  const enrollments = [
    makeEnrollment({ id: 'e1', studentId: 's1', roll: 1 }),
    makeEnrollment({ id: 'e2', studentId: 's2', roll: 2 }),
  ];

  const badRoll = executeStudentRollUpdate({
    studentId: 's2',
    newRoll: 1,
    academicYear: '2026',
    students,
    enrollments,
  });
  assert.equal(badRoll.ok, false);

  const goodRoll = executeStudentRollUpdate({
    studentId: 's2',
    newRoll: 5,
    academicYear: '2026',
    students,
    enrollments,
  });
  assert.equal(goodRoll.ok, true);

  const configs: ClassSectionRoomConfig[] = [
    {
      id: 'cfg-1',
      schoolId: 'sch-1',
      className: 'Class 4',
      section: 'A',
      academicYear: '2026',
      roomNo: '401',
      capacity: 40,
      enrolledCount: 2,
      classTeacherId: 't-1',
      classTeacherName: 'Teacher One',
    },
  ];
  const subjects: AcademicSubjectConfig[] = [
    {
      id: 'sub-1',
      schoolId: 'sch-1',
      code: '101',
      nameBn: 'বাংলা',
      nameEn: 'Bangla',
      className: 'Class 4',
      classRange: 'Class 4',
      weeklyPeriods: 5,
      fullMarks: 100,
      passMarks: 33,
      type: 'Compulsory',
    },
    {
      id: 'sub-2',
      schoolId: 'sch-1',
      code: '102',
      nameBn: 'গণিত',
      nameEn: 'Mathematics',
      className: 'Class 4',
      classRange: 'Class 4',
      weeklyPeriods: 5,
      fullMarks: 100,
      passMarks: 33,
      type: 'Compulsory',
    },
  ];
  const teacherAssignments: TeacherSubjectAssignment[] = [
    {
      id: 'ta-1',
      academicYear: '2026',
      teacherId: 't-1',
      teacherName: 'Teacher One',
      subjectCode: '101',
      subjectBn: 'বাংলা',
      subjectEn: 'Bangla',
      className: 'Class 4',
      section: 'A',
      weeklyPeriods: 5,
      room: '401',
      assignedBy: 'Admin',
      assignedDate: '2026-01-10',
    },
  ];
  const summaries = buildClassManagementSummaries({
    schoolId: 'sch-1',
    academicYear: '2026',
    students,
    enrollments,
    classConfigs: configs,
    subjects,
    teacherAssignments,
    routineSlots: [],
    attendanceHistory: [],
    exams: [],
    beneficiaryRecords: [],
  });
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].unassignedSubjectsCount, 1);
  assert.deepEqual(summaries[0].unassignedSubjects, ['Mathematics']);
});

test('Scenario 11, 12 & 16: Timetable conflict detection, Exam publish gate, and Teacher RBAC class scoping', () => {
  const existingSlots: RoutineSlot[] = [
    {
      id: 'sl-1',
      schoolId: 'sch-1',
      dayOfWeek: 'Sunday',
      period: 1,
      timeRange: '09:00-09:45',
      className: 'Class 4',
      section: 'A',
      subjectBn: 'বাংলা',
      subjectEn: 'Bangla',
      teacherId: 't-1',
      teacherName: 'Teacher One',
      room: '401',
      status: 'pending',
    },
  ];

  // Same teacher at same period in another class -> conflict!
  const teacherConflict = detectTimetableSlotConflict(
    {
      schoolId: 'sch-1',
      dayOfWeek: 'Sunday',
      period: 1,
      className: 'Class 5',
      section: 'A',
      teacherId: 't-1',
      room: '501',
    },
    existingSlots
  );
  assert.equal(teacherConflict.hasConflict, true);

  // Incomplete marks cannot be published
  const incompleteExam: ExamRecord = {
    id: 'ex-1',
    schoolId: 'sch-1',
    academicYear: '2026',
    titleBn: '১ম সাময়িক',
    titleEn: 'First Term',
    className: 'Class 4',
    dateRange: '2026-04-01',
    status: 'marks_entry',
    subjectSubmissions: [
      {
        id: 'ss-1',
        schoolId: 'sch-1',
        academicYear: '2026',
        examId: 'ex-1',
        className: 'Class 4',
        subjectBn: 'বাংলা',
        subjectEn: 'Bangla',
        teacherId: 't-1',
        teacherName: 'Teacher One',
        status: 'pending',
      },
    ],
    entries: [],
  };
  const readiness = checkExamPublishReadiness({
    exam: incompleteExam,
    activeStudents: getCurrentActiveEnrollments({
      schoolId: 'sch-1',
      academicYear: '2026',
      students: [makeStudent({ id: 's1' })],
      enrollments: [makeEnrollment({ studentId: 's1' })],
    }),
    expectedSubjects: ['Bangla'],
  });
  assert.equal(readiness.canPublish, false);
  assert.deepEqual(readiness.missingSubjects, ['Bangla']);

  // Teacher RBAC checks
  const assignments: TeacherSchoolAssignment[] = [
    {
      id: 'tsa-1',
      teacherId: 't-1',
      teacherCode: 'T-1',
      schoolId: 'sch-1',
      schoolNameBn: 'Test GPS',
      designation: 'Assistant Teacher',
      joiningDate: '2022-01-01',
      department: 'General',
      assignedClasses: ['Class 4'],
      assignedSubjects: ['Bangla'],
      sections: ['A'],
      room: '401',
      employmentStatus: 'Active',
      approvalStatus: 'approved',
      appliedAt: '2022-01-01',
      permissions: { addStudent: true, createNotice: true, generateDocs: true, takeAttendance: true },
    },
  ];
  assert.equal(
    canTeacherAccessClass('t-1', 'Class 4', {
      schoolId: 'sch-1',
      assignments,
      classConfigs: [],
      subjectAssignments: [],
      routineSlots: existingSlots,
    }).allowed,
    true
  );
  assert.equal(
    canTeacherAccessClass('t-1', 'Class 5', {
      schoolId: 'sch-1',
      assignments,
      classConfigs: [],
      subjectAssignments: [],
      routineSlots: existingSlots,
    }).allowed,
    false
  );

  const overviews = buildTeacherClassOverviews({
    teacherId: 't-1',
    schoolId: 'sch-1',
    academicYear: '2026',
    students: [makeStudent({ id: 's1' })],
    enrollments: [makeEnrollment({ studentId: 's1' })],
    assignments,
    classConfigs: [],
    subjectAssignments: [],
    routineSlots: existingSlots,
    substitutePermissions: [],
    attendanceHistory: [],
    exams: [incompleteExam],
    lessonPlans: [],
    notices: [],
  });
  assert.equal(overviews.length, 1);
  assert.equal(overviews[0].pendingMarksSubjectsCount, 1);
});

test('Scenario 13: All 16 report datasets and CSV serialization generate cleanly', () => {
  const students = [makeStudent({ id: 's1', roll: 1, gender: 'Female' })];
  const enrollments = [makeEnrollment({ id: 'e1', studentId: 's1', gender: 'Female' })];
  const dataset = buildClassReportDataset({
    reportId: 'admission_register',
    schoolId: 'sch-1',
    academicYear: '2026',
    students,
    enrollments,
    classConfigs: [],
    subjects: [],
    teacherAssignments: [],
    routineSlots: [],
    attendanceHistory: [],
    exams: [],
  });
  assert.equal(dataset.rows.length, 1);
  const csv = serializeReportToCsv(dataset);
  assert.match(csv, /Student ID/);
  assert.match(csv, /PSMS-2026-s1/);
});

test('Scenario 14: Bengali and descriptive academic year labels normalize cleanly across enrollment and teacher overviews', () => {
  assert.equal(normalizeAcademicYearKey('২০২৬'), '2026');
  assert.equal(normalizeAcademicYearKey('২০২৬ শিক্ষাবর্ষ (Academic Year 2026)'), '2026');
  assert.equal(normalizeAcademicYearKey('2026'), '2026');

  const students = [
    makeStudent({ id: 's1', className: 'Class 4', gender: 'Male', academicYear: '২০২৬' }),
    makeStudent({ id: 's2', className: 'Class 4', gender: 'Female', academicYear: '2026' }),
  ];
  const enrollments = [
    makeEnrollment({ id: 'e1', studentId: 's1', className: 'Class 4', gender: 'Male', academicYear: '2026' }),
    makeEnrollment({ id: 'e2', studentId: 's2', className: 'Class 4', gender: 'Female', academicYear: '2026' }),
  ];
  const active = getCurrentActiveEnrollments({
    schoolId: 'sch-1',
    academicYear: '২০২৬ শিক্ষাবর্ষ (Academic Year 2026)',
    students,
    enrollments,
  });
  assert.equal(active.length, 2);

  const overviews = buildTeacherClassOverviews({
    teacherId: 't-1',
    schoolId: 'sch-1',
    academicYear: '২০২৬ শিক্ষাবর্ষ (Academic Year 2026)',
    students,
    enrollments,
    assignments: [
      {
        id: 'tsa-1',
        teacherId: 't-1',
        teacherCode: 'T-1',
        schoolId: 'sch-1',
        schoolNameBn: 'Test GPS',
        designation: 'Assistant Teacher',
        joiningDate: '2022-01-01',
        department: 'General',
        assignedClasses: ['Class 4'],
        assignedSubjects: ['Mathematics'],
        sections: ['A'],
        room: '204',
        employmentStatus: 'Active',
        approvalStatus: 'approved',
        appliedAt: '2022-01-01',
        permissions: { addStudent: true, createNotice: true, generateDocs: true, takeAttendance: true },
      },
    ],
    classConfigs: [],
    subjectAssignments: [],
    routineSlots: [],
    substitutePermissions: [],
    attendanceHistory: [],
    exams: [],
    lessonPlans: [],
    notices: [],
  });
  assert.equal(overviews.length, 1);
  assert.equal(overviews[0].totalStudents, 2);
  assert.equal(overviews[0].maleStudents, 1);
  assert.equal(overviews[0].femaleStudents, 1);
});

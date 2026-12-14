import type {
  AcademicSubjectConfig,
  BeneficiaryCategory,
  BeneficiaryRecord,
  BenefitDistributionRecord,
  BenefitProgramRecord,
  ClassSectionRoomConfig,
  DailyLessonHomeworkItem,
  ExamRecord,
  MasterRoutineRecord,
  NoticeItem,
  Role,
  RoutineSlot,
  SchoolSubjectRecord,
  StudentAttendanceHistoryEntry,
  StudentEnrollmentRecord,
  StudentRecord,
  SubstitutePermissionRecord,
  TeacherAssignmentHistoryEntry,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSubjectAssignment,
} from '../types';

export type EnrollmentKpiKey =
  | 'totalActive'
  | 'male'
  | 'female'
  | 'newAdmissions'
  | 'firstTimeAdmissions'
  | 'transferInAdmissions'
  | 'currentMonthAdmissions'
  | 'currentYearAdmissions'
  | 'uniqueBeneficiaries'
  | 'receivedBenefits'
  | 'pendingBenefits'
  | 'transferredOut'
  | 'withdrawn';

export interface ActiveEnrollmentView {
  enrollment: StudentEnrollmentRecord;
  student?: StudentRecord;
  studentId: string;
  schoolId: string;
  academicYear: string;
  className: string;
  section: string;
  roll: number;
  gender: 'Male' | 'Female';
  admissionType: 'new' | 'transfer_in' | 'promotion';
  enrolledAt: string;
  isVirtual: boolean;
}

export interface SchoolEnrollmentStatistics {
  schoolId: string;
  academicYear: string;
  referenceDateIso: string;
  totalActive: number;
  male: number;
  female: number;
  newAdmissions: number;
  firstTimeAdmissions: number;
  transferInAdmissions: number;
  currentMonthAdmissions: number;
  currentYearAdmissions: number;
  uniqueBeneficiaries: number;
  receivedBenefits: number;
  pendingBenefits: number;
  transferredOut: number;
  withdrawn: number;
  idsByKpi: Record<EnrollmentKpiKey, string[]>;
  activeEnrollments: ActiveEnrollmentView[];
}

export interface MonthlyAdmissionFilter {
  schoolId: string;
  academicYear: string;
  month?: string; // "01".."12" or "all"
  className?: string;
  section?: string;
  gender?: 'all' | 'Male' | 'Female';
  admissionType?: 'all' | 'new' | 'transfer_in';
}

export interface MonthlyAdmissionRow {
  monthKey: string; // "01".."12"
  monthLabelEn: string;
  monthLabelBn: string;
  total: number;
  male: number;
  female: number;
  firstTime: number;
  transferIn: number;
  cancelledOrWithdrawn: number;
  byClass: Record<string, number>;
  bySection: Record<string, number>;
  studentIds: string[];
}

export interface MonthlyAdmissionReport {
  academicYear: string;
  months: MonthlyAdmissionRow[];
  totals: {
    total: number;
    male: number;
    female: number;
    firstTime: number;
    transferIn: number;
    cancelledOrWithdrawn: number;
  };
  matchingAdmissions: Array<{
    studentId: string;
    studentName: string;
    permanentId?: string;
    className: string;
    section: string;
    roll: number;
    gender: 'Male' | 'Female';
    admissionType: 'new' | 'transfer_in';
    enrolledAt: string;
    monthKey: string;
    status: StudentEnrollmentRecord['status'];
  }>;
}

export interface BeneficiaryStatistics {
  uniqueBeneficiaryCount: number;
  uniqueBeneficiaryStudentIds: string[];
  totalProgramAssignments: number;
  approvedCount: number;
  pendingCount: number;
  suspendedCount: number;
  discontinuedCount: number;
  receivedInPeriodStudentIds: string[];
  pendingInPeriodStudentIds: string[];
  totalDistributedAmount: number;
  totalPendingAmount: number;
  byCategory: Record<
    BeneficiaryCategory,
    {
      uniqueStudents: number;
      assignments: number;
      distributedAmount: number;
    }
  >;
}

export interface ClassManagementSummary {
  schoolId: string;
  academicYear: string;
  className: string;
  sections: string[];
  totalStudents: number;
  maleStudents: number;
  femaleStudents: number;
  newAdmissions: number;
  uniqueBeneficiaries: number;
  sectionBreakdown: Array<{
    section: string;
    total: number;
    male: number;
    female: number;
    roomNo?: string;
    capacity?: number;
    classTeacherId?: string;
    classTeacherName?: string;
  }>;
  classTeachers: Array<{ id: string; name: string; section: string }>;
  subjectTeachersCount: number;
  unassignedSubjectsCount: number;
  unassignedSubjects: string[];
  subjectCount: number;
  timetableSlotCount: number;
  attendanceRatePct: number;
  upcomingExamsCount: number;
  publishedResultsCount: number;
  totalResultsCount: number;
}

export interface TeacherClassOverviewItem {
  className: string;
  schoolId: string;
  academicYear: string;
  sections: string[];
  isClassTeacher: boolean;
  assignedSubjects: string[];
  totalStudents: number;
  maleStudents: number;
  femaleStudents: number;
  todaysClassesCount: number;
  weeklyClassesCount: number;
  pendingAttendanceCount: number;
  pendingMarksSubjectsCount: number;
  upcomingExamsCount: number;
  lessonPlansCount: number;
  recentNoticesCount: number;
}

export type ClassReportId =
  | 'daily_attendance'
  | 'monthly_attendance'
  | 'admission_register'
  | 'monthly_admission'
  | 'section_summary'
  | 'gender_summary'
  | 'subject_performance'
  | 'merit_list'
  | 'fail_list'
  | 'exam_tabulation'
  | 'homework_completion'
  | 'teacher_workload'
  | 'class_comparison'
  | 'promotion_summary'
  | 'dropout_transfer'
  | 'beneficiary_distribution';

export interface ClassReportDataset {
  reportId: ClassReportId;
  titleEn: string;
  titleBn: string;
  columns: Array<{ key: string; labelEn: string; labelBn: string }>;
  rows: Array<Record<string, string | number>>;
}

export const BENEFICIARY_CATEGORIES: BeneficiaryCategory[] = [
  'Government Stipend',
  'Free Textbooks',
  'Educational Materials',
  'Financial Assistance',
  'Special Student Support',
  'Other',
];

const MONTH_META: Array<{ key: string; en: string; bn: string }> = [
  { key: '01', en: 'January', bn: 'জানুয়ারি' },
  { key: '02', en: 'February', bn: 'ফেব্রুয়ারি' },
  { key: '03', en: 'March', bn: 'মার্চ' },
  { key: '04', en: 'April', bn: 'এপ্রিল' },
  { key: '05', en: 'May', bn: 'মে' },
  { key: '06', en: 'June', bn: 'জুন' },
  { key: '07', en: 'July', bn: 'জুলাই' },
  { key: '08', en: 'August', bn: 'আগস্ট' },
  { key: '09', en: 'September', bn: 'সেপ্টেম্বর' },
  { key: '10', en: 'October', bn: 'অক্টোবর' },
  { key: '11', en: 'November', bn: 'নভেম্বর' },
  { key: '12', en: 'December', bn: 'ডিসেম্বর' },
];

const NON_ACTIVE_STUDENT_STATUSES = new Set([
  'withdrawn',
  'deactivated',
  'archived',
  'rejected',
]);

const CLASS_ORDER_MAP: Record<string, number> = {
  'pre-primary': 0,
  'play': 0.1,
  'nursery': 0.2,
  'kg': 0.3,
  'প্রাক-প্রাথমিক': 0,
  'class 1': 1,
  'প্রথম শ্রেণি': 1,
  'class 2': 2,
  'দ্বিতীয় শ্রেণি': 2,
  'দ্বিতীয় শ্রেণি': 2,
  'class 3': 3,
  'তৃতীয় শ্রেণি': 3,
  'তৃতীয় শ্রেণি': 3,
  'class 4': 4,
  'চতুর্থ শ্রেণি': 4,
  'class 5': 5,
  'পঞ্চম শ্রেণি': 5,
  'class 6': 6,
  'ষষ্ঠ শ্রেণি': 6,
  'class 7': 7,
  'সপ্তম শ্রেণি': 7,
  'class 8': 8,
  'অষ্টম শ্রেণি': 8,
  'class 9': 9,
  'নবম শ্রেণি': 9,
  'class 10': 10,
  'দশম শ্রেণি': 10,
  'class 11': 11,
  'একাদশ শ্রেণি': 11,
  'class 12': 12,
  'দ্বাদশ শ্রেণি': 12,
};

export function compareClassNames(a: string, b: string): number {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  const orderA = CLASS_ORDER_MAP[normA] ?? (Number(normA.replace(/\D/g, '')) || 999);
  const orderB = CLASS_ORDER_MAP[normB] ?? (Number(normB.replace(/\D/g, '')) || 999);
  if (orderA !== orderB) return orderA - orderB;
  return a.localeCompare(b);
}

export function normalizeClassNameKey(value?: string): string {
  return (value || '').trim().toLowerCase();
}

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function normalizeAcademicYearKey(value?: string): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  const ascii = raw.replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] ?? ch);
  const yearMatch = ascii.match(/(?:19|20)\d{2}/);
  return yearMatch ? yearMatch[0] : ascii;
}

export function extractYearAndMonth(dateValue?: string): { year: string; month: string } {
  if (!dateValue) return { year: '', month: '' };
  const isoMatch = dateValue.match(/(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (isoMatch) {
    return { year: isoMatch[1], month: isoMatch[2] };
  }
  const parsed = new Date(dateValue);
  if (!Number.isNaN(parsed.getTime())) {
    return {
      year: String(parsed.getUTCFullYear()),
      month: String(parsed.getUTCMonth() + 1).padStart(2, '0'),
    };
  }
  return { year: '', month: '' };
}

function getEnrollmentTimestamp(record: StudentEnrollmentRecord): number {
  const raw = record.updatedAt || record.withdrawnAt || record.releasedAt || record.enrolledAt || '';
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? 0 : ts;
}

export function inferAdmissionType(
  enrollment?: Partial<StudentEnrollmentRecord>,
  student?: StudentRecord
): 'new' | 'transfer_in' | 'promotion' {
  if (enrollment?.admissionType === 'promotion') return 'promotion';
  if (enrollment?.admissionType === 'transfer_in') return 'transfer_in';
  if (enrollment?.admissionType === 'new') return 'new';
  if (enrollment?.previousClassName) return 'promotion';
  if (student?.previousSchoolInfo && !student.previousSchoolInfo.notApplicable && student.previousSchoolInfo.schoolName) {
    return 'transfer_in';
  }
  return 'new';
}

export function getCurrentActiveEnrollments(params: {
  schoolId: string;
  academicYear?: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
}): ActiveEnrollmentView[] {
  const { schoolId, academicYear, students, enrollments } = params;
  const targetYear = normalizeAcademicYearKey(academicYear);
  const studentById = new Map<string, StudentRecord>();
  for (const st of students) {
    studentById.set(st.id, st);
  }

  // Group explicit enrollments per student in the scoped school + year
  const grouped = new Map<string, StudentEnrollmentRecord[]>();
  for (const enr of enrollments) {
    if (schoolId && enr.schoolId !== schoolId) continue;
    const enrYear = normalizeAcademicYearKey(enr.academicYear);
    if (targetYear && enrYear && enrYear !== targetYear) continue;
    const list = grouped.get(enr.studentId) || [];
    list.push(enr);
    grouped.set(enr.studentId, list);
  }

  const activeViews: ActiveEnrollmentView[] = [];
  const seenStudentIds = new Set<string>();

  for (const [studentId, list] of grouped.entries()) {
    const sorted = [...list].sort((a, b) => {
      const aActive = (a.status === 'active' || a.status === 'approved') && a.isCurrent !== false ? 1 : 0;
      const bActive = (b.status === 'active' || b.status === 'approved') && b.isCurrent !== false ? 1 : 0;
      const diffTs = getEnrollmentTimestamp(b) - getEnrollmentTimestamp(a);
      if (diffTs !== 0) return diffTs;
      return bActive - aActive;
    });

    const latest = sorted[0];
    if (!latest) continue;
    const st = studentById.get(studentId);
    const isLatestActive =
      (latest.status === 'active' || latest.status === 'approved') &&
      latest.isCurrent !== false &&
      (!st || (!NON_ACTIVE_STUDENT_STATUSES.has(st.status) && st.enrollmentStatus !== 'released'));

    seenStudentIds.add(studentId);
    if (!isLatestActive) continue;

    activeViews.push({
      enrollment: latest,
      student: st,
      studentId,
      schoolId: latest.schoolId,
      academicYear: latest.academicYear || st?.academicYear || targetYear || String(new Date().getFullYear()),
      className: latest.className || st?.className || '',
      section: latest.section || st?.section || 'A',
      roll: Number(latest.roll ?? st?.roll ?? 0),
      gender:
        latest.gender === 'Female' || (!latest.gender && st?.gender === 'Female')
          ? 'Female'
          : 'Male',
      admissionType: inferAdmissionType(latest, st),
      enrolledAt: latest.enrolledAt || st?.admissionDate || '',
      isVirtual: false,
    });
  }

  // Reconcile legacy/seeded students who don't yet have an explicit enrollment record in (schoolId, targetYear)
  for (const st of students) {
    if (schoolId && st.schoolId !== schoolId) continue;
    if (seenStudentIds.has(st.id)) continue;
    if (NON_ACTIVE_STUDENT_STATUSES.has(st.status)) continue;
    if (st.status !== 'active') continue;
    if (st.enrollmentStatus === 'promoted' || st.enrollmentStatus === 'released') continue;
    const studentYear = normalizeAcademicYearKey(st.academicYear);
    if (targetYear && studentYear && studentYear !== targetYear) continue;

    const resolvedYear = studentYear || targetYear || String(new Date().getFullYear());
    const enrolledAt = st.admissionDate || `${resolvedYear}-01-10`;
    const virtualEnrollment: StudentEnrollmentRecord = {
      id: `virtual-enr-${st.id}-${resolvedYear}`,
      studentId: st.id,
      schoolId: st.schoolId,
      academicYear: resolvedYear,
      className: st.className,
      section: st.section || 'A',
      roll: st.roll,
      status: 'active',
      admissionType: inferAdmissionType(undefined, st),
      gender: st.gender,
      isCurrent: true,
      admittedByRole: 'school_admin',
      enrolledAt,
    };

    activeViews.push({
      enrollment: virtualEnrollment,
      student: st,
      studentId: st.id,
      schoolId: st.schoolId,
      academicYear: resolvedYear,
      className: st.className,
      section: st.section || 'A',
      roll: st.roll,
      gender: st.gender,
      admissionType: virtualEnrollment.admissionType || 'new',
      enrolledAt,
      isVirtual: true,
    });
  }

  return activeViews.sort((a, b) => {
    const c = compareClassNames(a.className, b.className);
    if (c !== 0) return c;
    const s = (a.section || '').localeCompare(b.section || '');
    if (s !== 0) return s;
    return a.roll - b.roll;
  });
}

export function computeSchoolEnrollmentStatistics(params: {
  schoolId: string;
  academicYear: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
  beneficiaryRecords?: BeneficiaryRecord[];
  benefitDistributions?: BenefitDistributionRecord[];
  referenceDateIso?: string;
}): SchoolEnrollmentStatistics {
  const {
    schoolId,
    academicYear,
    students,
    enrollments,
    beneficiaryRecords = [],
    benefitDistributions = [],
    referenceDateIso = new Date().toISOString().slice(0, 10),
  } = params;

  const activeEnrollments = getCurrentActiveEnrollments({
    schoolId,
    academicYear,
    students,
    enrollments,
  });
  const activeIdSet = new Set(activeEnrollments.map((v) => v.studentId));
  const refYM = extractYearAndMonth(referenceDateIso);
  const targetYear = (academicYear || refYM.year).trim();

  const maleIds: string[] = [];
  const femaleIds: string[] = [];
  const newAdmissionIds: string[] = [];
  const firstTimeAdmissionIds: string[] = [];
  const transferInAdmissionIds: string[] = [];
  const currentMonthAdmissionIds: string[] = [];
  const currentYearAdmissionIds: string[] = [];

  for (const item of activeEnrollments) {
    if (item.gender === 'Female') femaleIds.push(item.studentId);
    else maleIds.push(item.studentId);

    const { year: enrolledYear, month: enrolledMonth } = extractYearAndMonth(item.enrolledAt);
    const isPromotion = item.admissionType === 'promotion';
    if (!isPromotion) {
      newAdmissionIds.push(item.studentId);
      if (item.admissionType === 'transfer_in') {
        transferInAdmissionIds.push(item.studentId);
      } else {
        firstTimeAdmissionIds.push(item.studentId);
      }
      if (enrolledYear === targetYear || (!enrolledYear && item.academicYear === targetYear)) {
        currentYearAdmissionIds.push(item.studentId);
      }
      if (enrolledYear === refYM.year && enrolledMonth === refYM.month) {
        currentMonthAdmissionIds.push(item.studentId);
      }
    }
  }

  // Deduplicated unique beneficiary students (active students only)
  const scopedBeneficiaries = beneficiaryRecords.filter(
    (b) => (!schoolId || b.schoolId === schoolId) && (!targetYear || b.academicYear === targetYear)
  );
  const studentsWithAnyExplicitBeneficiary = new Set(
    beneficiaryRecords.filter((b) => !schoolId || b.schoolId === schoolId).map((b) => b.studentId)
  );

  const uniqueBeneficiarySet = new Set<string>();
  const pendingEligibilitySet = new Set<string>();

  for (const b of scopedBeneficiaries) {
    if (!activeIdSet.has(b.studentId)) continue;
    if (b.eligibilityStatus === 'approved') {
      uniqueBeneficiarySet.add(b.studentId);
    } else if (b.eligibilityStatus === 'pending') {
      pendingEligibilitySet.add(b.studentId);
    }
  }

  // Backward-compatibility: include students whose flat stipendStatus is 'approved' only if no BeneficiaryRecord exists for them yet
  for (const v of activeEnrollments) {
    if (
      v.student &&
      !studentsWithAnyExplicitBeneficiary.has(v.studentId) &&
      v.student.stipendStatus === 'approved'
    ) {
      uniqueBeneficiarySet.add(v.studentId);
    } else if (
      v.student &&
      !studentsWithAnyExplicitBeneficiary.has(v.studentId) &&
      v.student.stipendStatus === 'pending'
    ) {
      pendingEligibilitySet.add(v.studentId);
    }
  }

  const receivedBenefitSet = new Set<string>();
  const targetPeriodPrefix = `${refYM.year}-${refYM.month}`;
  const scopedDistributions = benefitDistributions.filter(
    (d) => (!schoolId || d.schoolId === schoolId) && (!targetYear || d.academicYear === targetYear)
  );
  for (const d of scopedDistributions) {
    if (!activeIdSet.has(d.studentId)) continue;
    if (d.distributionStatus === 'received') {
      // Count received if in current month OR annual/one-time/quarterly in current academicYear
      if (!d.periodKey || d.periodKey === targetPeriodPrefix || d.periodKey === targetYear || !/^\d{4}-\d{2}$/.test(d.periodKey)) {
        receivedBenefitSet.add(d.studentId);
      }
    }
  }

  const pendingBenefitSet = new Set<string>();
  for (const sid of uniqueBeneficiarySet) {
    if (!receivedBenefitSet.has(sid)) pendingBenefitSet.add(sid);
  }
  for (const sid of pendingEligibilitySet) {
    if (!receivedBenefitSet.has(sid)) pendingBenefitSet.add(sid);
  }
  for (const d of scopedDistributions) {
    if (activeIdSet.has(d.studentId) && d.distributionStatus === 'pending' && !receivedBenefitSet.has(d.studentId)) {
      pendingBenefitSet.add(d.studentId);
    }
  }

  // Released/Transferred and Withdrawn students for the school/year
  const transferredOutSet = new Set<string>();
  const withdrawnSet = new Set<string>();

  for (const enr of enrollments) {
    if (schoolId && enr.schoolId !== schoolId) continue;
    if (targetYear && enr.academicYear && enr.academicYear !== targetYear) continue;
    if (activeIdSet.has(enr.studentId)) continue;
    if (enr.status === 'released') transferredOutSet.add(enr.studentId);
    if (enr.status === 'withdrawn') withdrawnSet.add(enr.studentId);
  }

  for (const st of students) {
    if (schoolId && st.schoolId !== schoolId) continue;
    if (targetYear && st.academicYear && st.academicYear !== targetYear) continue;
    if (activeIdSet.has(st.id)) continue;
    if (st.enrollmentStatus === 'released') transferredOutSet.add(st.id);
    if (st.status === 'withdrawn') withdrawnSet.add(st.id);
  }

  const totalActiveIds = activeEnrollments.map((v) => v.studentId);
  const uniqueBeneficiaries = Array.from(uniqueBeneficiarySet);
  const receivedBenefits = Array.from(receivedBenefitSet);
  const pendingBenefits = Array.from(pendingBenefitSet);
  const transferredOut = Array.from(transferredOutSet);
  const withdrawn = Array.from(withdrawnSet);

  return {
    schoolId,
    academicYear: targetYear,
    referenceDateIso,
    totalActive: totalActiveIds.length,
    male: maleIds.length,
    female: femaleIds.length,
    newAdmissions: newAdmissionIds.length,
    firstTimeAdmissions: firstTimeAdmissionIds.length,
    transferInAdmissions: transferInAdmissionIds.length,
    currentMonthAdmissions: currentMonthAdmissionIds.length,
    currentYearAdmissions: currentYearAdmissionIds.length,
    uniqueBeneficiaries: uniqueBeneficiaries.length,
    receivedBenefits: receivedBenefits.length,
    pendingBenefits: pendingBenefits.length,
    transferredOut: transferredOut.length,
    withdrawn: withdrawn.length,
    idsByKpi: {
      totalActive: totalActiveIds,
      male: maleIds,
      female: femaleIds,
      newAdmissions: newAdmissionIds,
      firstTimeAdmissions: firstTimeAdmissionIds,
      transferInAdmissions: transferInAdmissionIds,
      currentMonthAdmissions: currentMonthAdmissionIds,
      currentYearAdmissions: currentYearAdmissionIds,
      uniqueBeneficiaries,
      receivedBenefits,
      pendingBenefits,
      transferredOut,
      withdrawn,
    },
    activeEnrollments,
  };
}

export function filterStudentsByKpiMetric(
  stats: SchoolEnrollmentStatistics,
  kpi: EnrollmentKpiKey,
  students: StudentRecord[]
): StudentRecord[] {
  const idSet = new Set(stats.idsByKpi[kpi] || []);
  return students.filter((s) => idSet.has(s.id));
}

export function computeMonthlyAdmissionReport(params: {
  filter: MonthlyAdmissionFilter;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
}): MonthlyAdmissionReport {
  const { filter, students, enrollments } = params;
  const targetYear = normalizeAcademicYearKey(filter.academicYear);
  const studentById = new Map(students.map((s) => [s.id, s]));

  // Build candidate non-promotion admission events (include active, withdrawn, released, rejected for accurate monthly log,
  // but exclude internal promotion & duplicate entries for the same student+year)
  const byStudent = new Map<string, StudentEnrollmentRecord>();
  const studentsWithExplicitEnrollment = new Set<string>();
  for (const enr of enrollments) {
    if (filter.schoolId && enr.schoolId !== filter.schoolId) continue;
    const enrYear = normalizeAcademicYearKey(enr.academicYear);
    if (targetYear && enrYear && enrYear !== targetYear) continue;
    studentsWithExplicitEnrollment.add(enr.studentId);
    const admType = inferAdmissionType(enr, studentById.get(enr.studentId));
    if (admType === 'promotion') continue;
    const existing = byStudent.get(enr.studentId);
    if (!existing || getEnrollmentTimestamp(enr) >= getEnrollmentTimestamp(existing)) {
      byStudent.set(enr.studentId, enr);
    }
  }

  // Add legacy/virtual students without explicit enrollments
  for (const st of students) {
    if (filter.schoolId && st.schoolId !== filter.schoolId) continue;
    if (studentsWithExplicitEnrollment.has(st.id) || byStudent.has(st.id)) continue;
    const stYear = normalizeAcademicYearKey(st.academicYear);
    if (targetYear && stYear && stYear !== targetYear) continue;
    const admType = inferAdmissionType(undefined, st);
    if (admType === 'promotion') continue;
    const enrolledAt = st.admissionDate || `${targetYear || filter.academicYear}-01-10`;
    byStudent.set(st.id, {
      id: `virtual-adm-${st.id}`,
      studentId: st.id,
      schoolId: st.schoolId,
      academicYear: stYear || targetYear || filter.academicYear,
      className: st.className,
      section: st.section || 'A',
      roll: st.roll,
      status: st.status === 'withdrawn' ? 'withdrawn' : st.status === 'rejected' ? 'rejected' : 'active',
      admissionType: admType,
      gender: st.gender,
      isCurrent: st.status === 'active',
      admittedByRole: 'school_admin',
      enrolledAt,
    });
  }

  const rowsByMonth = new Map<string, MonthlyAdmissionRow>();
  for (const m of MONTH_META) {
    rowsByMonth.set(m.key, {
      monthKey: m.key,
      monthLabelEn: m.en,
      monthLabelBn: m.bn,
      total: 0,
      male: 0,
      female: 0,
      firstTime: 0,
      transferIn: 0,
      cancelledOrWithdrawn: 0,
      byClass: {},
      bySection: {},
      studentIds: [],
    });
  }

  const matchingAdmissions: MonthlyAdmissionReport['matchingAdmissions'] = [];
  const totals = {
    total: 0,
    male: 0,
    female: 0,
    firstTime: 0,
    transferIn: 0,
    cancelledOrWithdrawn: 0,
  };

  for (const enr of byStudent.values()) {
    const st = studentById.get(enr.studentId);
    const gender: 'Male' | 'Female' =
      enr.gender === 'Female' || (!enr.gender && st?.gender === 'Female') ? 'Female' : 'Male';
    const admType = inferAdmissionType(enr, st);
    if (admType === 'promotion') continue;

    const enrolledAt = enr.enrolledAt || st?.admissionDate || `${targetYear || filter.academicYear}-01-10`;
    const { year, month } = extractYearAndMonth(enrolledAt);
    if (year && targetYear && normalizeAcademicYearKey(year) !== targetYear) continue;
    const monthKey = month || '01';

    if (filter.month && filter.month !== 'all' && monthKey !== filter.month) continue;
    if (filter.className && filter.className !== 'all' && enr.className !== filter.className) continue;
    if (filter.section && filter.section !== 'all' && (enr.section || 'A') !== filter.section) continue;
    if (filter.gender && filter.gender !== 'all' && gender !== filter.gender) continue;
    if (filter.admissionType && filter.admissionType !== 'all' && admType !== filter.admissionType) continue;

    const row = rowsByMonth.get(monthKey);
    if (!row) continue;

    const isCancelled = enr.status === 'withdrawn' || enr.status === 'rejected';
    if (isCancelled) {
      row.cancelledOrWithdrawn += 1;
      totals.cancelledOrWithdrawn += 1;
    } else {
      row.total += 1;
      totals.total += 1;
      if (gender === 'Female') {
        row.female += 1;
        totals.female += 1;
      } else {
        row.male += 1;
        totals.male += 1;
      }
      if (admType === 'transfer_in') {
        row.transferIn += 1;
        totals.transferIn += 1;
      } else {
        row.firstTime += 1;
        totals.firstTime += 1;
      }
      row.byClass[enr.className] = (row.byClass[enr.className] || 0) + 1;
      const secKey = `${enr.className}-${enr.section || 'A'}`;
      row.bySection[secKey] = (row.bySection[secKey] || 0) + 1;
    }

    row.studentIds.push(enr.studentId);
    matchingAdmissions.push({
      studentId: enr.studentId,
      studentName: st?.nameEn || st?.nameBn || enr.studentId,
      permanentId: st?.permanentId,
      className: enr.className,
      section: enr.section || 'A',
      roll: Number(enr.roll ?? st?.roll ?? 0),
      gender,
      admissionType: admType,
      enrolledAt,
      monthKey,
      status: enr.status,
    });
  }

  return {
    academicYear: filter.academicYear,
    months: MONTH_META.map((m) => rowsByMonth.get(m.key)!),
    totals,
    matchingAdmissions: matchingAdmissions.sort((a, b) => a.enrolledAt.localeCompare(b.enrolledAt)),
  };
}

export function computeBeneficiaryStatistics(params: {
  schoolId: string;
  academicYear: string;
  beneficiaryRecords: BeneficiaryRecord[];
  distributions: BenefitDistributionRecord[];
  periodKey?: string;
  className?: string;
  category?: BeneficiaryCategory | 'all';
}): BeneficiaryStatistics {
  const {
    schoolId,
    academicYear,
    beneficiaryRecords,
    distributions,
    periodKey,
    className,
    category,
  } = params;

  const targetYear = normalizeAcademicYearKey(academicYear);

  const filteredBeneficiaries = beneficiaryRecords.filter((b) => {
    if (schoolId && b.schoolId !== schoolId) return false;
    const bYear = normalizeAcademicYearKey(b.academicYear);
    if (targetYear && bYear && bYear !== targetYear) return false;
    if (className && className !== 'all' && b.className !== className) return false;
    if (category && category !== 'all' && b.category !== category) return false;
    return true;
  });

  const filteredDistributions = distributions.filter((d) => {
    if (schoolId && d.schoolId !== schoolId) return false;
    const dYear = normalizeAcademicYearKey(d.academicYear);
    if (targetYear && dYear && dYear !== targetYear) return false;
    if (className && className !== 'all' && d.className !== className) return false;
    if (category && category !== 'all' && d.category !== category) return false;
    if (periodKey && periodKey !== 'all' && d.periodKey !== periodKey) return false;
    return true;
  });

  const uniqueApprovedStudentIds = new Set<string>();
  const categoryStudents = new Map<BeneficiaryCategory, Set<string>>();
  const byCategory = {} as BeneficiaryStatistics['byCategory'];
  for (const cat of BENEFICIARY_CATEGORIES) {
    categoryStudents.set(cat, new Set());
    byCategory[cat] = { uniqueStudents: 0, assignments: 0, distributedAmount: 0 };
  }

  let approvedCount = 0;
  let pendingCount = 0;
  let suspendedCount = 0;
  let discontinuedCount = 0;

  for (const b of filteredBeneficiaries) {
    if (b.eligibilityStatus === 'approved') {
      approvedCount += 1;
      uniqueApprovedStudentIds.add(b.studentId);
    } else if (b.eligibilityStatus === 'pending') {
      pendingCount += 1;
    } else if (b.eligibilityStatus === 'suspended') {
      suspendedCount += 1;
    } else if (b.eligibilityStatus === 'discontinued') {
      discontinuedCount += 1;
    }

    const catBucket = byCategory[b.category] || byCategory.Other;
    catBucket.assignments += 1;
    if (b.eligibilityStatus === 'approved') {
      (categoryStudents.get(b.category) || categoryStudents.get('Other')!).add(b.studentId);
    }
  }

  const receivedSet = new Set<string>();
  const pendingDistSet = new Set<string>();
  let totalDistributedAmount = 0;
  let totalPendingAmount = 0;

  for (const d of filteredDistributions) {
    if (d.distributionStatus === 'received') {
      receivedSet.add(d.studentId);
      totalDistributedAmount += Number(d.amount || 0);
      const catBucket = byCategory[d.category] || byCategory.Other;
      catBucket.distributedAmount += Number(d.amount || 0);
    } else if (d.distributionStatus === 'pending') {
      pendingDistSet.add(d.studentId);
      totalPendingAmount += Number(d.amount || 0);
    }
  }

  for (const b of filteredBeneficiaries) {
    if (b.eligibilityStatus === 'approved' && !receivedSet.has(b.studentId)) {
      pendingDistSet.add(b.studentId);
      if (!filteredDistributions.some((d) => d.beneficiaryId === b.id && d.distributionStatus === 'pending')) {
        totalPendingAmount += Number(b.benefitAmount || 0);
      }
    }
  }

  for (const cat of BENEFICIARY_CATEGORIES) {
    byCategory[cat].uniqueStudents = (categoryStudents.get(cat) || new Set()).size;
  }

  return {
    uniqueBeneficiaryCount: uniqueApprovedStudentIds.size,
    uniqueBeneficiaryStudentIds: Array.from(uniqueApprovedStudentIds),
    totalProgramAssignments: filteredBeneficiaries.length,
    approvedCount,
    pendingCount,
    suspendedCount,
    discontinuedCount,
    receivedInPeriodStudentIds: Array.from(receivedSet),
    pendingInPeriodStudentIds: Array.from(pendingDistSet).filter((id) => !receivedSet.has(id)),
    totalDistributedAmount,
    totalPendingAmount,
    byCategory,
  };
}

export function validateBenefitDistribution(params: {
  beneficiary: BeneficiaryRecord;
  periodKey: string;
  existingDistributions: BenefitDistributionRecord[];
  distributedAt?: string;
}): { ok: true } | { ok: false; reasonBn: string; reasonEn: string } {
  const { beneficiary, periodKey, existingDistributions, distributedAt } = params;
  if (beneficiary.eligibilityStatus !== 'approved') {
    return {
      ok: false,
      reasonBn: 'শুধুমাত্র অনুমোদিত (Approved) সুবিধাভোগী শিক্ষার্থীর জন্য বিতরণ রেকর্ড করা যাবে।',
      reasonEn: 'Only approved beneficiary students can receive benefit distributions.',
    };
  }
  const normalizedPeriod = periodKey.trim();
  if (!normalizedPeriod) {
    return {
      ok: false,
      reasonBn: 'বিতরণের সময়কাল (Period) নির্বাচন করুন।',
      reasonEn: 'Distribution period is required.',
    };
  }
  const checkDate = (distributedAt || new Date().toISOString().slice(0, 10)).slice(0, 10);
  if (beneficiary.startDate && checkDate < beneficiary.startDate.slice(0, 10)) {
    return {
      ok: false,
      reasonBn: 'সুবিধাভোগীর শুরুর তারিখের আগে বিতরণ করা যাবে না।',
      reasonEn: 'Distribution date cannot be before beneficiary start date.',
    };
  }
  if (beneficiary.endDate && checkDate > beneficiary.endDate.slice(0, 10)) {
    return {
      ok: false,
      reasonBn: 'সুবিধাভোগীর মেয়াদ শেষ হওয়ার পরে বিতরণ করা যাবে না।',
      reasonEn: 'Distribution date exceeds beneficiary end date.',
    };
  }

  const duplicate = existingDistributions.find(
    (d) =>
      d.beneficiaryId === beneficiary.id &&
      d.periodKey.trim().toLowerCase() === normalizedPeriod.toLowerCase() &&
      d.distributionStatus !== 'cancelled'
  );
  if (duplicate) {
    return {
      ok: false,
      reasonBn: `${normalizedPeriod} সময়কালের জন্য এই শিক্ষার্থীর সুবিধা ইতিমধ্যে বিতরণ করা হয়েছে।`,
      reasonEn: `Benefit for ${normalizedPeriod} has already been recorded for this beneficiary.`,
    };
  }
  return { ok: true };
}

export function recordBenefitDistributionSafe(params: {
  beneficiary: BeneficiaryRecord;
  program?: BenefitProgramRecord;
  periodKey: string;
  amount?: number;
  itemQuantity?: number;
  distributedAt?: string;
  distributedBy: string;
  remarks?: string;
  existingDistributions: BenefitDistributionRecord[];
}):
  | { ok: true; record: BenefitDistributionRecord; distributions: BenefitDistributionRecord[] }
  | { ok: false; reasonBn: string; reasonEn: string } {
  const validation = validateBenefitDistribution({
    beneficiary: params.beneficiary,
    periodKey: params.periodKey,
    existingDistributions: params.existingDistributions,
    distributedAt: params.distributedAt,
  });
  if (!validation.ok) return validation;

  const distributedAt = params.distributedAt || new Date().toISOString().slice(0, 10);
  const { month } = extractYearAndMonth(params.periodKey) || extractYearAndMonth(distributedAt);
  const record: BenefitDistributionRecord = {
    id: `bdist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    schoolId: params.beneficiary.schoolId,
    academicYear: params.beneficiary.academicYear,
    beneficiaryId: params.beneficiary.id,
    studentId: params.beneficiary.studentId,
    studentName: params.beneficiary.studentName,
    className: params.beneficiary.className,
    section: params.beneficiary.section,
    programId: params.beneficiary.programId,
    programName: params.program?.nameEn || params.beneficiary.programName,
    category: params.beneficiary.category,
    periodKey: params.periodKey.trim(),
    monthKey: month || extractYearAndMonth(distributedAt).month || undefined,
    amount: Number(params.amount ?? params.beneficiary.benefitAmount ?? 0),
    itemQuantity: params.itemQuantity,
    distributionStatus: 'received',
    distributedAt,
    distributedBy: params.distributedBy,
    remarks: params.remarks,
  };
  return {
    ok: true,
    record,
    distributions: [record, ...params.existingDistributions],
  };
}

export function buildClassManagementSummaries(params: {
  schoolId: string;
  academicYear: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
  classConfigs: ClassSectionRoomConfig[];
  subjects: AcademicSubjectConfig[];
  schoolSubjects?: SchoolSubjectRecord[];
  teacherAssignments: TeacherSubjectAssignment[];
  routineSlots: RoutineSlot[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  exams: ExamRecord[];
  beneficiaryRecords: BeneficiaryRecord[];
}): ClassManagementSummary[] {
  const {
    schoolId,
    academicYear,
    students,
    enrollments,
    classConfigs,
    subjects,
    schoolSubjects = [],
    teacherAssignments,
    routineSlots,
    attendanceHistory,
    exams,
    beneficiaryRecords,
  } = params;

  const activeViews = getCurrentActiveEnrollments({
    schoolId,
    academicYear,
    students,
    enrollments,
  });

  const classSet = new Set<string>();
  const scopedConfigs = classConfigs.filter(
    (c) =>
      (!schoolId || !c.schoolId || c.schoolId === schoolId) &&
      (!academicYear || !c.academicYear || c.academicYear === academicYear) &&
      c.status !== 'archived'
  );
  for (const c of scopedConfigs) classSet.add(c.className);
  for (const v of activeViews) if (v.className) classSet.add(v.className);

  const attendanceByStudent = new Map<string, { present: number; total: number }>();
  for (const att of attendanceHistory) {
    if (schoolId && att.schoolId !== schoolId) continue;
    const prev = attendanceByStudent.get(att.studentId) || { present: 0, total: 0 };
    prev.total += 1;
    if (att.status === 'present' || att.status === 'late') prev.present += 1;
    attendanceByStudent.set(att.studentId, prev);
  }

  const beneficiaryStudentSet = new Set(
    beneficiaryRecords
      .filter(
        (b) =>
          (!schoolId || b.schoolId === schoolId) &&
          (!academicYear || b.academicYear === academicYear) &&
          b.eligibilityStatus === 'approved'
      )
      .map((b) => b.studentId)
  );

  const summaries: ClassManagementSummary[] = [];
  for (const className of Array.from(classSet).sort(compareClassNames)) {
    const classStudents = activeViews.filter((v) => v.className === className);
    const configsForClass = scopedConfigs.filter((c) => c.className === className);
    const sectionNames = new Set<string>(['A']);
    for (const c of configsForClass) sectionNames.add(c.section || 'A');
    for (const v of classStudents) sectionNames.add(v.section || 'A');
    if (configsForClass.length > 0 && !configsForClass.some((c) => c.section === 'A') && !classStudents.some((v) => v.section === 'A')) {
      sectionNames.delete('A');
    }

    const sectionBreakdown = Array.from(sectionNames)
      .sort()
      .map((sec) => {
        const cfg = configsForClass.find((c) => (c.section || 'A') === sec);
        const secStudents = classStudents.filter((v) => (v.section || 'A') === sec);
        const male = secStudents.filter((v) => v.gender !== 'Female').length;
        const female = secStudents.filter((v) => v.gender === 'Female').length;
        return {
          section: sec,
          total: secStudents.length,
          male,
          female,
          roomNo: cfg?.roomNo,
          capacity: cfg?.capacity,
          classTeacherId: cfg?.classTeacherId,
          classTeacherName: cfg?.classTeacherName,
        };
      });

    const classTeachers = sectionBreakdown
      .filter((s) => s.classTeacherId || s.classTeacherName)
      .map((s) => ({
        id: s.classTeacherId || '',
        name: s.classTeacherName || '',
        section: s.section,
      }));

    // Subjects for this class
    const classSchoolSubjects = schoolSubjects.filter(
      (s) =>
        (!schoolId || s.schoolId === schoolId) &&
        (!academicYear || s.academicYear === academicYear) &&
        s.className === className &&
        s.status === 'active'
    );
    const matchingAcademicSubjects = subjects.filter(
      (s) =>
        (!schoolId || !s.schoolId || s.schoolId === schoolId) &&
        s.status !== 'archived' &&
        (s.className === className || (s.classRange || '').toLowerCase().includes(className.toLowerCase()))
    );
    const subjectNames = new Set<string>();
    for (const s of classSchoolSubjects) subjectNames.add(s.nameEn || s.nameBn);
    if (subjectNames.size === 0) {
      for (const s of matchingAcademicSubjects) subjectNames.add(s.nameEn || s.nameBn);
    }

    const classAssignments = teacherAssignments.filter(
      (a) => a.className === className && (!academicYear || !a.academicYear || a.academicYear === academicYear)
    );
    const classSlots = routineSlots.filter(
      (sl) => sl.className === className && (!schoolId || !sl.schoolId || sl.schoolId === schoolId)
    );

    const assignedTeacherIds = new Set<string>();
    const assignedSubjectKeys = new Set<string>();
    for (const a of classAssignments) {
      if (a.teacherId) assignedTeacherIds.add(a.teacherId);
      assignedSubjectKeys.add(normalizeClassNameKey(a.subjectEn || a.subjectBn));
    }
    for (const sl of classSlots) {
      if (sl.teacherId) assignedTeacherIds.add(sl.teacherId);
      assignedSubjectKeys.add(normalizeClassNameKey(sl.subjectEn || sl.subjectBn));
    }

    const unassignedSubjects = Array.from(subjectNames).filter(
      (subName) => !assignedSubjectKeys.has(normalizeClassNameKey(subName))
    );

    let attPresent = 0;
    let attTotal = 0;
    for (const st of classStudents) {
      const rec = attendanceByStudent.get(st.studentId);
      if (rec && rec.total > 0) {
        attPresent += rec.present;
        attTotal += rec.total;
      } else if (typeof st.student?.attendancePct === 'number') {
        attPresent += st.student.attendancePct;
        attTotal += 100;
      }
    }

    const classExams = exams.filter(
      (ex) =>
        ex.className === className &&
        (!schoolId || !ex.schoolId || ex.schoolId === schoolId) &&
        (!academicYear || !ex.academicYear || ex.academicYear === academicYear)
    );
    const upcomingExamsCount = classExams.filter(
      (ex) => ex.status === 'scheduled' || ex.status === 'draft' || ex.status === 'marks_entry'
    ).length;
    const publishedResultsCount = classExams.filter(
      (ex) => ex.status === 'published' || ex.centralPublished
    ).length;

    const maleStudents = classStudents.filter((v) => v.gender !== 'Female').length;
    const femaleStudents = classStudents.filter((v) => v.gender === 'Female').length;
    const newAdmissions = classStudents.filter((v) => v.admissionType !== 'promotion').length;
    const uniqueBeneficiaries = classStudents.filter(
      (v) =>
        beneficiaryStudentSet.has(v.studentId) ||
        (!beneficiaryRecords.some((b) => b.studentId === v.studentId) && v.student?.stipendStatus === 'approved')
    ).length;

    summaries.push({
      schoolId,
      academicYear,
      className,
      sections: Array.from(sectionNames).sort(),
      totalStudents: classStudents.length,
      maleStudents,
      femaleStudents,
      newAdmissions,
      uniqueBeneficiaries,
      sectionBreakdown,
      classTeachers,
      subjectTeachersCount: assignedTeacherIds.size,
      unassignedSubjectsCount: unassignedSubjects.length,
      unassignedSubjects,
      subjectCount: subjectNames.size,
      timetableSlotCount: classSlots.length,
      attendanceRatePct: attTotal > 0 ? Math.round((attPresent / attTotal) * 100) : 0,
      upcomingExamsCount,
      publishedResultsCount,
      totalResultsCount: classExams.length,
    });
  }

  return summaries;
}

export function executeStudentRollUpdate(params: {
  studentId: string;
  newRoll: number;
  academicYear: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
}):
  | { ok: true; students: StudentRecord[]; enrollments: StudentEnrollmentRecord[] }
  | { ok: false; errorBn: string; errorEn: string } {
  const { studentId, newRoll, academicYear, students, enrollments } = params;
  const targetStudent = students.find((s) => s.id === studentId);
  if (!targetStudent) {
    return {
      ok: false,
      errorBn: 'শিক্ষার্থী পাওয়া যায়নি।',
      errorEn: 'Student record not found.',
    };
  }
  if (!Number.isInteger(newRoll) || newRoll <= 0) {
    return {
      ok: false,
      errorBn: 'রোল নম্বর অবশ্যই একটি ধনাত্মক পূর্ণসংখ্যা হতে হবে।',
      errorEn: 'Roll number must be a positive integer.',
    };
  }

  const active = getCurrentActiveEnrollments({
    schoolId: targetStudent.schoolId,
    academicYear,
    students,
    enrollments,
  });
  const targetView = active.find((v) => v.studentId === studentId);
  const className = targetView?.className || targetStudent.className;
  const section = targetView?.section || targetStudent.section || 'A';

  const conflict = active.find(
    (v) =>
      v.studentId !== studentId &&
      v.className === className &&
      (v.section || 'A') === section &&
      v.roll === newRoll
  );
  if (conflict) {
    return {
      ok: false,
      errorBn: `${className} (${section}) শ্রেণিতে রোল নম্বর ${newRoll} ইতিমধ্যে ${conflict.student?.nameBn || conflict.student?.nameEn || 'অন্য শিক্ষার্থীর'} জন্য বরাদ্দ রয়েছে।`,
      errorEn: `Roll ${newRoll} is already assigned to ${conflict.student?.nameEn || 'another student'} in ${className} (${section}).`,
    };
  }

  const nowIso = new Date().toISOString();
  const nextStudents = students.map((s) => (s.id === studentId ? { ...s, roll: newRoll } : s));
  const nextEnrollments = enrollments.map((e) =>
    e.studentId === studentId &&
    e.schoolId === targetStudent.schoolId &&
    (!academicYear || e.academicYear === academicYear) &&
    (e.status === 'active' || e.status === 'approved') &&
    e.isCurrent !== false
      ? { ...e, roll: newRoll, updatedAt: nowIso }
      : e
  );
  return { ok: true, students: nextStudents, enrollments: nextEnrollments };
}

export function executeSectionOrClassTransfer(params: {
  studentId: string;
  targetClassName: string;
  targetSection: string;
  targetRoll?: number;
  academicYear: string;
  actorName: string;
  reason?: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
}):
  | { ok: true; students: StudentRecord[]; enrollments: StudentEnrollmentRecord[] }
  | { ok: false; errorBn: string; errorEn: string } {
  const {
    studentId,
    targetClassName,
    targetSection,
    targetRoll,
    academicYear,
    actorName,
    reason,
    students,
    enrollments,
  } = params;

  const targetStudent = students.find((s) => s.id === studentId);
  if (!targetStudent) {
    return { ok: false, errorBn: 'শিক্ষার্থী পাওয়া যায়নি।', errorEn: 'Student not found.' };
  }

  const active = getCurrentActiveEnrollments({
    schoolId: targetStudent.schoolId,
    academicYear,
    students,
    enrollments,
  });

  const maxTargetRoll = active
    .filter((v) => v.className === targetClassName && (v.section || 'A') === targetSection)
    .reduce((max, v) => Math.max(max, v.roll || 0), 0);
  const resolvedRoll = targetRoll && targetRoll > 0 ? targetRoll : maxTargetRoll + 1;

  const conflict = active.find(
    (v) =>
      v.studentId !== studentId &&
      v.className === targetClassName &&
      (v.section || 'A') === targetSection &&
      v.roll === resolvedRoll
  );
  if (conflict) {
    return {
      ok: false,
      errorBn: `লক্ষ্য সেকশন ${targetClassName} (${targetSection})-এ রোল ${resolvedRoll} ইতিমধ্যে ব্যবহৃত হচ্ছে।`,
      errorEn: `Roll ${resolvedRoll} is already taken in ${targetClassName} (${targetSection}).`,
    };
  }

  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const prevClass = targetStudent.className;
  const prevSection = targetStudent.section || 'A';

  const nextStudents = students.map((s) =>
    s.id === studentId
      ? {
          ...s,
          className: targetClassName,
          section: targetSection,
          roll: resolvedRoll,
          admissionHistory: [
            ...(s.admissionHistory || []),
            `${todayIso}: Transfer ${prevClass} (${prevSection}) -> ${targetClassName} (${targetSection}), Roll ${resolvedRoll}${reason ? ` (${reason})` : ''}`,
          ],
          approvalHistory: [
            ...(s.approvalHistory || []),
            {
              id: `tr-hist-${Date.now()}`,
              date: todayIso,
              actor: actorName,
              category: 'profile_edit' as const,
              actionTitleBn: 'শ্রেণি/শাখা পরিবর্তন',
              actionTitleEn: 'Class / Section Transfer',
              fromValue: `${prevClass} (${prevSection})`,
              toValue: `${targetClassName} (${targetSection}), Roll ${resolvedRoll}`,
              decision: 'completed' as const,
              note: reason,
            },
          ],
        }
      : s
  );

  let updatedExisting = false;
  const nextEnrollments = enrollments.map((e) => {
    if (
      e.studentId === studentId &&
      e.schoolId === targetStudent.schoolId &&
      (!academicYear || e.academicYear === academicYear) &&
      (e.status === 'active' || e.status === 'approved') &&
      e.isCurrent !== false
    ) {
      updatedExisting = true;
      return {
        ...e,
        className: targetClassName,
        section: targetSection,
        roll: resolvedRoll,
        previousClassName: prevClass,
        previousSection: prevSection,
        // Crucially preserve admissionType so section/class transfer never inflates new admissions
        admissionType: e.admissionType || inferAdmissionType(e, targetStudent),
        updatedAt: nowIso,
      };
    }
    return e;
  });

  if (!updatedExisting) {
    nextEnrollments.push({
      id: `enr-${studentId}-${academicYear}-${Date.now()}`,
      studentId,
      schoolId: targetStudent.schoolId,
      academicYear,
      className: targetClassName,
      section: targetSection,
      roll: resolvedRoll,
      status: 'active',
      admissionType: inferAdmissionType(undefined, targetStudent),
      gender: targetStudent.gender,
      isCurrent: true,
      previousClassName: prevClass,
      previousSection: prevSection,
      admittedByRole: 'school_admin',
      admittedByName: actorName,
      enrolledAt: targetStudent.admissionDate || `${academicYear}-01-10`,
      updatedAt: nowIso,
    });
  }

  return { ok: true, students: nextStudents, enrollments: nextEnrollments };
}

export function executeStudentWithdrawal(params: {
  studentId: string;
  academicYear: string;
  actorName: string;
  mode: 'withdrawn' | 'released';
  reason?: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
}): { students: StudentRecord[]; enrollments: StudentEnrollmentRecord[] } {
  const { studentId, academicYear, actorName, mode, reason, students, enrollments } = params;
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);

  const nextStudents = students.map((s) => {
    if (s.id !== studentId) return s;
    return {
      ...s,
      status: mode === 'withdrawn' ? ('withdrawn' as const) : ('archived' as const),
      enrollmentStatus: mode === 'released' ? ('released' as const) : s.enrollmentStatus,
      deactivationReason: reason || s.deactivationReason,
      admissionHistory: [
        ...(s.admissionHistory || []),
        `${todayIso}: ${mode === 'released' ? 'School Transfer Release' : 'Student Withdrawal'}${reason ? ` - ${reason}` : ''}`,
      ],
      approvalHistory: [
        ...(s.approvalHistory || []),
        {
          id: `wd-hist-${Date.now()}`,
          date: todayIso,
          actor: actorName,
          category: 'status_change' as const,
          actionTitleBn: mode === 'released' ? 'ছাড়পত্র / ট্রান্সফার' : 'ভর্তি বাতিল / প্রত্যাহার',
          actionTitleEn: mode === 'released' ? 'School Transfer Release' : 'Student Withdrawal',
          fromValue: 'active',
          toValue: mode,
          decision: 'completed' as const,
          note: reason,
        },
      ],
    };
  });

  const targetStudent = students.find((s) => s.id === studentId);
  let touchedEnrollment = false;
  const nextEnrollments = enrollments.map((e) => {
    if (
      e.studentId === studentId &&
      (!academicYear || !e.academicYear || e.academicYear === academicYear) &&
      (e.status === 'active' || e.status === 'approved') &&
      e.isCurrent !== false
    ) {
      touchedEnrollment = true;
      return {
        ...e,
        status: mode,
        isCurrent: false,
        withdrawnAt: mode === 'withdrawn' ? todayIso : e.withdrawnAt,
        releasedAt: mode === 'released' ? todayIso : e.releasedAt,
        updatedAt: nowIso,
      };
    }
    return e;
  });

  if (!touchedEnrollment && targetStudent) {
    nextEnrollments.push({
      id: `enr-wd-${studentId}-${Date.now()}`,
      studentId,
      schoolId: targetStudent.schoolId,
      academicYear: academicYear || targetStudent.academicYear || todayIso.slice(0, 4),
      className: targetStudent.className,
      section: targetStudent.section || 'A',
      roll: targetStudent.roll,
      status: mode,
      admissionType: inferAdmissionType(undefined, targetStudent),
      gender: targetStudent.gender,
      isCurrent: false,
      withdrawnAt: mode === 'withdrawn' ? todayIso : undefined,
      releasedAt: mode === 'released' ? todayIso : undefined,
      admittedByRole: 'school_admin',
      admittedByName: actorName,
      enrolledAt: targetStudent.admissionDate || `${academicYear}-01-10`,
      updatedAt: nowIso,
    });
  }

  return { students: nextStudents, enrollments: nextEnrollments };
}

export function promoteStudentsToNextClass(params: {
  studentIds: string[];
  fromAcademicYear: string;
  toAcademicYear: string;
  toClassName: string;
  toSection?: string;
  actorName: string;
  actorRole?: Role;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
}): { students: StudentRecord[]; enrollments: StudentEnrollmentRecord[] } {
  const {
    studentIds,
    fromAcademicYear,
    toAcademicYear,
    toClassName,
    toSection = 'A',
    actorName,
    actorRole = 'school_admin',
    students,
    enrollments,
  } = params;

  const targetIdSet = new Set(studentIds);
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);

  // Determine starting roll in destination class/section/year
  const existingTargetActive = enrollments.filter(
    (e) =>
      e.academicYear === toAcademicYear &&
      e.className === toClassName &&
      (e.section || 'A') === toSection &&
      (e.status === 'active' || e.status === 'approved') &&
      e.isCurrent !== false
  );
  let nextRoll = existingTargetActive.reduce((max, e) => Math.max(max, e.roll || 0), 0) + 1;

  // Mark previous active enrollments for promoted students as 'promoted' & isCurrent: false
  const nextEnrollments: StudentEnrollmentRecord[] = enrollments.map((e) => {
    if (
      targetIdSet.has(e.studentId) &&
      (!fromAcademicYear || e.academicYear === fromAcademicYear) &&
      (e.status === 'active' || e.status === 'approved') &&
      e.isCurrent !== false
    ) {
      return {
        ...e,
        status: 'promoted',
        isCurrent: false,
        updatedAt: nowIso,
      };
    }
    return e;
  });

  const nextStudents = students.map((s) => {
    if (!targetIdSet.has(s.id)) return s;
    const assignedRoll = nextRoll;
    nextRoll += 1;

    nextEnrollments.push({
      id: `enr-prom-${s.id}-${toAcademicYear}-${Date.now()}-${assignedRoll}`,
      studentId: s.id,
      schoolId: s.schoolId,
      academicYear: toAcademicYear,
      className: toClassName,
      section: toSection,
      roll: assignedRoll,
      status: 'active',
      admissionType: 'promotion',
      gender: s.gender,
      isCurrent: true,
      previousClassName: s.className,
      previousSection: s.section || 'A',
      admittedByRole: actorRole,
      admittedByName: actorName,
      enrolledAt: todayIso,
      updatedAt: nowIso,
    });

    const snapshot = {
      academicYear: fromAcademicYear || s.academicYear || todayIso.slice(0, 4),
      className: s.className,
      section: s.section || 'A',
      roll: s.roll,
      attendancePct: s.attendancePct,
      gpa: s.gpa,
      finalGrade: s.examResultLabel,
      statusAtClose: 'promoted' as const,
      recordedAt: nowIso,
    };

    return {
      ...s,
      className: toClassName,
      section: toSection,
      roll: assignedRoll,
      academicYear: toAcademicYear,
      enrollmentStatus: 'active' as const,
      academicSnapshots: [...(s.academicSnapshots || []), snapshot],
      admissionHistory: [
        ...(s.admissionHistory || []),
        `${todayIso}: Promoted ${s.className} -> ${toClassName} (${toAcademicYear})`,
      ],
    };
  });

  return { students: nextStudents, enrollments: nextEnrollments };
}

export function canTeacherAccessClass(
  teacherId: string,
  className: string,
  params: {
    schoolId?: string;
    academicYear?: string;
    assignments: TeacherSchoolAssignment[];
    classConfigs: ClassSectionRoomConfig[];
    subjectAssignments: TeacherSubjectAssignment[];
    routineSlots: RoutineSlot[];
    substitutePermissions?: SubstitutePermissionRecord[];
  }
): {
  allowed: boolean;
  isClassTeacher: boolean;
  assignedSubjects: string[];
  sections: string[];
} {
  const {
    schoolId,
    academicYear,
    assignments,
    classConfigs,
    subjectAssignments,
    routineSlots,
    substitutePermissions = [],
  } = params;

  const sections = new Set<string>();
  const subjects = new Set<string>();
  let isClassTeacher = false;
  let allowed = false;

  for (const cfg of classConfigs) {
    if (schoolId && cfg.schoolId && cfg.schoolId !== schoolId) continue;
    if (academicYear && cfg.academicYear && cfg.academicYear !== academicYear) continue;
    if (cfg.className === className && cfg.classTeacherId === teacherId) {
      isClassTeacher = true;
      allowed = true;
      sections.add(cfg.section || 'A');
    }
  }

  for (const ta of subjectAssignments) {
    if (academicYear && ta.academicYear && ta.academicYear !== academicYear) continue;
    if (ta.teacherId === teacherId && ta.className === className) {
      allowed = true;
      sections.add(ta.section || 'A');
      if (ta.subjectEn || ta.subjectBn) subjects.add(ta.subjectEn || ta.subjectBn);
    }
  }

  for (const sl of routineSlots) {
    if (schoolId && sl.schoolId && sl.schoolId !== schoolId) continue;
    if ((sl.teacherId === teacherId || sl.substituteTeacherId === teacherId) && sl.className === className) {
      allowed = true;
      sections.add(sl.section || 'A');
      if (sl.subjectEn || sl.subjectBn) subjects.add(sl.subjectEn || sl.subjectBn);
    }
  }

  for (const perm of substitutePermissions) {
    if (schoolId && perm.schoolId !== schoolId) continue;
    if (perm.substituteTeacherId === teacherId && perm.status === 'approved' && perm.className === className) {
      allowed = true;
      sections.add(perm.section || 'A');
      if (perm.subjectEn || perm.subjectBn) subjects.add(perm.subjectEn || perm.subjectBn);
    }
  }

  for (const asg of assignments) {
    if (schoolId && asg.schoolId !== schoolId) continue;
    if (asg.teacherId === teacherId && asg.approvalStatus === 'approved' && asg.assignedClasses.includes(className)) {
      allowed = true;
      for (const sec of asg.sections || []) sections.add(sec);
      for (const sub of asg.assignedSubjects || []) subjects.add(sub);
    }
  }

  return {
    allowed,
    isClassTeacher,
    assignedSubjects: Array.from(subjects),
    sections: Array.from(sections),
  };
}

export function buildTeacherClassOverviews(params: {
  teacherId: string;
  schoolId: string;
  academicYear: string;
  todayDayName?: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
  assignments: TeacherSchoolAssignment[];
  classConfigs: ClassSectionRoomConfig[];
  subjectAssignments: TeacherSubjectAssignment[];
  routineSlots: RoutineSlot[];
  substitutePermissions: SubstitutePermissionRecord[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  exams: ExamRecord[];
  lessonPlans: Array<{ className: string; teacherId: string }>;
  notices: NoticeItem[];
  todayIso?: string;
}): TeacherClassOverviewItem[] {
  const {
    teacherId,
    schoolId,
    academicYear,
    todayDayName,
    students,
    enrollments,
    assignments,
    classConfigs,
    subjectAssignments,
    routineSlots,
    substitutePermissions,
    attendanceHistory,
    exams,
    lessonPlans,
    notices,
    todayIso = new Date().toISOString().slice(0, 10),
  } = params;

  const candidateClasses = new Set<string>();
  for (const cfg of classConfigs) if (cfg.classTeacherId === teacherId && (!schoolId || !cfg.schoolId || cfg.schoolId === schoolId)) candidateClasses.add(cfg.className);
  for (const sa of subjectAssignments) if (sa.teacherId === teacherId) candidateClasses.add(sa.className);
  for (const sl of routineSlots) if ((sl.teacherId === teacherId || sl.substituteTeacherId === teacherId) && (!schoolId || !sl.schoolId || sl.schoolId === schoolId)) candidateClasses.add(sl.className);
  for (const sp of substitutePermissions) if (sp.substituteTeacherId === teacherId && sp.status === 'approved' && sp.schoolId === schoolId) candidateClasses.add(sp.className);
  for (const asg of assignments) if (asg.teacherId === teacherId && asg.approvalStatus === 'approved' && asg.schoolId === schoolId) asg.assignedClasses.forEach((c) => candidateClasses.add(c));

  const activeEnrollments = getCurrentActiveEnrollments({
    schoolId,
    academicYear,
    students,
    enrollments,
  });
  const todaysAttendanceSet = new Set(
    attendanceHistory
      .filter((a) => (!schoolId || a.schoolId === schoolId) && a.dateIso === todayIso)
      .map((a) => a.studentId)
  );

  const items: TeacherClassOverviewItem[] = [];
  for (const className of Array.from(candidateClasses).sort(compareClassNames)) {
    const access = canTeacherAccessClass(teacherId, className, {
      schoolId,
      academicYear,
      assignments,
      classConfigs,
      subjectAssignments,
      routineSlots,
      substitutePermissions,
    });
    if (!access.allowed) continue;

    const classStudents = activeEnrollments.filter((v) => v.className === className);
    const maleStudents = classStudents.filter((v) => v.gender !== 'Female').length;
    const femaleStudents = classStudents.filter((v) => v.gender === 'Female').length;
    const pendingAttendanceCount = classStudents.filter((v) => !todaysAttendanceSet.has(v.studentId)).length;

    const classSlots = routineSlots.filter(
      (sl) =>
        sl.className === className &&
        (!schoolId || !sl.schoolId || sl.schoolId === schoolId) &&
        (sl.teacherId === teacherId || sl.substituteTeacherId === teacherId) &&
        sl.status !== 'cancelled'
    );
    const todaysClassesCount = todayDayName
      ? classSlots.filter((sl) => !sl.dayOfWeek || sl.dayOfWeek.toLowerCase() === todayDayName.toLowerCase()).length
      : classSlots.length;

    const classExams = exams.filter(
      (ex) => ex.className === className && (!schoolId || !ex.schoolId || ex.schoolId === schoolId)
    );
    const upcomingExamsCount = classExams.filter((ex) => ex.status === 'scheduled' || ex.status === 'draft').length;
    const pendingMarksSubjectsCount = classExams
      .filter((ex) => ex.status === 'marks_entry' || ex.status === 'scheduled' || ex.status === 'held')
      .reduce((cnt, ex) => {
        const subs = ex.subjectSubmissions || [];
        const pendingForTeacher = subs.filter(
          (sub) =>
            (sub.teacherId === teacherId || access.assignedSubjects.includes(sub.subjectEn)) &&
            (sub.status === 'pending' || sub.status === 'correction_requested')
        ).length;
        return cnt + pendingForTeacher;
      }, 0);

    const lessonPlansCount = lessonPlans.filter(
      (lp) => lp.className === className && lp.teacherId === teacherId
    ).length;

    const recentNoticesCount = notices.filter(
      (n) =>
        (!schoolId || !n.schoolId || n.schoolId === schoolId) &&
        n.status !== 'Cancelled' &&
        (!n.targetClassNames?.length || n.targetClassNames.includes(className))
    ).length;

    items.push({
      className,
      schoolId,
      academicYear,
      sections: access.sections.length > 0 ? access.sections : ['A'],
      isClassTeacher: access.isClassTeacher,
      assignedSubjects: access.assignedSubjects,
      totalStudents: classStudents.length,
      maleStudents,
      femaleStudents,
      todaysClassesCount,
      weeklyClassesCount: classSlots.length,
      pendingAttendanceCount,
      pendingMarksSubjectsCount,
      upcomingExamsCount,
      lessonPlansCount,
      recentNoticesCount,
    });
  }

  return items;
}

export interface TimetableConflictResult {
  hasConflict: boolean;
  reasonBn?: string;
  reasonEn?: string;
  conflictingSlotId?: string;
}

export function detectTimetableSlotConflict(
  candidate: {
    id?: string;
    schoolId?: string;
    dayOfWeek?: string;
    period: number;
    className: string;
    section: string;
    teacherId: string;
    room: string;
    status?: RoutineSlot['status'];
  },
  existingSlots: RoutineSlot[]
): TimetableConflictResult {
  if (candidate.status === 'cancelled') {
    return { hasConflict: false };
  }
  const candDay = (candidate.dayOfWeek || 'Sunday').trim().toLowerCase();
  const candSec = (candidate.section || 'A').trim().toLowerCase();
  const candRoom = (candidate.room || '').trim().toLowerCase();

  for (const slot of existingSlots) {
    if (candidate.id && slot.id === candidate.id) continue;
    if (slot.status === 'cancelled') continue;
    if (candidate.schoolId && slot.schoolId && slot.schoolId !== candidate.schoolId) continue;

    const slotDay = (slot.dayOfWeek || 'Sunday').trim().toLowerCase();
    if (slotDay !== candDay || Number(slot.period) !== Number(candidate.period)) continue;

    if (
      slot.className === candidate.className &&
      (slot.section || 'A').trim().toLowerCase() === candSec
    ) {
      return {
        hasConflict: true,
        conflictingSlotId: slot.id,
        reasonBn: `${candidate.className} (${candidate.section}) শ্রেণিতে ${candDay} পিরিয়ড ${candidate.period}-এ ইতিমধ্যে একটি ক্লাস নির্ধারিত রয়েছে।`,
        reasonEn: `Class ${candidate.className} (${candidate.section}) already has a scheduled period ${candidate.period} on ${candidate.dayOfWeek || 'this day'}.`,
      };
    }

    const activeTeacherId = slot.substituteTeacherId || slot.teacherId;
    if (candidate.teacherId && activeTeacherId === candidate.teacherId) {
      return {
        hasConflict: true,
        conflictingSlotId: slot.id,
        reasonBn: `নির্বাচিত শিক্ষক একই দিনে (${candidate.dayOfWeek || 'Sunday'}) পিরিয়ড ${candidate.period}-এ অন্য ক্লাসে (${slot.className}) নির্ধারিত আছেন।`,
        reasonEn: `Teacher is already assigned to ${slot.className} (${slot.section}) at period ${candidate.period}.`,
      };
    }

    if (candRoom && (slot.room || '').trim().toLowerCase() === candRoom) {
      return {
        hasConflict: true,
        conflictingSlotId: slot.id,
        reasonBn: `রুম ${candidate.room} ইতিমধ্যে পিরিয়ড ${candidate.period}-এ ${slot.className} এর জন্য বরাদ্দ রয়েছে।`,
        reasonEn: `Room ${candidate.room} is already occupied by ${slot.className} at period ${candidate.period}.`,
      };
    }
  }

  return { hasConflict: false };
}

export function checkExamPublishReadiness(params: {
  exam: ExamRecord;
  activeStudents: ActiveEnrollmentView[];
  expectedSubjects: string[];
}): {
  canPublish: boolean;
  missingSubjects: string[];
  unverifiedSubjects: string[];
  incompleteStudentsCount: number;
} {
  const { exam, activeStudents, expectedSubjects } = params;
  const enteredSubjects = new Set(
    exam.entries.map((e) => normalizeClassNameKey(e.subjectEn || e.subjectBn))
  );
  if (exam.subjectEn || exam.subjectBn) {
    // single-subject exam
  }
  const effectiveExpected =
    expectedSubjects.length > 0
      ? expectedSubjects
      : exam.subjectEn
        ? [exam.subjectEn]
        : Array.from(new Set(exam.entries.map((e) => e.subjectEn)));

  const missingSubjects = effectiveExpected.filter(
    (sub) => !enteredSubjects.has(normalizeClassNameKey(sub))
  );

  const unverifiedSubjects = (exam.subjectSubmissions || [])
    .filter((s) => s.status !== 'verified')
    .map((s) => s.subjectEn || s.subjectBn);

  const expectedCountPerSubject = activeStudents.length;
  let incompleteStudentsCount = 0;
  if (expectedCountPerSubject > 0) {
    for (const sub of effectiveExpected) {
      const key = normalizeClassNameKey(sub);
      const countForSub = new Set(
        exam.entries.filter((e) => normalizeClassNameKey(e.subjectEn || e.subjectBn) === key).map((e) => e.studentId)
      ).size;
      if (countForSub < expectedCountPerSubject) {
        incompleteStudentsCount += expectedCountPerSubject - countForSub;
      }
    }
  }

  const canPublish =
    exam.entries.length > 0 &&
    missingSubjects.length === 0 &&
    unverifiedSubjects.length === 0 &&
    incompleteStudentsCount === 0;

  return {
    canPublish,
    missingSubjects,
    unverifiedSubjects,
    incompleteStudentsCount,
  };
}

export function calculateBangladeshGradeAndPoint(score: number, fullMarks: number): {
  grade: string;
  gpa: number;
  passed: boolean;
  pct: number;
} {
  const safeFull = fullMarks > 0 ? fullMarks : 100;
  const pct = Math.round((score / safeFull) * 100);
  if (pct >= 80) return { grade: 'A+', gpa: 5.0, passed: true, pct };
  if (pct >= 70) return { grade: 'A', gpa: 4.0, passed: true, pct };
  if (pct >= 60) return { grade: 'A-', gpa: 3.5, passed: true, pct };
  if (pct >= 50) return { grade: 'B', gpa: 3.0, passed: true, pct };
  if (pct >= 40) return { grade: 'C', gpa: 2.0, passed: true, pct };
  if (pct >= 33) return { grade: 'D', gpa: 1.0, passed: true, pct };
  return { grade: 'F', gpa: 0.0, passed: false, pct };
}

export function buildClassReportDataset(params: {
  reportId: ClassReportId;
  schoolId: string;
  academicYear: string;
  className?: string;
  students: StudentRecord[];
  enrollments: StudentEnrollmentRecord[];
  classConfigs: ClassSectionRoomConfig[];
  subjects: AcademicSubjectConfig[];
  schoolSubjects?: SchoolSubjectRecord[];
  teacherAssignments: TeacherSubjectAssignment[];
  routineSlots: RoutineSlot[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  exams: ExamRecord[];
  homeworks?: DailyLessonHomeworkItem[];
  beneficiaryRecords?: BeneficiaryRecord[];
  distributions?: BenefitDistributionRecord[];
  teachers?: TeacherRecord[];
}): ClassReportDataset {
  const {
    reportId,
    schoolId,
    academicYear,
    className,
    students,
    enrollments,
    classConfigs,
    subjects,
    schoolSubjects = [],
    teacherAssignments,
    routineSlots,
    attendanceHistory,
    exams,
    homeworks = [],
    beneficiaryRecords = [],
    distributions = [],
    teachers = [],
  } = params;

  const activeAll = getCurrentActiveEnrollments({ schoolId, academicYear, students, enrollments });
  const scopedActive = className ? activeAll.filter((v) => v.className === className) : activeAll;

  switch (reportId) {
    case 'daily_attendance': {
      const latestDate =
        attendanceHistory.filter((a) => !schoolId || a.schoolId === schoolId).map((a) => a.dateIso).sort().pop() ||
        new Date().toISOString().slice(0, 10);
      const rows = scopedActive.map((v) => {
        const entry = attendanceHistory.find(
          (a) => a.studentId === v.studentId && a.dateIso === latestDate && (!schoolId || a.schoolId === schoolId)
        );
        return {
          roll: v.roll,
          studentName: v.student?.nameEn || v.student?.nameBn || v.studentId,
          className: v.className,
          section: v.section,
          date: latestDate,
          status: entry?.status || 'absent',
          scanTime: entry?.scanTime || '-',
        };
      });
      return {
        reportId,
        titleEn: 'Daily Attendance Report',
        titleBn: 'দৈনিক উপস্থিতি প্রতিবেদন',
        columns: [
          { key: 'roll', labelEn: 'Roll', labelBn: 'রোল' },
          { key: 'studentName', labelEn: 'Student', labelBn: 'শিক্ষার্থী' },
          { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
          { key: 'section', labelEn: 'Section', labelBn: 'শাখা' },
          { key: 'date', labelEn: 'Date', labelBn: 'তারিখ' },
          { key: 'status', labelEn: 'Status', labelBn: 'অবস্থা' },
          { key: 'scanTime', labelEn: 'Check-In', labelBn: 'সময়' },
        ],
        rows,
      };
    }

    case 'monthly_attendance': {
      const rows = scopedActive.map((v) => {
        const entries = attendanceHistory.filter((a) => a.studentId === v.studentId && (!schoolId || a.schoolId === schoolId));
        const present = entries.filter((e) => e.status === 'present' || e.status === 'late').length;
        const absent = entries.filter((e) => e.status === 'absent').length;
        const pct = entries.length > 0 ? Math.round((present / entries.length) * 100) : v.student?.attendancePct || 0;
        return {
          roll: v.roll,
          studentName: v.student?.nameEn || v.studentId,
          className: v.className,
          section: v.section,
          presentDays: present,
          absentDays: absent,
          attendancePct: `${pct}%`,
        };
      });
      return {
        reportId,
        titleEn: 'Monthly Attendance Summary',
        titleBn: 'মাসিক উপস্থিতি সারসংক্ষেপ',
        columns: [
          { key: 'roll', labelEn: 'Roll', labelBn: 'রোল' },
          { key: 'studentName', labelEn: 'Student', labelBn: 'শিক্ষার্থী' },
          { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
          { key: 'section', labelEn: 'Section', labelBn: 'শাখা' },
          { key: 'presentDays', labelEn: 'Present', labelBn: 'উপস্থিত' },
          { key: 'absentDays', labelEn: 'Absent', labelBn: 'অনুপস্থিত' },
          { key: 'attendancePct', labelEn: 'Rate', labelBn: 'হার' },
        ],
        rows,
      };
    }

    case 'admission_register': {
      const rows = scopedActive.map((v) => ({
        permanentId: v.student?.permanentId || v.studentId,
        studentName: v.student?.nameEn || v.studentId,
        className: v.className,
        section: v.section,
        roll: v.roll,
        gender: v.gender,
        admissionType: v.admissionType,
        enrolledAt: v.enrolledAt,
      }));
      return {
        reportId,
        titleEn: 'Student Admission Register',
        titleBn: 'শিক্ষার্থী ভর্তি নিবন্ধন বই',
        columns: [
          { key: 'permanentId', labelEn: 'Student ID', labelBn: 'স্থায়ী আইডি' },
          { key: 'studentName', labelEn: 'Name', labelBn: 'নাম' },
          { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
          { key: 'section', labelEn: 'Section', labelBn: 'শাখা' },
          { key: 'roll', labelEn: 'Roll', labelBn: 'রোল' },
          { key: 'gender', labelEn: 'Gender', labelBn: 'লিঙ্গ' },
          { key: 'admissionType', labelEn: 'Admission Type', labelBn: 'ভর্তির ধরন' },
          { key: 'enrolledAt', labelEn: 'Date', labelBn: 'তারিখ' },
        ],
        rows,
      };
    }

    case 'monthly_admission': {
      const rep = computeMonthlyAdmissionReport({
        filter: { schoolId, academicYear, className: className || 'all' },
        students,
        enrollments,
      });
      return {
        reportId,
        titleEn: 'Monthly Admission Report (Jan-Dec)',
        titleBn: 'মাসভিত্তিক ভর্তি প্রতিবেদন',
        columns: [
          { key: 'month', labelEn: 'Month', labelBn: 'মাস' },
          { key: 'total', labelEn: 'Total New', labelBn: 'মোট নতুন' },
          { key: 'male', labelEn: 'Male', labelBn: 'ছাত্র' },
          { key: 'female', labelEn: 'Female', labelBn: 'ছাত্রী' },
          { key: 'firstTime', labelEn: 'First-Time', labelBn: 'প্রথম ভর্তি' },
          { key: 'transferIn', labelEn: 'Transfer-In', labelBn: 'বদলি আগত' },
          { key: 'cancelledOrWithdrawn', labelEn: 'Withdrawn', labelBn: 'বাতিল/প্রত্যাহার' },
        ],
        rows: rep.months.map((m) => ({
          month: m.monthLabelEn,
          total: m.total,
          male: m.male,
          female: m.female,
          firstTime: m.firstTime,
          transferIn: m.transferIn,
          cancelledOrWithdrawn: m.cancelledOrWithdrawn,
        })),
      };
    }

    case 'section_summary':
    case 'gender_summary':
    case 'class_comparison': {
      const summaries = buildClassManagementSummaries({
        schoolId,
        academicYear,
        students,
        enrollments,
        classConfigs,
        subjects,
        schoolSubjects,
        teacherAssignments,
        routineSlots,
        attendanceHistory,
        exams,
        beneficiaryRecords,
      });
      if (reportId === 'section_summary') {
        const rows: Array<Record<string, string | number>> = [];
        for (const s of summaries) {
          if (className && s.className !== className) continue;
          for (const sec of s.sectionBreakdown) {
            rows.push({
              className: s.className,
              section: sec.section,
              classTeacher: sec.classTeacherName || '-',
              roomNo: sec.roomNo || '-',
              capacity: sec.capacity || 0,
              total: sec.total,
              male: sec.male,
              female: sec.female,
            });
          }
        }
        return {
          reportId,
          titleEn: 'Section-Wise Student Summary',
          titleBn: 'শাখাভিত্তিক শিক্ষার্থী সারসংক্ষেপ',
          columns: [
            { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
            { key: 'section', labelEn: 'Section', labelBn: 'শাখা' },
            { key: 'classTeacher', labelEn: 'Class Teacher', labelBn: 'শ্রেণি শিক্ষক' },
            { key: 'roomNo', labelEn: 'Room', labelBn: 'কক্ষ' },
            { key: 'capacity', labelEn: 'Capacity', labelBn: 'ধারণক্ষমতা' },
            { key: 'total', labelEn: 'Total', labelBn: 'মোট' },
            { key: 'male', labelEn: 'Male', labelBn: 'ছাত্র' },
            { key: 'female', labelEn: 'Female', labelBn: 'ছাত্রী' },
          ],
          rows,
        };
      }
      return {
        reportId,
        titleEn: reportId === 'gender_summary' ? 'Gender Breakdown Report' : 'Class Performance Comparison',
        titleBn: reportId === 'gender_summary' ? 'লিঙ্গভিত্তিক বিশ্লেষণ' : 'শ্রেণিভিত্তিক তুলনামূলক প্রতিবেদন',
        columns: [
          { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
          { key: 'totalStudents', labelEn: 'Total', labelBn: 'মোট' },
          { key: 'maleStudents', labelEn: 'Male', labelBn: 'ছাত্র' },
          { key: 'femaleStudents', labelEn: 'Female', labelBn: 'ছাত্রী' },
          { key: 'newAdmissions', labelEn: 'New Adm.', labelBn: 'নতুন ভর্তি' },
          { key: 'uniqueBeneficiaries', labelEn: 'Beneficiaries', labelBn: 'সুবিধাভোগী' },
          { key: 'attendanceRate', labelEn: 'Attendance', labelBn: 'উপস্থিতি' },
        ],
        rows: summaries
          .filter((s) => !className || s.className === className)
          .map((s) => ({
            className: s.className,
            totalStudents: s.totalStudents,
            maleStudents: s.maleStudents,
            femaleStudents: s.femaleStudents,
            newAdmissions: s.newAdmissions,
            uniqueBeneficiaries: s.uniqueBeneficiaries,
            attendanceRate: `${s.attendanceRatePct}%`,
          })),
      };
    }

    case 'subject_performance': {
      const scopedExams = exams.filter(
        (ex) => (!schoolId || !ex.schoolId || ex.schoolId === schoolId) && (!className || ex.className === className)
      );
      const buckets = new Map<string, { subject: string; total: number; full: number; count: number; passed: number }>();
      for (const ex of scopedExams) {
        for (const entry of ex.entries) {
          const score = Number(entry.written || 0) + Number(entry.mcq || 0) + Number(entry.oral || 0) + Number(entry.continuous || 0);
          const cur = buckets.get(entry.subjectEn) || { subject: entry.subjectEn, total: 0, full: 0, count: 0, passed: 0 };
          cur.total += score;
          cur.full += entry.fullMarks || 100;
          cur.count += 1;
          if (score >= (entry.passMarks || 33)) cur.passed += 1;
          buckets.set(entry.subjectEn, cur);
        }
      }
      return {
        reportId,
        titleEn: 'Subject-Wise Performance Report',
        titleBn: 'বিষয়ভিত্তিক ফলাফল বিশ্লেষণ',
        columns: [
          { key: 'subject', labelEn: 'Subject', labelBn: 'বিষয়' },
          { key: 'entries', labelEn: 'Evaluated', labelBn: 'মূল্যায়িত' },
          { key: 'avgPct', labelEn: 'Avg %', labelBn: 'গড় %' },
          { key: 'passRate', labelEn: 'Pass Rate', labelBn: 'পাশের হার' },
        ],
        rows: Array.from(buckets.values()).map((b) => ({
          subject: b.subject,
          entries: b.count,
          avgPct: b.full > 0 ? `${Math.round((b.total / b.full) * 100)}%` : '0%',
          passRate: b.count > 0 ? `${Math.round((b.passed / b.count) * 100)}%` : '0%',
        })),
      };
    }

    case 'merit_list':
    case 'fail_list':
    case 'exam_tabulation': {
      const scopedExams = exams.filter(
        (ex) => (!schoolId || !ex.schoolId || ex.schoolId === schoolId) && (!className || ex.className === className)
      );
      const studentTotals = new Map<
        string,
        { studentName: string; roll: number; className: string; obtained: number; full: number; failedSubjects: number }
      >();
      for (const ex of scopedExams) {
        for (const e of ex.entries) {
          const score = Number(e.written || 0) + Number(e.mcq || 0) + Number(e.oral || 0) + Number(e.continuous || 0);
          const prev = studentTotals.get(e.studentId) || {
            studentName: e.studentName,
            roll: e.roll,
            className: e.className || ex.className,
            obtained: 0,
            full: 0,
            failedSubjects: 0,
          };
          prev.obtained += score;
          prev.full += e.fullMarks || 100;
          if (score < (e.passMarks || 33)) prev.failedSubjects += 1;
          studentTotals.set(e.studentId, prev);
        }
      }
      const list = Array.from(studentTotals.entries())
        .map(([studentId, item]) => {
          const res = calculateBangladeshGradeAndPoint(item.obtained, item.full || 100);
          return {
            studentId,
            roll: item.roll,
            studentName: item.studentName,
            className: item.className,
            obtained: item.obtained,
            fullMarks: item.full,
            percentage: `${res.pct}%`,
            grade: item.failedSubjects > 0 ? 'F' : res.grade,
            gpa: item.failedSubjects > 0 ? '0.00' : res.gpa.toFixed(2),
            status: item.failedSubjects > 0 ? 'Fail' : 'Pass',
          };
        })
        .sort((a, b) => b.obtained - a.obtained);

      const filteredRows =
        reportId === 'merit_list'
          ? list.filter((r) => r.status === 'Pass').map((r, i) => ({ position: i + 1, ...r }))
          : reportId === 'fail_list'
            ? list.filter((r) => r.status === 'Fail')
            : list;

      return {
        reportId,
        titleEn:
          reportId === 'merit_list'
            ? 'Merit List Report'
            : reportId === 'fail_list'
              ? 'Subject Failure List'
              : 'Exam Result Tabulation Sheet',
        titleBn:
          reportId === 'merit_list'
            ? 'মেধাতালিকা প্রতিবেদন'
            : reportId === 'fail_list'
              ? 'অকৃতকার্য শিক্ষার্থীর তালিকা'
              : 'পরীক্ষার ট্যাবুলেশন শিট',
        columns:
          reportId === 'merit_list'
            ? [
                { key: 'position', labelEn: 'Merit', labelBn: 'মেধাক্রম' },
                { key: 'roll', labelEn: 'Roll', labelBn: 'রোল' },
                { key: 'studentName', labelEn: 'Student', labelBn: 'শিক্ষার্থী' },
                { key: 'obtained', labelEn: 'Total Marks', labelBn: 'মোট নম্বর' },
                { key: 'percentage', labelEn: '%', labelBn: '%' },
                { key: 'grade', labelEn: 'Grade', labelBn: 'গ্রেড' },
                { key: 'gpa', labelEn: 'GPA', labelBn: 'জিপিএ' },
              ]
            : [
                { key: 'roll', labelEn: 'Roll', labelBn: 'রোল' },
                { key: 'studentName', labelEn: 'Student', labelBn: 'শিক্ষার্থী' },
                { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
                { key: 'obtained', labelEn: 'Obtained', labelBn: 'প্রাপ্ত নম্বর' },
                { key: 'fullMarks', labelEn: 'Full', labelBn: 'পূর্ণমান' },
                { key: 'grade', labelEn: 'Grade', labelBn: 'গ্রেড' },
                { key: 'status', labelEn: 'Result', labelBn: 'ফলাফল' },
              ],
        rows: filteredRows,
      };
    }

    case 'homework_completion': {
      const scopedHw = homeworks.filter(
        (h) => (!schoolId || h.schoolId === schoolId) && (!className || h.className === className)
      );
      return {
        reportId,
        titleEn: 'Homework Completion Report',
        titleBn: 'বাড়ির কাজ সম্পন্ন প্রতিবেদন',
        columns: [
          { key: 'date', labelEn: 'Date', labelBn: 'তারিখ' },
          { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
          { key: 'subject', labelEn: 'Subject', labelBn: 'বিষয়' },
          { key: 'title', labelEn: 'Topic', labelBn: 'বিষয়বস্তু' },
          { key: 'completed', labelEn: 'Completed', labelBn: 'সম্পন্ন' },
          { key: 'pending', labelEn: 'Pending', labelBn: 'বাকি' },
        ],
        rows: scopedHw.map((h) => {
          const states = Object.values(h.studentStates || {});
          const completed = states.filter((s) => s === 'completed' || s === 'submitted').length;
          const pending = Math.max(scopedActive.length - completed, 0);
          return {
            date: h.date,
            className: h.className,
            subject: h.subjectEn || h.subjectBn,
            title: h.lessonTitleEn || h.lessonTitleBn,
            completed,
            pending,
          };
        }),
      };
    }

    case 'teacher_workload': {
      const byTeacher = new Map<string, { name: string; classes: Set<string>; subjects: Set<string>; periods: number }>();
      for (const a of teacherAssignments) {
        if (className && a.className !== className) continue;
        const cur = byTeacher.get(a.teacherId) || {
          name: a.teacherName,
          classes: new Set<string>(),
          subjects: new Set<string>(),
          periods: 0,
        };
        cur.classes.add(a.className);
        cur.subjects.add(a.subjectEn || a.subjectBn);
        cur.periods += Number(a.weeklyPeriods || 0);
        byTeacher.set(a.teacherId, cur);
      }
      for (const t of teachers) {
        if (schoolId && t.schoolId !== schoolId) continue;
        if (!byTeacher.has(t.id) && !className) {
          byTeacher.set(t.id, { name: t.nameEn || t.nameBn, classes: new Set(), subjects: new Set(), periods: 0 });
        }
      }
      return {
        reportId,
        titleEn: 'Teacher Class Load Report',
        titleBn: 'শিক্ষকের ক্লাস লোড প্রতিবেদন',
        columns: [
          { key: 'teacherName', labelEn: 'Teacher', labelBn: 'শিক্ষক' },
          { key: 'classesCount', labelEn: 'Classes', labelBn: 'শ্রেণি' },
          { key: 'subjectsCount', labelEn: 'Subjects', labelBn: 'বিষয়' },
          { key: 'weeklyPeriods', labelEn: 'Weekly Periods', labelBn: 'সাপ্তাহিক পিরিয়ড' },
        ],
        rows: Array.from(byTeacher.values()).map((item) => ({
          teacherName: item.name,
          classesCount: item.classes.size,
          subjectsCount: item.subjects.size,
          weeklyPeriods: item.periods,
        })),
      };
    }

    case 'promotion_summary': {
      const promotedEnrollments = enrollments.filter(
        (e) =>
          (!schoolId || e.schoolId === schoolId) &&
          (e.status === 'promoted' || e.admissionType === 'promotion') &&
          (!className || e.className === className || e.previousClassName === className)
      );
      const studentMap = new Map(students.map((s) => [s.id, s]));
      return {
        reportId,
        titleEn: 'Promotion Summary Report',
        titleBn: 'উত্তীর্ণ শিক্ষার্থী প্রতিবেদন',
        columns: [
          { key: 'studentName', labelEn: 'Student', labelBn: 'শিক্ষার্থী' },
          { key: 'previousClass', labelEn: 'From Class', labelBn: 'পূর্বের শ্রেণি' },
          { key: 'currentClass', labelEn: 'To Class', labelBn: 'নতুন শ্রেণি' },
          { key: 'academicYear', labelEn: 'Year', labelBn: 'শিক্ষাবর্ষ' },
          { key: 'status', labelEn: 'Status', labelBn: 'অবস্থা' },
        ],
        rows: promotedEnrollments.map((e) => ({
          studentName: studentMap.get(e.studentId)?.nameEn || e.studentId,
          previousClass: e.previousClassName || e.className,
          currentClass: e.className,
          academicYear: e.academicYear,
          status: e.status,
        })),
      };
    }

    case 'dropout_transfer': {
      const inactiveEnrollments = enrollments.filter(
        (e) =>
          (!schoolId || e.schoolId === schoolId) &&
          (e.status === 'withdrawn' || e.status === 'released') &&
          (!className || e.className === className)
      );
      const studentMap = new Map(students.map((s) => [s.id, s]));
      return {
        reportId,
        titleEn: 'Dropout & Transfer Report',
        titleBn: 'ঝরে পড়া ও ছাড়পত্র প্রতিবেদন',
        columns: [
          { key: 'studentName', labelEn: 'Student', labelBn: 'শিক্ষার্থী' },
          { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
          { key: 'section', labelEn: 'Section', labelBn: 'শাখা' },
          { key: 'status', labelEn: 'Outcome', labelBn: 'অবস্থা' },
          { key: 'date', labelEn: 'Date', labelBn: 'তারিখ' },
        ],
        rows: inactiveEnrollments.map((e) => ({
          studentName: studentMap.get(e.studentId)?.nameEn || e.studentId,
          className: e.className,
          section: e.section,
          status: e.status === 'released' ? 'Transferred Out' : 'Withdrawn',
          date: e.releasedAt || e.withdrawnAt || e.updatedAt || e.enrolledAt,
        })),
      };
    }

    case 'beneficiary_distribution': {
      const scopedBen = beneficiaryRecords.filter(
        (b) =>
          (!schoolId || b.schoolId === schoolId) &&
          (!academicYear || b.academicYear === academicYear) &&
          (!className || b.className === className)
      );
      return {
        reportId,
        titleEn: 'Beneficiary & Benefit Distribution Report',
        titleBn: 'সুবিধাভোগী ও সুবিধা বিতরণ প্রতিবেদন',
        columns: [
          { key: 'studentName', labelEn: 'Student', labelBn: 'শিক্ষার্থী' },
          { key: 'className', labelEn: 'Class', labelBn: 'শ্রেণি' },
          { key: 'program', labelEn: 'Program', labelBn: 'প্রোগ্রাম' },
          { key: 'category', labelEn: 'Category', labelBn: 'ধরন' },
          { key: 'eligibility', labelEn: 'Eligibility', labelBn: 'যোগ্যতা' },
          { key: 'amount', labelEn: 'Amount', labelBn: 'পরিমাণ' },
          { key: 'receivedCount', labelEn: 'Distributions', labelBn: 'প্রাপ্তির সংখ্যা' },
        ],
        rows: scopedBen.map((b) => {
          const received = distributions.filter(
            (d) => d.beneficiaryId === b.id && d.distributionStatus === 'received'
          ).length;
          return {
            studentName: b.studentName,
            className: b.className,
            program: b.programName,
            category: b.category,
            eligibility: b.eligibilityStatus,
            amount: b.benefitAmount,
            receivedCount: received,
          };
        }),
      };
    }
  }
}

export function serializeReportToCsv(dataset: ClassReportDataset): string {
  const escapeCell = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = dataset.columns.map((c) => escapeCell(c.labelEn)).join(',');
  const lines = dataset.rows.map((row) =>
    dataset.columns.map((c) => escapeCell(row[c.key])).join(',')
  );
  return [header, ...lines].join('\n');
}

export function createTeacherAssignmentAuditEntry(params: {
  schoolId: string;
  academicYear: string;
  className: string;
  section: string;
  assignmentType: 'class_teacher' | 'subject_teacher';
  subjectCode?: string;
  subjectName?: string;
  previousTeacherId?: string;
  previousTeacherName?: string;
  newTeacherId: string;
  newTeacherName: string;
  changedBy: string;
  reason?: string;
}): TeacherAssignmentHistoryEntry {
  return {
    id: `tah-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schoolId: params.schoolId,
    academicYear: params.academicYear,
    className: params.className,
    section: params.section,
    assignmentType: params.assignmentType,
    subjectCode: params.subjectCode,
    subjectName: params.subjectName,
    previousTeacherId: params.previousTeacherId,
    previousTeacherName: params.previousTeacherName,
    newTeacherId: params.newTeacherId,
    newTeacherName: params.newTeacherName,
    changedBy: params.changedBy,
    changedAt: new Date().toISOString().slice(0, 10),
    reason: params.reason,
  };
}

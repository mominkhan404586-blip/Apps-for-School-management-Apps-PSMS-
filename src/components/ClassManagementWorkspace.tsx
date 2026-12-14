import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  FileText,
  Gift,
  GraduationCap,
  History,
  Lock,
  Megaphone,
  Plus,
  Printer,
  QrCode,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AcademicSubjectConfig,
  AcademicYearRecord,
  BeneficiaryCategory,
  BeneficiaryRecord,
  BenefitDistributionFrequency,
  BenefitDistributionRecord,
  BenefitProgramRecord,
  ClassSectionRoomConfig,
  DailyLessonHomeworkItem,
  ExamMarkEntry,
  ExamRecord,
  Language,
  LessonPlanItem,
  NoticeItem,
  Role,
  RoutineSlot,
  SchoolRecord,
  SchoolSetupConfig,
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
import { b } from '../i18n/translations';
import {
  BENEFICIARY_CATEGORIES,
  buildClassManagementSummaries,
  buildClassReportDataset,
  calculateBangladeshGradeAndPoint,
  canTeacherAccessClass,
  checkExamPublishReadiness,
  compareClassNames,
  computeBeneficiaryStatistics,
  computeMonthlyAdmissionReport,
  computeSchoolEnrollmentStatistics,
  createTeacherAssignmentAuditEntry,
  detectTimetableSlotConflict,
  executeSectionOrClassTransfer,
  executeStudentRollUpdate,
  executeStudentWithdrawal,
  extractYearAndMonth,
  filterStudentsByKpiMetric,
  getCurrentActiveEnrollments,
  normalizeAcademicYearKey,
  recordBenefitDistributionSafe,
  serializeReportToCsv,
  type ClassReportId,
  type EnrollmentKpiKey,
} from '../utils/classManagementEngine';

type WorkspaceSection = 'classes' | 'monthly_admissions' | 'beneficiaries' | 'reports';

type SingleClassTab =
  | 'overview'
  | 'students'
  | 'admission'
  | 'teachers'
  | 'subjects'
  | 'timetable'
  | 'attendance'
  | 'exams'
  | 'marks'
  | 'results'
  | 'homework'
  | 'lessons'
  | 'notices'
  | 'reports'
  | 'settings';

export interface ClassManagementWorkspaceProps {
  lang: Language;
  mode: 'school_admin' | 'teacher';
  school: SchoolRecord;
  actorName: string;
  actorRole: Role;
  teacherId?: string;
  teacherPermissions?: {
    addStudent?: boolean;
    takeAttendance?: boolean;
    createNotice?: boolean;
    generateDocs?: boolean;
  };
  academicYear?: string;
  academicYears: AcademicYearRecord[];
  onChangeAcademicYear?: (year: string) => void;
  students: StudentRecord[];
  studentEnrollments: StudentEnrollmentRecord[];
  teachers: TeacherRecord[];
  teacherAssignments: TeacherSubjectAssignment[];
  teacherSchoolAssignments?: TeacherSchoolAssignment[];
  teacherAssignmentHistory?: TeacherAssignmentHistoryEntry[];
  classSections: ClassSectionRoomConfig[];
  schoolSetup?: SchoolSetupConfig;
  subjects: AcademicSubjectConfig[];
  schoolSubjects: SchoolSubjectRecord[];
  routineSlots: RoutineSlot[];
  substitutePermissions: SubstitutePermissionRecord[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  exams: ExamRecord[];
  dailyLessons: DailyLessonHomeworkItem[];
  lessonPlans: LessonPlanItem[];
  notices: NoticeItem[];
  benefitPrograms: BenefitProgramRecord[];
  beneficiaryRecords: BeneficiaryRecord[];
  benefitDistributions: BenefitDistributionRecord[];
  initialClassName?: string | null;
  onBackFromClass?: () => void;
  onOpenAdmissionModal?: (prefill: {
    className: string;
    section: string;
    academicYear: string;
  }) => void;
  onUpdateStudentAndEnrollments?: (
    nextStudents: StudentRecord[],
    nextEnrollments: StudentEnrollmentRecord[],
    messageBn: string,
    messageEn: string
  ) => void;
  onPromoteStudents?: (
    studentIds: string[],
    toAcademicYear: string,
    toClassName: string,
    toSection: string
  ) => void;
  onAddOrUpdateClassSection?: (cls: ClassSectionRoomConfig) => void;
  onAddOrUpdateTeacherSubjectAssignment?: (
    assignment: TeacherSubjectAssignment,
    historyEntry?: TeacherAssignmentHistoryEntry
  ) => void;
  onDeleteTeacherSubjectAssignment?: (id: string) => void;
  onSaveSchoolSubject?: (subject: SchoolSubjectRecord) => void;
  onArchiveSchoolSubject?: (id: string) => void;
  onSaveRoutineSlot?: (slot: RoutineSlot) => void;
  onDeleteRoutineSlot?: (id: string) => void;
  onMarkStudentAttendance?: (entries: StudentAttendanceHistoryEntry[]) => void;
  onCreateExam?: (exam: ExamRecord) => void;
  onUpdateExam?: (exam: ExamRecord) => void;
  onPublishDailyLesson?: (lesson: DailyLessonHomeworkItem) => void;
  onAddLessonPlan?: (plan: LessonPlanItem) => void;
  onUpdateLessonPlanStatus?: (id: string, status: LessonPlanItem['status']) => void;
  onCreateNotice?: (notice: NoticeItem) => void;
  onSaveBenefitProgram?: (program: BenefitProgramRecord) => void;
  onSaveBeneficiaryRecord?: (record: BeneficiaryRecord) => void;
  onRecordBenefitDistribution?: (
    record: BenefitDistributionRecord
  ) => Promise<{ ok: boolean; error?: string } | void> | { ok: boolean; error?: string } | void;
  onSelectStudentProfile?: (student: StudentRecord) => void;
  onOpenAcademicSetup?: () => void;
}

const SINGLE_CLASS_TABS: Array<{ id: SingleClassTab; bn: string; en: string }> = [
  { id: 'overview', bn: 'সংক্ষিপ্ত চিত্র', en: 'Overview' },
  { id: 'students', bn: 'শিক্ষার্থী তালিকা', en: 'Students' },
  { id: 'admission', bn: 'সরাসরি ভর্তি', en: 'Admission' },
  { id: 'teachers', bn: 'শিক্ষক ব্যবস্থাপনা', en: 'Teachers' },
  { id: 'subjects', bn: 'বিষয়সমূহ', en: 'Subjects' },
  { id: 'timetable', bn: 'ক্লাস রুটিন', en: 'Timetable' },
  { id: 'attendance', bn: 'উপস্থিতি', en: 'Attendance' },
  { id: 'exams', bn: 'পরীক্ষা', en: 'Exams' },
  { id: 'marks', bn: 'নম্বর এন্ট্রি', en: 'Marks Entry' },
  { id: 'results', bn: 'ফলাফল ও মার্কশিট', en: 'Results' },
  { id: 'homework', bn: 'বাড়ির কাজ', en: 'Homework' },
  { id: 'lessons', bn: 'পাঠ পরিকল্পনা', en: 'Lesson Plans' },
  { id: 'notices', bn: 'শ্রেণি নোটিশ', en: 'Notices' },
  { id: 'reports', bn: 'সুবিধা ও রিপোর্ট', en: 'Beneficiaries & Reports' },
  { id: 'settings', bn: 'শ্রেণি সেটিংস', en: 'Settings' },
];

const REPORT_CATALOG: Array<{ id: ClassReportId; bn: string; en: string }> = [
  { id: 'daily_attendance', bn: 'দৈনিক উপস্থিতি', en: 'Daily Attendance' },
  { id: 'monthly_attendance', bn: 'মাসিক উপস্থিতি', en: 'Monthly Attendance' },
  { id: 'admission_register', bn: 'ভর্তি নিবন্ধন বই', en: 'Admission Register' },
  { id: 'monthly_admission', bn: 'মাসিক ভর্তি বিশ্লেষণ', en: 'Monthly Admission' },
  { id: 'section_summary', bn: 'শাখাভিত্তিক সারসংক্ষেপ', en: 'Section Summary' },
  { id: 'gender_summary', bn: 'লিঙ্গভিত্তিক বিশ্লেষণ', en: 'Gender Breakdown' },
  { id: 'subject_performance', bn: 'বিষয়ভিত্তিক ফলাফল', en: 'Subject Performance' },
  { id: 'merit_list', bn: 'মেধাতালিকা', en: 'Merit List' },
  { id: 'fail_list', bn: 'অকৃতকার্য তালিকা', en: 'Fail List' },
  { id: 'exam_tabulation', bn: 'ট্যাবুলেশন শিট', en: 'Exam Tabulation' },
  { id: 'homework_completion', bn: 'বাড়ির কাজ রিপোর্ট', en: 'Homework Completion' },
  { id: 'teacher_workload', bn: 'শিক্ষক লোড রিপোর্ট', en: 'Teacher Load' },
  { id: 'class_comparison', bn: 'শ্রেণি তুলনা', en: 'Class Comparison' },
  { id: 'promotion_summary', bn: 'উত্তীর্ণ সারাংশ', en: 'Promotion Summary' },
  { id: 'dropout_transfer', bn: 'ঝরে পড়া ও ছাড়পত্র', en: 'Dropout & Transfer' },
  { id: 'beneficiary_distribution', bn: 'সুবিধাভোগী ও বিতরণ', en: 'Beneficiary & Benefit' },
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];

export const ClassManagementWorkspace: React.FC<ClassManagementWorkspaceProps> = ({
  lang,
  mode,
  school,
  actorName,
  actorRole,
  teacherId,
  teacherPermissions,
  academicYear: externalYear,
  academicYears,
  onChangeAcademicYear,
  students,
  studentEnrollments,
  teachers,
  teacherAssignments,
  teacherSchoolAssignments = [],
  teacherAssignmentHistory = [],
  classSections,
  schoolSetup,
  subjects,
  schoolSubjects,
  routineSlots,
  substitutePermissions,
  attendanceHistory,
  exams,
  dailyLessons,
  lessonPlans,
  notices,
  benefitPrograms,
  beneficiaryRecords,
  benefitDistributions,
  initialClassName = null,
  onBackFromClass,
  onOpenAdmissionModal,
  onUpdateStudentAndEnrollments,
  onPromoteStudents,
  onAddOrUpdateClassSection,
  onAddOrUpdateTeacherSubjectAssignment,
  onDeleteTeacherSubjectAssignment,
  onSaveSchoolSubject,
  onArchiveSchoolSubject,
  onSaveRoutineSlot,
  onDeleteRoutineSlot,
  onMarkStudentAttendance,
  onCreateExam,
  onUpdateExam,
  onPublishDailyLesson,
  onAddLessonPlan,
  onUpdateLessonPlanStatus,
  onCreateNotice,
  onSaveBenefitProgram,
  onSaveBeneficiaryRecord,
  onRecordBenefitDistribution,
  onSelectStudentProfile,
  onOpenAcademicSetup,
}) => {
  const isAdminMode = mode === 'school_admin';
  const availableYears = useMemo(() => {
    const set = new Set<string>(['2026', '2025']);
    for (const y of academicYears) {
      const yr = normalizeAcademicYearKey(y.yearLabel);
      if (yr) set.add(yr);
    }
    for (const e of studentEnrollments) {
      const yr = normalizeAcademicYearKey(e.academicYear);
      if (yr) set.add(yr);
    }
    if (school.academicYear) {
      const yr = normalizeAcademicYearKey(school.academicYear);
      if (yr) set.add(yr);
    }
    return Array.from(set).sort().reverse();
  }, [academicYears, studentEnrollments, school.academicYear]);

  const [selectedYear, setSelectedYear] = useState<string>(
    normalizeAcademicYearKey(
      externalYear || academicYears.find((y) => y.isCurrent)?.yearLabel || school.academicYear
    ) || '2026'
  );
  const [sectionView, setSectionView] = useState<WorkspaceSection>('classes');
  const [selectedClassName, setSelectedClassName] = useState<string | null>(initialClassName);
  const [activeClassTab, setActiveClassTab] = useState<SingleClassTab>('overview');
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // KPI Drill-down modal state
  const [kpiDrilldown, setKpiDrilldown] = useState<{ key: EnrollmentKpiKey; label: string } | null>(null);
  const [kpiSearch, setKpiSearch] = useState('');

  // Monthly admission filters
  const [maMonth, setMaMonth] = useState('all');
  const [maClass, setMaClass] = useState('all');
  const [maSection, setMaSection] = useState('all');
  const [maGender, setMaGender] = useState<'all' | 'Male' | 'Female'>('all');
  const [maType, setMaType] = useState<'all' | 'new' | 'transfer_in'>('all');

  // Beneficiary console states
  const [benPeriod, setBenPeriod] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [benCategoryFilter, setBenCategoryFilter] = useState<BeneficiaryCategory | 'all'>('all');
  const [benClassFilter, setBenClassFilter] = useState('all');
  const [newProgNameBn, setNewProgNameBn] = useState('');
  const [newProgNameEn, setNewProgNameEn] = useState('');
  const [newProgCategory, setNewProgCategory] = useState<BeneficiaryCategory>('Government Stipend');
  const [newProgFreq, setNewProgFreq] = useState<BenefitDistributionFrequency>('monthly');
  const [newProgAmount, setNewProgAmount] = useState(500);

  const [assignStudentId, setAssignStudentId] = useState('');
  const [assignProgramId, setAssignProgramId] = useState('');
  const [assignEligibility, setAssignEligibility] = useState<BeneficiaryRecord['eligibilityStatus']>('approved');
  const [assignAmount, setAssignAmount] = useState(500);
  const [assignStartDate, setAssignStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [assignRemarks, setAssignRemarks] = useState('');

  const [payoutBenId, setPayoutBenId] = useState('');
  const [payoutPeriodKey, setPayoutPeriodKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [payoutAmount, setPayoutAmount] = useState<number | ''>('');
  const [payoutDate, setPayoutDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Single Class Student filter & action states
  const [stuSearch, setStuSearch] = useState('');
  const [stuSectionFilter, setStuSectionFilter] = useState('all');
  const [stuGenderFilter, setStuGenderFilter] = useState<'all' | 'Male' | 'Female'>('all');
  const [stuAdmissionFilter, setStuAdmissionFilter] = useState<'all' | 'new' | 'promotion'>('all');
  const [stuBenFilter, setStuBenFilter] = useState<'all' | 'beneficiary' | 'non_beneficiary'>('all');
  const [stuStatusFilter, setStuStatusFilter] = useState<'active' | 'inactive'>('active');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [editingRollStudentId, setEditingRollStudentId] = useState<string | null>(null);
  const [editingRollValue, setEditingRollValue] = useState<number>(1);
  const [transferModalStudent, setTransferModalStudent] = useState<StudentRecord | null>(null);
  const [transferTargetClass, setTransferTargetClass] = useState('');
  const [transferTargetSection, setTransferTargetSection] = useState('A');
  const [transferTargetRoll, setTransferTargetRoll] = useState<string>('');
  const [transferReason, setTransferReason] = useState('');
  const [promoteToYear, setPromoteToYear] = useState('2027');
  const [promoteToClass, setPromoteToClass] = useState('');
  const [idCardStudent, setIdCardStudent] = useState<StudentRecord | null>(null);

  // Teacher tab forms
  const [ctSection, setCtSection] = useState('A');
  const [ctTeacherId, setCtTeacherId] = useState('');
  const [stTeacherId, setStTeacherId] = useState('');
  const [stSubjectCode, setStSubjectCode] = useState('');
  const [stSection, setStSection] = useState('A');
  const [stPeriods, setStPeriods] = useState(5);

  // Subject tab form
  const [subNameBn, setSubNameBn] = useState('');
  const [subNameEn, setSubNameEn] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subFullMarks, setSubFullMarks] = useState(100);
  const [subPassMarks, setSubPassMarks] = useState(33);

  // Timetable tab form
  const [ttDay, setTtDay] = useState('Sunday');
  const [ttPeriod, setTtPeriod] = useState(1);
  const [ttTimeRange, setTtTimeRange] = useState('09:00-09:45');
  const [ttSection, setTtSection] = useState('A');
  const [ttSubject, setTtSubject] = useState('');
  const [ttTeacherId, setTtTeacherId] = useState('');
  const [ttRoom, setTtRoom] = useState('101');
  const [ttStatus, setTtStatus] = useState<RoutineSlot['status']>('pending');

  // Attendance tab form
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attSection, setAttSection] = useState('all');
  const [attDraft, setAttDraft] = useState<Record<string, 'present' | 'late' | 'absent'>>({});

  // Exams & Marks & Results state
  const [newExamTitleBn, setNewExamTitleBn] = useState('');
  const [newExamTitleEn, setNewExamTitleEn] = useState('');
  const [newExamDate, setNewExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newExamFullMarks, setNewExamFullMarks] = useState(100);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedMarksSubject, setSelectedMarksSubject] = useState('');
  const [marksDraft, setMarksDraft] = useState<
    Record<string, { written: number; mcq: number; oral: number; continuous: number }>
  >({});

  // Homework / Lesson Plan / Notice forms
  const [hwSubject, setHwSubject] = useState('');
  const [hwTitle, setHwTitle] = useState('');
  const [hwBody, setHwBody] = useState('');
  const [hwDueDate, setHwDueDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [lpSubject, setLpSubject] = useState('');
  const [lpChapter, setLpChapter] = useState('');
  const [lpTopic, setLpTopic] = useState('');
  const [lpObjective, setLpObjective] = useState('');

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');

  // Settings section form
  const [newSecName, setNewSecName] = useState('');
  const [newSecRoom, setNewSecRoom] = useState('');
  const [newSecCapacity, setNewSecCapacity] = useState(40);

  // Reports selection
  const [selectedReportId, setSelectedReportId] = useState<ClassReportId>('daily_attendance');

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
  };

  const handleYearChange = (yr: string) => {
    setSelectedYear(yr);
    onChangeAcademicYear?.(yr);
  };

  const schoolTeachers = useMemo(
    () => teachers.filter((t) => t.schoolId === school.id && t.status !== 'archived'),
    [teachers, school.id]
  );

  // School-wide live statistics
  const schoolStats = useMemo(
    () =>
      computeSchoolEnrollmentStatistics({
        schoolId: school.id,
        academicYear: selectedYear,
        students,
        enrollments: studentEnrollments,
        beneficiaryRecords,
        benefitDistributions,
      }),
    [school.id, selectedYear, students, studentEnrollments, beneficiaryRecords, benefitDistributions]
  );

  // Merge configured classes (from schoolSetup / school.approvedClasses / classSections) with student enrollments
  const effectiveClassConfigs = useMemo(() => {
    const existing = classSections.filter((c) => !c.schoolId || c.schoolId === school.id);
    const seenKeys = new Set(existing.map((c) => `${c.className}::${c.section || 'A'}`));
    const extra: ClassSectionRoomConfig[] = [];
    const configuredClassList = schoolSetup?.selectedClasses?.length
      ? schoolSetup.selectedClasses
      : school.approvedClasses || [];
    for (const cls of configuredClassList) {
      const setupSecs = schoolSetup?.classConfigs?.[cls]?.sections || [];
      const secNames =
        setupSecs.length > 0
          ? setupSecs.map((s) => (s.divisionNameEn || s.divisionNameBn || 'A').trim())
          : ['A'];
      for (const sec of secNames) {
        if (!seenKeys.has(`${cls}::${sec}`)) {
          seenKeys.add(`${cls}::${sec}`);
          extra.push({
            id: `cfg-auto-${school.id}-${cls}-${sec}`,
            schoolId: school.id,
            className: cls,
            section: sec,
            academicYear: selectedYear,
            roomNo: '-',
            capacity: 40,
            enrolledCount: 0,
            classTeacherId: '',
            classTeacherName: '',
          });
        }
      }
    }
    return [...existing, ...extra];
  }, [classSections, schoolSetup, school.approvedClasses, school.id, selectedYear]);

  const classSummaries = useMemo(() => {
    const allSummaries = buildClassManagementSummaries({
      schoolId: school.id,
      academicYear: selectedYear,
      students,
      enrollments: studentEnrollments,
      classConfigs: effectiveClassConfigs,
      subjects,
      schoolSubjects,
      teacherAssignments,
      routineSlots,
      attendanceHistory,
      exams,
      beneficiaryRecords,
    });
    if (mode === 'teacher' && teacherId) {
      return allSummaries.filter((sum) =>
        canTeacherAccessClass(teacherId, sum.className, {
          schoolId: school.id,
          academicYear: selectedYear,
          assignments: teacherSchoolAssignments,
          classConfigs: effectiveClassConfigs,
          subjectAssignments: teacherAssignments,
          routineSlots,
          substitutePermissions,
        }).allowed
      );
    }
    return allSummaries;
  }, [
    school.id,
    selectedYear,
    students,
    studentEnrollments,
    effectiveClassConfigs,
    subjects,
    schoolSubjects,
    teacherAssignments,
    routineSlots,
    attendanceHistory,
    exams,
    beneficiaryRecords,
    mode,
    teacherId,
    teacherSchoolAssignments,
    substitutePermissions,
  ]);

  const monthlyReport = useMemo(
    () =>
      computeMonthlyAdmissionReport({
        filter: {
          schoolId: school.id,
          academicYear: selectedYear,
          month: maMonth,
          className: maClass,
          section: maSection,
          gender: maGender,
          admissionType: maType,
        },
        students,
        enrollments: studentEnrollments,
      }),
    [school.id, selectedYear, maMonth, maClass, maSection, maGender, maType, students, studentEnrollments]
  );

  const beneficiaryStats = useMemo(
    () =>
      computeBeneficiaryStatistics({
        schoolId: school.id,
        academicYear: selectedYear,
        beneficiaryRecords,
        distributions: benefitDistributions,
        periodKey: benPeriod || 'all',
        className: benClassFilter,
        category: benCategoryFilter,
      }),
    [school.id, selectedYear, beneficiaryRecords, benefitDistributions, benPeriod, benClassFilter, benCategoryFilter]
  );

  const selectedClassSummary = useMemo(
    () => classSummaries.find((s) => s.className === selectedClassName) || null,
    [classSummaries, selectedClassName]
  );

  const selectedTeacherScope = useMemo(() => {
    if (!selectedClassName || mode !== 'teacher' || !teacherId) return null;
    return canTeacherAccessClass(teacherId, selectedClassName, {
      schoolId: school.id,
      academicYear: selectedYear,
      assignments: teacherSchoolAssignments,
      classConfigs: effectiveClassConfigs,
      subjectAssignments: teacherAssignments,
      routineSlots,
      substitutePermissions,
    });
  }, [
    selectedClassName,
    mode,
    teacherId,
    school.id,
    selectedYear,
    teacherSchoolAssignments,
    effectiveClassConfigs,
    teacherAssignments,
    routineSlots,
    substitutePermissions,
  ]);

  // Helper to download any CSV dataset
  const handleExportCsv = (filename: string, csvText: string) => {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Single Class Scoped Data
  const classActiveEnrollments = useMemo(() => {
    if (!selectedClassName) return [];
    return getCurrentActiveEnrollments({
      schoolId: school.id,
      academicYear: selectedYear,
      students,
      enrollments: studentEnrollments,
    }).filter((v) => v.className === selectedClassName);
  }, [selectedClassName, school.id, selectedYear, students, studentEnrollments]);

  const classBeneficiaryStudentSet = useMemo(() => {
    return new Set(
      beneficiaryRecords
        .filter(
          (bRec) =>
            bRec.schoolId === school.id &&
            bRec.academicYear === selectedYear &&
            bRec.eligibilityStatus === 'approved'
        )
        .map((bRec) => bRec.studentId)
    );
  }, [beneficiaryRecords, school.id, selectedYear]);

  const classFilteredStudents = useMemo(() => {
    if (!selectedClassName) return [];
    const baseList =
      stuStatusFilter === 'active'
        ? classActiveEnrollments.map((v) => ({
            student: v.student,
            studentId: v.studentId,
            roll: v.roll,
            section: v.section,
            gender: v.gender,
            admissionType: v.admissionType,
            enrolledAt: v.enrolledAt,
            status: v.enrollment.status,
          }))
        : students
            .filter(
              (s) =>
                s.schoolId === school.id &&
                s.className === selectedClassName &&
                (s.status !== 'active' || s.enrollmentStatus === 'released' || s.enrollmentStatus === 'promoted')
            )
            .map((s) => ({
              student: s,
              studentId: s.id,
              roll: s.roll,
              section: s.section || 'A',
              gender: s.gender,
              admissionType: 'new' as const,
              enrolledAt: s.admissionDate || '',
              status: s.status,
            }));

    return baseList.filter((item) => {
      if (!item.student) return false;
      if (stuSectionFilter !== 'all' && item.section !== stuSectionFilter) return false;
      if (stuGenderFilter !== 'all' && item.gender !== stuGenderFilter) return false;
      if (stuAdmissionFilter === 'new' && item.admissionType === 'promotion') return false;
      if (stuAdmissionFilter === 'promotion' && item.admissionType !== 'promotion') return false;
      const isBen =
        classBeneficiaryStudentSet.has(item.studentId) ||
        (!beneficiaryRecords.some((br) => br.studentId === item.studentId) &&
          item.student.stipendStatus === 'approved');
      if (stuBenFilter === 'beneficiary' && !isBen) return false;
      if (stuBenFilter === 'non_beneficiary' && isBen) return false;
      if (stuSearch.trim()) {
        const q = stuSearch.trim().toLowerCase();
        const hay = `${item.student.nameBn} ${item.student.nameEn} ${item.student.permanentId} ${item.roll}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    selectedClassName,
    stuStatusFilter,
    classActiveEnrollments,
    students,
    school.id,
    stuSectionFilter,
    stuGenderFilter,
    stuAdmissionFilter,
    stuBenFilter,
    classBeneficiaryStudentSet,
    beneficiaryRecords,
    stuSearch,
  ]);

  const classSubjectsList = useMemo(() => {
    if (!selectedClassName) return [];
    const custom = schoolSubjects.filter(
      (s) => s.schoolId === school.id && s.academicYear === selectedYear && s.className === selectedClassName && s.status === 'active'
    );
    if (custom.length > 0) {
      return custom.map((s) => ({
        id: s.id,
        code: s.code,
        nameBn: s.nameBn,
        nameEn: s.nameEn,
        fullMarks: s.fullMarks,
        passMarks: s.passMarks,
        weeklyPeriods: s.weeklyPeriods,
        type: s.type,
        origin: s.origin,
      }));
    }
    return subjects
      .filter(
        (s) =>
          (!s.schoolId || s.schoolId === school.id) &&
          s.status !== 'archived' &&
          (s.className === selectedClassName ||
            (s.classRange || '').toLowerCase().includes(selectedClassName.toLowerCase()))
      )
      .map((s) => ({
        id: s.id,
        code: s.code,
        nameBn: s.nameBn,
        nameEn: s.nameEn,
        fullMarks: s.fullMarks,
        passMarks: s.passMarks,
        weeklyPeriods: s.weeklyPeriods,
        type: s.type,
        origin: 'government' as const,
      }));
  }, [selectedClassName, schoolSubjects, school.id, selectedYear, subjects]);

  const classExamsList = useMemo(
    () =>
      exams.filter(
        (ex) =>
          ex.className === selectedClassName &&
          (!ex.schoolId || ex.schoolId === school.id) &&
          (!ex.academicYear || ex.academicYear === selectedYear)
      ),
    [exams, selectedClassName, school.id, selectedYear]
  );

  const activeExam = useMemo(
    () => classExamsList.find((ex) => ex.id === selectedExamId) || classExamsList[0] || null,
    [classExamsList, selectedExamId]
  );

  const reportDataset = useMemo(
    () =>
      buildClassReportDataset({
        reportId: selectedReportId,
        schoolId: school.id,
        academicYear: selectedYear,
        className: selectedClassName || undefined,
        students,
        enrollments: studentEnrollments,
        classConfigs: effectiveClassConfigs,
        subjects,
        schoolSubjects,
        teacherAssignments,
        routineSlots,
        attendanceHistory,
        exams,
        homeworks: dailyLessons,
        beneficiaryRecords,
        distributions: benefitDistributions,
        teachers: schoolTeachers,
      }),
    [
      selectedReportId,
      school.id,
      selectedYear,
      selectedClassName,
      students,
      studentEnrollments,
      effectiveClassConfigs,
      subjects,
      schoolSubjects,
      teacherAssignments,
      routineSlots,
      attendanceHistory,
      exams,
      dailyLessons,
      beneficiaryRecords,
      benefitDistributions,
      schoolTeachers,
    ]
  );

  // KPI definitions
  const kpiCards: Array<{ key: EnrollmentKpiKey; bn: string; en: string; value: number; tone: string }> = [
    { key: 'totalActive', bn: 'মোট সক্রিয় শিক্ষার্থী', en: 'Total Active', value: schoolStats.totalActive, tone: 'text-slate-900 dark:text-white' },
    { key: 'male', bn: 'ছাত্র', en: 'Male', value: schoolStats.male, tone: 'text-blue-700 dark:text-blue-400' },
    { key: 'female', bn: 'ছাত্রী', en: 'Female', value: schoolStats.female, tone: 'text-rose-700 dark:text-rose-400' },
    { key: 'newAdmissions', bn: 'নতুন ভর্তি (উত্তীর্ণ বাদে)', en: 'New Admissions', value: schoolStats.newAdmissions, tone: 'text-emerald-700 dark:text-emerald-400' },
    { key: 'currentMonthAdmissions', bn: 'চলতি মাসের ভর্তি', en: 'Current Month', value: schoolStats.currentMonthAdmissions, tone: 'text-teal-700 dark:text-teal-400' },
    { key: 'currentYearAdmissions', bn: 'চলতি বছরের ভর্তি', en: 'Current Year', value: schoolStats.currentYearAdmissions, tone: 'text-indigo-700 dark:text-indigo-400' },
    { key: 'uniqueBeneficiaries', bn: 'একক সুবিধাভোগী', en: 'Beneficiaries', value: schoolStats.uniqueBeneficiaries, tone: 'text-violet-700 dark:text-violet-400' },
    { key: 'receivedBenefits', bn: 'সুবিধা প্রাপ্ত', en: 'Received', value: schoolStats.receivedBenefits, tone: 'text-emerald-700 dark:text-emerald-400' },
    { key: 'pendingBenefits', bn: 'সুবিধা অপেক্ষমাণ', en: 'Pending Benefit', value: schoolStats.pendingBenefits, tone: 'text-amber-700 dark:text-amber-400' },
    { key: 'transferredOut', bn: 'ছাড়পত্র / বদলি', en: 'Transferred Out', value: schoolStats.transferredOut, tone: 'text-slate-600 dark:text-slate-300' },
    { key: 'withdrawn', bn: 'ভর্তি বাতিল / প্রত্যাহার', en: 'Withdrawn', value: schoolStats.withdrawn, tone: 'text-red-700 dark:text-red-400' },
  ];

  // Action handlers
  const handleSaveRoll = (studentId: string) => {
    const res = executeStudentRollUpdate({
      studentId,
      newRoll: editingRollValue,
      academicYear: selectedYear,
      students,
      enrollments: studentEnrollments,
    });
    if (!res.ok) {
      notify('error', b(res.errorBn, res.errorEn, lang));
      return;
    }
    onUpdateStudentAndEnrollments?.(
      res.students,
      res.enrollments,
      'রোল নম্বর সফলভাবে হালনাগাদ হয়েছে।',
      'Roll number updated successfully.'
    );
    setEditingRollStudentId(null);
    notify('success', b('রোল নম্বর সংরক্ষণ হয়েছে।', 'Roll number saved.', lang));
  };

  const handleConfirmTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModalStudent || !transferTargetClass) return;
    const res = executeSectionOrClassTransfer({
      studentId: transferModalStudent.id,
      targetClassName: transferTargetClass,
      targetSection: transferTargetSection || 'A',
      targetRoll: transferTargetRoll ? Number(transferTargetRoll) : undefined,
      academicYear: selectedYear,
      actorName,
      reason: transferReason,
      students,
      enrollments: studentEnrollments,
    });
    if (!res.ok) {
      notify('error', b(res.errorBn, res.errorEn, lang));
      return;
    }
    onUpdateStudentAndEnrollments?.(
      res.students,
      res.enrollments,
      'শিক্ষার্থীর শ্রেণি/শাখা স্থানান্তর সম্পন্ন হয়েছে।',
      'Student class/section transfer completed.'
    );
    setTransferModalStudent(null);
    setTransferTargetRoll('');
    setTransferReason('');
    notify('success', b('স্থানান্তর সফল হয়েছে (নতুন ভর্তি হিসেবে গণনা হয়নি)।', 'Transfer saved (excluded from new admissions).', lang));
  };

  const handleWithdrawStudent = (stu: StudentRecord, wdMode: 'withdrawn' | 'released') => {
    const res = executeStudentWithdrawal({
      studentId: stu.id,
      academicYear: selectedYear,
      actorName,
      mode: wdMode,
      reason: wdMode === 'released' ? 'School Transfer Release' : 'Withdrawn from class',
      students,
      enrollments: studentEnrollments,
    });
    onUpdateStudentAndEnrollments?.(
      res.students,
      res.enrollments,
      wdMode === 'released' ? 'শিক্ষার্থীর ছাড়পত্র রেকর্ড হয়েছে।' : 'শিক্ষার্থীকে প্রত্যাহার করা হয়েছে।',
      wdMode === 'released' ? 'Student transfer release recorded.' : 'Student withdrawn from active roster.'
    );
    notify('success', b('তালিকা ও পরিসংখ্যান স্বয়ংক্রিয়ভাবে আপডেট হয়েছে।', 'Roster and school counts updated automatically.', lang));
  };

  const handleCreateBenefitProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProgNameBn.trim() && !newProgNameEn.trim()) return;
    const prog: BenefitProgramRecord = {
      id: `bprog-${Date.now()}`,
      schoolId: school.id,
      academicYear: selectedYear,
      nameBn: newProgNameBn.trim() || newProgNameEn.trim(),
      nameEn: newProgNameEn.trim() || newProgNameBn.trim(),
      category: newProgCategory,
      distributionFrequency: newProgFreq,
      defaultAmount: Number(newProgAmount || 0),
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    onSaveBenefitProgram?.(prog);
    setNewProgNameBn('');
    setNewProgNameEn('');
    notify('success', b('সুবিধা প্রোগ্রাম তৈরি হয়েছে।', 'Benefit program created.', lang));
  };

  const handleAssignBeneficiary = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === assignStudentId);
    const prog = benefitPrograms.find((p) => p.id === assignProgramId);
    if (!stu || !prog) {
      notify('error', b('শিক্ষার্থী ও প্রোগ্রাম নির্বাচন করুন।', 'Select both student and program.', lang));
      return;
    }
    const duplicateAssign = beneficiaryRecords.find(
      (br) =>
        br.studentId === stu.id &&
        br.programId === prog.id &&
        br.academicYear === selectedYear &&
        br.eligibilityStatus !== 'discontinued'
    );
    if (duplicateAssign) {
      notify('error', b('এই শিক্ষার্থী ইতিমধ্যে এই প্রোগ্রামে নিবন্ধিত।', 'Student is already enrolled in this program.', lang));
      return;
    }
    const rec: BeneficiaryRecord = {
      id: `ben-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      schoolId: school.id,
      academicYear: selectedYear,
      studentId: stu.id,
      permanentId: stu.permanentId,
      studentName: stu.nameEn || stu.nameBn,
      className: stu.className,
      section: stu.section || 'A',
      programId: prog.id,
      programName: prog.nameEn || prog.nameBn,
      category: prog.category,
      distributionFrequency: prog.distributionFrequency,
      eligibilityStatus: assignEligibility,
      benefitAmount: Number(assignAmount || prog.defaultAmount || 0),
      startDate: assignStartDate,
      verifiedBy: assignEligibility === 'approved' ? actorName : undefined,
      verifiedAt: assignEligibility === 'approved' ? new Date().toISOString().slice(0, 10) : undefined,
      remarks: assignRemarks,
      createdAt: new Date().toISOString(),
    };
    onSaveBeneficiaryRecord?.(rec);
    setAssignRemarks('');
    notify('success', b('সুবিধাভোগী তালিকাভুক্ত হয়েছে।', 'Beneficiary enrolled successfully.', lang));
  };

  const handleRecordDistributionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ben = beneficiaryRecords.find((item) => item.id === payoutBenId);
    if (!ben) {
      notify('error', b('সুবিধাভোগী নির্বাচন করুন।', 'Select a beneficiary record.', lang));
      return;
    }
    const prog = benefitPrograms.find((p) => p.id === ben.programId);
    const res = recordBenefitDistributionSafe({
      beneficiary: ben,
      program: prog,
      periodKey: payoutPeriodKey,
      amount: payoutAmount === '' ? ben.benefitAmount : Number(payoutAmount),
      distributedAt: payoutDate,
      distributedBy: actorName,
      existingDistributions: benefitDistributions,
    });
    if (!res.ok) {
      notify('error', b(res.reasonBn, res.reasonEn, lang));
      return;
    }
    const persisted = await Promise.resolve(onRecordBenefitDistribution?.(res.record));
    if (persisted && persisted.ok === false) {
      notify('error', persisted.error || b('বিতরণ সংরক্ষণ ব্যর্থ হয়েছে।', 'Failed to record distribution.', lang));
      return;
    }
    setPayoutAmount('');
    notify('success', b('সুবিধা বিতরণ সফলভাবে নথিভুক্ত হয়েছে।', 'Benefit distribution recorded.', lang));
  };

  const handleAssignClassTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassName || !ctTeacherId) return;
    const teacher = schoolTeachers.find((t) => t.id === ctTeacherId);
    if (!teacher) return;
    const existingCfg = effectiveClassConfigs.find(
      (c) => (!c.schoolId || c.schoolId === school.id) && c.className === selectedClassName && (c.section || 'A') === ctSection
    );
    const prevTeacherId = existingCfg?.classTeacherId;
    const prevTeacherName = existingCfg?.classTeacherName;
    const updatedCfg: ClassSectionRoomConfig = existingCfg
      ? {
          ...existingCfg,
          schoolId: school.id,
          academicYear: selectedYear,
          classTeacherId: teacher.id,
          classTeacherName: teacher.nameEn || teacher.nameBn,
          enrolledCount: classActiveEnrollments.filter((v) => v.section === ctSection).length,
        }
      : {
          id: `cls-${school.id}-${selectedClassName}-${ctSection}-${Date.now()}`,
          schoolId: school.id,
          className: selectedClassName,
          section: ctSection,
          academicYear: selectedYear,
          roomNo: '101',
          capacity: 40,
          enrolledCount: classActiveEnrollments.filter((v) => v.section === ctSection).length,
          classTeacherId: teacher.id,
          classTeacherName: teacher.nameEn || teacher.nameBn,
        };
    onAddOrUpdateClassSection?.(updatedCfg);
    const hist = createTeacherAssignmentAuditEntry({
      schoolId: school.id,
      academicYear: selectedYear,
      className: selectedClassName,
      section: ctSection,
      assignmentType: 'class_teacher',
      previousTeacherId: prevTeacherId,
      previousTeacherName: prevTeacherName,
      newTeacherId: teacher.id,
      newTeacherName: teacher.nameEn || teacher.nameBn,
      changedBy: actorName,
      reason: prevTeacherId ? 'Class Teacher Replacement' : 'Class Teacher Assignment',
    });
    const dummyAsg: TeacherSubjectAssignment = {
      id: `ta-ct-sync-${Date.now()}`,
      academicYear: selectedYear,
      teacherId: teacher.id,
      teacherName: teacher.nameEn || teacher.nameBn,
      subjectCode: 'CT',
      subjectBn: 'শ্রেণি তত্ত্বাবধান',
      subjectEn: 'Class Coordination',
      className: selectedClassName,
      section: ctSection,
      weeklyPeriods: 1,
      room: updatedCfg.roomNo || '101',
      assignedBy: actorName,
      assignedDate: new Date().toISOString().slice(0, 10),
    };
    onAddOrUpdateTeacherSubjectAssignment?.(dummyAsg, hist);
    notify('success', b('শ্রেণি শিক্ষক নির্ধারণ সম্পন্ন হয়েছে।', 'Class Teacher assigned and logged.', lang));
  };

  const handleAssignSubjectTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassName || !stTeacherId || !stSubjectCode) return;
    const teacher = schoolTeachers.find((t) => t.id === stTeacherId);
    const sub = classSubjectsList.find((s) => s.code === stSubjectCode || s.nameEn === stSubjectCode);
    if (!teacher || !sub) return;
    const existing = teacherAssignments.find(
      (a) =>
        a.className === selectedClassName &&
        (a.section || 'A') === stSection &&
        (a.subjectCode === sub.code || a.subjectEn === sub.nameEn)
    );
    const nextAsg: TeacherSubjectAssignment = {
      id: existing ? existing.id : `ta-${Date.now()}`,
      academicYear: selectedYear,
      teacherId: teacher.id,
      teacherName: teacher.nameEn || teacher.nameBn,
      subjectCode: sub.code,
      subjectBn: sub.nameBn,
      subjectEn: sub.nameEn,
      className: selectedClassName,
      section: stSection,
      weeklyPeriods: Number(stPeriods || 5),
      room: existing?.room || '101',
      assignedBy: actorName,
      assignedDate: new Date().toISOString().slice(0, 10),
    };
    const hist = createTeacherAssignmentAuditEntry({
      schoolId: school.id,
      academicYear: selectedYear,
      className: selectedClassName,
      section: stSection,
      assignmentType: 'subject_teacher',
      subjectCode: sub.code,
      subjectName: sub.nameEn,
      previousTeacherId: existing?.teacherId,
      previousTeacherName: existing?.teacherName,
      newTeacherId: teacher.id,
      newTeacherName: teacher.nameEn || teacher.nameBn,
      changedBy: actorName,
    });
    onAddOrUpdateTeacherSubjectAssignment?.(nextAsg, hist);
    notify('success', b('বিষয় শিক্ষক সংযুক্ত করা হয়েছে।', 'Subject teacher assigned.', lang));
  };

  const handleSaveTimetableSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassName || !ttSubject) return;
    const teacher = schoolTeachers.find((t) => t.id === ttTeacherId);
    const cand: RoutineSlot = {
      id: `slot-${Date.now()}`,
      schoolId: school.id,
      dayOfWeek: ttDay,
      period: Number(ttPeriod || 1),
      timeRange: ttTimeRange,
      className: selectedClassName,
      section: ttSection || 'A',
      subjectBn: ttSubject,
      subjectEn: ttSubject,
      teacherId: teacher?.id || '',
      teacherName: teacher ? teacher.nameEn || teacher.nameBn : 'Unassigned',
      room: ttRoom,
      status: ttStatus,
    };
    const conflict = detectTimetableSlotConflict(cand, routineSlots);
    if (conflict.hasConflict) {
      notify('error', b(conflict.reasonBn || 'রুটিন দ্বন্দ্ব রয়েছে।', conflict.reasonEn || 'Timetable conflict detected.', lang));
      return;
    }
    onSaveRoutineSlot?.(cand);
    notify('success', b('ক্লাস রুটিন স্লট সংরক্ষিত হয়েছে।', 'Timetable slot saved.', lang));
  };

  const handleSaveClassAttendance = () => {
    if (!selectedClassName) return;
    const scopedStudents = classActiveEnrollments.filter(
      (v) => attSection === 'all' || v.section === attSection
    );
    const entries: StudentAttendanceHistoryEntry[] = scopedStudents.map((v) => ({
      id: `att-${school.id}-${v.studentId}-${attDate}`,
      studentId: v.studentId,
      schoolId: school.id,
      dateIso: attDate,
      status: attDraft[v.studentId] || 'present',
      scanTime: attDraft[v.studentId] === 'absent' ? undefined : '09:15 AM',
      source: 'manual_teacher',
      guardianNotified: true,
    }));
    onMarkStudentAttendance?.(entries);
    notify('success', b(`${entries.length} জন শিক্ষার্থীর উপস্থিতি সংরক্ষণ হয়েছে।`, `Saved attendance for ${entries.length} students.`, lang));
  };

  const handleSaveMarksForSubject = () => {
    if (!activeExam || !selectedMarksSubject) return;
    const subMeta = classSubjectsList.find((s) => s.nameEn === selectedMarksSubject || s.nameBn === selectedMarksSubject);
    const fullMarks = subMeta?.fullMarks || activeExam.fullMarks || 100;
    const passMarks = subMeta?.passMarks || Math.round(fullMarks * 0.33);

    const remainingEntries = activeExam.entries.filter((e) => e.subjectEn !== selectedMarksSubject);
    const nextSubjectEntries: ExamMarkEntry[] = classActiveEnrollments.map((v) => {
      const draft = marksDraft[v.studentId] || { written: 60, mcq: 10, oral: 5, continuous: 5 };
      return {
        studentId: v.studentId,
        studentName: v.student?.nameEn || v.student?.nameBn || v.studentId,
        roll: v.roll,
        className: v.className,
        subjectBn: subMeta?.nameBn || selectedMarksSubject,
        subjectEn: selectedMarksSubject,
        written: Number(draft.written || 0),
        mcq: Number(draft.mcq || 0),
        oral: Number(draft.oral || 0),
        continuous: Number(draft.continuous || 0),
        fullMarks,
        passMarks,
      };
    });

    const prevSubs = activeExam.subjectSubmissions || [];
    const nextSubs = prevSubs.some((s) => s.subjectEn === selectedMarksSubject)
      ? prevSubs.map((s) =>
          s.subjectEn === selectedMarksSubject
            ? { ...s, status: 'verified' as const, submittedAt: new Date().toISOString() }
            : s
        )
      : [
          ...prevSubs,
          {
            id: `subm-${Date.now()}`,
            schoolId: school.id,
            academicYear: selectedYear,
            examId: activeExam.id,
            className: activeExam.className,
            subjectBn: subMeta?.nameBn || selectedMarksSubject,
            subjectEn: selectedMarksSubject,
            teacherId: teacherId || 'admin',
            teacherName: actorName,
            status: 'verified' as const,
            submittedAt: new Date().toISOString(),
          },
        ];

    onUpdateExam?.({
      ...activeExam,
      status: activeExam.status === 'published' ? 'published' : 'marks_entry',
      entries: [...remainingEntries, ...nextSubjectEntries],
      subjectSubmissions: nextSubs,
    });
    notify('success', b('বিষয়ের নম্বর সংরক্ষণ ও যাচাই সম্পন্ন হয়েছে।', 'Subject marks saved and verified.', lang));
  };

  const handlePublishExamResults = (exam: ExamRecord) => {
    const readiness = checkExamPublishReadiness({
      exam,
      activeStudents: classActiveEnrollments,
      expectedSubjects: classSubjectsList.map((s) => s.nameEn),
    });
    if (!readiness.canPublish) {
      notify(
        'error',
        b(
          `ফলাফল প্রকাশ করা যাবে না — বাকি বিষয়: ${readiness.missingSubjects.join(', ') || 'নাই'}, অসম্পূর্ণ শিক্ষার্থী: ${readiness.incompleteStudentsCount}`,
          `Cannot publish incomplete results — Missing subjects: ${readiness.missingSubjects.join(', ') || 'none'}, Missing student marks: ${readiness.incompleteStudentsCount}`,
          lang
        )
      );
      return;
    }
    onUpdateExam?.({
      ...exam,
      status: 'published',
      publishedAt: new Date().toISOString().slice(0, 10),
    });
    notify('success', b('ফলাফল সফলভাবে প্রকাশিত হয়েছে।', 'Exam results published.', lang));
  };

  // Determine KPI drill-down students list
  const kpiStudentsList = useMemo(() => {
    if (!kpiDrilldown) return [];
    const list = filterStudentsByKpiMetric(schoolStats, kpiDrilldown.key, students);
    if (!kpiSearch.trim()) return list;
    const q = kpiSearch.trim().toLowerCase();
    return list.filter((s) =>
      `${s.nameBn} ${s.nameEn} ${s.permanentId} ${s.className} ${s.section} ${s.roll}`.toLowerCase().includes(q)
    );
  }, [kpiDrilldown, schoolStats, students, kpiSearch]);

  // === RENDER ===
  return (
    <div className="space-y-5 text-xs">
      {/* Feedback Alert */}
      {feedbackBanner && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
              : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <span className="font-semibold">{feedbackBanner.text}</span>
          <button type="button" onClick={() => setFeedbackBanner(null)} className="p-1 cursor-pointer" aria-label="Dismiss alert">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          {selectedClassName ? (
            <button
              type="button"
              onClick={() => {
                setSelectedClassName(null);
                setActiveClassTab('overview');
                onBackFromClass?.();
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {b('সব শ্রেণি', 'All Classes', lang)}
            </button>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <GraduationCap className="w-5 h-5" />
            </div>
          )}
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {selectedClassName
                ? `${selectedClassName} — ${b('পূর্ণাঙ্গ শ্রেণি ব্যবস্থাপনা', 'Class Management Cockpit', lang)}`
                : b('কেন্দ্রীয় শ্রেণি ও শিক্ষার্থী ব্যবস্থাপনা', 'Centralized Class & Enrollment Management', lang)}
            </h1>
            <p className="text-slate-500 dark:text-slate-400">
              {b(school.nameBn, school.nameEn, lang)} · {b('শিক্ষাবর্ষ', 'Academic Year', lang)}: <span className="font-semibold tabular-nums">{selectedYear}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="cm-academic-year">Academic Year</label>
          <select
            id="cm-academic-year"
            data-testid="cm-year-select"
            value={selectedYear}
            onChange={(e) => handleYearChange(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-slate-800 dark:text-slate-100"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          {selectedClassName && (
            <select
              aria-label="Switch Class"
              value={selectedClassName}
              onChange={(e) => {
                setSelectedClassName(e.target.value);
                setSelectedStudentIds([]);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
            >
              {classSummaries.map((cs) => (
                <option key={cs.className} value={cs.className}>{cs.className}</option>
              ))}
            </select>
          )}

          {isAdminMode && onOpenAcademicSetup && !selectedClassName && (
            <button
              type="button"
              onClick={onOpenAcademicSetup}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              {b('শ্রেণি ও বিষয় সেটআপ', 'Class & Subject Setup', lang)}
            </button>
          )}

          {(isAdminMode || teacherPermissions?.addStudent) && onOpenAdmissionModal && (
            <button
              type="button"
              data-testid="cm-direct-admission-btn"
              onClick={() =>
                onOpenAdmissionModal({
                  className: selectedClassName || classSummaries[0]?.className || 'Class 1',
                  section: selectedClassSummary?.sections[0] || 'A',
                  academicYear: selectedYear,
                })
              }
              className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {selectedClassName
                ? b(`${selectedClassName}-এ নতুন ভর্তি`, `Admit to ${selectedClassName}`, lang)
                : b('নতুন শিক্ষার্থী ভর্তি', 'New Admission', lang)}
            </button>
          )}
        </div>
      </div>

      {/* === SCHOOL DASHBOARD MODE (when no single class is focused) === */}
      {!selectedClassName && (
        <>
          {/* Automatic Dynamic KPI Strip — Clickable */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 no-print">
            {kpiCards.map((kpi) => (
              <button
                key={kpi.key}
                type="button"
                data-testid={`kpi-card-${kpi.key}`}
                onClick={() => {
                  setKpiSearch('');
                  setKpiDrilldown({ key: kpi.key, label: b(kpi.bn, kpi.en, lang) });
                }}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 rounded-xl p-3.5 transition-colors cursor-pointer"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {b(kpi.bn, kpi.en, lang)}
                </div>
                <div className={`text-xl font-bold tabular-nums mt-1 ${kpi.tone}`}>
                  {kpi.value}
                </div>
                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5 font-semibold">
                  {b('তালিকা দেখুন →', 'View list →', lang)}
                </div>
              </button>
            ))}
          </div>

          {/* Section Switcher */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5 no-print">
            {[
              { id: 'classes' as const, bn: 'শ্রেণি ডিরেক্টরি', en: 'Class Cards & Management', icon: BookOpen },
              { id: 'monthly_admissions' as const, bn: 'মাসভিত্তিক ভর্তি (জানু–ডিসে)', en: 'Month-Wise Admissions (Jan–Dec)', icon: CalendarDays },
              { id: 'beneficiaries' as const, bn: 'সুবিধাভোগী ও বিতরণ', en: 'Beneficiaries & Distribution', icon: Gift },
              { id: 'reports' as const, bn: 'রিপোর্ট ও বিশ্লেষণ (১৬টি)', en: 'Reports & Analytics (16)', icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = sectionView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`cm-section-${tab.id}`}
                  onClick={() => setSectionView(tab.id)}
                  className={`h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-emerald-600'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {b(tab.bn, tab.en, lang)}
                </button>
              );
            })}
          </div>

          {/* 1. CLASS CARDS DIRECTORY */}
          {sectionView === 'classes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {classSummaries.length === 0 ? (
                <div className="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-slate-500">
                  {b('এই শিক্ষাবর্ষে কোনো সক্রিয় শ্রেণি কনফিগার নেই।', 'No active classes configured for this academic year.', lang)}
                </div>
              ) : (
                classSummaries.map((cls) => (
                  <div
                    key={cls.className}
                    data-testid={`class-card-${cls.className}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-base font-bold text-slate-900 dark:text-white">{cls.className}</h2>
                          <div className="text-slate-500 mt-0.5">
                            {b('শাখা', 'Sections', lang)}: {cls.sections.join(', ')} · {cls.subjectCount} {b('টি বিষয়', 'Subjects', lang)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{cls.totalStudents}</div>
                          <div className="text-[11px] text-slate-500">{b('মোট শিক্ষার্থী', 'Students', lang)}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5 border border-slate-200/70 dark:border-slate-800">
                        <div>
                          <div className="text-[10px] text-slate-500">{b('ছাত্র', 'Male', lang)}</div>
                          <div className="font-bold tabular-nums text-blue-700 dark:text-blue-400">{cls.maleStudents}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">{b('ছাত্রী', 'Female', lang)}</div>
                          <div className="font-bold tabular-nums text-rose-700 dark:text-rose-400">{cls.femaleStudents}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">{b('নতুন ভর্তি', 'New Adm', lang)}</div>
                          <div className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{cls.newAdmissions}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">{b('সুবিধাভোগী', 'Benef.', lang)}</div>
                          <div className="font-bold tabular-nums text-violet-700 dark:text-violet-400">{cls.uniqueBeneficiaries}</div>
                        </div>
                      </div>

                      {/* Section Breakdown */}
                      <div className="space-y-1">
                        {cls.sectionBreakdown.map((sb) => (
                          <div key={sb.section} className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                            <span>
                              <strong>{sb.section}</strong> {sb.classTeacherName ? `· ${sb.classTeacherName}` : ''}
                            </span>
                            <span className="tabular-nums">
                              {sb.total} ({b('ছাত্র', 'M', lang)} {sb.male} / {b('ছাত্রী', 'F', lang)} {sb.female})
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Academic Snapshot */}
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                        <div>{b('উপস্থিতি', 'Attendance', lang)}: <strong className="tabular-nums text-slate-900 dark:text-white">{cls.attendanceRatePct}%</strong></div>
                        <div>{b('রুটিন স্লট', 'Timetable', lang)}: <strong className="tabular-nums text-slate-900 dark:text-white">{cls.timetableSlotCount}</strong></div>
                        <div>{b('আসন্ন পরীক্ষা', 'Upcoming Exams', lang)}: <strong className="tabular-nums">{cls.upcomingExamsCount}</strong></div>
                        <div>{b('ফলাফল প্রকাশিত', 'Published Results', lang)}: <strong className="tabular-nums">{cls.publishedResultsCount}/{cls.totalResultsCount}</strong></div>
                      </div>

                      {cls.unassignedSubjectsCount > 0 && (
                        <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-center gap-1.5 font-medium">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {b('শিক্ষক নির্ধারণ বাকি:', 'Unassigned subjects:', lang)} {cls.unassignedSubjects.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid={`view-class-btn-${cls.className}`}
                      onClick={() => {
                        setSelectedClassName(cls.className);
                        setActiveClassTab('overview');
                        setSelectedStudentIds([]);
                      }}
                      className="w-full h-9 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                    >
                      {b('শ্রেণি দেখুন ও পরিচালনা করুন (View Class)', 'View Class', lang)}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 2. MONTH-WISE ADMISSIONS (JAN-DEC) */}
          {sectionView === 'monthly_admissions' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {b('মাসভিত্তিক ভর্তি পরিসংখ্যান (জানুয়ারি – ডিসেম্বর)', 'Month-Wise Admission Analytics (January – December)', lang)}
                    </h2>
                    <p className="text-slate-500">
                      {b(
                        'প্রকৃত ভর্তি তারিখ অনুযায়ী গণনা (শ্রেণি উত্তীর্ণ বা অভ্যন্তরীণ শাখা স্থানান্তর এখানে নতুন ভর্তি হিসেবে যুক্ত হয় না)।',
                        'Calculated from admission date (internal promotions and section transfers are excluded).',
                        lang
                      )}
                    </p>
                  </div>
                  <div className="flex gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => {
                        const ds = buildClassReportDataset({
                          reportId: 'monthly_admission',
                          schoolId: school.id,
                          academicYear: selectedYear,
                          students,
                          enrollments: studentEnrollments,
                          classConfigs: effectiveClassConfigs,
                          subjects,
                          teacherAssignments,
                          routineSlots,
                          attendanceHistory,
                          exams,
                        });
                        handleExportCsv(`monthly-admissions-${selectedYear}.csv`, serializeReportToCsv(ds));
                      }}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> {b('প্রিন্ট', 'Print', lang)}
                    </button>
                  </div>
                </div>

                {/* Filters */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 no-print">
                  <select value={maMonth} onChange={(e) => setMaMonth(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="all">{b('সব মাস', 'All Months', lang)}</option>
                    {monthlyReport.months.map((m) => (
                      <option key={m.monthKey} value={m.monthKey}>{b(m.monthLabelBn, m.monthLabelEn, lang)}</option>
                    ))}
                  </select>
                  <select value={maClass} onChange={(e) => setMaClass(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="all">{b('সব শ্রেণি', 'All Classes', lang)}</option>
                    {classSummaries.map((c) => (
                      <option key={c.className} value={c.className}>{c.className}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={maSection === 'all' ? '' : maSection}
                    onChange={(e) => setMaSection(e.target.value || 'all')}
                    placeholder={b('শাখা ফিল্টার (ঐচ্ছিক)', 'Section filter', lang)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <select value={maGender} onChange={(e) => setMaGender(e.target.value as 'all' | 'Male' | 'Female')} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="all">{b('সব লিঙ্গ', 'All Genders', lang)}</option>
                    <option value="Male">{b('ছাত্র', 'Male', lang)}</option>
                    <option value="Female">{b('ছাত্রী', 'Female', lang)}</option>
                  </select>
                  <select value={maType} onChange={(e) => setMaType(e.target.value as 'all' | 'new' | 'transfer_in')} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="all">{b('সব ধরনের ভর্তি', 'All Admission Types', lang)}</option>
                    <option value="new">{b('প্রথম ভর্তি', 'First-Time', lang)}</option>
                    <option value="transfer_in">{b('বদলি আগত', 'Transfer-In', lang)}</option>
                  </select>
                </div>

                {/* 12-Month Visual Bar Chart */}
                {(() => {
                  const maxVal = Math.max(1, ...monthlyReport.months.map((m) => m.total));
                  return (
                    <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-36 pt-4 px-2 border border-slate-100 dark:border-slate-800 rounded-xl bg-slate-50/60 dark:bg-slate-800/30">
                      {monthlyReport.months.map((m) => {
                        const pct = Math.round((m.total / maxVal) * 100);
                        return (
                          <div key={m.monthKey} className="flex flex-col items-center gap-1 h-full justify-end">
                            <span className="text-[10px] font-bold tabular-nums text-slate-700 dark:text-slate-200">{m.total}</span>
                            <div
                              className="w-full max-w-[26px] rounded-t-md bg-emerald-600 dark:bg-emerald-500 transition-all"
                              style={{ height: `${Math.max(m.total > 0 ? 12 : 3, pct * 0.72)}%` }}
                              title={`${m.monthLabelEn}: ${m.total}`}
                            />
                            <span className="text-[10px] text-slate-500 font-medium">{m.monthLabelEn.slice(0, 3)}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Month-Wise Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3">{b('মাস', 'Month', lang)}</th>
                        <th className="py-2 px-2 text-right">{b('মোট নতুন', 'Total', lang)}</th>
                        <th className="py-2 px-2 text-right">{b('ছাত্র', 'Male', lang)}</th>
                        <th className="py-2 px-2 text-right">{b('ছাত্রী', 'Female', lang)}</th>
                        <th className="py-2 px-2 text-right">{b('প্রথম ভর্তি', 'First-Time', lang)}</th>
                        <th className="py-2 px-2 text-right">{b('বদলি আগত', 'Transfer-In', lang)}</th>
                        <th className="py-2 px-2 text-right">{b('বাতিল', 'Cancelled', lang)}</th>
                        <th className="py-2 pl-3">{b('শ্রেণি বিন্যাস', 'Class Breakdown', lang)}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {monthlyReport.months.map((m) => (
                        <tr key={m.monthKey} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{b(m.monthLabelBn, m.monthLabelEn, lang)}</td>
                          <td className="py-2 px-2 text-right font-bold tabular-nums">{m.total}</td>
                          <td className="py-2 px-2 text-right tabular-nums text-blue-700 dark:text-blue-400">{m.male}</td>
                          <td className="py-2 px-2 text-right tabular-nums text-rose-700 dark:text-rose-400">{m.female}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{m.firstTime}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{m.transferIn}</td>
                          <td className="py-2 px-2 text-right tabular-nums text-red-600">{m.cancelledOrWithdrawn}</td>
                          <td className="py-2 pl-3 text-slate-500">
                            {Object.entries(m.byClass).map(([cls, cnt]) => `${cls}: ${cnt}`).join(', ') || '—'}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50 dark:bg-slate-800/50 font-bold">
                        <td className="py-2 pr-3">{b('সর্বমোট', 'Totals', lang)}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{monthlyReport.totals.total}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{monthlyReport.totals.male}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{monthlyReport.totals.female}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{monthlyReport.totals.firstTime}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{monthlyReport.totals.transferIn}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{monthlyReport.totals.cancelledOrWithdrawn}</td>
                        <td className="py-2 pl-3" />
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. BENEFICIARIES & BENEFIT DISTRIBUTION */}
          {sectionView === 'beneficiaries' && (
            <div className="space-y-4">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-500">{b('একক সুবিধাভোগী শিক্ষার্থী', 'Unique Beneficiaries', lang)}</div>
                  <div className="text-xl font-bold tabular-nums text-violet-700 dark:text-violet-400 mt-1">{beneficiaryStats.uniqueBeneficiaryCount}</div>
                  <div className="text-[10px] text-slate-400">{beneficiaryStats.totalProgramAssignments} {b('টি প্রোগ্রাম বরাদ্দ', 'assignments', lang)}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-500">{b('সময়কালে প্রাপ্ত', 'Received in Period', lang)}</div>
                  <div className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">{beneficiaryStats.receivedInPeriodStudentIds.length}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-500">{b('অপেক্ষমাণ শিক্ষার্থী', 'Pending in Period', lang)}</div>
                  <div className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-1">{beneficiaryStats.pendingInPeriodStudentIds.length}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-500">{b('মোট বিতরণকৃত অর্থ', 'Distributed Amount', lang)}</div>
                  <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">৳{beneficiaryStats.totalDistributedAmount}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-500">{b('অবশিষ্ট বকেয়া', 'Pending Amount', lang)}</div>
                  <div className="text-xl font-bold tabular-nums text-slate-700 dark:text-slate-300 mt-1">৳{beneficiaryStats.totalPendingAmount}</div>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2.5 no-print">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="month"
                    aria-label="Distribution Period"
                    value={benPeriod}
                    onChange={(e) => setBenPeriod(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <select value={benCategoryFilter} onChange={(e) => setBenCategoryFilter(e.target.value as BeneficiaryCategory | 'all')} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="all">{b('সব ক্যাটাগরি', 'All Categories', lang)}</option>
                    {BENEFICIARY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select value={benClassFilter} onChange={(e) => setBenClassFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="all">{b('সব শ্রেণি', 'All Classes', lang)}</option>
                    {classSummaries.map((c) => <option key={c.className} value={c.className}>{c.className}</option>)}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const ds = buildClassReportDataset({
                      reportId: 'beneficiary_distribution',
                      schoolId: school.id,
                      academicYear: selectedYear,
                      students,
                      enrollments: studentEnrollments,
                      classConfigs: effectiveClassConfigs,
                      subjects,
                      teacherAssignments,
                      routineSlots,
                      attendanceHistory,
                      exams,
                      beneficiaryRecords,
                      distributions: benefitDistributions,
                    });
                    handleExportCsv(`beneficiaries-${selectedYear}.csv`, serializeReportToCsv(ds));
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> {b('সুবিধাভোগী CSV', 'Export CSV', lang)}
                </button>
              </div>

              {isAdminMode && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 no-print">
                  {/* Create Program */}
                  <form onSubmit={handleCreateBenefitProgram} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <div className="font-bold text-slate-900 dark:text-white">{b('১. নতুন সুবিধা প্রোগ্রাম তৈরি', '1. Create Benefit Program', lang)}</div>
                    <input type="text" value={newProgNameBn} onChange={(e) => setNewProgNameBn(e.target.value)} placeholder={b('প্রোগ্রামের নাম (বাংলা)', 'Program Name (Bangla)', lang)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    <input type="text" value={newProgNameEn} onChange={(e) => setNewProgNameEn(e.target.value)} placeholder="Program Name (English)" className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    <div className="grid grid-cols-2 gap-2">
                      <select value={newProgCategory} onChange={(e) => setNewProgCategory(e.target.value as BeneficiaryCategory)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        {BENEFICIARY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <select value={newProgFreq} onChange={(e) => setNewProgFreq(e.target.value as BenefitDistributionFrequency)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="annual">Annual</option>
                        <option value="one_time">One-Time</option>
                      </select>
                    </div>
                    <input type="number" min={0} value={newProgAmount} onChange={(e) => setNewProgAmount(Number(e.target.value))} placeholder="Default Amount (BDT)" className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    <button type="submit" data-testid="create-benefit-program-btn" className="w-full h-9 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white font-semibold cursor-pointer">
                      {b('প্রোগ্রাম যোগ করুন', 'Save Program', lang)}
                    </button>
                  </form>

                  {/* Assign Student to Program */}
                  <form onSubmit={handleAssignBeneficiary} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <div className="font-bold text-slate-900 dark:text-white">{b('২. শিক্ষার্থীকে প্রোগ্রামে যুক্ত করুন', '2. Enroll Beneficiary Student', lang)}</div>
                    <select value={assignStudentId} onChange={(e) => setAssignStudentId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                      <option value="">{b('শিক্ষার্থী নির্বাচন করুন', 'Select Active Student', lang)}</option>
                      {schoolStats.activeEnrollments.map((v) => (
                        <option key={v.studentId} value={v.studentId}>
                          {v.className} ({v.section}) #{v.roll} — {v.student?.nameEn || v.student?.nameBn}
                        </option>
                      ))}
                    </select>
                    <select value={assignProgramId} onChange={(e) => {
                      setAssignProgramId(e.target.value);
                      const p = benefitPrograms.find((pr) => pr.id === e.target.value);
                      if (p?.defaultAmount !== undefined) setAssignAmount(p.defaultAmount);
                    }} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                      <option value="">{b('সুবিধা প্রোগ্রাম নির্বাচন করুন', 'Select Benefit Program', lang)}</option>
                      {benefitPrograms.filter((p) => p.schoolId === school.id).map((p) => (
                        <option key={p.id} value={p.id}>{b(p.nameBn, p.nameEn, lang)} ({p.distributionFrequency})</option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <select value={assignEligibility} onChange={(e) => setAssignEligibility(e.target.value as BeneficiaryRecord['eligibilityStatus'])} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        <option value="approved">Approved</option>
                        <option value="pending">Pending</option>
                        <option value="suspended">Suspended</option>
                        <option value="discontinued">Discontinued</option>
                      </select>
                      <input type="number" min={0} value={assignAmount} onChange={(e) => setAssignAmount(Number(e.target.value))} placeholder="Amount" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="date" value={assignStartDate} onChange={(e) => setAssignStartDate(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                      <input type="text" value={assignRemarks} onChange={(e) => setAssignRemarks(e.target.value)} placeholder="Remarks" className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <button type="submit" data-testid="assign-beneficiary-btn" className="w-full h-9 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                      {b('সুবিধাভোগী যুক্ত করুন', 'Assign Beneficiary', lang)}
                    </button>
                  </form>

                  {/* Record Payout */}
                  <form onSubmit={handleRecordDistributionSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <div className="font-bold text-slate-900 dark:text-white">{b('৩. সুবিধা বিতরণ রেকর্ড (ডাবল-পেমেন্ট রোধ)', '3. Record Distribution (Duplicate Guarded)', lang)}</div>
                    <select value={payoutBenId} onChange={(e) => setPayoutBenId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                      <option value="">{b('অনুমোদিত সুবিধাভোগী নির্বাচন করুন', 'Select Approved Beneficiary', lang)}</option>
                      {beneficiaryRecords.filter((br) => br.schoolId === school.id && br.eligibilityStatus === 'approved').map((br) => (
                        <option key={br.id} value={br.id}>
                          {br.studentName} ({br.className}) — {br.programName}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="text" value={payoutPeriodKey} onChange={(e) => setPayoutPeriodKey(e.target.value)} placeholder="Period e.g. 2026-04" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                      <input type="number" min={0} value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value === '' ? '' : Number(e.target.value))} placeholder="Amount (optional)" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <input type="date" value={payoutDate} onChange={(e) => setPayoutDate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    <button type="submit" data-testid="record-distribution-btn" className="w-full h-9 rounded-lg bg-violet-700 text-white font-semibold cursor-pointer">
                      {b('বিতরণ নিশ্চিত করুন', 'Record Distribution', lang)}
                    </button>
                  </form>
                </div>
              )}

              {/* Beneficiary Ledger */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 overflow-x-auto">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                  {b('সুবিধাভোগী শিক্ষার্থী তালিকা', 'Beneficiary Assignments', lang)}
                </h3>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3">{b('শিক্ষার্থী', 'Student', lang)}</th>
                      <th className="py-2 px-2">{b('শ্রেণি', 'Class', lang)}</th>
                      <th className="py-2 px-2">{b('প্রোগ্রাম', 'Program', lang)}</th>
                      <th className="py-2 px-2">{b('ক্যাটাগরি', 'Category', lang)}</th>
                      <th className="py-2 px-2">{b('ধরন', 'Frequency', lang)}</th>
                      <th className="py-2 px-2 text-right">{b('পরিমাণ', 'Amount', lang)}</th>
                      <th className="py-2 px-2">{b('অবস্থা', 'Eligibility', lang)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {beneficiaryRecords
                      .filter(
                        (br) =>
                          br.schoolId === school.id &&
                          br.academicYear === selectedYear &&
                          (benClassFilter === 'all' || br.className === benClassFilter) &&
                          (benCategoryFilter === 'all' || br.category === benCategoryFilter)
                      )
                      .map((br) => (
                        <tr key={br.id}>
                          <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{br.studentName}</td>
                          <td className="py-2 px-2">{br.className} ({br.section})</td>
                          <td className="py-2 px-2">{br.programName}</td>
                          <td className="py-2 px-2">{br.category}</td>
                          <td className="py-2 px-2 capitalize">{br.distributionFrequency}</td>
                          <td className="py-2 px-2 text-right tabular-nums">৳{br.benefitAmount}</td>
                          <td className="py-2 px-2">
                            {isAdminMode ? (
                              <select
                                aria-label={`Eligibility for ${br.studentName}`}
                                value={br.eligibilityStatus}
                                onChange={(e) =>
                                  onSaveBeneficiaryRecord?.({
                                    ...br,
                                    eligibilityStatus: e.target.value as BeneficiaryRecord['eligibilityStatus'],
                                    updatedAt: new Date().toISOString(),
                                  })
                                }
                                className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                              >
                                <option value="approved">approved</option>
                                <option value="pending">pending</option>
                                <option value="suspended">suspended</option>
                                <option value="discontinued">discontinued</option>
                              </select>
                            ) : (
                              <span className="font-semibold capitalize">{br.eligibilityStatus}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. 16 REPORTS HUB */}
          {sectionView === 'reports' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="flex flex-wrap gap-1.5">
                  {REPORT_CATALOG.map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => setSelectedReportId(rep.id)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        selectedReportId === rep.id
                          ? 'bg-emerald-700 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {b(rep.bn, rep.en, lang)}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleExportCsv(
                        `${selectedReportId}-${selectedYear}.csv`,
                        serializeReportToCsv(reportDataset)
                      )
                    }
                    className="h-8 px-3 rounded-lg bg-slate-900 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV / Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> {b('প্রিন্ট / PDF', 'Print PDF', lang)}
                  </button>
                </div>
              </div>

              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {b(reportDataset.titleBn, reportDataset.titleEn, lang)}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      {reportDataset.columns.map((c) => (
                        <th key={c.key} className="py-2 pr-3">{b(c.labelBn, c.labelEn, lang)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportDataset.rows.length === 0 ? (
                      <tr>
                        <td colSpan={reportDataset.columns.length} className="py-6 text-center text-slate-500">
                          {b('কোনো তথ্য পাওয়া যায়নি।', 'No records available for this report.', lang)}
                        </td>
                      </tr>
                    ) : (
                      reportDataset.rows.map((row, idx) => (
                        <tr key={idx}>
                          {reportDataset.columns.map((c) => (
                            <td key={c.key} className="py-2 pr-3 tabular-nums">{String(row[c.key] ?? '')}</td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* === SINGLE CLASS COCKPIT (15 SUB-TABS) === */}
      {selectedClassName && selectedClassSummary && (
        <div className="space-y-4">
          {/* 15-Tab Strip */}
          <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 no-print">
            {SINGLE_CLASS_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`class-tab-${t.id}`}
                onClick={() => setActiveClassTab(t.id)}
                className={`h-8 px-3 rounded-lg font-semibold transition-colors cursor-pointer ${
                  activeClassTab === t.id
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {b(t.bn, t.en, lang)}
              </button>
            ))}
          </div>

          {/* 1. OVERVIEW */}
          {activeClassTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: b('মোট সক্রিয়', 'Total Active', lang), val: selectedClassSummary.totalStudents },
                  { label: b('ছাত্র / ছাত্রী', 'Male / Female', lang), val: `${selectedClassSummary.maleStudents} / ${selectedClassSummary.femaleStudents}` },
                  { label: b('নতুন ভর্তি', 'New Admissions', lang), val: selectedClassSummary.newAdmissions },
                  { label: b('সুবিধাভোগী', 'Beneficiaries', lang), val: selectedClassSummary.uniqueBeneficiaries },
                  { label: b('উপস্থিতির হার', 'Attendance', lang), val: `${selectedClassSummary.attendanceRatePct}%` },
                ].map((c) => (
                  <div key={c.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-[11px] text-slate-500">{c.label}</div>
                    <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">{c.val}</div>
                  </div>
                ))}
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('শাখা ও শ্রেণি শিক্ষক বিবরণ', 'Section & Class Teacher Summary', lang)}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {selectedClassSummary.sectionBreakdown.map((sec) => (
                    <div key={sec.section} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1">
                      <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                        <span>{b('শাখা', 'Section', lang)} {sec.section}</span>
                        <span className="tabular-nums">{sec.total}/{sec.capacity || 40}</span>
                      </div>
                      <div className="text-slate-500">
                        {b('শ্রেণি শিক্ষক', 'Class Teacher', lang)}: {sec.classTeacherName || b('নির্ধারিত নয়', 'Not Assigned', lang)}
                      </div>
                      <div className="text-slate-500">
                        {b('কক্ষ নং', 'Room', lang)}: {sec.roomNo || '-'} · {b('ছাত্র', 'M', lang)} {sec.male} / {b('ছাত্রী', 'F', lang)} {sec.female}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. STUDENT LIST */}
          {activeClassTab === 'students' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 no-print">
                <div className="relative col-span-2 sm:col-span-2">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={stuSearch}
                    onChange={(e) => setStuSearch(e.target.value)}
                    placeholder={b('নাম, রোল বা আইডি খুঁজুন...', 'Search name, roll, or ID...', lang)}
                    className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <select value={stuSectionFilter} onChange={(e) => setStuSectionFilter(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="all">{b('সব শাখা', 'All Sections', lang)}</option>
                  {selectedClassSummary.sections.map((sec) => <option key={sec} value={sec}>{sec}</option>)}
                </select>
                <select value={stuGenderFilter} onChange={(e) => setStuGenderFilter(e.target.value as 'all' | 'Male' | 'Female')} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="all">{b('সব লিঙ্গ', 'All Genders', lang)}</option>
                  <option value="Male">{b('ছাত্র', 'Male', lang)}</option>
                  <option value="Female">{b('ছাত্রী', 'Female', lang)}</option>
                </select>
                <select value={stuBenFilter} onChange={(e) => setStuBenFilter(e.target.value as 'all' | 'beneficiary' | 'non_beneficiary')} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="all">{b('সব সুবিধা অবস্থা', 'All Benefit Status', lang)}</option>
                  <option value="beneficiary">{b('সুবিধাভোগী', 'Beneficiaries Only', lang)}</option>
                  <option value="non_beneficiary">{b('সুবিধাবহির্ভূত', 'Non-Beneficiaries', lang)}</option>
                </select>
                <select value={stuStatusFilter} onChange={(e) => setStuStatusFilter(e.target.value as 'active' | 'inactive')} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="active">{b('সক্রিয়', 'Active Students', lang)}</option>
                  <option value="inactive">{b('প্রাক্তন / প্রত্যাহার', 'Inactive / Historical', lang)}</option>
                </select>
              </div>

              {/* Bulk Actions Bar */}
              {selectedStudentIds.length > 0 && isAdminMode && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 no-print">
                  <span className="font-bold">
                    {selectedStudentIds.length} {b('জন শিক্ষার্থী নির্বাচিত', 'selected', lang)}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={promoteToYear}
                      onChange={(e) => setPromoteToYear(e.target.value)}
                      placeholder="Target Year e.g. 2027"
                      className="h-8 w-24 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      value={promoteToClass}
                      onChange={(e) => setPromoteToClass(e.target.value)}
                      placeholder="Next Class e.g. Class 5"
                      className="h-8 w-36 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!promoteToClass.trim()) {
                          notify('error', b('উত্তীর্ণ শ্রেণির নাম লিখুন।', 'Enter target class name.', lang));
                          return;
                        }
                        onPromoteStudents?.(selectedStudentIds, promoteToYear, promoteToClass.trim(), 'A');
                        setSelectedStudentIds([]);
                        notify('success', b('উত্তীর্ণ প্রক্রিয়া সম্পন্ন হয়েছে।', 'Selected students promoted.', lang));
                      }}
                      className="h-8 px-3 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      {b('শ্রেণি উত্তীর্ণ করুন', 'Promote Selected', lang)}
                    </button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Select all class students"
                          checked={classFilteredStudents.length > 0 && selectedStudentIds.length === classFilteredStudents.length}
                          onChange={(e) =>
                            setSelectedStudentIds(
                              e.target.checked ? classFilteredStudents.map((item) => item.studentId) : []
                            )
                          }
                        />
                      </th>
                      <th className="py-2 px-2">{b('রোল', 'Roll', lang)}</th>
                      <th className="py-2 px-2">{b('স্থায়ী আইডি', 'Permanent ID', lang)}</th>
                      <th className="py-2 px-2">{b('শিক্ষার্থীর নাম', 'Name', lang)}</th>
                      <th className="py-2 px-2">{b('শাখা', 'Section', lang)}</th>
                      <th className="py-2 px-2">{b('লিঙ্গ', 'Gender', lang)}</th>
                      <th className="py-2 px-2">{b('অভিভাবক মোবাইল', 'Mobile', lang)}</th>
                      <th className="py-2 pl-2 text-right no-print">{b('কার্যক্রম', 'Actions', lang)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {classFilteredStudents.map(({ student, studentId, roll, section, gender }) => {
                      if (!student) return null;
                      return (
                        <tr key={studentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-2 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${student.nameEn}`}
                              checked={selectedStudentIds.includes(studentId)}
                              onChange={(e) =>
                                setSelectedStudentIds((prev) =>
                                  e.target.checked ? [...prev, studentId] : prev.filter((id) => id !== studentId)
                                )
                              }
                            />
                          </td>
                          <td className="py-2 px-2 tabular-nums font-bold">
                            {editingRollStudentId === studentId ? (
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  value={editingRollValue}
                                  onChange={(e) => setEditingRollValue(Number(e.target.value))}
                                  className="w-16 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                                />
                                <button type="button" onClick={() => handleSaveRoll(studentId)} className="px-2 h-7 rounded bg-emerald-700 text-white font-semibold cursor-pointer">
                                  Save
                                </button>
                                <button type="button" onClick={() => setEditingRollStudentId(null)} className="px-1.5 h-7 rounded border border-slate-300 cursor-pointer">
                                  ×
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5">
                                #{roll}
                                {isAdminMode && (
                                  <button
                                    type="button"
                                    aria-label={`Edit roll for ${student.nameEn}`}
                                    onClick={() => {
                                      setEditingRollStudentId(studentId);
                                      setEditingRollValue(roll);
                                    }}
                                    className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] text-slate-500">{student.permanentId}</td>
                          <td className="py-2 px-2 font-semibold text-slate-900 dark:text-white">{b(student.nameBn, student.nameEn, lang)}</td>
                          <td className="py-2 px-2">{section}</td>
                          <td className="py-2 px-2">{gender}</td>
                          <td className="py-2 px-2 font-mono">{student.guardianMobile}</td>
                          <td className="py-2 pl-2 text-right space-x-1 whitespace-nowrap no-print">
                            {onSelectStudentProfile && (
                              <button type="button" onClick={() => onSelectStudentProfile(student)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="View Profile">
                                <Eye className="w-3.5 h-3.5 inline" />
                              </button>
                            )}
                            <button type="button" onClick={() => setIdCardStudent(student)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="ID Card">
                              <QrCode className="w-3.5 h-3.5 inline" />
                            </button>
                            {isAdminMode && stuStatusFilter === 'active' && (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Transfer ${student.nameEn}`}
                                  onClick={() => {
                                    setTransferModalStudent(student);
                                    setTransferTargetClass(selectedClassName);
                                    setTransferTargetSection(selectedClassSummary.sections[0] || 'A');
                                    setTransferTargetRoll('');
                                  }}
                                  className="px-2 py-1 rounded border border-blue-200 text-blue-700 dark:text-blue-400 cursor-pointer"
                                  title="Section / Class Transfer"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5 inline" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Withdraw ${student.nameEn}`}
                                  onClick={() => handleWithdrawStudent(student, 'withdrawn')}
                                  className="px-2 py-1 rounded border border-red-200 text-red-700 dark:text-red-400 cursor-pointer"
                                  title="Withdraw Student"
                                >
                                  <UserMinus className="w-3.5 h-3.5 inline" />
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. DIRECT NEW ADMISSION */}
          {activeClassTab === 'admission' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {b(`${selectedClassName} শ্রেণিতে সরাসরি নতুন শিক্ষার্থী ভর্তি`, `Direct Admission to ${selectedClassName}`, lang)}
                  </h3>
                  <p className="text-slate-500 mt-1">
                    {b(
                      'ভর্তি সম্পন্ন হওয়ার সাথে সাথে বিদ্যালয়, শ্রেণি, শাখা এবং লিঙ্গভিত্তিক সকল সংখ্যা স্বয়ংক্রিয়ভাবে আপডেট হবে।',
                      'Pre-fills institution, academic year, class, and section. All counts refresh immediately on completion.',
                      lang
                    )}
                  </p>
                </div>
                {onOpenAdmissionModal && (isAdminMode || teacherPermissions?.addStudent) && (
                  <button
                    type="button"
                    data-testid="single-class-admit-btn"
                    onClick={() =>
                      onOpenAdmissionModal({
                        className: selectedClassName,
                        section: selectedClassSummary.sections[0] || 'A',
                        academicYear: selectedYear,
                      })
                    }
                    className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    {b('ভর্তি ফরম খুলুন', 'Open Pre-filled Admission Form', lang)}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 4. TEACHER MANAGEMENT */}
          {activeClassTab === 'teachers' && (
            <div className="space-y-4">
              {selectedClassSummary.unassignedSubjectsCount > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold">
                  {b('শিক্ষক নির্ধারণ বাকি রয়েছে:', 'Unassigned subjects needing teacher assignment:', lang)} {selectedClassSummary.unassignedSubjects.join(', ')}
                </div>
              )}

              {isAdminMode && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <form onSubmit={handleAssignClassTeacher} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <div className="font-bold text-slate-900 dark:text-white">{b('শ্রেণি শিক্ষক নির্ধারণ / পরিবর্তন', 'Assign / Replace Class Teacher', lang)}</div>
                    <select value={ctSection} onChange={(e) => setCtSection(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                      {selectedClassSummary.sections.map((s) => <option key={s} value={s}>{b('শাখা', 'Section', lang)}: {s}</option>)}
                    </select>
                    <select value={ctTeacherId} onChange={(e) => setCtTeacherId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                      <option value="">{b('শিক্ষক নির্বাচন করুন', 'Select Teacher', lang)}</option>
                      {schoolTeachers.map((t) => <option key={t.id} value={t.id}>{b(t.nameBn, t.nameEn, lang)}</option>)}
                    </select>
                    <button type="submit" className="h-9 px-4 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                      {b('শ্রেণি শিক্ষক সংরক্ষণ করুন', 'Save Class Teacher', lang)}
                    </button>
                  </form>

                  <form onSubmit={handleAssignSubjectTeacher} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <div className="font-bold text-slate-900 dark:text-white">{b('বিষয় শিক্ষক নির্ধারণ / পরিবর্তন', 'Assign / Replace Subject Teacher', lang)}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <select value={stSection} onChange={(e) => setStSection(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        {selectedClassSummary.sections.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <select value={stSubjectCode} onChange={(e) => setStSubjectCode(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        <option value="">{b('বিষয় নির্বাচন', 'Select Subject', lang)}</option>
                        {classSubjectsList.map((s) => <option key={s.id} value={s.code}>{b(s.nameBn, s.nameEn, lang)}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <select value={stTeacherId} onChange={(e) => setStTeacherId(e.target.value)} className="col-span-2 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        <option value="">{b('শিক্ষক নির্বাচন', 'Select Teacher', lang)}</option>
                        {schoolTeachers.map((t) => <option key={t.id} value={t.id}>{b(t.nameBn, t.nameEn, lang)}</option>)}
                      </select>
                      <input type="number" min={1} max={30} value={stPeriods} onChange={(e) => setStPeriods(Number(e.target.value))} placeholder="Periods" className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <button type="submit" className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white font-semibold cursor-pointer">
                      {b('বিষয় শিক্ষক নির্ধারণ করুন', 'Assign Subject Teacher', lang)}
                    </button>
                  </form>
                </div>
              )}

              {/* Current Subject Teacher Assignments */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h4 className="font-bold text-slate-900 dark:text-white">{b('নিযুক্ত শিক্ষক তালিকা', 'Current Subject Teacher Allocations', lang)}</h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {teacherAssignments
                    .filter((a) => a.className === selectedClassName && (!a.academicYear || a.academicYear === selectedYear))
                    .map((a) => (
                      <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <strong>{b(a.subjectBn, a.subjectEn, lang)}</strong> ({a.section}) — {a.teacherName}
                          <span className="text-slate-500 ml-2">· {a.weeklyPeriods} periods/wk</span>
                        </div>
                        {isAdminMode && onDeleteTeacherSubjectAssignment && (
                          <button type="button" onClick={() => onDeleteTeacherSubjectAssignment(a.id)} className="p-1 text-red-600 cursor-pointer" aria-label="Remove teacher assignment">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </div>

              {/* Assignment History */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <History className="w-4 h-4" /> {b('শিক্ষক পরিবর্তনের ইতিহাস', 'Teacher Assignment History', lang)}
                </h4>
                {teacherAssignmentHistory
                  .filter((h) => h.schoolId === school.id && h.className === selectedClassName)
                  .slice(0, 10)
                  .map((h) => (
                    <div key={h.id} className="text-[11px] text-slate-600 dark:text-slate-400">
                      {h.changedAt}: {h.assignmentType === 'class_teacher' ? 'Class Teacher' : h.subjectName} ({h.section}) → <strong>{h.newTeacherName}</strong> {h.previousTeacherName ? `(replaced ${h.previousTeacherName})` : ''} · by {h.changedBy}
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 5. SUBJECTS */}
          {activeClassTab === 'subjects' && (
            <div className="space-y-4">
              {isAdminMode && onSaveSchoolSubject && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!subNameBn.trim() && !subNameEn.trim()) return;
                    onSaveSchoolSubject({
                      id: `ssub-${Date.now()}`,
                      schoolId: school.id,
                      academicYear: selectedYear,
                      className: selectedClassName,
                      code: subCode || String(100 + classSubjectsList.length + 1),
                      nameBn: subNameBn.trim() || subNameEn.trim(),
                      nameEn: subNameEn.trim() || subNameBn.trim(),
                      weeklyPeriods: 5,
                      fullMarks: subFullMarks,
                      passMarks: subPassMarks,
                      type: 'Compulsory',
                      origin: 'institution',
                      status: 'active',
                      createdBy: actorName,
                      createdAt: new Date().toISOString(),
                    });
                    setSubNameBn('');
                    setSubNameEn('');
                    setSubCode('');
                    notify('success', b('বিষয় যুক্ত হয়েছে।', 'Subject saved to class.', lang));
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5"
                >
                  <input type="text" value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="Code (101)" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={subNameBn} onChange={(e) => setSubNameBn(e.target.value)} placeholder={b('বিষয়ের নাম (বাংলা)', 'Subject (Bangla)', lang)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={subNameEn} onChange={(e) => setSubNameEn(e.target.value)} placeholder="Subject (English)" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="number" value={subFullMarks} onChange={(e) => setSubFullMarks(Number(e.target.value))} placeholder="Full Marks" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="number" value={subPassMarks} onChange={(e) => setSubPassMarks(Number(e.target.value))} placeholder="Pass Marks" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <button type="submit" className="h-9 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                    + {b('বিষয় যোগ', 'Add Subject', lang)}
                  </button>
                </form>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3">{b('কোড', 'Code', lang)}</th>
                      <th className="py-2 px-2">{b('বিষয়', 'Subject', lang)}</th>
                      <th className="py-2 px-2 text-right">{b('পূর্ণমান', 'Full Marks', lang)}</th>
                      <th className="py-2 px-2 text-right">{b('পাশ নম্বর', 'Pass Marks', lang)}</th>
                      <th className="py-2 px-2">{b('ধরন', 'Type', lang)}</th>
                      <th className="py-2 pl-2 text-right">{b('অবস্থা', 'Action', lang)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {classSubjectsList.map((sub) => (
                      <tr key={sub.id}>
                        <td className="py-2 pr-3 font-mono">{sub.code}</td>
                        <td className="py-2 px-2 font-semibold text-slate-900 dark:text-white">{b(sub.nameBn, sub.nameEn, lang)}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{sub.fullMarks}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{sub.passMarks}</td>
                        <td className="py-2 px-2">{sub.type}</td>
                        <td className="py-2 pl-2 text-right">
                          {isAdminMode && sub.origin === 'institution' && onArchiveSchoolSubject && (
                            <button type="button" onClick={() => onArchiveSchoolSubject(sub.id)} className="text-red-600 font-semibold cursor-pointer">
                              {b('আর্কাইভ', 'Archive', lang)}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. TIMETABLE */}
          {activeClassTab === 'timetable' && (
            <div className="space-y-4">
              {isAdminMode && (
                <form onSubmit={handleSaveTimetableSlot} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-8 gap-2 no-print">
                  <select value={ttDay} onChange={(e) => setTtDay(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {WEEKDAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <input type="number" min={1} max={10} value={ttPeriod} onChange={(e) => setTtPeriod(Number(e.target.value))} placeholder="Period" className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={ttTimeRange} onChange={(e) => setTtTimeRange(e.target.value)} placeholder="09:00-09:45" className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                  <select value={ttSection} onChange={(e) => setTtSection(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {selectedClassSummary.sections.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select value={ttSubject} onChange={(e) => setTtSubject(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">{b('বিষয়', 'Subject', lang)}</option>
                    {classSubjectsList.map((s) => <option key={s.id} value={s.nameEn}>{b(s.nameBn, s.nameEn, lang)}</option>)}
                  </select>
                  <select value={ttTeacherId} onChange={(e) => setTtTeacherId(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">{b('শিক্ষক', 'Teacher', lang)}</option>
                    {schoolTeachers.map((t) => <option key={t.id} value={t.id}>{b(t.nameBn, t.nameEn, lang)}</option>)}
                  </select>
                  <input type="text" value={ttRoom} onChange={(e) => setTtRoom(e.target.value)} placeholder="Room" className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <button type="submit" data-testid="save-timetable-slot-btn" className="h-9 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                    + {b('স্লট যুক্ত', 'Add Slot', lang)}
                  </button>
                </form>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-slate-900 dark:text-white">{selectedClassName} {b('সাপ্তাহিক রুটিন', 'Class Timetable', lang)}</h4>
                  <button type="button" onClick={() => window.print()} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold no-print cursor-pointer">
                    <Printer className="w-3.5 h-3.5 inline mr-1" /> Print
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {routineSlots
                    .filter((sl) => sl.className === selectedClassName && (!sl.schoolId || sl.schoolId === school.id))
                    .map((sl) => (
                      <div key={sl.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            {sl.dayOfWeek || 'Sunday'} · P{sl.period} ({sl.timeRange})
                          </span>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {b(sl.subjectBn, sl.subjectEn, lang)} ({sl.section}) — {sl.teacherName} · Room {sl.room}
                          </div>
                          {sl.status === 'cancelled' && <span className="text-red-600 font-semibold">Cancelled ({sl.cancelledReason || 'Admin'})</span>}
                        </div>
                        {isAdminMode && (
                          <div className="flex gap-1.5 no-print">
                            <button
                              type="button"
                              onClick={() =>
                                onSaveRoutineSlot?.({
                                  ...sl,
                                  status: sl.status === 'cancelled' ? 'pending' : 'cancelled',
                                  cancelledReason: sl.status === 'cancelled' ? undefined : 'Rescheduled by Admin',
                                })
                              }
                              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                            >
                              {sl.status === 'cancelled' ? b('পুনরায় চালু', 'Restore', lang) : b('বাতিল', 'Cancel', lang)}
                            </button>
                            {onDeleteRoutineSlot && (
                              <button type="button" onClick={() => onDeleteRoutineSlot(sl.id)} className="px-2 py-1 rounded border border-red-200 text-red-600 cursor-pointer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* 7. ATTENDANCE */}
          {activeClassTab === 'attendance' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap gap-2">
                  <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <select value={attSection} onChange={(e) => setAttSection(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="all">{b('সব শাখা', 'All Sections', lang)}</option>
                    {selectedClassSummary.sections.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                {(isAdminMode || teacherPermissions?.takeAttendance !== false) && (
                  <button
                    type="button"
                    data-testid="save-class-attendance-btn"
                    onClick={handleSaveClassAttendance}
                    className="h-9 px-4 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    {b('উপস্থিতি সংরক্ষণ করুন', 'Save Daily Attendance', lang)}
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {classActiveEnrollments
                  .filter((v) => attSection === 'all' || v.section === attSection)
                  .map((v) => {
                    const existing = attendanceHistory.find((a) => a.studentId === v.studentId && a.dateIso === attDate);
                    const statusVal = attDraft[v.studentId] || existing?.status || 'present';
                    return (
                      <div key={v.studentId} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold mr-2">#{v.roll}</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{b(v.student?.nameBn || '', v.student?.nameEn || '', lang)}</span>
                          <span className="text-slate-500 ml-2">({v.section})</span>
                        </div>
                        <div className="flex gap-1.5">
                          {(['present', 'late', 'absent'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setAttDraft((prev) => ({ ...prev, [v.studentId]: st }))}
                              className={`h-7 px-2.5 rounded font-semibold capitalize cursor-pointer ${
                                statusVal === st
                                  ? st === 'present'
                                    ? 'bg-emerald-700 text-white'
                                    : st === 'late'
                                      ? 'bg-amber-600 text-white'
                                      : 'bg-red-600 text-white'
                                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* 8. EXAMS */}
          {activeClassTab === 'exams' && (
            <div className="space-y-4">
              {isAdminMode && onCreateExam && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newExamTitleBn.trim() && !newExamTitleEn.trim()) return;
                    const created: ExamRecord = {
                      id: `ex-${Date.now()}`,
                      schoolId: school.id,
                      academicYear: selectedYear,
                      titleBn: newExamTitleBn.trim() || newExamTitleEn.trim(),
                      titleEn: newExamTitleEn.trim() || newExamTitleBn.trim(),
                      className: selectedClassName,
                      dateRange: newExamDate,
                      examDate: newExamDate,
                      fullMarks: newExamFullMarks,
                      status: 'scheduled',
                      createdByRole: actorRole,
                      createdByName: actorName,
                      entries: [],
                      subjectSubmissions: classSubjectsList.map((s, idx) => ({
                        id: `ss-${Date.now()}-${idx}`,
                        schoolId: school.id,
                        academicYear: selectedYear,
                        examId: '',
                        className: selectedClassName,
                        subjectBn: s.nameBn,
                        subjectEn: s.nameEn,
                        teacherId: teacherId || '',
                        teacherName: actorName,
                        status: 'pending',
                      })),
                    };
                    onCreateExam(created);
                    setNewExamTitleBn('');
                    setNewExamTitleEn('');
                    notify('success', b('পরীক্ষা নির্ধারণ হয়েছে।', 'Class exam scheduled.', lang));
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
                >
                  <input type="text" value={newExamTitleBn} onChange={(e) => setNewExamTitleBn(e.target.value)} placeholder={b('পরীক্ষার নাম (বাংলা)', 'Exam Title (Bangla)', lang)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={newExamTitleEn} onChange={(e) => setNewExamTitleEn(e.target.value)} placeholder="Exam Title (English)" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="date" value={newExamDate} onChange={(e) => setNewExamDate(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="number" value={newExamFullMarks} onChange={(e) => setNewExamFullMarks(Number(e.target.value))} placeholder="Full Marks" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <button type="submit" className="h-9 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                    + {b('পরীক্ষা তৈরি', 'Create Exam', lang)}
                  </button>
                </form>
              )}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 divide-y divide-slate-100 dark:divide-slate-800">
                {classExamsList.map((ex) => (
                  <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{b(ex.titleBn, ex.titleEn, lang)}</div>
                      <div className="text-slate-500">{ex.dateRange} · Status: <strong>{ex.status}</strong> · {ex.entries.length} marks entries</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExamId(ex.id);
                        setActiveClassTab('marks');
                      }}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      {b('নম্বর এন্ট্রি →', 'Enter Marks →', lang)}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. MARKS ENTRY */}
          {activeClassTab === 'marks' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              {classExamsList.length === 0 ? (
                <div className="text-slate-500">{b('এই শ্রেণির কোনো পরীক্ষা তৈরি হয়নি।', 'Create a class exam first.', lang)}</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap gap-2">
                      <select value={activeExam?.id || ''} onChange={(e) => setSelectedExamId(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        {classExamsList.map((ex) => <option key={ex.id} value={ex.id}>{b(ex.titleBn, ex.titleEn, lang)}</option>)}
                      </select>
                      <select value={selectedMarksSubject} onChange={(e) => setSelectedMarksSubject(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                        <option value="">{b('বিষয় নির্বাচন করুন', 'Select Subject', lang)}</option>
                        {classSubjectsList
                          .filter(
                            (s) =>
                              isAdminMode ||
                              !selectedTeacherScope ||
                              selectedTeacherScope.isClassTeacher ||
                              selectedTeacherScope.assignedSubjects.length === 0 ||
                              selectedTeacherScope.assignedSubjects.includes(s.nameEn) ||
                              selectedTeacherScope.assignedSubjects.includes(s.nameBn)
                          )
                          .map((s) => (
                            <option key={s.id} value={s.nameEn}>{b(s.nameBn, s.nameEn, lang)}</option>
                          ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={!selectedMarksSubject}
                      onClick={handleSaveMarksForSubject}
                      className="h-9 px-4 rounded-lg bg-emerald-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
                    >
                      {b('নম্বর সংরক্ষণ ও যাচাই করুন', 'Save & Verify Marks', lang)}
                    </button>
                  </div>

                  {selectedMarksSubject && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                            <th className="py-2 pr-2">{b('রোল', 'Roll', lang)}</th>
                            <th className="py-2 px-2">{b('শিক্ষার্থী', 'Student', lang)}</th>
                            <th className="py-2 px-2">Written</th>
                            <th className="py-2 px-2">MCQ</th>
                            <th className="py-2 px-2">Oral</th>
                            <th className="py-2 px-2">Continuous</th>
                            <th className="py-2 pl-2">Total / Grade</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {classActiveEnrollments.map((v) => {
                            const existingEntry = activeExam?.entries.find(
                              (e) => e.studentId === v.studentId && e.subjectEn === selectedMarksSubject
                            );
                            const row = marksDraft[v.studentId] || {
                              written: existingEntry?.written ?? 0,
                              mcq: existingEntry?.mcq ?? 0,
                              oral: existingEntry?.oral ?? 0,
                              continuous: existingEntry?.continuous ?? 0,
                            };
                            const total = Number(row.written) + Number(row.mcq) + Number(row.oral) + Number(row.continuous);
                            const grade = calculateBangladeshGradeAndPoint(total, 100);
                            return (
                              <tr key={v.studentId}>
                                <td className="py-2 pr-2 font-mono font-bold">#{v.roll}</td>
                                <td className="py-2 px-2 font-semibold">{b(v.student?.nameBn || '', v.student?.nameEn || '', lang)}</td>
                                {(['written', 'mcq', 'oral', 'continuous'] as const).map((field) => (
                                  <td key={field} className="py-2 px-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      value={row[field]}
                                      onChange={(e) =>
                                        setMarksDraft((prev) => ({
                                          ...prev,
                                          [v.studentId]: { ...row, [field]: Number(e.target.value) },
                                        }))
                                      }
                                      className="w-16 h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                                    />
                                  </td>
                                ))}
                                <td className="py-2 pl-2 tabular-nums font-bold">
                                  {total} ({grade.grade})
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 10. RESULTS & MARKSHEET */}
          {activeClassTab === 'results' && (
            <div className="space-y-4">
              {classExamsList.map((ex) => {
                const readiness = checkExamPublishReadiness({
                  exam: ex,
                  activeStudents: classActiveEnrollments,
                  expectedSubjects: classSubjectsList.map((s) => s.nameEn),
                });
                return (
                  <div key={ex.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">{b(ex.titleBn, ex.titleEn, lang)}</h4>
                        <div className="text-slate-500">
                          Status: <strong>{ex.status}</strong> {ex.publishedAt ? `· Published ${ex.publishedAt}` : ''}
                        </div>
                      </div>
                      <div className="flex gap-2 no-print">
                        {isAdminMode && ex.status !== 'published' && (
                          <button
                            type="button"
                            data-testid={`publish-exam-btn-${ex.id}`}
                            onClick={() => handlePublishExamResults(ex)}
                            className={`h-8 px-3 rounded-lg font-semibold cursor-pointer ${
                              readiness.canPublish
                                ? 'bg-emerald-700 text-white'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}
                          >
                            {readiness.canPublish
                              ? b('ফলাফল প্রকাশ করুন', 'Publish Results', lang)
                              : b('প্রকাশের আগে নম্বর যাচাই করুন', 'Publish Blocked (Incomplete)', lang)}
                          </button>
                        )}
                        <button type="button" onClick={() => window.print()} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
                          <Printer className="w-3.5 h-3.5 inline mr-1" /> Marksheet PDF
                        </button>
                      </div>
                    </div>
                    {!readiness.canPublish && ex.status !== 'published' && (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                        {b('বাকি বিষয়:', 'Pending subjects:', lang)} {readiness.missingSubjects.join(', ') || 'None'} · {b('অসম্পূর্ণ এন্ট্রি:', 'Missing entries:', lang)} {readiness.incompleteStudentsCount}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Tabulation Preview */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 overflow-x-auto">
                <h4 className="font-bold text-slate-900 dark:text-white mb-3">{b('শ্রেণির মেধাতালিকা ও ট্যাবুলেশন', 'Class Result Tabulation', lang)}</h4>
                {(() => {
                  const tabData = buildClassReportDataset({
                    reportId: 'exam_tabulation',
                    schoolId: school.id,
                    academicYear: selectedYear,
                    className: selectedClassName,
                    students,
                    enrollments: studentEnrollments,
                    classConfigs: effectiveClassConfigs,
                    subjects,
                    teacherAssignments,
                    routineSlots,
                    attendanceHistory,
                    exams,
                  });
                  return (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          {tabData.columns.map((c) => <th key={c.key} className="py-2 pr-3">{b(c.labelBn, c.labelEn, lang)}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {tabData.rows.map((r, i) => (
                          <tr key={i}>
                            {tabData.columns.map((c) => <td key={c.key} className="py-2 pr-3 tabular-nums">{String(r[c.key] ?? '')}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          )}

          {/* 11. HOMEWORK */}
          {activeClassTab === 'homework' && (
            <div className="space-y-4">
              {onPublishDailyLesson && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!hwTitle.trim() || !hwBody.trim()) return;
                    onPublishDailyLesson({
                      id: `dl-${Date.now()}`,
                      schoolId: school.id,
                      academicYear: selectedYear,
                      date: new Date().toISOString().slice(0, 10),
                      className: selectedClassName,
                      section: selectedClassSummary.sections[0] || 'A',
                      subjectBn: hwSubject || classSubjectsList[0]?.nameBn || 'General',
                      subjectEn: hwSubject || classSubjectsList[0]?.nameEn || 'General',
                      teacherId: teacherId || 'admin',
                      teacherName: actorName,
                      lessonTitleBn: hwTitle.trim(),
                      lessonTitleEn: hwTitle.trim(),
                      homeworkTextBn: hwBody.trim(),
                      homeworkTextEn: hwBody.trim(),
                      dueDate: hwDueDate,
                      status: 'published',
                      studentStates: {},
                    });
                    setHwTitle('');
                    setHwBody('');
                    notify('success', b('বাড়ির কাজ প্রকাশিত হয়েছে।', 'Homework published to class.', lang));
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
                >
                  <select value={hwSubject} onChange={(e) => setHwSubject(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">{b('বিষয় নির্বাচন', 'Subject', lang)}</option>
                    {classSubjectsList.map((s) => <option key={s.id} value={s.nameEn}>{b(s.nameBn, s.nameEn, lang)}</option>)}
                  </select>
                  <input type="text" value={hwTitle} onChange={(e) => setHwTitle(e.target.value)} placeholder="Lesson Title" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={hwBody} onChange={(e) => setHwBody(e.target.value)} placeholder="Homework instructions..." className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="date" value={hwDueDate} onChange={(e) => setHwDueDate(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <button type="submit" className="h-9 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                    {b('বাড়ির কাজ দিন', 'Publish Homework', lang)}
                  </button>
                </form>
              )}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 divide-y divide-slate-100 dark:divide-slate-800">
                {dailyLessons
                  .filter((dl) => dl.schoolId === school.id && dl.className === selectedClassName)
                  .map((dl) => (
                    <div key={dl.id} className="py-2.5">
                      <div className="font-bold text-slate-900 dark:text-white">{b(dl.subjectBn, dl.subjectEn, lang)} — {b(dl.lessonTitleBn, dl.lessonTitleEn, lang)}</div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">{b(dl.homeworkTextBn, dl.homeworkTextEn, lang)}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Due: {dl.dueDate} · By {dl.teacherName}</div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 12. LESSON PLANS */}
          {activeClassTab === 'lessons' && (
            <div className="space-y-4">
              {onAddLessonPlan && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!lpTopic.trim()) return;
                    onAddLessonPlan({
                      id: `lp-${Date.now()}`,
                      className: selectedClassName,
                      subjectBn: lpSubject || classSubjectsList[0]?.nameBn || 'General',
                      subjectEn: lpSubject || classSubjectsList[0]?.nameEn || 'General',
                      teacherId: teacherId || 'admin',
                      teacherName: actorName,
                      chapterTitle: lpChapter || 'Chapter 1',
                      lessonTopic: lpTopic.trim(),
                      learningObjective: lpObjective || 'Student competency mastery',
                      teachingMethod: 'Interactive',
                      durationMins: 45,
                      status: 'planned',
                    });
                    setLpChapter('');
                    setLpTopic('');
                    setLpObjective('');
                    notify('success', b('পাঠ পরিকল্পনা সংরক্ষণ হয়েছে।', 'Lesson plan saved.', lang));
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
                >
                  <select value={lpSubject} onChange={(e) => setLpSubject(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">{b('বিষয়', 'Subject', lang)}</option>
                    {classSubjectsList.map((s) => <option key={s.id} value={s.nameEn}>{b(s.nameBn, s.nameEn, lang)}</option>)}
                  </select>
                  <input type="text" value={lpChapter} onChange={(e) => setLpChapter(e.target.value)} placeholder="Chapter Title" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={lpTopic} onChange={(e) => setLpTopic(e.target.value)} placeholder="Lesson Topic *" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={lpObjective} onChange={(e) => setLpObjective(e.target.value)} placeholder="Learning Objective" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <button type="submit" className="h-9 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                    + {b('পাঠ পরিকল্পনা', 'Add Plan', lang)}
                  </button>
                </form>
              )}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 divide-y divide-slate-100 dark:divide-slate-800">
                {lessonPlans
                  .filter((lp) => lp.className === selectedClassName)
                  .map((lp) => (
                    <div key={lp.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{lp.subjectEn} · {lp.chapterTitle}: {lp.lessonTopic}</div>
                        <div className="text-slate-500">{lp.learningObjective} · Teacher: {lp.teacherName}</div>
                      </div>
                      {onUpdateLessonPlanStatus && (
                        <select
                          aria-label={`Lesson status ${lp.lessonTopic}`}
                          value={lp.status}
                          onChange={(e) => onUpdateLessonPlanStatus(lp.id, e.target.value as LessonPlanItem['status'])}
                          className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="planned">Planned</option>
                          <option value="taught">Taught</option>
                          <option value="reviewed">Reviewed</option>
                        </select>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 13. NOTICES */}
          {activeClassTab === 'notices' && (
            <div className="space-y-4">
              {onCreateNotice && (isAdminMode || teacherPermissions?.createNotice) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!noticeTitle.trim() || !noticeBody.trim()) return;
                    onCreateNotice({
                      id: `ntc-${Date.now()}`,
                      titleBn: noticeTitle.trim(),
                      titleEn: noticeTitle.trim(),
                      bodyBn: noticeBody.trim(),
                      bodyEn: noticeBody.trim(),
                      category: 'general',
                      audience: 'all',
                      date: new Date().toISOString().slice(0, 10),
                      schoolId: school.id,
                      author: actorName,
                      authorRole: actorRole,
                      noticeType: 'school',
                      status: 'Published',
                      audienceGroup: 'class_group',
                      targetClassNames: [selectedClassName],
                    });
                    setNoticeTitle('');
                    setNoticeBody('');
                    notify('success', b('শ্রেণি নোটিশ প্রকাশিত হয়েছে।', 'Class notice published.', lang));
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
                >
                  <div className="font-bold text-slate-900 dark:text-white">{b(`${selectedClassName} শ্রেণির জন্য নতুন নোটিশ`, `Publish Notice for ${selectedClassName}`, lang)}</div>
                  <input type="text" value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} placeholder="Notice Title *" className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <textarea rows={2} value={noticeBody} onChange={(e) => setNoticeBody(e.target.value)} placeholder="Notice details..." className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <button type="submit" className="h-9 px-4 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                    {b('নোটিশ প্রকাশ করুন', 'Publish Class Notice', lang)}
                  </button>
                </form>
              )}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 divide-y divide-slate-100 dark:divide-slate-800">
                {notices
                  .filter(
                    (n) =>
                      (!n.schoolId || n.schoolId === school.id) &&
                      n.status !== 'Cancelled' &&
                      (!n.targetClassNames?.length || n.targetClassNames.includes(selectedClassName))
                  )
                  .map((n) => (
                    <div key={n.id} className="py-2.5">
                      <div className="font-bold text-slate-900 dark:text-white">{b(n.titleBn, n.titleEn, lang)}</div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">{b(n.bodyBn, n.bodyEn, lang)}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{n.date} · {n.author}</div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 14. CLASS BENEFICIARIES & REPORTS */}
          {activeClassTab === 'reports' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                <div className="flex flex-wrap gap-1.5">
                  {REPORT_CATALOG.map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => setSelectedReportId(rep.id)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        selectedReportId === rep.id
                          ? 'bg-emerald-700 text-white'
                          : 'border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {b(rep.bn, rep.en, lang)}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleExportCsv(
                        `${selectedClassName}-${selectedReportId}.csv`,
                        serializeReportToCsv(reportDataset)
                      )
                    }
                    className="h-8 px-3 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 inline mr-1" /> CSV
                  </button>
                  <button type="button" onClick={() => window.print()} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
                    <Printer className="w-3.5 h-3.5 inline mr-1" /> PDF
                  </button>
                </div>
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white">{selectedClassName} — {b(reportDataset.titleBn, reportDataset.titleEn, lang)}</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      {reportDataset.columns.map((c) => <th key={c.key} className="py-2 pr-3">{b(c.labelBn, c.labelEn, lang)}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportDataset.rows.map((r, i) => (
                      <tr key={i}>
                        {reportDataset.columns.map((c) => <td key={c.key} className="py-2 pr-3 tabular-nums">{String(r[c.key] ?? '')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 15. CLASS SETTINGS */}
          {activeClassTab === 'settings' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h4 className="font-bold text-slate-900 dark:text-white">{b('শাখা, কক্ষ ও ধারণক্ষমতা কনফিগারেশন', 'Sections, Rooms & Capacity Settings', lang)}</h4>
              {isAdminMode && onAddOrUpdateClassSection && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newSecName.trim()) return;
                    onAddOrUpdateClassSection({
                      id: `cls-${school.id}-${selectedClassName}-${newSecName.trim()}-${Date.now()}`,
                      schoolId: school.id,
                      className: selectedClassName,
                      section: newSecName.trim(),
                      academicYear: selectedYear,
                      roomNo: newSecRoom.trim() || '101',
                      capacity: Number(newSecCapacity || 40),
                      enrolledCount: 0,
                      classTeacherId: '',
                      classTeacherName: '',
                    });
                    setNewSecName('');
                    setNewSecRoom('');
                    notify('success', b('নতুন শাখা সংরক্ষণ হয়েছে।', 'Section configuration saved.', lang));
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
                >
                  <input type="text" value={newSecName} onChange={(e) => setNewSecName(e.target.value)} placeholder="Section Name (e.g. C)" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={newSecRoom} onChange={(e) => setNewSecRoom(e.target.value)} placeholder="Room No" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="number" min={10} max={200} value={newSecCapacity} onChange={(e) => setNewSecCapacity(Number(e.target.value))} placeholder="Capacity" className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <button type="submit" className="h-9 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">
                    + {b('শাখা যোগ করুন', 'Add Section', lang)}
                  </button>
                </form>
              )}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedClassSummary.sectionBreakdown.map((sec) => (
                  <div key={sec.section} className="py-2.5 flex items-center justify-between">
                    <div>
                      <strong>{b('শাখা', 'Section', lang)} {sec.section}</strong> · Room {sec.roomNo || '-'} · Capacity {sec.capacity || 40} · Teacher: {sec.classTeacherName || 'Unassigned'}
                    </div>
                    <span className="tabular-nums font-bold">{sec.total} {b('জন', 'students', lang)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* === MODAL: KPI STUDENT DRILL-DOWN === */}
      {kpiDrilldown && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-3xl max-h-[85vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {kpiDrilldown.label} ({kpiStudentsList.length})
                </h3>
                <p className="text-[11px] text-slate-500">{b(school.nameBn, school.nameEn, lang)} · {selectedYear}</p>
              </div>
              <button type="button" onClick={() => setKpiDrilldown(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Close drilldown">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex gap-2">
              <input
                type="text"
                value={kpiSearch}
                onChange={(e) => setKpiSearch(e.target.value)}
                placeholder={b('নাম, শ্রেণি বা আইডি খুঁজুন...', 'Filter students...', lang)}
                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-4 divide-y divide-slate-100 dark:divide-slate-800">
              {kpiStudentsList.length === 0 ? (
                <div className="py-8 text-center text-slate-500">{b('কোনো শিক্ষার্থী নেই।', 'No matching students.', lang)}</div>
              ) : (
                kpiStudentsList.map((stu) => (
                  <div key={stu.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{b(stu.nameBn, stu.nameEn, lang)}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {stu.permanentId} · {stu.className} ({stu.section}) #{stu.roll} · {stu.gender}
                      </div>
                    </div>
                    {onSelectStudentProfile && (
                      <button type="button" onClick={() => { setKpiDrilldown(null); onSelectStudentProfile(stu); }} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
                        {b('প্রোফাইল', 'Profile', lang)}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* === MODAL: SECTION / CLASS TRANSFER === */}
      {transferModalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleConfirmTransfer} role="dialog" aria-modal="true" className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{b('শাখা / শ্রেণি স্থানান্তর', 'Section / Class Transfer', lang)}</h3>
              <button type="button" onClick={() => setTransferModalStudent(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
              <strong>{b(transferModalStudent.nameBn, transferModalStudent.nameEn, lang)}</strong> ({transferModalStudent.className} · {transferModalStudent.section} · #{transferModalStudent.roll})
            </div>
            <div>
              <label className="block font-semibold mb-1">{b('লক্ষ্য শ্রেণি', 'Target Class', lang)}</label>
              <select value={transferTargetClass} onChange={(e) => setTransferTargetClass(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {classSummaries.map((c) => <option key={c.className} value={c.className}>{c.className}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">{b('লক্ষ্য শাখা', 'Target Section', lang)}</label>
                <input type="text" value={transferTargetSection} onChange={(e) => setTransferTargetSection(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('নতুন রোল (ঐচ্ছিক)', 'New Roll (auto if empty)', lang)}</label>
                <input type="number" min={1} value={transferTargetRoll} onChange={(e) => setTransferTargetRoll(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
            </div>
            <input type="text" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="Transfer reason..." className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTransferModalStudent(null)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">{b('বাতিল', 'Cancel', lang)}</button>
              <button type="submit" className="h-9 px-4 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer">{b('স্থানান্তর নিশ্চিত করুন', 'Confirm Transfer', lang)}</button>
            </div>
          </form>
        </div>
      )}

      {/* === MODAL: DIGITAL STUDENT ID CARD PREVIEW === */}
      {idCardStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl text-center">
            <div className="flex justify-between items-center">
              <span className="font-bold text-emerald-700 dark:text-emerald-400">PSMS DIGITAL ID CARD</span>
              <button type="button" onClick={() => setIdCardStudent(null)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <QrCode className="w-16 h-16 mx-auto text-slate-900 dark:text-white" />
            <div>
              <div className="text-base font-bold text-slate-900 dark:text-white">{b(idCardStudent.nameBn, idCardStudent.nameEn, lang)}</div>
              <div className="text-slate-500">{b(school.nameBn, school.nameEn, lang)}</div>
              <div className="font-mono text-xs font-bold text-blue-700 mt-1">{idCardStudent.permanentId}</div>
              <div className="mt-1">{idCardStudent.className} ({idCardStudent.section}) · Roll #{idCardStudent.roll}</div>
            </div>
            <button type="button" onClick={() => window.print()} className="w-full h-9 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer">
              <Printer className="w-3.5 h-3.5 inline mr-1" /> Print ID Card
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

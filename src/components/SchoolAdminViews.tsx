import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileText,
  GraduationCap,
  HeartPulse,
  Lock,
  Megaphone,
  Plus,
  QrCode,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  Wallet,
  AlertCircle,
  LayoutGrid,
  Printer,
  Database,
  Bell,
  PauseCircle,
  RotateCcw,
  Ban,
  Search,
  ShieldAlert,
  Trash2,
  ArrowRightLeft,
  MessageSquare,
  Edit3,
  Eye,
  PowerOff,
} from 'lucide-react';
import type {
  AcademicCalendarEvent,
  AcademicCancelClassReason,
  AcademicModuleId,
  AcademicSubjectConfig,
  AcademicYearRecord,
  AssignmentItem,
  AuditLogEntry,
  BdLocationDatabase,
  BdPostcodeRecord,
  BeneficiaryRecord,
  BenefitDistributionRecord,
  BenefitProgramRecord,
  ClassSectionRoomConfig,
  ClassTestQuizItem,
  ClassworkItem,
  CurriculumUnit,
  DailyLessonHomeworkItem,
  ExamRecord,
  ExamRoutineRecord,
  ExamScheduleItem,
  ExtraAcademicItem,
  FeeRecord,
  GradingRuleItem,
  HolidayPlanRecord,
  KioskScanEvent,
  Language,
  LeaveRequestItem,
  LessonPlanItem,
  MasterRoutineRecord,
  MasterSubjectFrameworkItem,
  NoticeImageAttachment,
  NoticeItem,
  NoticeLifecycleStatus,
  NotificationItem,
  NotificationPreferences,
  OfficialDocumentRecord,
  OfficialDocumentTemplate,
  ParentAccountRecord,
  PermissionKey,
  ProfileVerificationStatus,
  PromotionReleaseHistoryEntry,
  QuestionBankItem,
  ResultAuditEntry,
  RoutineSlot,
  SchoolDailyOperationsState,
  SchoolRecord,
  SchoolSetupConfig,
  SchoolSubjectRecord,
  StudentAttendanceHistoryEntry,
  StudentChangeRequest,
  StudentEnrollmentRecord,
  StudentRecord,
  StudentStatus,
  StudyMaterialItem,
  SubjectResultSubmission,
  SubjectYearLockConfig,
  SubstitutePermissionRecord,
  SubstituteReason,
  TeacherAssignmentHistoryEntry,
  TeacherAttendanceLog,
  TeacherLeaveRecord,
  TeacherMessageItem,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSchoolPermissions,
  TeacherStatus,
  TeacherSubjectAssignment,
  TeacherSubjectPermissionConfig,
} from '../types';
import {
  calculateBMI,
  computeStudentMeritList,
  filterStudents,
  studentsToCsv,
} from '../utils/rbacAndGrading';
import {
  calculateCustomGradeAndGPA,
  computeEntryTotalMarks,
} from '../utils/academicEngine';
import { getSchoolTypeConfig } from '../utils/schoolConfigAndAddress';
import { resolveSchoolActiveAdmissionStructure } from '../utils/adminAndTeacherIdentityEngine';
import { b, tr } from '../i18n/translations';
import { AttendanceDonutChart, ClassBarChart, ProgressMeter } from './Charts';
import type { ConfirmDialogState } from './Modals';
import { StudentDirectoryPanel } from './StudentDirectoryPanel';
import type { StudentEditPatch } from '../utils/studentLifecycle';
import { AcademicManagementHub } from './AcademicManagementHub';
import { AcademicCertificatesDocsPanel } from './AcademicProgressAndDocsPanel';
import { SchoolAdminResultManagementPanel } from './ResultGovernancePanels';
import { SchoolPerformanceDashboard } from './SchoolPerformanceDashboard';
import { BulkSmsDispatchPanel } from './BulkSmsDispatchPanel';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type CreateNoticePayload,
} from '../utils/notificationAndNoticeEngine';
import {
  pickPrimaryTermOrPublishedExam,
  type CreateLocalExamPayload,
} from '../utils/examGovernanceEngine';
import {
  DashboardNotificationPreview,
  NotificationCenterPanel,
} from './NotificationCenterView';
import { AutoIdAttendanceScanner } from './AutoIdAttendanceScanner';
import { QuickRollCallPanel } from './QuickRollCallPanel';
import { StaffGuardianInboxPanel } from './StaffGuardianInboxPanel';
import { PrintableReportCardPanel } from './PrintableReportCardPanel';
import { MonthlyAttendanceRegisterPanel } from './MonthlyAttendanceRegisterPanel';
import { SchoolOfflineBackupCard } from './SchoolOfflineBackupCard';
import { FeeReceiptPrintModal } from './FeeReceiptPrintModal';
import { BatchFeeReceiptsPrintModal } from './BatchFeeReceiptsPrintModal';
import { SchoolBackupReminderBanner } from './SchoolBackupReminderBanner';
import { ExamAdmitCardPrintModal } from './ExamAdmitCardPrintModal';
import { StudentRosterExportPanel } from './StudentRosterExportPanel';
import { DueFeesDefaulterSheetPanel } from './DueFeesDefaulterSheetPanel';
import { SchoolExpensesAndWaiversPanel } from './SchoolExpensesAndWaiversPanel';
import { TeacherMonthlyAttendancePanel } from './TeacherMonthlyAttendancePanel';
import { ExamSeatPlanPrintModal } from './ExamSeatPlanPrintModal';
import { NoticeCommunicationCenter } from './NoticeCommunicationCenter';
import { ExaminationManagementPanel } from './ExaminationManagementPanel';
import { RoutineManagementSystem } from './RoutineManagementSystem';
import { OfficialDocumentSystem } from './OfficialDocumentSystem';
import { createDocumentSystemHooks } from '../utils/documentSyncClient';
import { ExamRoutineSystem } from './ExamRoutineSystem';
import { sanitizeActorDisplayForRole } from '../utils/adminAndTeacherIdentityEngine';
import {
  AchievementTrophyIllustration,
  SchoolCampusIllustration,
} from './PortalIllustrations';
import { SchoolCoverBanner } from './SchoolCoverBanner';
import { SchoolLogoBadge } from './SchoolLogoBadge';
import { SchoolLogoSetupPrompt } from './SchoolLogoSetupPrompt';
import { ComprehensiveResultsView } from './ComprehensiveResultsView';
import { useSyncEffect } from '../hooks/useSyncEffect';
import { SchoolOperationsLeavePanel } from './SchoolOperationsLeavePanel';
import { SchoolClassSubjectWorkspace } from './SchoolClassSubjectWorkspace';
import { ClassPromotionReleasePanel } from './ClassPromotionReleasePanel';
import { StudentAttendanceQr } from './StudentAttendanceQr';
import { createEmptySchoolSetupConfig } from '../utils/centralSubjectAndStructureEngine';
import { AttendanceTrendsD3Chart } from './AttendanceTrendsD3Chart';
import { AttendanceAndFeesExportBar } from './AttendanceAndFeesExportBar';
import { FeeAnalyticsDashboard } from './FeeAnalyticsDashboard';
import { BulkSmsModal } from './BulkSmsModal';
import type { BulkSmsAudienceFilter } from '../utils/bulkSmsEngine';
import { ParentEditModal, ParentProfileView, type ParentProfileSubTab } from './ParentProfileView';
import {
  computeParentDirectoryMetrics,
  computeParentSectorSummary,
  filterParentsForActor,
  isParentActiveStatus,
  isParentInactiveStatus,
  isParentPendingStatus,
  isParentRejectedStatus,
  isParentSuspendedStatus,
  type ParentProfileEditPatch,
  type ParentStatusFilter,
} from '../utils/parentLifecycle';
import { resolveGenderAwareAvatar } from '../utils/userAccountProfileEngine';
import { ContextualHelpButton } from './ContextualHelpButton';
import { ClassManagementWorkspace } from './ClassManagementWorkspace';
import {
  AccountManagementAndRecycleBinPanel,
  type AccountManagementAndRecycleBinPanelProps,
} from './AccountManagementAndRecycleBinPanel';

interface SchoolAdminViewsProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  lang: Language;
  searchQuery: string;
  ownSchool?: SchoolRecord;
  allSchools: SchoolRecord[];
  onSwitchActiveSchool: (schoolId: string) => void;
  students: StudentRecord[];
  teachers: TeacherRecord[];
  routineSlots: RoutineSlot[];
  kioskScans: KioskScanEvent[];
  exams: ExamRecord[];
  fees: FeeRecord[];
  notices: NoticeItem[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  onOpenAddStudent: () => void;
  onBulkImportStudents?: (students: StudentRecord[]) => void;
  onInspectStudent: (student: StudentRecord) => void;
  studentRequests: StudentChangeRequest[];
  onEditStudent: (studentId: string, patch: StudentEditPatch) => void;
  onTransferStudent: (studentId: string, targetSchoolId: string, reason: string) => void;
  onUpdateStudentStatus: (studentId: string, status: StudentStatus, reason: string) => void;
  onDeleteStudent?: (studentId: string, reason: string) => void;
  onSendStudentNotice: (student: StudentRecord, notice: NoticeItem) => void;
  onVerifyStudentDocument: (studentId: string, docId: string, verified: boolean) => void;
  onProcessStudentRequest: (
    reqId: string,
    decision: 'approved' | 'rejected' | 'under_review' | 'pending',
    note: string
  ) => void;
  onOpenConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
  onUpdateRoutineSlot: (slotId: string, patch: Partial<RoutineSlot>, unlockNext?: boolean) => void;
  onSimulateKioskScan: (studentId: string, isLate: boolean) => void;
  onToggleExamStatus: (examId: string, status: ExamRecord['status'], reason: string) => void;
  onUpdateExamMark: (examId: string, studentId: string, subjectEn: string, written: number, mcq?: number) => void;
  onCollectFee: (feeId: string, method: FeeRecord['method'], ref: string) => void;
  onAddFeeRecord?: (fee: FeeRecord) => void;
  onAddNotice: (notice: NoticeItem) => void;
  onPromoteAllEligible: () => void;
  onApproveTeacher: (teacherId: string) => void;
  onUpdateTeacherStatus?: (teacherId: string, status: TeacherStatus, reason: string) => void;
  onTransferTeacher?: (teacherId: string, targetSchoolId: string, reason: string) => void;
  onDeleteTeacher?: (teacherId: string, reason: string) => void;
  registeredParents?: ParentAccountRecord[];
  onUpdateParentStatus?: (
    parentId: string,
    status: ProfileVerificationStatus,
    reason: string
  ) => void;
  onEditParent?: (parentId: string, patch: ParentProfileEditPatch) => void;
  onVisitParentDashboard?: (parent: ParentAccountRecord) => void;
  leaveRequests?: LeaveRequestItem[];
  teacherAttendance?: TeacherAttendanceLog[];
  messages?: TeacherMessageItem[];
  onUpdateLeaveStatus?: (leaveId: string, status: 'approved' | 'rejected') => void;
  onReplyGuardianMessage?: (studentId: string, text: string) => void;
  onRequestReactivation: (schoolId: string, note: string) => void;
  hasPermission?: (key: PermissionKey) => boolean;
  onVerifyStudent?: (studentId: string, note: string) => void;
  onReissueStudentId?: (studentId: string) => void;
  // Extended Academic Management Props
  assignments: AssignmentItem[];
  academicYears: AcademicYearRecord[];
  onCreateAcademicYear: (yearLabel: string, startDate: string, endDate: string) => void;
  onSelectCurrentAcademicYear: (yearId: string) => void;
  onAddTermToYear: (yearId: string, nameBn: string, startDate: string, endDate: string) => void;
  calendarEvents: AcademicCalendarEvent[];
  onAddCalendarEvent: (ev: Omit<AcademicCalendarEvent, 'id'>) => void;
  classSections: ClassSectionRoomConfig[];
  onAddClassSection: (cfg: Omit<ClassSectionRoomConfig, 'id'>) => void;
  onUpdateClassSection?: (id: string, patch: Partial<ClassSectionRoomConfig>) => void;
  onDeleteClassSection?: (id: string) => void;
  subjects: AcademicSubjectConfig[];
  onAddSubject: (sub: Omit<AcademicSubjectConfig, 'id'>) => void;
  onUpdateSubject?: (id: string, patch: Partial<AcademicSubjectConfig>) => void;
  onDeleteSubject?: (id: string) => void;
  teacherAssignments: TeacherSubjectAssignment[];
  onSaveTeacherAssignment: (item: Omit<TeacherSubjectAssignment, 'id' | 'assignedDate'>) => void;
  onReplaceAssignedTeacher: (assignmentId: string, newTeacherId: string) => void;
  onCreateRoutineSlot: (slot: Omit<RoutineSlot, 'id'>) => void;
  onAssignSubstituteTeacher: (slotId: string, teacherId: string, reason: SubstituteReason) => void;
  classworks: ClassworkItem[];
  onCreateClasswork: (cw: Omit<ClassworkItem, 'id'>) => void;
  onUpdateClassworkStudentStatus: (
    classworkId: string,
    studentId: string,
    status: 'completed' | 'pending' | 'not_submitted',
    feedback?: string
  ) => void;
  curriculumUnits: CurriculumUnit[];
  lessonPlans: LessonPlanItem[];
  onAddLessonPlan: (lp: Omit<LessonPlanItem, 'id'>) => void;
  studyMaterials: StudyMaterialItem[];
  classTests: ClassTestQuizItem[];
  questionBank: QuestionBankItem[];
  examSchedules: ExamScheduleItem[];
  gradingRules: GradingRuleItem[];
  onUpdateGradingRule: (ruleId: string, patch: Partial<GradingRuleItem>) => void;
  extraItems: ExtraAcademicItem[];
  dailyLessons?: DailyLessonHomeworkItem[];
  substitutePermissions?: SubstitutePermissionRecord[];
  subjectSubmissions?: SubjectResultSubmission[];
  resultAuditLogs?: ResultAuditEntry[];
  onReviewSubstitutePermission?: (permissionId: string, action: 'approve' | 'revoke') => void;
  onCancelClassSlot?: (slotId: string, reason: AcademicCancelClassReason | string, remarks?: string) => void;
  onRestoreClassSlot?: (slotId: string) => void;
  onSendDelayedTeacherAlert?: (
    teacherId: string,
    teacherName: string,
    subjectBn: string,
    channel: 'notice' | 'message'
  ) => void;
  onTogglePublishResult?: (examId: string, publish: boolean) => void;
  onFinalizeExam?: (examId: string) => { allowed: boolean; message: string } | void;
  onPublishExam?: (examId: string) => { allowed: boolean; message: string } | void;
  externalAcademicModule?: AcademicModuleId;
  favoriteModules?: AcademicModuleId[];
  onToggleFavorite?: (moduleId: AcademicModuleId) => void;
  recentModules?: AcademicModuleId[];
  onRecordRecent?: (moduleId: AcademicModuleId) => void;
  // Notification, Auto ID Scanner, Notice & Exam Modules
  attendanceHistory?: StudentAttendanceHistoryEntry[];
  onRecordAutoScan?: (params: {
    rawCode: string;
    schoolId: string;
    isLate: boolean;
    source: 'auto_camera' | 'manual_teacher' | 'kiosk';
    dateIso: string;
    allowedClasses?: string[];
  }) => {
    status: 'recorded' | 'duplicate' | 'not_found' | 'wrong_school' | 'unauthorized_class';
    messageBn: string;
    messageEn: string;
    student?: StudentRecord;
    firstScanTime?: string;
    scanEvent?: KioskScanEvent;
  };
  onManualAttendanceMark?: (
    student: StudentRecord,
    status: 'present' | 'late' | 'absent',
    dateIso: string
  ) => void;
  onNotifyAllAbsentGuardians?: (
    absentStudents: StudentRecord[],
    schoolId: string,
    dateIso: string
  ) => void;
  notificationPreferences?: NotificationPreferences;
  lastLoginIso?: string;
  onUpdateNotificationPreferences?: (next: NotificationPreferences) => void;
  onMarkNotificationRead?: (id: string, read: boolean) => void;
  onMarkAllNotificationsRead?: () => void;
  onTogglePinNotification?: (id: string) => void;
  onNavigateFromNotification?: (item: NotificationItem) => void;
  onResetLastVisitIso?: (iso: string) => void;
  onShowToast?: (msg: string) => void;
  onAccountDirectoryChanged?: AccountManagementAndRecycleBinPanelProps['onDirectoryChanged'];
  onCreateNoticeStructured?: (payload: CreateNoticePayload) => void;
  onEditNotice?: (
    noticeId: string,
    patch: {
      titleBn: string;
      titleEn: string;
      bodyBn: string;
      bodyEn: string;
      validityLabel?: string;
      isEmergency?: boolean;
    }
  ) => void;
  onTransitionNoticeStatus?: (noticeId: string, nextStatus: NoticeLifecycleStatus) => void;
  onMarkNoticeRead?: (noticeId: string, userId: string) => void;
  onCreateLocalExam?: (payload: CreateLocalExamPayload) => void;
  masterRoutines?: MasterRoutineRecord[];
  onUpdateMasterRoutines?: (next: MasterRoutineRecord[], toastMsg?: string) => void;
  // Multi-School Teacher Joining, Official Docs, Exam Routine & Notice Images
  teacherSchoolAssignments?: TeacherSchoolAssignment[];
  onReviewTeacherJoinApplication?: (
    assignmentId: string,
    decision: 'approved' | 'rejected',
    permissions?: Partial<TeacherSchoolPermissions>,
    assignedClasses?: string[],
    assignedSubjects?: string[]
  ) => void;
  onToggleTeacherAssignmentStatus?: (
    assignmentId: string,
    nextStatus: 'Active' | 'Suspended' | 'Inactive'
  ) => void;
  officialDocuments?: OfficialDocumentRecord[];
  documentTemplates?: OfficialDocumentTemplate[];
  onUpdateOfficialDocuments?: (next: OfficialDocumentRecord[], toast?: string) => void;
  examRoutines?: ExamRoutineRecord[];
  onUpdateExamRoutines?: (next: ExamRoutineRecord[], toast?: string) => void;
  maxNoticeImages?: number;
  onUpdateMaxNoticeImages?: (n: number) => void;
  onUpdateNoticeImages?: (
    noticeId: string,
    nextImages: NoticeImageAttachment[],
    actionType: 'Image Added' | 'Image Removed' | 'Image Replaced',
    summary: string
  ) => void;
  isSchoolLoginLocked?: boolean;
  onOpenCoverGallery?: () => void;
  onOpenBannerCrop?: () => void;
  onOpenPhotoEditor?: () => void;
  onUpdateSchoolLogo?: (schoolId: string, logoUrl: string) => void;
  onEditStudentPhoto?: (student: StudentRecord) => void;
  onEditTeacherPhoto?: (teacher: TeacherRecord) => void;
  rtdbSyncTick?: number;
  settingsCenterElement?: React.ReactNode;
  helpCenterElement?: React.ReactNode;
  // Operations, Leave, Structure, Centralized Subjects, Promotion/Release & Entry/Exit QR
  dailyOps?: SchoolDailyOperationsState[];
  holidays?: HolidayPlanRecord[];
  teacherLeaves?: TeacherLeaveRecord[];
  onChangeDailyOps?: (next: SchoolDailyOperationsState[]) => void;
  onChangeHolidays?: (next: HolidayPlanRecord[]) => void;
  onChangeTeacherLeaves?: (next: TeacherLeaveRecord[]) => void;
  schoolSetup?: SchoolSetupConfig;
  masterFramework?: MasterSubjectFrameworkItem[];
  schoolSubjects?: SchoolSubjectRecord[];
  lockConfigs?: SubjectYearLockConfig[];
  teacherPermission?: TeacherSubjectPermissionConfig;
  onSaveSchoolSetup?: (next: SchoolSetupConfig) => void;
  onChangeSchoolSubjects?: (next: SchoolSubjectRecord[]) => void;
  onChangeLockConfigs?: (next: SubjectYearLockConfig[]) => void;
  onChangeTeacherPermission?: (next: TeacherSubjectPermissionConfig) => void;
  promotionHistory?: PromotionReleaseHistoryEntry[];
  onCommitPromotionOrRelease?: (
    nextStudents: StudentRecord[],
    historyEntry: PromotionReleaseHistoryEntry
  ) => void;
  onRecordEntryExitScan?: (params: {
    rawCode: string;
    schoolId: string;
    mode: 'entry' | 'exit';
    dateIso: string;
    timeText: string;
    allowedClasses?: string[];
  }) => {
    ok: boolean;
    status: 'recorded' | 'duplicate' | 'not_found' | 'wrong_school' | 'unauthorized_class' | 'invalid_qr';
    messageBn: string;
    messageEn: string;
    student?: StudentRecord;
    parentNotified?: boolean;
  };
  locationDb?: BdLocationDatabase;
  locationPostcodes?: BdPostcodeRecord[];
  // Complete Class Management System & Beneficiaries
  studentEnrollments?: StudentEnrollmentRecord[];
  teacherAssignmentHistory?: TeacherAssignmentHistoryEntry[];
  benefitPrograms?: BenefitProgramRecord[];
  beneficiaryRecords?: BeneficiaryRecord[];
  benefitDistributions?: BenefitDistributionRecord[];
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
  onPromoteStudentsFromClass?: (
    studentIds: string[],
    toAcademicYear: string,
    toClassName: string,
    toSection: string
  ) => void;
  onSaveClassSectionRecord?: (cls: ClassSectionRoomConfig) => void;
  onSaveTeacherAssignmentFull?: (
    assignment: TeacherSubjectAssignment,
    historyEntry?: TeacherAssignmentHistoryEntry
  ) => void;
  onDeleteTeacherSubjectAssignment?: (id: string) => void;
  onSaveSchoolSubjectRecord?: (subject: SchoolSubjectRecord) => void;
  onArchiveSchoolSubjectRecord?: (id: string) => void;
  onSaveRoutineSlotRecord?: (slot: RoutineSlot) => void;
  onDeleteRoutineSlotRecord?: (id: string) => void;
  onMarkClassAttendanceBatch?: (entries: StudentAttendanceHistoryEntry[]) => void;
  onCreateClassExamRecord?: (exam: ExamRecord) => void;
  onUpdateClassExamRecord?: (exam: ExamRecord) => void;
  onPublishDailyLessonRecord?: (lesson: DailyLessonHomeworkItem) => void;
  onAddClassLessonPlanRecord?: (plan: LessonPlanItem) => void;
  onUpdateLessonPlanStatusRecord?: (id: string, status: LessonPlanItem['status']) => void;
  onSaveBenefitProgram?: (program: BenefitProgramRecord) => void;
  onSaveBeneficiaryRecord?: (record: BeneficiaryRecord) => void;
  onRecordBenefitDistribution?: (
    record: BenefitDistributionRecord
  ) => Promise<{ ok: boolean; error?: string } | void> | { ok: boolean; error?: string } | void;
  resultPublicationElement?: React.ReactNode;
  renderResultPublicationPanel?: (
    initialSubTab: 'lifecycle' | 'master' | 'merit' | 'marksheets' | 'stats' | 'versions' | 'settings'
  ) => React.ReactNode;
}

export const SchoolAdminViews: React.FC<SchoolAdminViewsProps> = ({
  activeTab,
  onSelectTab,
  lang,
  searchQuery,
  ownSchool,
  allSchools,
  onSwitchActiveSchool,
  students,
  teachers,
  routineSlots,
  kioskScans,
  exams,
  fees,
  notices,
  notifications,
  auditLogs,
  onOpenAddStudent,
  onBulkImportStudents,
  onInspectStudent,
  studentRequests,
  onEditStudent,
  onTransferStudent,
  onUpdateStudentStatus,
  onDeleteStudent,
  onSendStudentNotice,
  onVerifyStudentDocument,
  onProcessStudentRequest,
  onOpenConfirm,
  onUpdateRoutineSlot,
  onSimulateKioskScan,
  onToggleExamStatus,
  onUpdateExamMark,
  onCollectFee,
  onAddFeeRecord,
  onAddNotice,
  onPromoteAllEligible,
  onApproveTeacher,
  onUpdateTeacherStatus,
  onTransferTeacher,
  onDeleteTeacher,
  registeredParents = [],
  onUpdateParentStatus,
  onEditParent,
  onVisitParentDashboard,
  leaveRequests = [],
  messages = [],
  onUpdateLeaveStatus,
  onReplyGuardianMessage,
  onRequestReactivation,
  hasPermission,
  onVerifyStudent,
  onReissueStudentId,
  assignments,
  academicYears,
  onCreateAcademicYear,
  onSelectCurrentAcademicYear,
  onAddTermToYear,
  calendarEvents,
  onAddCalendarEvent,
  classSections,
  onAddClassSection,
  onUpdateClassSection,
  onDeleteClassSection,
  subjects,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
  teacherAssignments,
  onSaveTeacherAssignment,
  onReplaceAssignedTeacher,
  onCreateRoutineSlot,
  onAssignSubstituteTeacher,
  classworks,
  onCreateClasswork,
  onUpdateClassworkStudentStatus,
  curriculumUnits,
  lessonPlans,
  onAddLessonPlan,
  studyMaterials,
  classTests,
  questionBank,
  examSchedules,
  gradingRules,
  onUpdateGradingRule,
  extraItems,
  dailyLessons = [],
  substitutePermissions = [],
  subjectSubmissions = [],
  resultAuditLogs = [],
  onReviewSubstitutePermission,
  onCancelClassSlot,
  onRestoreClassSlot,
  onSendDelayedTeacherAlert,
  onTogglePublishResult,
  onFinalizeExam,
  onPublishExam,
  externalAcademicModule,
  favoriteModules,
  onToggleFavorite,
  recentModules,
  onRecordRecent,
  attendanceHistory = [],
  teacherAttendance = [],
  onRecordAutoScan,
  onManualAttendanceMark,
  onNotifyAllAbsentGuardians,
  notificationPreferences = DEFAULT_NOTIFICATION_PREFERENCES,
  lastLoginIso = '',
  onUpdateNotificationPreferences,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onTogglePinNotification,
  onNavigateFromNotification,
  onResetLastVisitIso,
  onShowToast,
  onAccountDirectoryChanged,
  onCreateNoticeStructured,
  onEditNotice,
  onTransitionNoticeStatus,
  onMarkNoticeRead,
  onCreateLocalExam,
  masterRoutines = [],
  onUpdateMasterRoutines,
  teacherSchoolAssignments = [],
  onReviewTeacherJoinApplication,
  onToggleTeacherAssignmentStatus,
  officialDocuments = [],
  documentTemplates = [],
  onUpdateOfficialDocuments,
  examRoutines = [],
  onUpdateExamRoutines,
  maxNoticeImages = 4,
  onUpdateMaxNoticeImages,
  onUpdateNoticeImages,
  isSchoolLoginLocked = false,
  onOpenCoverGallery,
  onOpenBannerCrop,
  onOpenPhotoEditor,
  onUpdateSchoolLogo,
  onEditStudentPhoto,
  onEditTeacherPhoto,
  rtdbSyncTick = 0,
  settingsCenterElement,
  helpCenterElement,
  dailyOps = [],
  holidays = [],
  teacherLeaves = [],
  onChangeDailyOps,
  onChangeHolidays,
  onChangeTeacherLeaves,
  schoolSetup,
  masterFramework = [],
  schoolSubjects = [],
  lockConfigs = [],
  teacherPermission,
  onSaveSchoolSetup,
  onChangeSchoolSubjects,
  onChangeLockConfigs,
  onChangeTeacherPermission,
  promotionHistory = [],
  onCommitPromotionOrRelease,
  onRecordEntryExitScan,
  locationDb,
  locationPostcodes,
  studentEnrollments = [],
  teacherAssignmentHistory = [],
  benefitPrograms = [],
  beneficiaryRecords = [],
  benefitDistributions = [],
  onOpenAdmissionModal,
  onUpdateStudentAndEnrollments,
  onPromoteStudentsFromClass,
  onSaveClassSectionRecord,
  onSaveTeacherAssignmentFull,
  onDeleteTeacherSubjectAssignment,
  onSaveSchoolSubjectRecord,
  onArchiveSchoolSubjectRecord,
  onSaveRoutineSlotRecord,
  onDeleteRoutineSlotRecord,
  onMarkClassAttendanceBatch,
  onCreateClassExamRecord,
  onUpdateClassExamRecord,
  onPublishDailyLessonRecord,
  onAddClassLessonPlanRecord,
  onUpdateLessonPlanStatusRecord,
  onSaveBenefitProgram,
  onSaveBeneficiaryRecord,
  onRecordBenefitDistribution,
  resultPublicationElement,
  renderResultPublicationPanel,
}) => {
  const [classFilter, setClassFilter] = useState('all');
  const [payMethod, setPayMethod] = useState<FeeRecord['method']>('bKash');
  const [receiptFee, setReceiptFee] = useState<FeeRecord | null>(null);
  const [batchReceiptsOpen, setBatchReceiptsOpen] = useState(false);
  const [admitCardsOpen, setAdmitCardsOpen] = useState(false);
  const [seatPlanOpen, setSeatPlanOpen] = useState(false);
  const [showAddFeeForm, setShowAddFeeForm] = useState(false);
  const [feeStudentId, setFeeStudentId] = useState('');
  const [feeCategoryBn, setFeeCategoryBn] = useState('মাসিক বেতন');
  const [feeMonth, setFeeMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [feeTotalAmount, setFeeTotalAmount] = useState('1200');
  const [feePaidAmount, setFeePaidAmount] = useState('0');
  const [teacherStatusFilter, setTeacherStatusFilter] = useState<'ALL' | 'active' | 'pending' | 'suspended' | 'deactivated'>('ALL');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [selectedResultExamId, setSelectedResultExamId] = useState<string>('');
  const [, setRtdbRefreshNonce] = useState(0);
  const [bulkSmsModalState, setBulkSmsModalState] = useState<{
    open: boolean;
    audience: BulkSmsAudienceFilter;
    classFilter: string;
  }>({ open: false, audience: 'pending_fees', classFilter: 'all' });
  const [transferTeacherModal, setTransferTeacherModal] = useState<{
    teacher: TeacherRecord;
    targetSchoolId: string;
    reason: string;
    error?: string;
  } | null>(null);
  const [visitingParentId, setVisitingParentId] = useState<string | null>(null);
  const [parentProfileInitialTab, setParentProfileInitialTab] = useState<ParentProfileSubTab>('overview');
  const [parentSearch, setParentSearch] = useState('');
  const [parentStatusFilter, setParentStatusFilter] = useState<ParentStatusFilter>('ALL');
  const [parentPage, setParentPage] = useState(1);
  const [editingParentId, setEditingParentId] = useState<string | null>(null);
  const [showLegacyClassSetup, setShowLegacyClassSetup] = useState(false);

  const openParentProfile = (parentId: string, subTab: ParentProfileSubTab = 'overview') => {
    const targetParent = registeredParents.find((p) => p.id === parentId);
    if (targetParent) {
      onVisitParentDashboard?.(targetParent);
    }
    setParentProfileInitialTab(subTab);
    setVisitingParentId(parentId);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  useEffect(() => {
    setVisitingParentId(null);
    setEditingParentId(null);
    setShowLegacyClassSetup(false);
  }, [activeTab]);

  useEffect(() => {
    setParentPage(1);
  }, [parentSearch, parentStatusFilter, searchQuery]);

  const activeStructure = resolveSchoolActiveAdmissionStructure(ownSchool, schoolSetup);
  const allowedClasses = activeStructure.classes;
  const typeConfig = getSchoolTypeConfig(ownSchool?.schoolType ?? 'PRIMARY');
  const effectiveClassFilter = classFilter === 'all' || allowedClasses.includes(classFilter) ? classFilter : 'all';
  const filteredStudents = filterStudents(students, searchQuery, effectiveClassFilter);

  const todayIso = new Date().toISOString().slice(0, 10);
  const currentSchoolId = ownSchool?.id ?? '';
  const todayAbsentStudentIds = React.useMemo(() => {
    if (!currentSchoolId) return [];
    const latestStatusByStudent = new Map<string, string>();
    for (const entry of attendanceHistory) {
      if (entry.schoolId && entry.schoolId !== currentSchoolId) continue;
      if (entry.dateIso === todayIso && !latestStatusByStudent.has(entry.studentId)) {
        latestStatusByStudent.set(entry.studentId, entry.status);
      }
    }
    const absentToday = Array.from(latestStatusByStudent.entries())
      .filter(([, st]) => st === 'absent')
      .map(([id]) => id);
    if (absentToday.length > 0) return absentToday;
    const latestOverall = new Map<string, string>();
    for (const entry of attendanceHistory) {
      if (entry.schoolId && entry.schoolId !== currentSchoolId) continue;
      if (!latestOverall.has(entry.studentId)) {
        latestOverall.set(entry.studentId, entry.status);
      }
    }
    return Array.from(latestOverall.entries())
      .filter(([, st]) => st === 'absent')
      .map(([id]) => id);
  }, [attendanceHistory, currentSchoolId, todayIso]);

  useSyncEffect({
    syncTick: rtdbSyncTick,
    rtdbPath: ownSchool?.id ? `schools/${ownSchool.id}` : undefined,
    onSync: () => {
      if (classFilter !== 'all' && !allowedClasses.includes(classFilter)) {
        setClassFilter('all');
      }
      setRtdbRefreshNonce((v) => v + 1);
    },
  });

  if (!ownSchool) {
    if (activeTab === 'settings' && settingsCenterElement) {
      return <div className="space-y-5">{settingsCenterElement}</div>;
    }
    if (activeTab === 'support' && helpCenterElement) {
      return <div className="space-y-5">{helpCenterElement}</div>;
    }
    return (
      <div
        data-testid="school-admin-empty-state"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4"
      >
        <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center">
          <GraduationCap className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {b('০ টি বিদ্যালয় নিবন্ধিত', '0 Schools Registered', lang)}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {b(
              'বর্তমানে কোনো সক্রিয় বিদ্যালয় যুক্ত নেই। নতুন বিদ্যালয় নিবন্ধন করুন অথবা Super Central Admin কর্তৃক আপনার বিদ্যালয়ের অনুমোদন সম্পন্ন হলে এখানে সম্পূর্ণ ড্যাশবোর্ড সক্রিয় হবে।',
              'No active school is linked yet. Register a school or wait for Super Central Admin approval to unlock the full school dashboard.',
              lang
            )}
          </p>
        </div>
      </div>
    );
  }

  const schoolScopedParents = filterParentsForActor({
    parents: registeredParents,
    students,
    actorRole: 'school_admin',
    schoolId: ownSchool.id,
  });

  const visitingParent = visitingParentId
    ? schoolScopedParents.find((p) => p.id === visitingParentId) ?? null
    : null;

  if (visitingParent) {
    return (
      <ParentProfileView
        parent={visitingParent}
        actorRole="school_admin"
        scopedSchoolId={ownSchool.id}
        initialSubTab={parentProfileInitialTab}
        lang={lang}
        schools={allSchools}
        students={students}
        teachers={teachers}
        routineSlots={routineSlots}
        masterRoutines={masterRoutines}
        exams={exams}
        assignments={assignments}
        fees={fees}
        notices={notices}
        notifications={notifications}
        notificationPreferences={notificationPreferences}
        attendanceHistory={attendanceHistory}
        leaveRequests={leaveRequests}
        messages={messages}
        auditLogs={auditLogs}
        dailyOps={dailyOps}
        holidayPlans={holidays}
        classworks={classworks}
        curriculumUnits={curriculumUnits}
        studyMaterials={studyMaterials}
        gradingRules={gradingRules}
        dailyLessons={dailyLessons}
        examRoutines={examRoutines}
        officialDocuments={officialDocuments}
        documentTemplates={documentTemplates}
        onBack={() => setVisitingParentId(null)}
        onOpenConfirm={onOpenConfirm}
        onUpdateParentStatus={(pid, st, reason) => onUpdateParentStatus?.(pid, st, reason)}
        onEditParent={onEditParent}
        onInspectStudent={onInspectStudent}
      />
    );
  }

  const sharedModals = (
    <>
      <BulkSmsModal
        open={bulkSmsModalState.open}
        onClose={() => setBulkSmsModalState((prev) => ({ ...prev, open: false }))}
        lang={lang}
        role="school_admin"
        actorName={ownSchool.headTeacher}
        school={ownSchool}
        students={students}
        teachers={teachers}
        fees={fees}
        absentStudentIds={todayAbsentStudentIds}
        initialAudience={bulkSmsModalState.audience}
        initialClassFilter={bulkSmsModalState.classFilter}
      />
      {transferTeacherModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTransferTeacherModal(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            data-testid="school-teacher-transfer-modal"
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {b('শিক্ষক বদলি / বিদ্যালয় পরিবর্তন', 'Transfer Teacher to Another School', lang)}
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              {transferTeacherModal.teacher.nameBn} ({transferTeacherModal.teacher.teacherCode}) — {b('বর্তমান বিদ্যালয়:', 'Current:', lang)} {ownSchool.nameBn}
            </p>
            {allSchools.filter((s) => s.id !== ownSchool.id).length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                {b(
                  'বদলি করার জন্য সিস্টেমে অন্য কোনো বিদ্যালয় নিবন্ধিত নেই। প্রথমে নতুন আরেকটি বিদ্যালয় যুক্ত করুন।',
                  'No other destination school is registered yet. Register another school first.',
                  lang
                )}
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700 dark:text-slate-200">
                    {b('গন্তব্য বিদ্যালয় নির্বাচন করুন', 'Destination School', lang)}
                  </label>
                  <select
                    data-testid="teacher-transfer-target-select"
                    value={transferTeacherModal.targetSchoolId}
                    onChange={(e) =>
                      setTransferTeacherModal((prev) =>
                        prev ? { ...prev, targetSchoolId: e.target.value, error: undefined } : prev
                      )
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">{b('-- বিদ্যালয় বাছাই করুন --', '-- Select School --', lang)}</option>
                    {allSchools
                      .filter((s) => s.id !== ownSchool.id)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nameBn} ({s.code})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700 dark:text-slate-200">
                    {b('বদলির কারণ / আদেশ নং', 'Transfer Reason / Order Note', lang)}
                  </label>
                  <input
                    type="text"
                    data-testid="teacher-transfer-reason-input"
                    value={transferTeacherModal.reason}
                    onChange={(e) =>
                      setTransferTeacherModal((prev) =>
                        prev ? { ...prev, reason: e.target.value, error: undefined } : prev
                      )
                    }
                    placeholder={b('যেমন: জেলা শিক্ষা অফিসের বদলি আদেশ...', 'e.g. District education office transfer order...', lang)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}
            {transferTeacherModal.error && (
              <div className="text-red-600 dark:text-red-400 font-semibold">{transferTeacherModal.error}</div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTransferTeacherModal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {b('বাতিল', 'Cancel', lang)}
              </button>
              {allSchools.filter((s) => s.id !== ownSchool.id).length > 0 && (
                <button
                  type="button"
                  data-testid="teacher-transfer-confirm-btn"
                  onClick={() => {
                    if (!transferTeacherModal.targetSchoolId) {
                      setTransferTeacherModal((prev) =>
                        prev ? { ...prev, error: b('গন্তব্য বিদ্যালয় নির্বাচন করুন।', 'Select a destination school.', lang) } : prev
                      );
                      return;
                    }
                    const reason =
                      transferTeacherModal.reason.trim() ||
                      b('প্রশাসনিক বদলি আদেশ', 'Administrative transfer order', lang);
                    const { teacher, targetSchoolId } = transferTeacherModal;
                    setTransferTeacherModal(null);
                    onTransferTeacher?.(teacher.id, targetSchoolId, reason);
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-semibold cursor-pointer"
                >
                  {b('বদলি সম্পন্ন করুন', 'Confirm Transfer', lang)}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );

  const classDistributionData = allowedClasses.slice(0, 6).map((cls) => {
    const actualCount = students.filter((s) => s.className === cls).length;
    return {
      label: cls,
      value: actualCount,
    };
  });

  const downloadCsv = () => {
    const csv = studentsToCsv(filteredStudents);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ownSchool.code}-students.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (activeTab === 'settings' && settingsCenterElement) {
    return <>{settingsCenterElement}</>;
  }

  if (activeTab === 'support' && helpCenterElement) {
    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4">
            {b('সহায়তা, টিউটোরিয়াল ও সাপোর্ট কেন্দ্র', 'Help, Tutorial & Support Center', lang)}
          </h1>
          {helpCenterElement}
        </div>
      </div>
    );
  }

  if (activeTab === 'performance') {
    return (
      <SchoolPerformanceDashboard
        lang={lang}
        school={ownSchool}
        students={students}
        exams={exams}
        subjectSubmissions={subjectSubmissions}
        kioskScans={kioskScans}
        attendanceHistory={attendanceHistory}
        onNavigateTab={onSelectTab}
      />
    );
  }

  // Dashboard View
  if (activeTab === 'dashboard') {
    return (
      <div className="flex flex-col gap-6">
        <SchoolBackupReminderBanner
          lang={lang}
          schoolId={ownSchool.id}
          onOpenBackupTab={() => onSelectTab('documents')}
        />
        {/* School Type & Active School Isolation Switcher */}
        <div className="order-5 md:order-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
              <span>{b('সক্রিয় স্কুল কনফিগারেশন:', 'Active School Configuration:', lang)}</span>
              <span className="font-mono text-blue-700 dark:text-blue-400">
                school_type = {ownSchool.schoolType}
              </span>
              <span>· {b(typeConfig.labelBn, typeConfig.labelEn, lang)}</span>
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              {b(typeConfig.excludedDescriptionBn, typeConfig.excludedDescriptionEn, lang)}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 w-full lg:w-auto text-xs">
            {isSchoolLoginLocked ? (
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {b(
                    `সুরক্ষিত বিদ্যালয় লগইন: ${ownSchool.nameBn} (${ownSchool.schoolPublicId ?? ownSchool.code})`,
                    `Locked to Authenticated School: ${ownSchool.nameEn} (${ownSchool.schoolPublicId ?? ownSchool.code})`,
                    lang
                  )}
                </span>
              </div>
            ) : (
              <>
                <label htmlFor="school-admin-switcher" className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                  {b('স্কুল পরিবর্তন (টেস্ট):', 'Switch School:', lang)}
                </label>
                <select
                  id="school-admin-switcher"
                  value={ownSchool.id}
                  onChange={(e) => {
                    setClassFilter('all');
                    onSwitchActiveSchool(e.target.value);
                  }}
                  className="h-9 px-2.5 w-full sm:w-auto max-w-full min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold outline-none cursor-pointer"
                >
                  {allSchools.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.nameBn} ({sc.schoolPublicId ?? sc.code} · {sc.schoolType})
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>

        {/* School Governance Alerts: Temporary Suspension / Revision Feedback / Deactivation */}
        {ownSchool.status === 'suspended' && (
          <div className="order-5 md:order-none bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <PauseCircle className="w-4 h-4" />
                {b('বিদ্যালয় সাময়িকভাবে নিষ্ক্রিয় (Temporary Suspended)', 'School Temporarily Suspended', lang)}
              </div>
              {ownSchool.suspensionDetails && (
                <div className="text-amber-800 dark:text-amber-300">
                  {ownSchool.suspensionDetails.reason} · {b('শুরু:', 'Start:', lang)} {ownSchool.suspensionDetails.startDate} ·{' '}
                  {b('সম্ভাব্য চালু:', 'Expected Resume:', lang)} {ownSchool.suspensionDetails.expectedResumeDate}
                </div>
              )}
            </div>
            {ownSchool.suspensionDetails?.reactivationRequested ? (
              <span className="px-3 py-1.5 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 font-semibold">
                ✓ {b('পুনরায় সক্রিয় করার আবেদন পাঠানো হয়েছে', 'Reactivation Request Submitted', lang)}
              </span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('পুনরায় সক্রিয় করার আবেদন', 'Request School Reactivation', lang),
                    message: b(
                      'কেন্দ্রীয় প্রশাসনের কাছে বিদ্যালয়টি পুনরায় সক্রিয় করার আবেদন ও ব্যাখ্যা পাঠান:',
                      'Submit reactivation request & compliance explanation to Central Admin:',
                      lang
                    ),
                    confirmLabel: b('আবেদন পাঠান', 'Submit Request', lang),
                    requireReason: true,
                    onConfirm: (note) => onRequestReactivation(ownSchool.id, note),
                  })
                }
                className="px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap cursor-pointer"
              >
                {b('পুনরায় সক্রিয় করার আবেদন', 'Request Reactivation', lang)}
              </button>
            )}
          </div>
        )}

        {ownSchool.status === 'revision_requested' && ownSchool.revisionNote && (
          <div className="order-5 md:order-none bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 text-xs space-y-1">
            <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <RotateCcw className="w-4 h-4" />
              {b('কেন্দ্রীয় প্রশাসন থেকে সংশোধনের জন্য ফেরত পাঠানো হয়েছে', 'Application Returned for Revision', lang)}
            </div>
            <div className="text-amber-800 dark:text-amber-300">{ownSchool.revisionNote}</div>
          </div>
        )}

        {(ownSchool.status === 'deactivated' || ownSchool.status === 'archived') && (
          <div className="order-5 md:order-none bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-xl p-4 text-xs space-y-1">
            <div className="font-bold text-red-900 dark:text-red-200">
              {ownSchool.status === 'archived'
                ? b('এই বিদ্যালয়টি কেন্দ্রীয়ভাবে আর্কাইভ করা হয়েছে (Archived)', 'School Archived by Central Admin', lang)
                : b('এই বিদ্যালয়ের নিবন্ধন স্থায়ীভাবে বাতিল করা হয়েছে (Permanent Deactivated)', 'School Permanently Deactivated', lang)}
            </div>
            {ownSchool.deactivationDetails && (
              <div className="text-red-800 dark:text-red-300">{ownSchool.deactivationDetails.reason}</div>
            )}
          </div>
        )}

        {/* 10-Tile Quick Actions Strip across top (Desktop unchanged; Mobile order-3 renders primary 6) */}
        <section
          aria-label="School Quick Actions Strip"
          data-testid="dashboard-quick-actions-section"
          className="order-3 md:order-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-xs"
        >
          <div className="grid grid-cols-2 sm:grid-cols-5 xl:grid-cols-10 gap-2">
            {[
              { labelBn: 'নতুন শিক্ষার্থী', labelEn: 'New Student', icon: UserPlus, bg: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400', action: onOpenAddStudent },
              { labelBn: 'শিক্ষক প্যানেল', labelEn: 'Teachers', icon: Users, bg: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400', action: () => onSelectTab('teachers') },
              { labelBn: 'নতুন Assignment', labelEn: 'Assignments', icon: FileText, bg: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400', action: () => onSelectTab('lessons') },
              { labelBn: 'Notice তৈরি', labelEn: 'Create Notice', icon: Megaphone, bg: 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-400', action: () => onSelectTab('notices') },
              { labelBn: 'আজকের রুটিন', labelEn: 'Today Routine', icon: CalendarDays, bg: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400', action: () => onSelectTab('routine') },
              { labelBn: 'পরীক্ষা পরিচালনা', labelEn: 'Manage Exams', icon: ClipboardList, bg: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400', action: () => onSelectTab('exams') },
              { labelBn: 'ফলাফল দেখুন', labelEn: 'View Results', icon: Award, bg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400', action: () => onSelectTab('results') },
              { labelBn: 'উপস্থিতি Kiosk', labelEn: 'Auto Attendance', icon: Clock, bg: 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400', action: () => onSelectTab('attendance') },
              { labelBn: 'ডকুমেন্ট', labelEn: 'Documents', icon: Upload, bg: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400', action: () => onSelectTab('documents') },
              { labelBn: 'Academic Hub', labelEn: 'Academic Hub', icon: BookOpen, bg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300', action: () => onSelectTab('academics') },
            ].map((q, idx) => {
              const Icon = q.icon;
              return (
                <button
                  key={q.labelEn}
                  type="button"
                  onClick={q.action}
                  className={`${idx >= 6 ? 'hidden md:flex' : 'flex'} flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-500 hover:bg-slate-50/80 dark:hover:bg-slate-800/70 transition-colors text-center cursor-pointer`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${q.bg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                    {b(q.labelBn, q.labelEn, lang)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional, Skippable First-Login School Logo Setup Prompt */}
        {onUpdateSchoolLogo && (
          <SchoolLogoSetupPrompt
            lang={lang}
            role="school_admin"
            school={ownSchool}
            onSaveLogoUrl={onUpdateSchoolLogo}
            onOpenSettings={() => onSelectTab('settings')}
          />
        )}

        {/* Dynamic Editable School Campus Cover Banner */}
        <div data-testid="dashboard-cover-section" className="order-1 md:order-none">
        <SchoolCoverBanner
          school={ownSchool}
          lang={lang}
          canEditCover={true}
          onOpenCoverGallery={onOpenCoverGallery}
          onOpenCustomBannerCrop={onOpenBannerCrop}
          subtitleBn={`প্রধান শিক্ষক ড্যাশবোর্ড · ${ownSchool.headTeacher || 'প্রধান শিক্ষক'} · School ID: ${ownSchool.schoolPublicId ?? ownSchool.code ?? ownSchool.id}`}
          subtitleEn={`Head Teacher / School Admin Portal · ${ownSchool.headTeacher || 'Head Teacher'} · ID: ${ownSchool.schoolPublicId ?? ownSchool.code ?? ownSchool.id}`}
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenAddStudent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-white text-blue-800 hover:bg-blue-50 whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                {b('নতুন শিক্ষার্থী', 'New Student', lang)}
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('শ্রেণি উন্নয়ন (Promotion)', 'Class Promotion', lang),
                    message: b('যোগ্য শিক্ষার্থীদের পরবর্তী শ্রেণিতে উন্নীত করতে চান? স্থায়ী Student ID অপরিবর্তিত থাকবে।', 'Promote eligible students to next grade while keeping Permanent Student IDs?', lang),
                    confirmLabel: b('উন্নীত করুন', 'Promote Eligible', lang),
                    onConfirm: () => onPromoteAllEligible(),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white whitespace-nowrap cursor-pointer"
              >
                <GraduationCap className="w-4 h-4" />
                {b('শ্রেণি উন্নয়ন', 'Promotion', lang)}
              </button>
              {onOpenPhotoEditor && (
                <button
                  type="button"
                  onClick={onOpenPhotoEditor}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {b('প্রধান শিক্ষক ছবি', 'Admin Photo', lang)}
                </button>
              )}
            </div>
          }
        />
        </div>

        {/* School Admin Teaching Mode Panel */}
        <section
          aria-label="School Admin Teaching Mode"
          data-testid="dashboard-teaching-mode-section"
          className="order-2 md:order-none rounded-2xl bg-gradient-to-r from-indigo-950 via-slate-900 to-blue-950 text-white border border-indigo-800/50 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
              <BookOpen className="w-3.5 h-3.5" />
              {b('টিচিং মোড (Teaching Mode Active)', 'Head Teacher Teaching Mode', lang)}
            </div>
            <h2 className="text-base font-extrabold text-white">
              {b('আমার ক্লাস ও পাঠদান — প্রধান শিক্ষক হিসেবে সরাসরি ক্লাস পরিচালনা', 'My Classes & Teaching — Direct Classroom Actions', lang)}
            </h2>
            <p className="text-xs text-slate-300">
              {b(
                'নিজ বিদ্যালয়ের ক্লাস হাজিরা, দৈনিক পড়া/হোমওয়ার্ক এবং পরীক্ষার নম্বর প্রদান এক ক্লিকে সম্পন্ন করুন।',
                'Take class attendance, publish daily lessons/homework, and enter exam marks for your school.',
                lang
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <button
              type="button"
              onClick={() => onSelectTab('attendance')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              {b('হাজিরা নিন (QR Scanner)', 'Take Attendance (QR)', lang)}
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('lessons')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              {b('আজকের পড়া / Assignment', 'Publish Lesson / HW', lang)}
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('exams')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" />
              {b('নম্বর এন্ট্রি করুন', 'Enter Exam Marks', lang)}
            </button>
            <button
              type="button"
              data-testid="school-dashboard-open-performance-btn"
              onClick={() => onSelectTab('performance')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {b('পারফরম্যান্স ড্যাশবোর্ড', 'Performance Dashboard', lang)}
            </button>
          </div>
        </section>

        {/* Scenic School Campus Reference Illustration Strip */}
        <div
          data-testid="dashboard-school-profile-section"
          className="order-4 md:order-none rounded-2xl bg-gradient-to-r from-blue-800 via-blue-700 to-emerald-700 text-white px-6 py-4 shadow-xs overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-xl">
            <div className="text-xs font-semibold text-blue-100 flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              <span>{ownSchool.schoolPublicId ?? ownSchool.code} · {b('শিক্ষাবর্ষ ২০২৬', 'Academic Year 2026', lang)} · {ownSchool.classRange}</span>
            </div>
            <p className="text-xs sm:text-sm text-blue-100/95">
              {b(ownSchool.nameBn, ownSchool.nameEn, lang)} — {b('এক নজরে উপস্থিতি, শ্রেণি কার্যক্রম, পরীক্ষা ও একাডেমিক নিয়ন্ত্রণ।', 'Unified view of attendance, classes, exams, and institutional compliance.', lang)}
            </p>
          </div>
          <div className="hidden md:flex items-center justify-end shrink-0">
            <SchoolCampusIllustration className="w-48 h-24 drop-shadow-sm" />
          </div>
        </div>

        {/* 4 Summary Cards */}
        <div className="order-6 md:order-none grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              title: b('মোট শিক্ষার্থী', 'Total Students', lang),
              value: students.length.toString(),
              growth: `${students.filter((s) => s.status === 'active').length} ${b('সক্রিয়', 'active', lang)} · ${students.filter((s) => s.status === 'pending' || s.status === 'under_review').length} ${b('অপেক্ষমাণ', 'pending', lang)}`,
              tab: 'students',
              icon: GraduationCap,
              badge: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400',
            },
            {
              title: b('মোট শিক্ষক', 'Total Teachers', lang),
              value: teachers.length.toString(),
              growth: `${teachers.filter((t) => t.status === 'active').length} ${b('সক্রিয়', 'active', lang)} · ${teachers.filter((t) => t.status === 'pending' || t.status === 'under_review').length} ${b('অপেক্ষমাণ', 'pending', lang)}`,
              tab: 'teachers',
              icon: Users,
              badge: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400',
            },
            {
              title: b('অনুমোদিত শ্রেণি', 'Configured Classes', lang),
              value: allowedClasses.length.toString(),
              growth: ownSchool.classRange || '—',
              tab: 'school_setup',
              icon: BookOpen,
              badge: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400',
            },
            {
              title: b('মোট পরীক্ষা', 'Total Exams', lang),
              value: exams.length.toString(),
              growth: `${exams.filter((e) => e.status === 'published').length} ${b('প্রকাশিত', 'Published', lang)}`,
              tab: 'exams',
              icon: ClipboardList,
              badge: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{card.title}</span>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.badge}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{card.value}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{card.growth}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab(card.tab)}
                  className="text-left text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {tr('viewDetails', lang)} →
                </button>
              </div>
            );
          })}
        </div>

        {/* 3-Column Analytics Row: Attendance Donut + Class Bar Chart + Emerald Quick Links Panel */}
        <div className="order-7 md:order-none grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('শিক্ষার্থীর উপস্থিতি সারসংক্ষেপ', 'Student Attendance Overview', lang)}
              </h2>
              <button
                type="button"
                onClick={() => onSelectTab('attendance')}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                QR Kiosk →
              </button>
            </div>
            {(() => {
              const presentCount = attendanceHistory.filter((h) => h.status === 'present').length;
              const absentCount = attendanceHistory.filter((h) => h.status === 'absent').length;
              const lateCount = attendanceHistory.filter((h) => h.status === 'late').length;
              const totalRecords = presentCount + absentCount + lateCount;
              const ratePct = totalRecords > 0 ? `${Math.round(((presentCount + lateCount) / totalRecords) * 1000) / 10}%` : '0%';
              return (
                <AttendanceDonutChart
                  centerValue={ratePct}
                  centerLabel={b('উপস্থিতির হার', 'Attendance Rate', lang)}
                  segments={[
                    { label: b('উপস্থিত (Present)', 'Present', lang), value: presentCount, color: '#059669' },
                    { label: b('অনুপস্থিত (Absent)', 'Absent', lang), value: absentCount, color: '#DC2626' },
                    { label: b('বিলম্বে (Late)', 'Late', lang), value: lateCount, color: '#D97706' },
                  ]}
                />
              );
            })()}
          </div>

          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('শ্রেণি ভিত্তিক শিক্ষার্থী সংখ্যা', 'Class-wise Student Distribution', lang)}
              </h2>
              <span className="text-xs text-slate-500">{ownSchool.classRange}</span>
            </div>
            <ClassBarChart data={classDistributionData} unitLabel={b('জন', 'students', lang)} />
          </div>

          {/* Emerald Quick Links Panel matching reference */}
          <div className="lg:col-span-4 rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-700 text-white p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div>
              <h2 className="text-base font-extrabold">{b('দ্রুত লিংক (Quick Links)', 'Quick Links', lang)}</h2>
              <p className="text-xs text-emerald-100 mt-0.5">
                {b('বিদ্যালয়ের দৈনন্দিন প্রশাসনিক ও একাডেমিক শর্টকাট', 'Direct access to school workflows & controls', lang)}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { labelBn: 'হাজিরা Kiosk', labelEn: 'Attendance Kiosk', tab: 'attendance' },
                { labelBn: 'মাস্টার রুটিন', labelEn: 'Master Routine', tab: 'routine' },
                { labelBn: 'ফি সংগ্রহ', labelEn: 'Fees & Finance', tab: 'finance' },
                { labelBn: 'ফলাফল প্রকাশ', labelEn: 'Publish Results', tab: 'results' },
                { labelBn: '৩৪ একাডেমিক হাব', labelEn: 'Academic Hub', tab: 'academics' },
                { labelBn: 'অডিট ও নিরাপত্তা', labelEn: 'Audit & Security', tab: 'security' },
              ].map((ql) => (
                <button
                  key={ql.tab}
                  type="button"
                  onClick={() => onSelectTab(ql.tab)}
                  className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-left font-semibold transition-colors cursor-pointer"
                >
                  {b(ql.labelBn, ql.labelEn, lang)} →
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 30-Day Student Attendance Trends Chart (D3) */}
        <div className="order-7 md:order-none">
          <AttendanceTrendsD3Chart
            lang={lang}
            schoolId={ownSchool.id}
            attendanceHistory={attendanceHistory}
            kioskScans={kioskScans}
            totalActiveStudents={students.filter((s) => s.status === 'active').length}
            onGoToAttendance={() => onSelectTab('attendance')}
          />
        </div>

        {/* Section Breakdown for PRIMARY_SECONDARY / MADRASA / Configured Structure */}
        {typeConfig.sectionsStructure.length > 0 && (
          <div className="order-8 md:order-none grid grid-cols-1 md:grid-cols-2 gap-4">
            {typeConfig.sectionsStructure.map((sec) => (
              <div
                key={sec.titleEn}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 text-xs"
              >
                <div className="font-bold text-sm text-slate-900 dark:text-white">
                  {b(sec.titleBn, sec.titleEn, lang)}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  {b('সক্রিয় শ্রেণি:', 'Active Classes:', lang)} {sec.classes.join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Live Class Monitor Snapshot Banner */}
        <div className="order-9 md:order-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('লাইভ ক্লাস মনিটর (Live Class Monitor Snapshot)', 'Live Class Monitor Snapshot', lang)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {b(
                  `চলমান: ${routineSlots.filter((s) => s.status === 'in_progress').length} · আসন্ন: ${routineSlots.filter((s) => s.status === 'pending').length} · সম্পন্ন: ${routineSlots.filter((s) => s.status === 'completed').length}`,
                  `Live: ${routineSlots.filter((s) => s.status === 'in_progress').length} · Upcoming: ${routineSlots.filter((s) => s.status === 'pending').length} · Completed: ${routineSlots.filter((s) => s.status === 'completed').length}`,
                  lang
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectTab('routine')}
                className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                {b('লাইভ ক্লাস মনিটর খুলুন', 'Open Live Monitor', lang)}
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('academics')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                {b('৩৪-মডিউল একাডেমিক হাব', '34-Module Academic Hub', lang)}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {routineSlots.slice(0, 3).map((slot) => (
              <div key={slot.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {slot.className} · {b(slot.subjectBn, slot.subjectEn, lang)}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {slot.substituteTeacher ?? slot.teacherName} · {slot.timeRange}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-semibold shrink-0 ${
                    slot.status === 'in_progress'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                      : slot.status === 'completed'
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {slot.status === 'in_progress' ? 'Live' : slot.status === 'completed' ? 'Done' : 'Upcoming'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Grid: Timeline + Notices + Latest Exam Spotlight + Account Security */}
        <div className="order-10 md:order-none grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {/* Timeline */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('সাম্প্রতিক কার্যক্রম', 'Recent Activity Timeline', lang)}
            </h2>
            <ul className="space-y-3 text-xs">
              {auditLogs.length === 0 ? (
                <li className="text-slate-500">
                  {b('এখনো কোনো সাম্প্রতিক কার্যক্রম রেকর্ড হয়নি।', 'No recent activity logged yet.', lang)}
                </li>
              ) : (
                auditLogs.slice(0, 4).map((item) => (
                  <li key={item.id} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-2 last:pb-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{item.what}</div>
                    <div className="text-slate-500 mt-0.5">{item.targetName} · {item.when}</div>
                  </li>
                ))
              )}
            </ul>
          </div>

          {/* Recent Notices */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('নোটিশ ও বিজ্ঞপ্তি', 'Recent Notices', lang)}
              </h2>
              <button type="button" onClick={() => onSelectTab('notices')} className="text-xs text-blue-700 dark:text-blue-400 font-semibold cursor-pointer">
                {b('সব', 'All', lang)} →
              </button>
            </div>
            <div className="space-y-3 text-xs">
              {notices.slice(0, 3).map((n) => (
                <div key={n.id} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-2 last:pb-0">
                  <div className="font-semibold text-slate-900 dark:text-white">{b(n.titleBn, n.titleEn, lang)}</div>
                  <div className="text-slate-500 mt-0.5">{n.date} · {sanitizeActorDisplayForRole(n.author, 'school_admin')}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Latest Exam / Result Trophy Spotlight */}
          <div className="bg-gradient-to-br from-blue-50 to-emerald-50/70 dark:from-slate-900 dark:to-slate-900 border border-blue-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b('পরীক্ষা ও ফলাফল', 'Latest Exam & Result', lang)}
                </h2>
                {(() => {
                  const latestExam = pickPrimaryTermOrPublishedExam(exams);
                  if (!latestExam) {
                    return (
                      <p className="text-xs text-slate-500">
                        {b('নতুন স্থানীয় পরীক্ষা তৈরি বা ফলাফল দেখুন।', 'Open Exams to manage Class/Model tests.', lang)}
                      </p>
                    );
                  }
                  const merit = computeStudentMeritList(latestExam.entries, gradingRules);
                  const passedCount = merit.filter((m) => m.gpa > 0).length;
                  const passPct = merit.length > 0 ? Math.round((passedCount / merit.length) * 1000) / 10 : 0;
                  const gpa5Count = merit.filter((m) => m.gpa >= 5).length;
                  return (
                    <div className="text-xs space-y-1">
                      <div className="font-semibold text-blue-900 dark:text-blue-200">
                        {b(latestExam.titleBn, latestExam.titleEn, lang)}
                      </div>
                      <div className="text-slate-500">{latestExam.className} · {latestExam.dateRange}</div>
                      <div className="tabular-nums font-bold text-emerald-700 dark:text-emerald-400 pt-1">
                        {b(`পাসের হার: ${passPct}% · জিপিএ-৫: ${gpa5Count} জন`, `Pass Rate: ${passPct}% · GPA 5.0: ${gpa5Count}`, lang)}
                      </div>
                    </div>
                  );
                })()}
              </div>
              <AchievementTrophyIllustration className="w-16 h-14 shrink-0" />
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('results')}
              className="w-full py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
            >
              {b('ফলাফল ও মেধাতালিকা দেখুন', 'Results & Merit List', lang)}
            </button>
          </div>

          {/* Account Security */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Account Security</h2>
            </div>
            <div className="text-xs space-y-2 text-slate-600 dark:text-slate-300">
              <div>{b('সর্বশেষ সেশন:', 'Last Session:', lang)} {lastLoginIso.slice(0, 10)}</div>
              <div>{b('স্কুল স্কোপ:', 'School Scope:', lang)} <span className="font-mono font-semibold">{ownSchool.code} Only</span></div>
              <div>{b('নিরাপত্তা অবস্থা:', 'Security Status:', lang)} <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Protected (RLS Active)</span></div>
              <button
                type="button"
                onClick={() => onSelectTab('security')}
                className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
              >
                {b('সিকিউরিটি সেটিংস', 'Security Settings', lang)} →
              </button>
            </div>
          </div>
        </div>

        {/* School Admin Role-Scoped Notification Preview */}
        <div className="order-11 md:order-none">
          <DashboardNotificationPreview
            lang={lang}
            role="school_admin"
            schoolId={ownSchool.id}
            notifications={notifications}
            preferences={notificationPreferences}
            lastLoginIso={lastLoginIso}
            onOpenNotificationCenter={() => onSelectTab('notifications')}
            onNavigateFromNotification={
              onNavigateFromNotification ?? ((item) => onSelectTab(item.targetTab ?? 'dashboard'))
            }
          />
        </div>

        {/* Mobile Bottom 4 Cards Only (ফলাফল দেখুন | উপস্থিতি Kiosk | ডকুমেন্ট | Academic Hub) */}
        <section
          aria-label="Mobile Bottom Module Shortcuts"
          data-testid="mobile-bottom-four-cards"
          className="order-12 md:hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-xs space-y-2.5"
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            {b('দ্রুত মডিউল শর্টকাট', 'Quick Module Shortcuts', lang)}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { labelBn: 'ফলাফল দেখুন', labelEn: 'View Results', icon: Award, bg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400', action: () => onSelectTab('results') },
              { labelBn: 'উপস্থিতি Kiosk', labelEn: 'Auto Attendance', icon: Clock, bg: 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400', action: () => onSelectTab('attendance') },
              { labelBn: 'ডকুমেন্ট', labelEn: 'Documents', icon: Upload, bg: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400', action: () => onSelectTab('documents') },
              { labelBn: 'Academic Hub', labelEn: 'Academic Hub', icon: BookOpen, bg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300', action: () => onSelectTab('academics') },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.labelEn}
                  type="button"
                  onClick={card.action}
                  className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-500 bg-slate-50/50 dark:bg-slate-800/40 transition-colors text-left cursor-pointer"
                >
                  <div className={`w-9 h-9 rounded-lg shrink-0 flex items-center justify-center ${card.bg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
                    {b(card.labelBn, card.labelEn, lang)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // Students View (Own School Isolated + Admission Approval + Document Verification + Action Bar)
  if (activeTab === 'students') {
    return (
      <div className="space-y-3">
        <div className="flex justify-end no-print">
          <ContextualHelpButton topicId="student_admission" lang={lang} />
        </div>
        <StudentRosterExportPanel
          lang={lang}
          school={ownSchool}
          students={students}
        />
        <StudentDirectoryPanel
        actorRole="school_admin"
        lang={lang}
        globalSearch={searchQuery}
        students={students}
        schools={allSchools}
        ownSchool={ownSchool}
        studentRequests={studentRequests}
        auditLogs={auditLogs}
        notifications={notifications}
        senderLabel={`${ownSchool.headTeacher} (${ownSchool.code} School Admin)`}
        hasPermission={hasPermission}
        onOpenAddStudent={onOpenAddStudent}
        onBulkImportStudents={onBulkImportStudents}
        onEditStudent={onEditStudent}
        onTransferStudent={onTransferStudent}
        onUpdateStudentStatus={onUpdateStudentStatus}
        onDeleteStudent={onDeleteStudent}
        onSendStudentNotice={onSendStudentNotice}
        onVerifyStudentDocument={onVerifyStudentDocument}
        onProcessStudentRequest={onProcessStudentRequest}
        onVerifyStudent={onVerifyStudent}
        onReissueStudentId={onReissueStudentId}
        onInspectStudent={onInspectStudent}
        onEditStudentPhoto={onEditStudentPhoto}
        exams={exams}
        gradingRules={gradingRules}
        attendanceHistory={attendanceHistory}
        registeredParents={registeredParents}
        onVisitParent={(parent) => openParentProfile(parent.id, 'overview')}
        locationDb={locationDb}
        postcodes={locationPostcodes}
      />
      </div>
    );
  }

  // Parents Directory, Sector Child Count, Lifecycle & ID Visit (School-Isolated)
  if (activeTab === 'parents') {
    const effectiveParentSearch = parentSearch.trim() ? parentSearch : searchQuery;
    const filteredSchoolParents = filterParentsForActor({
      parents: registeredParents,
      students,
      actorRole: 'school_admin',
      schoolId: ownSchool.id,
      search: effectiveParentSearch,
      statusFilter: parentStatusFilter,
    });
    const metrics = computeParentDirectoryMetrics(
      registeredParents,
      students,
      'school_admin',
      ownSchool.id
    );
    const pageSize = 10;
    const totalPages = Math.max(1, Math.ceil(filteredSchoolParents.length / pageSize));
    const currentPage = Math.min(parentPage, totalPages);
    const pagedParents = filteredSchoolParents.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize
    );
    const editingParent = editingParentId
      ? schoolScopedParents.find((p) => p.id === editingParentId) ?? null
      : null;

    const kpiCards: Array<{
      id: string;
      filter?: ParentStatusFilter;
      labelBn: string;
      labelEn: string;
      count: number;
      tone: string;
    }> = [
      {
        id: 'ALL',
        filter: 'ALL',
        labelBn: 'বিদ্যালয়ের মোট অভিভাবক',
        labelEn: 'Total Parents',
        count: metrics.totalParents,
        tone: 'text-slate-900 dark:text-white',
      },
      {
        id: 'active',
        filter: 'active',
        labelBn: 'সক্রিয় (Active)',
        labelEn: 'Active',
        count: metrics.activeParents,
        tone: 'text-emerald-700 dark:text-emerald-400',
      },
      {
        id: 'inactive',
        filter: 'inactive',
        labelBn: 'নিষ্ক্রিয় (Inactive)',
        labelEn: 'Inactive',
        count: metrics.inactiveParents,
        tone: 'text-red-700 dark:text-red-400',
      },
      {
        id: 'suspended',
        filter: 'suspended',
        labelBn: 'স্থগিত (Suspended)',
        labelEn: 'Suspended',
        count: metrics.suspendedParents,
        tone: 'text-orange-700 dark:text-orange-400',
      },
      {
        id: 'pending',
        filter: 'pending',
        labelBn: 'অপেক্ষমাণ অনুমোদন',
        labelEn: 'Pending Approvals',
        count: metrics.pendingParents,
        tone: 'text-amber-700 dark:text-amber-400',
      },
      {
        id: 'children_linked',
        labelBn: 'মোট যুক্ত সন্তান',
        labelEn: 'Total Children Linked',
        count: metrics.totalChildrenLinked,
        tone: 'text-indigo-700 dark:text-indigo-400',
      },
    ];

    const filterChips: Array<{ id: ParentStatusFilter; labelBn: string; labelEn: string }> = [
      { id: 'ALL', labelBn: 'সকল', labelEn: 'All' },
      { id: 'active', labelBn: 'সক্রিয়', labelEn: 'Active' },
      { id: 'inactive', labelBn: 'নিষ্ক্রিয়', labelEn: 'Inactive' },
      { id: 'suspended', labelBn: 'স্থগিত', labelEn: 'Suspended' },
      { id: 'pending', labelBn: 'অপেক্ষমাণ', labelEn: 'Pending' },
      { id: 'rejected', labelBn: 'প্রত্যাখ্যাত', labelEn: 'Rejected' },
    ];

    const statusBadgeClass = (st: ProfileVerificationStatus) => {
      if (isParentActiveStatus(st)) {
        return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
      }
      if (isParentPendingStatus(st)) {
        return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800';
      }
      if (isParentSuspendedStatus(st)) {
        return 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800';
      }
      if (isParentInactiveStatus(st) || isParentRejectedStatus(st)) {
        return 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800';
      }
      return 'bg-slate-100 text-slate-700 border-slate-200';
    };

    return (
      <div className="space-y-5" data-testid="school-parents-directory">
        {onEditParent && (
          <ParentEditModal
            parent={editingParent}
            lang={lang}
            locationDb={locationDb}
            postcodes={locationPostcodes}
            onClose={() => setEditingParentId(null)}
            onSave={onEditParent}
          />
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-700" />
              {b(
                `${ownSchool.nameBn} — অভিভাবক (Parent) ও পোর্টাল ভিজিট`,
                `${ownSchool.nameEn} — Parents & Portal Visit`,
                lang
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {b(
                'শুধুমাত্র আপনার বিদ্যালয়ের অভিভাবকের তথ্য সম্পাদনা, পোর্টাল ভিজিট ও Approve / Reject / Activate / Suspend পরিচালনা করুন।',
                'Manage Parents strictly belonging to your school: edit profiles, visit portals, and control account lifecycle.',
                lang
              )}
            </p>
          </div>
          <div className="relative min-w-[260px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              data-testid="school-parent-search"
              value={parentSearch}
              onChange={(e) => setParentSearch(e.target.value)}
              placeholder={b('নাম, মোবাইল, ঠিকানা, আইডি বা সন্তান খুঁজুন...', 'Search name, mobile, address, ID, or child...', lang)}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="school-parent-kpis">
          {kpiCards.map((card) => {
            const clickable = Boolean(card.filter);
            const active = clickable && parentStatusFilter === card.filter;
            return (
              <button
                key={card.id}
                type="button"
                disabled={!clickable}
                onClick={() => card.filter && setParentStatusFilter(card.filter)}
                className={`p-3.5 rounded-xl border text-left transition ${
                  clickable ? 'cursor-pointer' : 'cursor-default'
                } ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-blue-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {b(card.labelBn, card.labelEn, lang)}
                </div>
                <div className={`text-xl font-bold mt-1 tabular-nums ${card.tone}`}>{card.count}</div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" data-testid="school-parent-filters">
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setParentStatusFilter(chip.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                parentStatusFilter === chip.id
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              {b(chip.labelBn, chip.labelEn, lang)}
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {pagedParents.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {b(
                'আপনার বিদ্যালয়ের অধীনে এই ফিল্টার অনুযায়ী কোনো অভিভাবক পাওয়া যায়নি।',
                'No school-scoped parents match this filter.',
                lang
              )}
            </div>
          ) : (
            pagedParents.map((par) => {
              const sector = computeParentSectorSummary(par, students, allSchools, ownSchool.id);
              const inSchoolNames = sector.linkedChildren
                .filter((c) => c.isInActorSchool)
                .map((c) => `${b(c.student.nameBn, c.student.nameEn, lang)} (${c.student.className})`)
                .join(', ');
              const isActive = isParentActiveStatus(par.verificationStatus);
              const isPending = isParentPendingStatus(par.verificationStatus);
              const isSuspended = isParentSuspendedStatus(par.verificationStatus);
              const isInactive = isParentInactiveStatus(par.verificationStatus);
              const isRejected = isParentRejectedStatus(par.verificationStatus);
              const rowAvatar = resolveGenderAwareAvatar({
                photoUrl: par.photoUrl,
                gender: par.gender,
                role: 'guardian',
              });
              return (
                <div
                  key={par.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                  data-testid={`school-parent-row-${par.id}`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <img
                      src={rowAvatar}
                      alt={par.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{par.name}</span>
                        <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400 font-semibold">
                          {par.uniqueIdCode}
                        </span>
                        <span className="text-slate-500">@{par.username}</span>
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${statusBadgeClass(par.verificationStatus)}`}>
                          {par.verificationStatus}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                          {b(
                            `বিদ্যালয়ে সন্তান: ${sector.inScopeChildrenCount} জন`,
                            `In School: ${sector.inScopeChildrenCount} ${sector.inScopeChildrenCount === 1 ? 'Child' : 'Children'}`,
                            lang
                          )}
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {par.mobile}
                        {par.email ? ` · ${par.email}` : ''}
                        {par.address ? ` · ${par.address}` : ''}
                        {inSchoolNames && <span> · {inSchoolNames}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {onEditParent && (
                      <button
                        type="button"
                        onClick={() => setEditingParentId(par.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 cursor-pointer"
                        data-testid={`school-parent-edit-${par.id}`}
                      >
                        <Edit3 className="w-3 h-3" />
                        {b('সম্পাদনা', 'Edit', lang)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openParentProfile(par.id, 'overview')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-100 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {b('ভিজিট আইডি', 'Visit ID', lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => openParentProfile(par.id, 'dashboard_visit')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      {b('ড্যাশবোর্ড ভিজিট', 'Visit Portal', lang)}
                    </button>

                    {(isPending || isRejected) && onUpdateParentStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenConfirm({
                            title: b('অভিভাবক অনুমোদন', 'Approve Parent', lang),
                            message: b(`${par.name}-এর অ্যাকাউন্ট অনুমোদন ও সক্রিয় করবেন?`, `Approve and activate ${par.name}?`, lang),
                            confirmLabel: b('Approve করুন', 'Approve', lang),
                            onConfirm: (reason) => onUpdateParentStatus(par.id, 'verified', reason),
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        {b('অনুমোদন', 'Approve', lang)}
                      </button>
                    )}

                    {isPending && onUpdateParentStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenConfirm({
                            title: b('আবেদন প্রত্যাখ্যান (Reject)', 'Reject Parent', lang),
                            message: b(`${par.name}-এর আবেদন প্রত্যাখ্যানের কারণ লিখুন:`, `Reason to reject ${par.name}:`, lang),
                            confirmLabel: b('Reject', 'Reject', lang),
                            danger: true,
                            requireReason: true,
                            onConfirm: (reason) => onUpdateParentStatus(par.id, 'rejected', reason),
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100 cursor-pointer"
                      >
                        {b('Reject', 'Reject', lang)}
                      </button>
                    )}

                    {isActive && onUpdateParentStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenConfirm({
                            title: b('স্থগিত (Suspend)', 'Suspend Parent', lang),
                            message: b(`${par.name}-এর অ্যাকাউন্ট স্থগিত করার কারণ লিখুন:`, `Reason to suspend ${par.name}:`, lang),
                            confirmLabel: b('Suspend', 'Suspend', lang),
                            danger: true,
                            requireReason: true,
                            onConfirm: (reason) => onUpdateParentStatus(par.id, 'suspended', reason),
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                      >
                        {b('Suspend', 'Suspend', lang)}
                      </button>
                    )}

                    {isSuspended && onUpdateParentStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenConfirm({
                            title: b('স্থগিত প্রত্যাহার (Unsuspend)', 'Unsuspend Parent', lang),
                            message: b(`${par.name}-এর অ্যাকাউন্ট পুনরায় সচল করবেন?`, `Restore active access for ${par.name}?`, lang),
                            confirmLabel: b('Unsuspend', 'Unsuspend', lang),
                            onConfirm: (reason) => onUpdateParentStatus(par.id, 'verified', reason),
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        {b('Unsuspend', 'Unsuspend', lang)}
                      </button>
                    )}

                    {!isInactive && !isRejected && onUpdateParentStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenConfirm({
                            title: b('নিষ্ক্রিয় (Deactivate)', 'Deactivate Parent', lang),
                            message: b(`${par.name}-এর অ্যাকাউন্ট নিষ্ক্রিয় করার কারণ লিখুন:`, `Reason to deactivate ${par.name}:`, lang),
                            confirmLabel: b('Deactivate', 'Deactivate', lang),
                            danger: true,
                            requireReason: true,
                            onConfirm: (reason) => onUpdateParentStatus(par.id, 'deactivated', reason),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold hover:bg-red-100 cursor-pointer"
                      >
                        <PowerOff className="w-3 h-3" />
                        {b('Deactivate', 'Deactivate', lang)}
                      </button>
                    )}

                    {isInactive && onUpdateParentStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenConfirm({
                            title: b('পুনরায় সক্রিয় (Activate)', 'Activate / Reactivate Parent', lang),
                            message: b(`${par.name}-এর অ্যাকাউন্ট পুনরায় সক্রিয় করবেন?`, `Reactivate ${par.name}?`, lang),
                            confirmLabel: b('Activate', 'Activate', lang),
                            onConfirm: (reason) => onUpdateParentStatus(par.id, 'verified', reason),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {b('Activate', 'Activate', lang)}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {totalPages > 1 && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-xs"
            data-testid="school-parent-pagination"
          >
            <span className="text-slate-500">
              {b(
                `পৃষ্ঠা ${currentPage} / ${totalPages} (মোট ${filteredSchoolParents.length} জন)`,
                `Page ${currentPage} of ${totalPages} (${filteredSchoolParents.length} total)`,
                lang
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setParentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40 cursor-pointer"
              >
                {b('পূর্ববর্তী', 'Previous', lang)}
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setParentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40 cursor-pointer"
              >
                {b('পরবর্তী', 'Next', lang)}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'school_operations') {
    return (
      <SchoolOperationsLeavePanel
        lang={lang}
        role="school_admin"
        schoolId={ownSchool.id}
        school={ownSchool}
        actorName={ownSchool.headTeacher}
        dailyOps={dailyOps}
        holidays={holidays}
        teacherLeaves={teacherLeaves}
        examRoutines={examRoutines}
        onChangeDailyOps={onChangeDailyOps ?? (() => {})}
        onChangeHolidays={onChangeHolidays ?? (() => {})}
        onChangeTeacherLeaves={onChangeTeacherLeaves ?? (() => {})}
      />
    );
  }

  if (activeTab === 'school_setup' || activeTab === 'subject_registry') {
    return (
      <SchoolClassSubjectWorkspace
        key={ownSchool.id}
        lang={lang}
        role="school_admin"
        schoolId={ownSchool.id}
        actorName={ownSchool.headTeacher}
        initialMode={activeTab === 'school_setup' ? 'setup' : 'subjects'}
        defaultSchoolType={ownSchool.schoolType}
        schoolSetup={schoolSetup ?? createEmptySchoolSetupConfig(ownSchool.id)}
        masterFramework={masterFramework}
        schoolSubjects={schoolSubjects}
        lockConfigs={lockConfigs}
        teacherPermission={teacherPermission}
        masterRoutines={masterRoutines}
        routineSlots={routineSlots}
        examRoutines={examRoutines}
        teacherAssignments={teacherAssignments}
        exams={exams}
        onSaveSchoolSetup={onSaveSchoolSetup ?? (() => {})}
        onChangeSchoolSubjects={onChangeSchoolSubjects ?? (() => {})}
        onChangeLockConfigs={onChangeLockConfigs ?? (() => {})}
        onChangeTeacherPermission={onChangeTeacherPermission ?? (() => {})}
      />
    );
  }

  if (activeTab === 'class_promotion_release') {
    return (
      <ClassPromotionReleasePanel
        lang={lang}
        schoolId={ownSchool.id}
        actorName={ownSchool.headTeacher}
        students={students}
        history={promotionHistory}
        onCommitPromotionOrRelease={onCommitPromotionOrRelease ?? (() => {})}
      />
    );
  }

  if (activeTab === 'student_attendance_qr') {
    return (
      <StudentAttendanceQr
        lang={lang}
        schoolId={ownSchool.id}
        school={ownSchool}
        students={students}
        attendanceHistory={attendanceHistory}
        onRecordEntryExitScan={
          onRecordEntryExitScan ??
          (() => ({
            ok: false,
            status: 'not_found',
            messageBn: 'QR স্ক্যান হ্যান্ডলার সংযুক্ত নয়।',
            messageEn: 'QR scan handler not connected.',
          }))
        }
      />
    );
  }

  // Full 34-Module Academic Management Hub (mapped from Academics, Classes, Routine, Subjects, Lessons, Events, Reports)
  if (activeTab === 'routine') {
    return (
      <div className="space-y-6">
        <div className="flex justify-end no-print">
          <ContextualHelpButton topicId="routine" lang={lang} />
        </div>
        <RoutineManagementSystem
          lang={lang}
          role="school_admin"
          school={ownSchool}
          actorName={ownSchool.headTeacher}
          routines={masterRoutines}
          teachers={teachers}
          subjects={subjects}
          schoolSubjects={schoolSubjects}
          masterFramework={masterFramework}
          academicYear={schoolSetup?.academicYear ?? ownSchool.academicYear}
          teacherAssignments={teacherAssignments}
          onUpdateRoutines={onUpdateMasterRoutines ?? (() => {})}
        />
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 no-print">
          <AcademicManagementHub
            key="routine-live-monitor"
            lang={lang}
            initialModule="live_class_monitor"
            school={ownSchool}
            students={students}
            teachers={teachers}
            routineSlots={routineSlots}
            masterRoutines={masterRoutines}
            onUpdateMasterRoutines={onUpdateMasterRoutines}
            exams={exams}
            assignments={assignments}
            academicYears={academicYears}
            onCreateAcademicYear={onCreateAcademicYear}
            onSelectCurrentAcademicYear={onSelectCurrentAcademicYear}
            onAddTermToYear={onAddTermToYear}
            calendarEvents={calendarEvents}
            onAddCalendarEvent={onAddCalendarEvent}
            classSections={classSections}
            onAddClassSection={onAddClassSection}
            onUpdateClassSection={onUpdateClassSection}
            onDeleteClassSection={onDeleteClassSection}
            subjects={subjects}
            onAddSubject={onAddSubject}
            onUpdateSubject={onUpdateSubject}
            onDeleteSubject={onDeleteSubject}
            teacherAssignments={teacherAssignments}
            onSaveTeacherAssignment={onSaveTeacherAssignment}
            onReplaceAssignedTeacher={onReplaceAssignedTeacher}
            onCreateRoutineSlot={onCreateRoutineSlot}
            onUpdateRoutineSlot={onUpdateRoutineSlot}
            onAssignSubstituteTeacher={onAssignSubstituteTeacher}
            classworks={classworks}
            onCreateClasswork={onCreateClasswork}
            onUpdateClassworkStudentStatus={onUpdateClassworkStudentStatus}
            curriculumUnits={curriculumUnits}
            lessonPlans={lessonPlans}
            onAddLessonPlan={onAddLessonPlan}
            studyMaterials={studyMaterials}
            classTests={classTests}
            questionBank={questionBank}
            examSchedules={examSchedules}
            gradingRules={gradingRules}
            onUpdateGradingRule={onUpdateGradingRule}
            extraItems={extraItems}
            onUpdateExamMark={onUpdateExamMark}
            onToggleExamStatus={onToggleExamStatus}
            onPromoteAllEligible={onPromoteAllEligible}
            dailyLessons={dailyLessons}
            substitutePermissions={substitutePermissions}
            subjectSubmissions={subjectSubmissions}
            resultAuditLogs={resultAuditLogs}
            onReviewSubstitutePermission={onReviewSubstitutePermission}
            onCancelClassSlot={onCancelClassSlot}
            onRestoreClassSlot={onRestoreClassSlot}
            onSendDelayedTeacherAlert={onSendDelayedTeacherAlert}
            onTogglePublishResult={onTogglePublishResult}
            externalModule={externalAcademicModule}
            favoriteModules={favoriteModules}
            onToggleFavorite={onToggleFavorite}
            recentModules={recentModules}
            onRecordRecent={onRecordRecent}
          />
        </div>
      </div>
    );
  }

  // Complete Centralized Class Management System (Classes & Sections tab)
  if (activeTab === 'classes' && !showLegacyClassSetup) {
    return (
      <ClassManagementWorkspace
        lang={lang}
        mode="school_admin"
        school={ownSchool}
        actorName={ownSchool.headTeacher || ownSchool.nameBn}
        actorRole="school_admin"
        academicYear={
          academicYears.find((y) => y.isCurrent)?.yearLabel ??
          ownSchool.academicYear ??
          '2026'
        }
        academicYears={academicYears}
        students={students}
        studentEnrollments={studentEnrollments}
        teachers={teachers}
        teacherAssignments={teacherAssignments}
        teacherSchoolAssignments={teacherSchoolAssignments}
        teacherAssignmentHistory={teacherAssignmentHistory}
        classSections={classSections}
        schoolSetup={schoolSetup}
        subjects={subjects}
        schoolSubjects={schoolSubjects}
        routineSlots={routineSlots}
        substitutePermissions={substitutePermissions}
        attendanceHistory={attendanceHistory}
        exams={exams}
        dailyLessons={dailyLessons}
        lessonPlans={lessonPlans}
        notices={notices}
        benefitPrograms={benefitPrograms}
        beneficiaryRecords={beneficiaryRecords}
        benefitDistributions={benefitDistributions}
        onOpenAdmissionModal={(prefill) => {
          if (onOpenAdmissionModal) {
            onOpenAdmissionModal(prefill);
          } else {
            onOpenAddStudent();
          }
        }}
        onUpdateStudentAndEnrollments={onUpdateStudentAndEnrollments}
        onPromoteStudents={onPromoteStudentsFromClass}
        onAddOrUpdateClassSection={onSaveClassSectionRecord}
        onAddOrUpdateTeacherSubjectAssignment={onSaveTeacherAssignmentFull}
        onDeleteTeacherSubjectAssignment={onDeleteTeacherSubjectAssignment}
        onSaveSchoolSubject={onSaveSchoolSubjectRecord}
        onArchiveSchoolSubject={onArchiveSchoolSubjectRecord}
        onSaveRoutineSlot={onSaveRoutineSlotRecord}
        onDeleteRoutineSlot={onDeleteRoutineSlotRecord}
        onMarkStudentAttendance={onMarkClassAttendanceBatch}
        onCreateExam={onCreateClassExamRecord}
        onUpdateExam={onUpdateClassExamRecord}
        onPublishDailyLesson={onPublishDailyLessonRecord}
        onAddLessonPlan={onAddClassLessonPlanRecord}
        onUpdateLessonPlanStatus={onUpdateLessonPlanStatusRecord}
        onCreateNotice={onAddNotice}
        onSaveBenefitProgram={onSaveBenefitProgram}
        onSaveBeneficiaryRecord={onSaveBeneficiaryRecord}
        onRecordBenefitDistribution={onRecordBenefitDistribution}
        onSelectStudentProfile={onInspectStudent}
        onOpenAcademicSetup={() => setShowLegacyClassSetup(true)}
      />
    );
  }

  // Academic Management System (All 34 Modules Unified with School Profile)
  if (
    activeTab === 'academics' ||
    activeTab === 'classes' ||
    activeTab === 'subjects' ||
    activeTab === 'lessons' ||
    activeTab === 'events' ||
    activeTab === 'reports'
  ) {
    const initialModuleMap: Record<string, AcademicModuleId> = {
      academics: 'academic_dashboard',
      classes: 'class_management',
      subjects: 'subject_management',
      lessons: 'classwork',
      events: 'academic_calendar',
      reports: 'academic_reports',
    };

    return (
      <div className="space-y-5">
        {activeTab === 'classes' && showLegacyClassSetup && (
          <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-blue-900 dark:text-blue-200">
              {b('শ্রেণি ও শাখা কাঠামো সেটআপ মোড', 'Class & Section Structure Setup Mode', lang)}
            </span>
            <button
              type="button"
              onClick={() => setShowLegacyClassSetup(false)}
              className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
            >
              {b('← ক্লাস ম্যানেজমেন্টে ফিরে যান', '← Back to Class Management', lang)}
            </button>
          </div>
        )}
        {activeTab === 'reports' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('উপস্থিতি ও ফি রেকর্ড এক্সপোর্ট (CSV / A4 PDF)', 'Attendance & Fee Record Exports (CSV / A4 PDF)', lang)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {b('দৈনিক উপস্থিতি ও শিক্ষার্থীদের ফি লেজার ডাউনলোড বা প্রিন্ট করুন', 'Download CSV ledgers or print formatted A4 PDF summaries', lang)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <AttendanceAndFeesExportBar
                mode="attendance"
                lang={lang}
                school={ownSchool}
                students={students}
                attendanceHistory={attendanceHistory}
              />
              <AttendanceAndFeesExportBar
                mode="fees"
                lang={lang}
                school={ownSchool}
                students={students}
                fees={fees}
              />
            </div>
          </div>
        )}
        <AcademicManagementHub
          key={activeTab}
          lang={lang}
          initialModule={initialModuleMap[activeTab] ?? 'academic_dashboard'}
          school={ownSchool}
          students={students}
        teachers={teachers}
        routineSlots={routineSlots}
        masterRoutines={masterRoutines}
        onUpdateMasterRoutines={onUpdateMasterRoutines}
        exams={exams}
        assignments={assignments}
        academicYears={academicYears}
        onCreateAcademicYear={onCreateAcademicYear}
        onSelectCurrentAcademicYear={onSelectCurrentAcademicYear}
        onAddTermToYear={onAddTermToYear}
        calendarEvents={calendarEvents}
        onAddCalendarEvent={onAddCalendarEvent}
        classSections={classSections}
        onAddClassSection={onAddClassSection}
        onUpdateClassSection={onUpdateClassSection}
        onDeleteClassSection={onDeleteClassSection}
        subjects={subjects}
        onAddSubject={onAddSubject}
        onUpdateSubject={onUpdateSubject}
        onDeleteSubject={onDeleteSubject}
        teacherAssignments={teacherAssignments}
        onSaveTeacherAssignment={onSaveTeacherAssignment}
        onReplaceAssignedTeacher={onReplaceAssignedTeacher}
        onCreateRoutineSlot={onCreateRoutineSlot}
        onUpdateRoutineSlot={onUpdateRoutineSlot}
        onAssignSubstituteTeacher={onAssignSubstituteTeacher}
        classworks={classworks}
        onCreateClasswork={onCreateClasswork}
        onUpdateClassworkStudentStatus={onUpdateClassworkStudentStatus}
        curriculumUnits={curriculumUnits}
        lessonPlans={lessonPlans}
        onAddLessonPlan={onAddLessonPlan}
        studyMaterials={studyMaterials}
        classTests={classTests}
        questionBank={questionBank}
        examSchedules={examSchedules}
        gradingRules={gradingRules}
        onUpdateGradingRule={onUpdateGradingRule}
        extraItems={extraItems}
        onUpdateExamMark={onUpdateExamMark}
        onToggleExamStatus={onToggleExamStatus}
        onPromoteAllEligible={onPromoteAllEligible}
        dailyLessons={dailyLessons}
        substitutePermissions={substitutePermissions}
        subjectSubmissions={subjectSubmissions}
        resultAuditLogs={resultAuditLogs}
        onReviewSubstitutePermission={onReviewSubstitutePermission}
        onCancelClassSlot={onCancelClassSlot}
        onRestoreClassSlot={onRestoreClassSlot}
        onSendDelayedTeacherAlert={onSendDelayedTeacherAlert}
        onTogglePublishResult={onTogglePublishResult}
        externalModule={externalAcademicModule}
        favoriteModules={favoriteModules}
        onToggleFavorite={onToggleFavorite}
        recentModules={recentModules}
        onRecordRecent={onRecordRecent}
      />
      </div>
    );
  }

  // Attendance & Automatic ID Card Scanning System
  if (activeTab === 'attendance') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AttendanceAndFeesExportBar
            mode="attendance"
            lang={lang}
            school={ownSchool}
            students={students}
            attendanceHistory={attendanceHistory}
          />
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              data-testid="open-absent-bulk-sms-modal-btn"
              onClick={() =>
                setBulkSmsModalState({
                  open: true,
                  audience: 'absent_guardians',
                  classFilter: 'all',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {b('অনুপস্থিত অভিভাবক SMS', 'Bulk Absent SMS', lang)}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {tr('print', lang)}
            </button>
            <ContextualHelpButton topicId="attendance" lang={lang} />
          </div>
        </div>
        <AttendanceTrendsD3Chart
          lang={lang}
          schoolId={ownSchool.id}
          attendanceHistory={attendanceHistory}
          kioskScans={kioskScans}
          totalActiveStudents={students.filter((s) => s.status === 'active').length}
        />
        <QuickRollCallPanel
          lang={lang}
          students={students}
          attendanceHistory={attendanceHistory}
          onManualAttendanceMark={onManualAttendanceMark ?? (() => {})}
        />
        <MonthlyAttendanceRegisterPanel
          lang={lang}
          school={ownSchool}
          students={students}
          attendanceHistory={attendanceHistory}
        />
        <AutoIdAttendanceScanner
          lang={lang}
          school={ownSchool}
          schoolId={ownSchool.id}
          schoolNameBn={ownSchool.nameBn}
          students={students}
          kioskScans={kioskScans}
          attendanceHistory={attendanceHistory}
          onRecordAutoScan={
            onRecordAutoScan ??
            (({ rawCode, isLate }) => {
              const matched = students.find(
                (s) =>
                  s.id === rawCode ||
                  s.permanentId === rawCode ||
                  s.digitalIdSerial === rawCode ||
                  s.guardianLinkCode === rawCode
              );
              if (!matched) {
                return { status: 'not_found', messageBn: 'শিক্ষার্থী পাওয়া যায়নি।', messageEn: 'Student not found.' };
              }
              onSimulateKioskScan(matched.id, isLate);
              return { status: 'recorded', messageBn: `${matched.nameBn} উপস্থিত রেকর্ড হয়েছে।`, messageEn: `${matched.nameEn} recorded.` };
            })
          }
          onManualAttendanceMark={onManualAttendanceMark ?? (() => {})}
          onNotifyAllAbsentGuardians={onNotifyAllAbsentGuardians ?? (() => {})}
        />
        {sharedModals}
      </div>
    );
  }

  // Dedicated Direct Menu Routes: ফলাফল বিবরণী, মেধা তালিকা, মার্কশিট তালিকা, ফলাফল প্রকাশ
  if (
    activeTab === 'result_statement' ||
    activeTab === 'result_merit' ||
    activeTab === 'result_marksheets' ||
    activeTab === 'result_publish'
  ) {
    const subTabMap: Record<
      'result_statement' | 'result_merit' | 'result_marksheets' | 'result_publish',
      'master' | 'merit' | 'marksheets' | 'lifecycle'
    > = {
      result_statement: 'master',
      result_merit: 'merit',
      result_marksheets: 'marksheets',
      result_publish: 'lifecycle',
    };
    const titleMap: Record<
      'result_statement' | 'result_merit' | 'result_marksheets' | 'result_publish',
      { bn: string; en: string; descBn: string; descEn: string }
    > = {
      result_statement: {
        bn: 'ফলাফল বিবরণী (মাস্টার রেজাল্ট শিট)',
        en: 'Result Statement (Master Result Sheet)',
        descBn: 'শ্রেণি ও শাখাভিত্তিক পূর্ণাঙ্গ ফলাফল বিবরণী, রোল/মেধাক্রম সাজানো এবং Excel/PDF এক্সপোর্ট।',
        descEn: 'Class & section-wise master tabulation sheet with roll/merit sort and CSV/PDF export.',
      },
      result_merit: {
        bn: 'মেধা তালিকা',
        en: 'Merit List',
        descBn: 'সম-নম্বরে সমান অবস্থানসহ (১, ২, ২, ৪, ৫) স্বচ্ছ মেধা তালিকা ও শীর্ষ শিক্ষার্থী নির্বাচন।',
        descEn: 'Transparent Competition Ranking merit list (1, 2, 2, 4, 5) with Top-N filtering and export.',
      },
      result_marksheets: {
        bn: 'মার্কশিট তালিকা',
        en: 'Marksheet List',
        descBn: 'প্রতিটি শিক্ষার্থীর একক ডিজিটাল মার্কশিট, QR যাচাইকরণ কোড এবং একসাথে প্রিন্ট সুবিধা।',
        descEn: 'Individual digital marksheets with QR verification IDs and one-click batch printing.',
      },
      result_publish: {
        bn: 'ফলাফল প্রকাশ',
        en: 'Result Publication',
        descBn: 'ফলাফল অনুমোদন, নির্ধারিত সময়ে প্রকাশ, পুনঃপ্রকাশ, প্রত্যাহার এবং ৬টি স্বাধীন প্রকাশ পদ্ধতি নিয়ন্ত্রণ।',
        descEn: 'Approve, schedule, publish, re-publish, unpublish, and manage the 6 publication methods.',
      },
    };
    const header = titleMap[activeTab];
    const targetSubTab = subTabMap[activeTab];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {b(header.bn, header.en, lang)}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {b(header.descBn, header.descEn, lang)}
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => onSelectTab('results')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              {b('সকল ফলাফল ও সনদ হাব', 'Full Results Hub', lang)}
            </button>
            <ContextualHelpButton topicId="exams_results" lang={lang} />
          </div>
        </div>
        {renderResultPublicationPanel
          ? renderResultPublicationPanel(targetSubTab)
          : resultPublicationElement}
      </div>
    );
  }

  // Exams & Results (Local Autonomous Tests + Centrally Published Term Exams + Merit Rank)
  if (activeTab === 'exams' || activeTab === 'results') {
    const exam =
      exams.find((ex) => ex.id === selectedResultExamId) ??
      pickPrimaryTermOrPublishedExam(exams) ??
      exams[0];
    const meritList = exam ? computeStudentMeritList(exam.entries, gradingRules) : [];

    return (
      <div className="space-y-6">
        <div className="flex justify-end no-print">
          <ContextualHelpButton topicId="exams_results" lang={lang} />
        </div>
        <ExaminationManagementPanel
          lang={lang}
          role="school_admin"
          schoolId={ownSchool.id}
          actorName={ownSchool.headTeacher}
          schools={[ownSchool]}
          students={students}
          exams={exams}
          subjects={subjects}
          schoolSubjects={schoolSubjects}
          masterFramework={masterFramework}
          academicYear={schoolSetup?.academicYear ?? ownSchool.academicYear}
          gradingRules={gradingRules}
          onCreateLocalExam={onCreateLocalExam ?? (() => {})}
          onToggleCentralTermPublish={() => {}}
          onUpdateExamMark={onUpdateExamMark}
        />

        {activeTab === 'exams' && (
          <ExamRoutineSystem
            lang={lang}
            role="school_admin"
            school={ownSchool}
            actorName={ownSchool.headTeacher}
            teachers={teachers}
            exams={exams}
            examRoutines={examRoutines}
            onUpdateExamRoutines={onUpdateExamRoutines}
          />
        )}

        <ExamAdmitCardPrintModal
          open={admitCardsOpen}
          onClose={() => setAdmitCardsOpen(false)}
          lang={lang}
          school={ownSchool}
          students={students}
          exams={exams}
          examRoutines={examRoutines}
          initialExamId={exam?.id}
        />

        <ExamSeatPlanPrintModal
          open={seatPlanOpen}
          onClose={() => setSeatPlanOpen(false)}
          lang={lang}
          school={ownSchool}
          students={students}
          exam={exam}
        />

        {exam ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {b(exam.titleBn, exam.titleEn, lang)}
                  </h2>
                  {exams.length > 1 && (
                    <select
                      aria-label={b('সক্রিয় পরীক্ষা নির্বাচন', 'Select Active Exam', lang)}
                      value={exam.id}
                      onChange={(e) => setSelectedResultExamId(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      {exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {b(ex.titleBn, ex.titleEn, lang)} ({ex.className})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {exam.className} · {exam.dateRange} · {b('অবস্থা:', 'Status:', lang)}{' '}
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {exam.status === 'published'
                      ? b('প্রকাশিত (Published)', 'Published', lang)
                      : exam.status === 'finalized'
                        ? b('চূড়ান্ত (Finalized)', 'Finalized', lang)
                        : b('স্থগিত (Held / Entry)', 'Held / Marks Entry', lang)}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="open-admit-cards-btn"
                  onClick={() => setAdmitCardsOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer no-print"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{b('প্রবেশপত্র প্রিন্ট', 'Admit Cards', lang)}</span>
                </button>
                <button
                  type="button"
                  data-testid="open-seat-plan-btn"
                  onClick={() => setSeatPlanOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer no-print"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>{b('আসন বিন্যাস', 'Seat Plan', lang)}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenConfirm({
                      title: exam.status === 'published' ? b('ফলাফল স্থগিত করুন', 'Hold Result Publication', lang) : b('ফলাফল প্রকাশ করুন', 'Publish Result', lang),
                      message:
                        exam.status === 'published'
                          ? b('প্রধান শিক্ষক হিসেবে এই পরীক্ষার ফলাফল সাময়িকভাবে স্থগিত করতে চান?', 'Hold this exam result from the guardian portal?', lang)
                          : b('সকল নম্বর যাচাই শেষে ফলাফল প্রকাশ করতে চান?', 'Publish final marksheets, GPA, and merit positions?', lang),
                      confirmLabel: tr('confirm', lang),
                      danger: exam.status === 'published',
                      onConfirm: (reason) => {
                        if (exam.status === 'published') {
                          onToggleExamStatus(exam.id, 'held', reason);
                        } else if (onPublishExam) {
                          onPublishExam(exam.id);
                        } else if (onTogglePublishResult) {
                          onTogglePublishResult(exam.id, true);
                        } else {
                          onToggleExamStatus(exam.id, 'published', reason);
                        }
                      },
                    })
                  }
                  className={`px-4 py-2 text-xs font-semibold rounded-lg text-white cursor-pointer ${
                    exam.status === 'published' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {exam.status === 'published' ? b('ফলাফল স্থগিত করুন (Hold)', 'Hold Result', lang) : b('ফলাফল প্রকাশ করুন (Publish)', 'Publish Result', lang)}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {b('নম্বরপত্র প্রিন্ট', 'Print Marksheet', lang)}
                </button>
              </div>
            </div>

            {/* Result Submission Completion & Delayed Teacher Alerts */}
            {onSendDelayedTeacherAlert && onTogglePublishResult && (
              <SchoolAdminResultManagementPanel
                lang={lang}
                school={ownSchool}
                exams={exams}
                students={students}
                gradingRules={gradingRules}
                subjectSubmissions={subjectSubmissions}
                resultAuditLogs={resultAuditLogs}
                onSendDelayedTeacherAlert={onSendDelayedTeacherAlert}
                onTogglePublishResult={onTogglePublishResult}
              />
            )}

            {resultPublicationElement}

            <ComprehensiveResultsView
              lang={lang}
              role="school_admin"
              school={ownSchool}
              exams={exams}
              students={students}
              gradingRules={gradingRules}
              subjectSubmissions={subjectSubmissions}
              onFinalizeExam={onFinalizeExam}
              onPublishExam={onPublishExam ?? ((examId) => onTogglePublishResult?.(examId, true))}
              onHoldExam={(examId) => onToggleExamStatus(examId, 'held', 'Held from Comprehensive Results')}
            />

        {/* Auto Merit List */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
            {b('স্বয়ংক্রিয় মেধা তালিকা ও GPA (NCTB জাতীয় গ্রেডিং)', 'Automated Merit List & GPA (NCTB Standard)', lang)}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{b('মেধাক্রম', 'Merit Rank', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold">{b('শিক্ষার্থী', 'Student', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('মোট নম্বর', 'Total Marks', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">GPA</th>
                  <th className="py-2.5 px-4 font-semibold">{b('গ্রেড', 'Letter Grade', lang)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {meritList.map((m) => (
                  <tr key={m.studentId}>
                    <td className="py-3 px-4 font-bold tabular-nums text-blue-700 dark:text-blue-400">#{m.rank}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                      {m.studentName} <span className="text-slate-500 font-normal">(Roll {m.roll})</span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold">
                      {m.totalObtained} / {m.totalFull}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold">{m.gpa.toFixed(2)}</td>
                    <td className="py-3 px-4 font-bold text-emerald-700 dark:text-emerald-400">{m.letterGrade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Teacher Subject-wise Marks Entry */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
            {b('বিষয়ভিত্তিক নম্বর প্রদান (লিখিত + MCQ + মৌখিক + ধারাবাহিক মূল্যায়ন)', 'Subject-wise Marks Entry (Written + MCQ + Oral + Continuous)', lang)}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{b('শিক্ষার্থী', 'Student', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold">{b('বিষয়', 'Subject', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('লিখিত', 'Written', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">MCQ</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('মৌখিক', 'Oral', lang)}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{b('ধারাবাহিক', 'CA', lang)}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{b('মোট ও গ্রেড', 'Total & Grade', lang)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {exam.entries.map((entry) => {
                  const status = entry.markStatus ?? (entry.absent ? 'absent' : 'present');
                  const isSpecial =
                    status === 'absent' || status === 'exempted' || status === 'not_applicable';
                  const total = isSpecial ? 0 : computeEntryTotalMarks(entry);
                  const gr = isSpecial
                    ? null
                    : calculateCustomGradeAndGPA(total, entry.fullMarks, entry.passMarks, gradingRules);
                  const maxWritten = Math.max(0, entry.fullMarks - (entry.mcq ?? 0) - entry.oral - entry.continuous);
                  const isLocked = isSpecial || exam.status === 'finalized' || exam.status === 'published';
                  return (
                    <tr key={`${entry.studentId}-${entry.subjectEn}`}>
                      <td className="py-2.5 px-4 font-semibold">{entry.studentName}</td>
                      <td className="py-2.5 px-3">{b(entry.subjectBn, entry.subjectEn, lang)}</td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          max={maxWritten}
                          disabled={isLocked}
                          value={isSpecial ? 0 : entry.written}
                          onChange={(e) =>
                            onUpdateExamMark(exam.id, entry.studentId, entry.subjectEn, Number(e.target.value), entry.mcq)
                          }
                          aria-label={`${entry.studentName} ${entry.subjectEn} written marks`}
                          className="w-16 h-7 px-2 text-right tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-50"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {status === 'exempted' ? 'EX' : status === 'not_applicable' ? 'N/A' : status === 'absent' ? 'ABS' : (entry.mcq ?? 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{isSpecial ? '—' : entry.oral}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{isSpecial ? '—' : entry.continuous}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-bold">
                        {status === 'exempted' ? (
                          <span className="text-slate-500">EX</span>
                        ) : status === 'not_applicable' ? (
                          <span className="text-slate-400">N/A</span>
                        ) : status === 'absent' ? (
                          <span className="text-amber-700 dark:text-amber-400">ABS</span>
                        ) : (
                          <>
                            {gr!.totalObtained}/{entry.fullMarks} ·{' '}
                            <span className="text-blue-700 dark:text-blue-400">
                              {gr!.letterGrade} ({gr!.gpa.toFixed(2)})
                            </span>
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
          </>
        ) : null}

        {activeTab === 'results' && (
          <div className="space-y-4">
            <AcademicCertificatesDocsPanel
              lang={lang}
              school={ownSchool}
              students={students}
              exams={exams}
              classworks={classworks}
              assignments={assignments}
              gradingRules={gradingRules}
            />
            <PrintableReportCardPanel
              lang={lang}
              school={ownSchool}
              students={students}
              exams={exams}
              gradingRules={gradingRules}
            />
          </div>
        )}
      </div>
    );
  }

  // Finance / Fee Management
  if (activeTab === 'finance') {
    const totalAssessed = fees.reduce((s, f) => s + f.totalAmount, 0);
    const totalCollected = fees.reduce((s, f) => s + f.paidAmount, 0);
    const totalDue = totalAssessed - totalCollected;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {b('আর্থিক ও ফি ব্যবস্থাপনা (Fee Ledger)', 'Fee & Financial Management', lang)}
            </h1>
            <ContextualHelpButton topicId="fees_notices" lang={lang} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {onAddFeeRecord && (
              <button
                type="button"
                data-testid="open-add-fee-form-btn"
                onClick={() => setShowAddFeeForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {b('নতুন ফি যোগ করুন', 'Add Fee Record', lang)}
              </button>
            )}
            <button
              type="button"
              data-testid="open-finance-bulk-sms-modal-btn"
              onClick={() =>
                setBulkSmsModalState({
                  open: true,
                  audience: 'pending_fees',
                  classFilter: 'all',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {b('বকেয়া SMS পাঠান', 'Bulk Fee SMS', lang)}
            </button>
            <button
              type="button"
              data-testid="open-batch-fee-receipts-btn"
              disabled={fees.length === 0}
              onClick={() => setBatchReceiptsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {b(`ব্যাচ রসিদ প্রিন্ট (${fees.length})`, `Batch Receipts (${fees.length})`, lang)}
            </button>
            <AttendanceAndFeesExportBar
              mode="fees"
              lang={lang}
              school={ownSchool}
              students={students}
              fees={fees}
            />
            <div className="flex items-center gap-2">
              <label className="font-semibold">{b('পেমেন্ট মাধ্যম:', 'Method:', lang)}</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as FeeRecord['method'])}
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="Cash">নগদ (Cash)</option>
                <option value="bKash">বিকাশ (bKash)</option>
                <option value="Nagad">নগদ (Nagad)</option>
                <option value="Bank">ব্যাংক (Bank)</option>
              </select>
            </div>
          </div>
        </div>

        {showAddFeeForm && onAddFeeRecord && (
          <form
            data-testid="add-fee-record-form"
            onSubmit={(e) => {
              e.preventDefault();
              const targetStudent =
                students.find((s) => s.id === feeStudentId) ??
                students.find((s) => s.status !== 'deactivated');
              if (!targetStudent) return;
              const total = Math.max(1, Number(feeTotalAmount) || 0);
              const paid = Math.min(total, Math.max(0, Number(feePaidAmount) || 0));
              const isPaid = paid >= total;
              const suffix = Date.now().toString().slice(-6);
              onAddFeeRecord({
                id: `fee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                schoolId: ownSchool.id,
                studentId: targetStudent.id,
                studentName: lang === 'bn' ? targetStudent.nameBn : targetStudent.nameEn,
                className: targetStudent.className,
                categoryBn: feeCategoryBn.trim() || 'মাসিক বেতন',
                categoryEn: feeCategoryBn.trim() || 'Tuition Fee',
                month: feeMonth || new Date().toISOString().slice(0, 7),
                totalAmount: total,
                paidAmount: paid,
                paidDate: paid > 0 ? new Date().toISOString().slice(0, 10) : '',
                method: payMethod,
                receiptNo: `${isPaid ? 'RCP' : 'DUE'}-${suffix}`,
                transactionRef: `TXN-${suffix}`,
              });
              setShowAddFeeForm(false);
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end"
          >
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {b('শিক্ষার্থী', 'Student', lang)}
              </label>
              <select
                data-testid="add-fee-student-select"
                value={feeStudentId || students.find((s) => s.status !== 'deactivated')?.id || ''}
                onChange={(e) => setFeeStudentId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {students
                  .filter((s) => s.status !== 'deactivated')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameBn} ({s.className})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {b('ফি খাত', 'Category', lang)}
              </label>
              <input
                type="text"
                value={feeCategoryBn}
                onChange={(e) => setFeeCategoryBn(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {b('মাস (YYYY-MM)', 'Month', lang)}
              </label>
              <input
                type="month"
                value={feeMonth}
                onChange={(e) => setFeeMonth(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {b('ধার্য টাকা (৳)', 'Assessed (৳)', lang)}
              </label>
              <input
                type="number"
                min={1}
                value={feeTotalAmount}
                onChange={(e) => setFeeTotalAmount(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {b('পরিশোধিত (৳)', 'Paid (৳)', lang)}
              </label>
              <input
                type="number"
                min={0}
                value={feePaidAmount}
                onChange={(e) => setFeePaidAmount(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                data-testid="add-fee-submit-btn"
                disabled={students.filter((s) => s.status !== 'deactivated').length === 0}
                className="flex-1 h-9 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-45 text-white font-semibold cursor-pointer"
              >
                {b('সংরক্ষণ', 'Save Fee', lang)}
              </button>
              <button
                type="button"
                onClick={() => setShowAddFeeForm(false)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {b('বাতিল', 'Cancel', lang)}
              </button>
            </div>
          </form>
        )}

        <FeeAnalyticsDashboard
          lang={lang}
          fees={fees}
          students={students}
          onOpenPendingFeesSms={(cls) =>
            setBulkSmsModalState({
              open: true,
              audience: 'pending_fees',
              classFilter: cls || 'all',
            })
          }
        />

        <DueFeesDefaulterSheetPanel
          lang={lang}
          school={ownSchool}
          fees={fees}
          students={students}
        />

        <SchoolExpensesAndWaiversPanel
          lang={lang}
          school={ownSchool}
          fees={fees}
          students={students}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{b('মোট ধার্য টাকা', 'Total Assessed', lang)}</div>
            <div className="text-2xl font-bold tabular-nums mt-1">৳ {totalAssessed.toLocaleString()}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{b('মোট আদায়কৃত টাকা', 'Total Collected', lang)}</div>
            <div className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              ৳ {totalCollected.toLocaleString()}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{b('মোট বকেয়া', 'Total Due', lang)}</div>
            <div className="text-2xl font-bold tabular-nums text-red-600 dark:text-red-400 mt-1">
              ৳ {totalDue.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <th className="py-3 px-4 font-semibold">Receipt / Ref</th>
                  <th className="py-3 px-3 font-semibold">{b('শিক্ষার্থী', 'Student', lang)}</th>
                  <th className="py-3 px-3 font-semibold">{b('ফি খাত', 'Fee Category', lang)}</th>
                  <th className="py-3 px-3 font-semibold text-right">{b('ধার্য / আদায়', 'Assessed / Paid', lang)}</th>
                  <th className="py-3 px-3 font-semibold">{b('মাধ্যম', 'Method', lang)}</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {fees.map((f) => {
                  const due = f.totalAmount - f.paidAmount;
                  return (
                    <tr key={f.id}>
                      <td className="py-3 px-4 font-mono">
                        <div className="font-semibold">{f.receiptNo}</div>
                        <div className="text-[11px] text-slate-500">Ref: {f.transactionRef}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold">{f.studentName} ({f.className})</td>
                      <td className="py-3 px-3">{b(f.categoryBn, f.categoryEn, lang)} · {f.month}</td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        ৳ {f.totalAmount} / <span className="font-bold text-emerald-700 dark:text-emerald-400">৳ {f.paidAmount}</span>
                      </td>
                      <td className="py-3 px-3 font-semibold">{f.method}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReceiptFee(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            <span>{b('রসিদ', 'Receipt', lang)}</span>
                          </button>
                          {due > 0 ? (
                            <button
                              type="button"
                              onClick={() => onCollectFee(f.id, payMethod, `TXN-${Date.now().toString().slice(-6)}`)}
                              className="px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                            >
                              {b(`৳${due} আদায় করুন`, `Collect ৳${due}`, lang)}
                            </button>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{b('পরিশোধিত', 'Paid', lang)}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <FeeReceiptPrintModal
          open={Boolean(receiptFee)}
          onClose={() => setReceiptFee(null)}
          lang={lang}
          fee={receiptFee}
          school={ownSchool}
          student={receiptFee ? students.find((s) => s.id === receiptFee.studentId) ?? null : null}
        />
        <BatchFeeReceiptsPrintModal
          open={batchReceiptsOpen}
          onClose={() => setBatchReceiptsOpen(false)}
          lang={lang}
          fees={fees}
          school={ownSchool}
          students={students}
        />
        {sharedModals}
      </div>
    );
  }

  // Health, Growth & Stipend (উপবৃত্তি)
  if (activeTab === 'health') {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {b('শিক্ষার্থীর স্বাস্থ্য, পুষ্টি ও উপবৃত্তি ব্যবস্থাপনা', 'Student Health, Growth & Stipend (উপবৃত্তি)', lang)}
        </h1>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                <th className="py-3 px-4 font-semibold">{b('শিক্ষার্থী', 'Student', lang)}</th>
                <th className="py-3 px-3 font-semibold text-right">{b('উচ্চতা / ওজন', 'Height / Weight', lang)}</th>
                <th className="py-3 px-3 font-semibold text-right">BMI</th>
                <th className="py-3 px-3 font-semibold">{b('পুষ্টি অবস্থান', 'Nutrition Status', lang)}</th>
                <th className="py-3 px-4 font-semibold">{b('উপবৃত্তি অবস্থা', 'Stipend Status', lang)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {students.map((st) => {
                const bmi = calculateBMI(st.heightCm, st.weightKg);
                return (
                  <tr key={st.id}>
                    <td className="py-3 px-4 font-semibold">{st.nameBn} ({st.className})</td>
                    <td className="py-3 px-3 text-right tabular-nums">{st.heightCm} cm · {st.weightKg} kg</td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold">{bmi.bmi}</td>
                    <td className="py-3 px-3">{b(bmi.categoryBn, bmi.categoryEn, lang)}</td>
                    <td className="py-3 px-4 font-semibold">
                      <span className={st.stipendStatus === 'approved' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}>
                        {st.stipendStatus === 'approved'
                          ? b('উপবৃত্তি অনুমোদিত', 'Stipend Approved', lang)
                          : st.stipendStatus === 'pending'
                            ? b('যাচাই অপেক্ষমান', 'Pending Check', lang)
                            : b('আবেদনকৃত নয়', 'Not Applied', lang)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // AI Smart Analysis
  if (activeTab === 'ai_insights') {
    const lowAttendanceStudent = students
      .slice()
      .sort((a, b2) => a.attendancePct - b2.attendancePct)
      .find((s) => s.attendancePct < 75);
    const completedSlots = routineSlots.filter((s) => s.status === 'completed').length;
    const coveragePct = routineSlots.length > 0 ? Math.round((completedSlots / routineSlots.length) * 100) : 0;
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {b('স্মার্ট একাডেমিক বিশ্লেষণ', 'School Insights & Actionable Analytics', lang)}
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="text-xs font-bold text-red-600 dark:text-red-400">
              {b('হাজিরার হার পর্যবেক্ষণ', 'Attendance Drop Detection', lang)}
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {lowAttendanceStudent
                ? `${lowAttendanceStudent.className} — ${lowAttendanceStudent.nameBn} (${lowAttendanceStudent.attendancePct}%)`
                : b('কোনো কম উপস্থিতির সতর্কতা নেই', 'No low-attendance alerts', lang)}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {lowAttendanceStudent
                ? b('অভিভাবকের (Parent) সাথে যোগাযোগ করার পরামর্শ দেওয়া হলো।', 'Parent outreach recommended.', lang)
                : b('নতুন হাজিরা রেকর্ড যোগ হলে স্বয়ংক্রিয় বিশ্লেষণ দেখানো হবে।', 'Analytics update automatically as attendance records are added.', lang)}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
              {b('নিবন্ধিত বিষয় ও ক্লাস কাঠামো', 'Registered Subject Coverage', lang)}
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {b(`${schoolSubjects.length} টি নিবন্ধিত বিষয়`, `${schoolSubjects.length} Registered Subjects`, lang)}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {b('শ্রেণিভিত্তিক বিষয় ব্যবস্থাপনা থেকে প্রতিটি শ্রেণির বিষয় ও শিক্ষক নির্ধারণ করুন।', 'Manage class-wise subjects and teachers from Subject Management.', lang)}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {b('ক্লাস ও পরীক্ষার প্রস্তুতি', 'Class & Exam Readiness', lang)}
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {b(`সেশন সম্পন্ন: ${coveragePct}%`, `Session Completion: ${coveragePct}%`, lang)}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {b(`মোট ${exams.length} টি পরীক্ষার রেকর্ড সংযুক্ত রয়েছে।`, `${exams.length} exam record(s) linked.`, lang)}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Teachers View (Own School Teachers + Multi-School Join Requests & All 5 Lifecycle Actions)
  if (activeTab === 'teachers') {
    const schoolJoinAssignments = teacherSchoolAssignments.filter((a) => a.schoolId === ownSchool.id);
    const pendingJoins = schoolJoinAssignments.filter((a) => a.approvalStatus === 'pending');
    const activeJoins = schoolJoinAssignments.filter((a) => a.approvalStatus === 'approved');

    const applyTeacherStatus = (t: TeacherRecord, nextStatus: TeacherStatus, titleBn: string, titleEn: string, confirmBn: string, danger = false) => {
      onOpenConfirm({
        title: b(titleBn, titleEn, lang),
        message: b(`"${t.nameBn}" (${t.teacherCode})-এর অবস্থা পরিবর্তন: ${confirmBn}`, `Change status for "${t.nameEn}" (${t.teacherCode})?`, lang),
        confirmLabel: b(confirmBn, nextStatus, lang),
        danger,
        requireReason: true,
        onConfirm: (reason) => {
          if (onUpdateTeacherStatus) {
            onUpdateTeacherStatus(t.id, nextStatus, reason);
          } else if (nextStatus === 'active') {
            onApproveTeacher(t.id);
          }
        },
      });
    };

    const q = (teacherSearch.trim() || searchQuery.trim()).toLowerCase();
    const visibleTeachers = teachers.filter((t) => {
      if (teacherStatusFilter === 'active' && t.status !== 'active') return false;
      if (teacherStatusFilter === 'pending' && t.status !== 'pending' && t.status !== 'under_review') return false;
      if (teacherStatusFilter === 'suspended' && t.status !== 'suspended') return false;
      if (teacherStatusFilter === 'deactivated' && t.status !== 'deactivated' && t.status !== 'rejected' && t.status !== 'archived') return false;
      if (q) {
        return (
          t.nameBn.toLowerCase().includes(q) ||
          t.nameEn.toLowerCase().includes(q) ||
          t.teacherCode.toLowerCase().includes(q) ||
          t.mobile.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const countAll = teachers.length;
    const countActive = teachers.filter((t) => t.status === 'active').length;
    const countPending = teachers.filter((t) => t.status === 'pending' || t.status === 'under_review').length;
    const countSuspended = teachers.filter((t) => t.status === 'suspended').length;
    const countBanned = teachers.filter((t) => t.status === 'deactivated' || t.status === 'rejected' || t.status === 'archived').length;

    const teacherStatusTone = (status: string) => {
      if (status === 'active') return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
      if (status === 'pending' || status === 'under_review') return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800';
      return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800';
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {b('শিক্ষক ব্যবস্থাপনা, যোগদান অনুমোদন ও অনুমতি', 'Teacher Management, Join Requests & Permissions', lang)}
          </h1>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={teacherSearch}
              onChange={(e) => setTeacherSearch(e.target.value)}
              placeholder={b('শিক্ষকের নাম, কোড বা মোবাইল...', 'Search name, code or mobile...', lang)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <TeacherMonthlyAttendancePanel
          lang={lang}
          school={ownSchool}
          teachers={teachers}
          logs={teacherAttendance}
        />

        {/* Status Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          {[
            { id: 'ALL' as const, labelBn: 'সকল শিক্ষক', labelEn: 'All Teachers', count: countAll },
            { id: 'active' as const, labelBn: 'অনুমোদিত / সক্রিয়', labelEn: 'Approved / Active', count: countActive },
            { id: 'pending' as const, labelBn: 'অপেক্ষমাণ', labelEn: 'Pending', count: countPending },
            { id: 'suspended' as const, labelBn: 'বহিষ্কৃত / সাসপেন্ড', labelEn: 'Suspended', count: countSuspended },
            { id: 'deactivated' as const, labelBn: 'নিষেধাজ্ঞা / বাতিল', labelEn: 'Banned / Deactivated', count: countBanned },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTeacherStatusFilter(f.id)}
              className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                teacherStatusFilter === f.id
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
              }`}
            >
              <div className="text-slate-500 dark:text-slate-400 font-medium">{b(f.labelBn, f.labelEn, lang)}</div>
              <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">{f.count}</div>
            </button>
          ))}
        </div>

        {pendingJoins.length > 0 && (
          <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl p-5 space-y-3 text-xs">
            <div className="font-bold text-sm text-amber-900 dark:text-amber-200">
              {b(`অপেক্ষমাণ শিক্ষক যোগদান আবেদন (${pendingJoins.length})`, `Pending Teacher Join Applications (${pendingJoins.length})`, lang)}
            </div>
            {pendingJoins.map((req) => (
              <div
                key={req.id}
                className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {req.teacherCode} · {req.designation}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {b('আবেদনের বিষয়:', 'Requested Subjects:', lang)} {req.assignedSubjects.join(', ') || 'সাধারণ'} · {req.appliedAt}
                  </div>
                </div>
                {onReviewTeacherJoinApplication && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onReviewTeacherJoinApplication(
                          req.id,
                          'approved',
                          { addStudent: true, createNotice: true, generateDocs: true, takeAttendance: true },
                          ownSchool.approvedClasses.slice(0, 2),
                          req.assignedSubjects.length > 0 ? req.assignedSubjects : ['বাংলা']
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                    >
                      {b('অনুমোদন ও অনুমতি দিন', 'Approve & Grant Access', lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviewTeacherJoinApplication(req.id, 'rejected')}
                      className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 font-semibold cursor-pointer"
                    >
                      {b('প্রত্যাখ্যান', 'Reject', lang)}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {activeJoins.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('বিদ্যালয়ে নিযুক্ত শিক্ষকদের অনুমতি ও শ্রেণি নিয়ন্ত্রণ', 'Assigned Teacher School-Level Permissions', lang)}
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeJoins.map((asgn) => (
                <div key={asgn.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {asgn.teacherCode} · {asgn.designation} ({asgn.employmentStatus})
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {b('শ্রেণি:', 'Classes:', lang)} {asgn.assignedClasses.join(', ') || '-'} · {b('বিষয়:', 'Subjects:', lang)}{' '}
                      {asgn.assignedSubjects.join(', ') || '-'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onReviewTeacherJoinApplication &&
                      (['addStudent', 'createNotice', 'generateDocs', 'takeAttendance'] as const).map((permKey) => (
                        <label
                          key={permKey}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={asgn.permissions[permKey]}
                            onChange={(e) =>
                              onReviewTeacherJoinApplication(asgn.id, 'approved', {
                                [permKey]: e.target.checked,
                              })
                            }
                          />
                          <span>{permKey}</span>
                        </label>
                      ))}
                    {onToggleTeacherAssignmentStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleTeacherAssignmentStatus(
                            asgn.id,
                            asgn.employmentStatus === 'Active' ? 'Suspended' : 'Active'
                          )
                        }
                        className="px-2.5 py-1 rounded border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer"
                      >
                        {asgn.employmentStatus === 'Active' ? b('স্কুল থেকে স্থগিত', 'Suspend at School', lang) : b('সক্রিয় করুন', 'Reactivate', lang)}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {visibleTeachers.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
            {b('এই ফিল্টার অনুযায়ী কোনো শিক্ষক পাওয়া যায়নি।', 'No teachers match this filter.', lang)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleTeachers.map((t) => (
              <div
                key={t.id}
                data-testid={`school-teacher-card-${t.id}`}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-blue-700 dark:text-blue-400 font-semibold">{t.teacherCode}</span>
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${teacherStatusTone(t.status)}`}>
                        {t.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{t.nameBn}</h3>
                    <p className="text-xs text-slate-500">{t.designation} · {t.qualification}</p>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {t.performanceScore}/100
                  </span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div>{b('বিষয়:', 'Subjects:', lang)} {t.subjects.join(', ') || '—'}</div>
                  <div>{b('শ্রেণি:', 'Classes:', lang)} {t.assignedClasses.join(', ') || '—'}</div>
                  <div>{b('মোবাইল:', 'Mobile:', lang)} <span className="font-mono">{t.mobile}</span></div>
                  {t.suspensionReason && t.status === 'suspended' && (
                    <div className="text-amber-700 dark:text-amber-400">
                      {b('সাসপেন্ড কারণ:', 'Suspend reason:', lang)} {t.suspensionReason}
                    </div>
                  )}
                  {t.deactivationReason && (t.status === 'deactivated' || t.status === 'rejected') && (
                    <div className="text-rose-700 dark:text-rose-400">
                      {b('বাতিল/নিষেধাজ্ঞা কারণ:', 'Reason:', lang)} {t.deactivationReason}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={t.status === 'pending'}
                    onClick={() =>
                      applyTeacherStatus(t, 'pending', 'অপেক্ষমাণ (Pending) অবস্থায় নিন', 'Set Teacher Pending', 'অপেক্ষমাণ করুন')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {b('অপেক্ষমাণ', 'Pending', lang)}
                  </button>
                  <button
                    type="button"
                    disabled={t.status === 'active'}
                    onClick={() =>
                      applyTeacherStatus(t, 'active', 'শিক্ষক অনুমোদন ও সক্রিয় করুন', 'Approve & Activate Teacher', 'অনুমোদিত করুন')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {b('অনুমোদিত', 'Approve', lang)}
                  </button>
                  <button
                    type="button"
                    disabled={t.status === 'suspended'}
                    onClick={() =>
                      applyTeacherStatus(t, 'suspended', 'শিক্ষক বহিষ্কৃত / সাসপেন্ড করুন', 'Suspend Teacher', 'সাসপেন্ড করুন', true)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    {b('বহিষ্কৃত / সাসপেন্ড', 'Suspend', lang)}
                  </button>
                  <button
                    type="button"
                    disabled={t.status === 'deactivated'}
                    onClick={() =>
                      applyTeacherStatus(t, 'deactivated', 'শিক্ষকের নিষেধাজ্ঞা / বাতিল করুন', 'Ban / Deactivate Teacher', 'নিষেধাজ্ঞা / বাতিল করুন', true)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    {b('নিষেধাজ্ঞা / বাতিল', 'Ban / Cancel', lang)}
                  </button>
                  {onTransferTeacher && (
                    <button
                      type="button"
                      data-testid={`school-teacher-transfer-btn-${t.id}`}
                      onClick={() =>
                        setTransferTeacherModal({
                          teacher: t,
                          targetSchoolId: allSchools.find((s) => s.id !== ownSchool.id)?.id ?? '',
                          reason: '',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      {b('বদলি', 'Transfer', lang)}
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid={`school-teacher-delete-btn-${t.id}`}
                    onClick={() =>
                      onOpenConfirm({
                        title: b('শিক্ষক স্থায়ীভাবে ডিলিট করুন', 'Delete Teacher Permanently', lang),
                        message: b(
                          `"${t.nameBn}" (${t.teacherCode})-কে তালিকা থেকে স্থায়ীভাবে ডিলিট করতে চান?`,
                          `Permanently delete "${t.nameEn}" (${t.teacherCode})?`,
                          lang
                        ),
                        confirmLabel: b('ডিলিট করুন', 'Delete', lang),
                        danger: true,
                        requireReason: true,
                        onConfirm: (reason) => {
                          if (onDeleteTeacher) {
                            onDeleteTeacher(t.id, reason);
                          } else if (onUpdateTeacherStatus) {
                            onUpdateTeacherStatus(t.id, 'archived', reason);
                          }
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {b('ডিলিট', 'Delete', lang)}
                  </button>
                  {onEditTeacherPhoto && (
                    <button
                      type="button"
                      onClick={() => onEditTeacherPhoto(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                      {b('ছবি পরিবর্তন', 'Edit Photo', lang)}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {sharedModals}
      </div>
    );
  }

  // Notices & Communication Center
  if (activeTab === 'notices') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <SchoolLogoBadge
              school={ownSchool}
              expectedSchoolId={ownSchool.id}
              sizeClass="w-9 h-9"
              roundedClass="rounded-lg"
              iconClass="w-4 h-4"
            />
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              <div className="text-[11px] font-bold text-slate-900 dark:text-white">
                {b(ownSchool.nameBn, ownSchool.nameEn, lang)}
              </div>
              {b('দ্রুত অভিভাবক ও শিক্ষকদের বাল্ক SMS পাঠাতে মডাল খুলুন', 'Open quick batch SMS modal for parents & teachers', lang)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="open-notices-bulk-sms-modal-btn"
              onClick={() =>
                setBulkSmsModalState({
                  open: true,
                  audience: 'all_guardians',
                  classFilter: 'all',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {b('বাল্ক SMS মডাল খুলুন', 'Open Bulk SMS Modal', lang)}
            </button>
            <ContextualHelpButton topicId="fees_notices" lang={lang} />
          </div>
        </div>
        <NoticeCommunicationCenter
          lang={lang}
          role="school_admin"
          userId={`adm-${ownSchool.id}`}
          actorName={ownSchool.headTeacher}
          schoolId={ownSchool.id}
          notices={notices}
          teachers={teachers}
          students={students}
          maxNoticeImages={maxNoticeImages}
          onUpdateMaxNoticeImages={onUpdateMaxNoticeImages}
          onUpdateNoticeImages={onUpdateNoticeImages}
          onCreateNotice={
            onCreateNoticeStructured ??
            ((payload) => {
              onAddNotice({
                id: `not-${Date.now()}`,
                titleBn: payload.titleBn,
                titleEn: payload.titleEn,
                bodyBn: payload.bodyBn,
                bodyEn: payload.bodyEn,
                category: payload.category,
                audience: 'all',
                date: new Date().toISOString().slice(0, 10),
                schoolId: ownSchool.id,
                author: ownSchool.headTeacher,
                authorRole: 'school_admin',
                noticeType: payload.noticeType,
                status: payload.status,
                audienceGroup: payload.audienceGroup,
                isEmergency: payload.isEmergency,
                images: payload.images,
                allowImageDownload: payload.allowImageDownload,
              });
            })
          }
          onEditNotice={onEditNotice ?? (() => {})}
          onTransitionNoticeStatus={onTransitionNoticeStatus ?? (() => {})}
          onMarkNoticeRead={onMarkNoticeRead ?? (() => {})}
        />

        <BulkSmsDispatchPanel
          lang={lang}
          role="school_admin"
          actorName={ownSchool.headTeacher}
          school={ownSchool}
          students={students}
          teachers={teachers}
        />

        <StaffGuardianInboxPanel
          lang={lang}
          schoolId={ownSchool.id}
          students={students}
          leaveRequests={leaveRequests}
          messages={messages}
          onUpdateLeaveStatus={onUpdateLeaveStatus}
          onReplyGuardianMessage={onReplyGuardianMessage}
        />
        {sharedModals}
      </div>
    );
  }

  // Full Notification Center
  if (activeTab === 'notifications') {
    return (
      <NotificationCenterPanel
        lang={lang}
        role="school_admin"
        schoolId={ownSchool.id}
        notifications={notifications}
        preferences={notificationPreferences}
        lastLoginIso={lastLoginIso}
        onUpdatePreferences={onUpdateNotificationPreferences ?? (() => {})}
        onMarkRead={onMarkNotificationRead ?? (() => {})}
        onMarkAllRead={onMarkAllNotificationsRead ?? (() => {})}
        onTogglePin={onTogglePinNotification ?? (() => {})}
        onNavigateFromNotification={
          onNavigateFromNotification ?? ((item) => onSelectTab(item.targetTab ?? 'dashboard'))
        }
        onResetLastVisitIso={onResetLastVisitIso ?? (() => {})}
      />
    );
  }

  if (activeTab === 'security') {
    const accountPanel = ownSchool ? (
      <AccountManagementAndRecycleBinPanel
        lang={lang}
        actorRole="school_admin"
        actorSchoolId={ownSchool.id}
        adminAccounts={[]}
        teachers={teachers}
        parents={registeredParents}
        schools={allSchools}
        initialTab="accounts"
        onToast={(msg) => onShowToast?.(msg)}
        onDirectoryChanged={onAccountDirectoryChanged}
      />
    ) : null;
    if (settingsCenterElement) {
      return (
        <div className="space-y-5">
          {settingsCenterElement}
          {accountPanel}
        </div>
      );
    }
    if (accountPanel) {
      return <div className="space-y-5">{accountPanel}</div>;
    }
  }

  if (activeTab === 'school') {
    return (
      <div className="space-y-5" data-testid="school-admin-school-profile-view">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {b('বিদ্যালয়ের প্রোফাইল ও প্রাতিষ্ঠানিক তথ্য', 'School Profile & Institutional Overview', lang)}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ownSchool.nameBn} ({ownSchool.schoolPublicId ?? ownSchool.code})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {b('তথ্য ও কভার সম্পাদনা (Settings)', 'Edit in Settings', lang)}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {tr('print', lang)}
            </button>
          </div>
        </div>

        <SchoolCoverBanner
          school={ownSchool}
          lang={lang}
          canEditCover={false}
          subtitle={`${ownSchool.nameEn} · ${b(typeConfig.labelBn, typeConfig.labelEn, lang)}`}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="font-bold text-sm text-slate-900 dark:text-white">
              {b('প্রাতিষ্ঠানিক পরিচিতি', 'Institutional Identity', lang)}
            </div>
            <div><span className="text-slate-500">{b('বিদ্যালয়ের নাম (বাংলা):', 'School Name (BN):', lang)}</span> <span className="font-semibold">{ownSchool.nameBn}</span></div>
            <div><span className="text-slate-500">{b('নাম (English):', 'Name (EN):', lang)}</span> <span className="font-semibold">{ownSchool.nameEn}</span></div>
            <div><span className="text-slate-500">{b('স্কুল কোড:', 'School Code:', lang)}</span> <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{ownSchool.code}</span></div>
            <div><span className="text-slate-500">{b('পাবলিক আইডি:', 'Public ID:', lang)}</span> <span className="font-mono">{ownSchool.schoolPublicId ?? '—'}</span></div>
            <div><span className="text-slate-500">EIIN:</span> <span className="font-mono">{ownSchool.eiin || '—'}</span></div>
            <div><span className="text-slate-500">{b('ধরন:', 'Type:', lang)}</span> {b(typeConfig.labelBn, typeConfig.labelEn, lang)}</div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="font-bold text-sm text-slate-900 dark:text-white">
              {b('প্রধান শিক্ষক ও যোগাযোগ', 'Head Teacher & Contact', lang)}
            </div>
            <div><span className="text-slate-500">{b('প্রধান শিক্ষক / অ্যাডমিন:', 'Head Teacher:', lang)}</span> <span className="font-semibold">{ownSchool.headTeacher}</span></div>
            <div><span className="text-slate-500">{b('ইউজারনেম:', 'Username:', lang)}</span> <span className="font-mono">{ownSchool.adminUsername}</span></div>
            <div><span className="text-slate-500">{b('মোবাইল:', 'Mobile:', lang)}</span> <span className="font-mono">{ownSchool.mobile}</span></div>
            <div><span className="text-slate-500">{b('ইমেইল:', 'Email:', lang)}</span> <span className="font-mono">{ownSchool.email}</span></div>
            <div><span className="text-slate-500">{b('ঠিকানা:', 'Address:', lang)}</span> {ownSchool.fullAddress || `${ownSchool.upazila}, ${ownSchool.district}`}</div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="font-bold text-sm text-slate-900 dark:text-white">
              {b('একাডেমিক ও অনুমোদন অবস্থা', 'Academic & Approval Status', lang)}
            </div>
            <div><span className="text-slate-500">{b('শিক্ষাবর্ষ:', 'Academic Year:', lang)}</span> <span className="font-mono font-semibold">{schoolSetup?.academicYear ?? ownSchool.academicYear}</span></div>
            <div><span className="text-slate-500">{b('শ্রেণিসমূহ:', 'Classes:', lang)}</span> {(schoolSetup?.selectedClasses?.length ? schoolSetup.selectedClasses : ownSchool.approvedClasses).join(', ') || ownSchool.classRange}</div>
            <div><span className="text-slate-500">{b('মোট শিক্ষার্থী:', 'Students:', lang)}</span> <span className="font-bold tabular-nums">{students.length}</span></div>
            <div><span className="text-slate-500">{b('মোট শিক্ষক:', 'Teachers:', lang)}</span> <span className="font-bold tabular-nums">{teachers.length}</span></div>
            <div><span className="text-slate-500">{b('স্ট্যাটাস:', 'Status:', lang)}</span> <span className="font-semibold text-emerald-700 dark:text-emerald-400">{ownSchool.status}</span></div>
          </div>
        </div>
      </div>
    );
  }

  // Remaining School Admin tabs: documents, audit
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {activeTab === 'documents'
            ? b('অফিশিয়াল ডকুমেন্ট, সনদ ও ব্যাকআপ', 'Official Documents, Certificates & Cloud Sync', lang)
            : activeTab === 'audit'
              ? b('বিদ্যালয়ের অডিট লগ', 'School Audit Log', lang)
              : b('বিদ্যালয় ব্যবস্থাপনা প্যানেল', 'School Operations Panel', lang)}
        </h1>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {tr('print', lang)}
        </button>
      </div>

      {activeTab === 'documents' ? (
        <div className="space-y-6">
          <OfficialDocumentSystem
            lang={lang}
            role="school_admin"
            school={ownSchool}
            actorName={ownSchool.headTeacher}
            students={students}
            teachers={teachers}
            exams={exams}
            gradingRules={gradingRules}
            documents={officialDocuments}
            templates={documentTemplates}
            onUpdateDocuments={onUpdateOfficialDocuments ?? (() => {})}
            canGenerate={true}
            {...createDocumentSystemHooks({
              schoolId: ownSchool.id,
              schoolNameBn: ownSchool.nameBn,
              actorName: ownSchool.headTeacher,
              role: 'school_admin',
            })}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <SchoolOfflineBackupCard
              lang={lang}
              school={ownSchool}
              students={students}
              teachers={teachers}
              attendanceHistory={attendanceHistory}
              fees={fees}
              notices={notices}
              exams={exams}
              leaveRequests={leaveRequests}
              messages={messages}
            />
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <Lock className="w-4 h-4 text-emerald-600" />
                {b('বিদ্যালয়-ভিত্তিক ডেটা আইসোলেশন', 'School-wise Data Isolation', lang)}
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                {b(
                  `এই অ্যাকাউন্ট শুধুমাত্র ${ownSchool.code} বিদ্যালয়ের তথ্য দেখতে পারবে। অন্য বিদ্যালয়ের তথ্য ব্লক করা আছে।`,
                  `Access restricted strictly to ${ownSchool.code}. Cross-school queries are blocked.`,
                  lang
                )}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {ownSchool.nameBn} ({ownSchool.code}) — {b('অডিট ও কার্যক্রম সারাংশ', 'Audit & Activity Summary', lang)}
          </div>
          {auditLogs.map((log) => (
            <div key={log.id} className="py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{log.what} — {log.targetName}</div>
                <div className="text-slate-500">{sanitizeActorDisplayForRole(log.who, 'school_admin')} · {log.when}</div>
              </div>
              <span className="font-semibold text-blue-700 dark:text-blue-400">{log.newValue}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

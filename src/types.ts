export type Role = 'central_admin' | 'school_admin' | 'teacher' | 'guardian' | 'student';
export type Language = 'bn' | 'en';
export type Theme = 'light' | 'dark';

export type SchoolTypeCode =
  | 'KINDERGARTEN'
  | 'MADRASA'
  | 'PRIMARY'
  | 'SECONDARY'
  | 'PRIMARY_SECONDARY'
  | 'HIGHER_SECONDARY'
  | 'OTHER';

export type RecordStatus =
  | 'active'
  | 'pending'
  | 'under_review'
  | 'revision_requested'
  | 'approved'
  | 'verified'
  | 'rejected'
  | 'suspended'
  | 'deactivated'
  | 'disabled'
  | 'archived';

export type ApprovalStatus =
  | 'pending'
  | 'under_review'
  | 'revision_requested'
  | 'approved'
  | 'rejected';

export type VerificationStatus =
  | 'unverified'
  | 'pending'
  | 'verified'
  | 'flagged';

export type VerificationCategoryId =
  | 'school'
  | 'teacher'
  | 'student'
  | 'document'
  | 'address_location'
  | 'id_check'
  | 'duplicate_check'
  | 'critical_info';

export type AdminReviewerRole =
  | 'Super Central Admin'
  | 'Verification Officer'
  | 'Approval Officer'
  | 'Audit Officer';

export type GovernanceEntity = 'school' | 'teacher' | 'student' | 'verification';
export type GovernanceAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'verify'
  | 'approve'
  | 'transfer'
  | 'suspend'
  | 'deactivate'
  | 'reissue_id'
  | 'delete_archive'
  | 'restore'
  | 'notice'
  | 'activity_history'
  | 'reports';

export type PermissionKey = `${GovernanceEntity}:${GovernanceAction}`;
export type RolePermissionMatrix = Record<AdminReviewerRole, Record<PermissionKey, boolean>>;

export type SchoolCategory =
  | 'Government'
  | 'Private'
  | 'MPO'
  | 'Kindergarten'
  | 'Madrasa'
  | 'NGO';

export type AddressSource = 'AUTOMATIC' | 'MANUAL';
export type AddressAreaMode = 'rural' | 'city_corporation' | 'paurashava';
export type BdLocationType =
  | 'division'
  | 'district'
  | 'upazila'
  | 'union'
  | 'village'
  | 'city_corporation'
  | 'metro_thana'
  | 'paurashava'
  | 'ward';

export interface LocationNode {
  id: string;
  parentId: string | null;
  nameBn: string;
  nameEn: string;
  isActive: boolean;
  locationType?: BdLocationType;
  officialCode?: string;
  divisionId?: string;
  districtId?: string | null;
  upazilaId?: string | null;
  unionId?: string | null;
  cityId?: string | null;
  wardId?: string | null;
  postcode?: string;
  lat?: number;
  lon?: number;
  areaSqkm?: number;
  source?: string;
  sourceYear?: number;
  verificationStatus?: 'verified' | 'unverified';
  verificationNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BdPostcodeRecord {
  id: string;
  postcode: string;
  post_office: string;
  thana?: string;
  division_id: string;
  district_id: string;
  upazila_id: string | null;
  city_id: string | null;
  lat?: number;
  lon?: number;
}

export interface LocationValidationAuditReport {
  generated_at: string;
  pipeline_version: string;
  reference_standard: string;
  sources: Array<{
    name: string;
    url: string;
    status: 'fetched' | 'cached_fallback' | 'unavailable';
    sha256?: string;
  }>;
  reference_counts: {
    divisions: number;
    districts: number;
    upazilas: number;
    unions_bbs_2024_dec: number;
    city_corporations: number;
  };
  actual_counts: {
    divisions: number;
    districts: number;
    upazilas: number;
    unions_total: number;
    unions_verified_bbs: number;
    unions_legacy_unmatched: number;
    city_corporations: number;
    paurashavas: number;
    metro_thanas: number;
    wards: number;
    villages_and_areas: number;
    postcodes: number;
  };
  verification_breakdown: {
    verified_total: number;
    unverified_total: number;
    missing_bn_label_count: number;
    duplicate_id_count: number;
    duplicate_official_code_count: number;
    orphan_parent_count: number;
    encoding_error_count: number;
  };
  coverage_gaps: {
    unions_delta_vs_bbs_2024: number;
    unions_without_bangla_label: number;
    unions_without_verified_villages: number;
    villages_without_bangla_label: number;
    notes: string[];
    affected_divisions_summary: Array<{
      division_id: string;
      division_name_en: string;
      division_name_bn: string;
      districts: number;
      upazilas: number;
      unions_verified: number;
      unions_unverified: number;
      cities_and_paurashavas: number;
      wards: number;
      villages: number;
      unions_without_villages: number;
    }>;
  };
  issues_sample: Array<{
    code: string;
    severity: 'info' | 'warning' | 'error';
    level: string;
    message: string;
  }>;
}

export interface LocationSyncHistoryEntry {
  id: string;
  timestamp?: string;
  syncedAt?: string;
  actor?: string;
  actorUid?: string;
  actorEmail?: string;
  action?: 'pipeline_refresh' | 'firestore_batch_import' | 'backup_export' | 'manual_override';
  mode?: 'full_batch_sync' | 'resume_batch_sync' | 'pipeline_refresh' | 'backup_export' | 'manual_override';
  pipelineVersion?: string;
  status?: 'completed' | 'error' | 'paused' | 'partial';
  summary?: string;
  note?: string;
  counts?: Record<string, number>;
}

export interface LocationSyncMetaRecord {
  id: string;
  version: string;
  source: string;
  sourceYear: number;
  lastSyncedAt: string;
  lastSyncedBy: string;
  counts: Record<string, number>;
  firestoreCounts?: Record<string, number>;
  history?: LocationSyncHistoryEntry[];
}

export interface BdLocationDatabase {
  divisions: LocationNode[];
  districts: LocationNode[];
  upazilas: LocationNode[];
  unions: LocationNode[];
  villages: LocationNode[];
  cities: LocationNode[];
  wards: LocationNode[];
}

export type LocationLevelKey = keyof BdLocationDatabase;

export interface BdLocationDatasetBundle {
  db: BdLocationDatabase;
  postcodes: BdPostcodeRecord[];
  auditReport: LocationValidationAuditReport | null;
  loadedSource: 'static_seed' | 'official_json' | 'indexeddb_cache' | 'firestore_merged';
  loadedAt: string;
}

export interface AddressSelection {
  addressSource: AddressSource;
  areaMode?: AddressAreaMode;
  divisionId: string;
  districtId: string;
  upazilaId: string;
  unionId: string;
  villageId: string;
  cityCorporationId?: string;
  cityCorporationName?: string;
  metroThanaId?: string;
  metroThanaName?: string;
  paurashavaId?: string;
  paurashavaName?: string;
  wardId?: string;
  wardName?: string;
  postcode?: string;
  divisionName: string;
  districtName: string;
  upazilaName: string;
  unionName: string;
  villageName: string;
  fullAddress: string;
}

export interface SchoolApprovalHistoryItem {
  id: string;
  date: string;
  actor: string;
  action: string;
  fromStatus: string;
  toStatus: string;
  note?: string;
}

export interface SchoolInspectionRecord {
  id: string;
  date: string;
  inspectorName: string;
  findings: string;
  recommendation: 'recommend_approval' | 'revision_needed' | 'flag_issue';
  reportRef?: string;
}

export interface SchoolApplicationRecord {
  id: string;
  type: string;
  submittedDate: string;
  status: string;
  summary: string;
}

export interface SchoolSuspensionDetails {
  reason: string;
  startDate: string;
  expectedResumeDate: string;
  reactivationRequested?: boolean;
  reactivationNote?: string;
}

export interface SchoolDeactivationRecord {
  reason: string;
  evidenceDoc: string;
  inspectionReportRef: string;
  studentTransferDone: boolean;
  staffAdjustmentDone: boolean;
  assetDisposalDone: boolean;
  finalApprovalBy: string;
  finalApprovalDate: string;
  note?: string;
}

export interface SchoolAdminMember {
  id: string;
  name: string;
  username: string;
  email: string;
  mobile: string;
  roleType: 'Primary Admin' | 'Acting / Temporary Admin';
  invitationStatus: 'Accepted' | 'Invited';
  permissions: string[];
  status: 'active' | 'removed';
  assignedAt: string;
}

export interface SchoolAdminHandoverRecord {
  id: string;
  date: string;
  previousAdminName: string;
  newAdminName: string;
  actionType: 'Appointed' | 'Replaced' | 'Acting Assigned' | 'Removed' | 'Permissions Updated';
  handoverNote: string;
  recordedBy: string;
}

export interface SchoolRecord {
  id: string;
  schoolPublicId?: string;
  registrationId?: string;
  code: string;
  eiin: string;
  nameBn: string;
  nameEn: string;
  schoolType: SchoolTypeCode;
  customSchoolType?: string;
  category?: SchoolCategory;
  educationLevel?: string;
  establishedYear?: string;
  mobile: string;
  email: string;
  cluster: string;
  division: string;
  district: string;
  upazila: string;
  union: string;
  village: string;
  divisionId?: string;
  districtId?: string;
  upazilaId?: string;
  unionId?: string;
  villageId?: string;
  fullAddress: string;
  gpsLat?: string;
  gpsLng?: string;
  addressSource: AddressSource;
  addressVerified?: boolean;
  headTeacher: string;
  headTeacherMobile?: string;
  adminUsername: string;
  studentCount: number;
  teacherCount: number;
  classRange: string;
  approvedClasses: string[];
  academicYear: string;
  status: RecordStatus;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  verificationNote?: string;
  approvalStatus?: ApprovalStatus;
  registrationDate?: string;
  registrationMethod: 'ONLINE' | 'MANUAL';
  documents: string[];
  verifiedDate: string;
  attendanceRate: number;
  revisionNote?: string;
  suspensionDetails?: SchoolSuspensionDetails;
  deactivationDetails?: SchoolDeactivationRecord;
  schoolAdmins?: SchoolAdminMember[];
  handoverHistory?: SchoolAdminHandoverRecord[];
  approvalHistory?: SchoolApprovalHistoryItem[];
  inspectionHistory?: SchoolInspectionRecord[];
  previousApplications?: SchoolApplicationRecord[];
  resultPublishAllowed?: boolean;
  coverImageUrl?: string;
  logoUrl?: string;
  loginPassword?: string;
  headTeacherPhotoUrl?: string;
  headTeacherGender?: 'Male' | 'Female' | 'Other';
  uniqueIdCode?: string;
  ownerUid?: string;
  schoolConfig?: {
    schoolStartTime: string;
    schoolEndTime: string;
    workingDays: string[];
    holidayCalendarSummary: string;
    gradingScaleMode: 'NCTB Primary (A+ to F)' | 'Percentage Standard';
    passMarkPct: number;
    lateGraceMinutes: number;
    minAttendanceAlertPct: number;
    defaultClassList: string;
    defaultSections: string;
    roomsList: string;
  };
}

export interface ApprovalRequest {
  id: string;
  type: 'school' | 'teacher' | 'student' | 'guardian' | 'academic' | 'tc';
  verificationCategory?: VerificationCategoryId;
  typeLabelBn: string;
  typeLabelEn: string;
  applicantName: string;
  schoolName: string;
  schoolId: string;
  targetEntityId?: string;
  schoolType?: SchoolTypeCode;
  addressSource?: AddressSource;
  submittedAt: string;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
  status: 'pending' | 'under_review' | 'revision_requested' | 'approved' | 'verified' | 'rejected' | 'suspended';
  priority: 'normal' | 'urgent';
  details: string;
}

export interface AuditLogEntry {
  id: string;
  who: string;
  role: Role;
  when: string;
  what: string;
  targetName: string;
  schoolId?: string;
  teacherId?: string;
  studentId?: string;
  requestId: string;
  oldValue: string;
  newValue: string;
  reason?: string;
}

export interface AdminAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  mobile: string;
  accessLevel: 'Super Central Admin' | 'Regional Reviewer' | 'Audit Officer';
  isMainOwner?: boolean;
  permissions?: string[];
  status: 'active' | 'suspended';
  lastLogin: string;
  twoFactorEnabled: boolean;
  photoUrl?: string;
  coverImageUrl?: string;
  uniqueIdCode?: string;
  gender?: 'Male' | 'Female' | 'Other';
}

export interface ContactAdminMessage {
  id: string;
  senderName: string;
  senderRole: Role | 'guest';
  senderSchoolId?: string;
  senderContact: string;
  subject: string;
  message: string;
  createdAt: string;
  status: 'Pending' | 'Reviewed' | 'Replied';
  replyNote?: string;
}

export type StudentStatus =
  | 'active'
  | 'pending'
  | 'under_review'
  | 'rejected'
  | 'suspended'
  | 'deactivated'
  | 'archived'
  | 'withdrawn'
  | 'repeated';

export interface StudentDocument {
  id: string;
  name: string;
  type: 'birth_cert' | 'photo' | 'transfer_cert' | 'guardian_nid' | 'other';
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  docRef?: string;
}

export interface StudentApprovalHistoryItem {
  id: string;
  date: string;
  actor: string;
  category:
    | 'new_registration'
    | 'document_verification'
    | 'important_profile_change'
    | 'school_transfer'
    | 'profile_edit'
    | 'status_change'
    | 'notice'
    | 'verification';
  actionTitleBn: string;
  actionTitleEn: string;
  fromValue: string;
  toValue: string;
  decision: 'approved' | 'rejected' | 'pending' | 'under_review' | 'completed' | 'verified' | 'flagged';
  note?: string;
}

export type StudentRequestCategory =
  | 'new_registration'
  | 'important_profile_change'
  | 'school_transfer';

export type StudentImportantFieldKey =
  | 'nameBn'
  | 'nameEn'
  | 'dob'
  | 'birthRegNo'
  | 'fatherName'
  | 'motherName'
  | 'className'
  | 'guardianMobile'
  | 'bloodGroup';

export interface StudentChangeRequest {
  id: string;
  studentId: string;
  permanentId: string;
  studentNameBn: string;
  schoolId: string;
  schoolNameBn: string;
  category: StudentRequestCategory;
  titleBn: string;
  titleEn: string;
  requestedBy: string;
  requestedByRole: 'student' | 'school_admin' | 'teacher' | 'guardian';
  submittedAt: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected';
  fieldKey?: StudentImportantFieldKey;
  currentValue: string;
  proposedValue: string;
  targetSchoolId?: string;
  targetSchoolNameBn?: string;
  reason: string;
}

export interface StudentRecord {
  id: string;
  permanentId: string;
  activationCode: string;
  activated?: boolean;
  guardianLinkCode: string;
  schoolId: string;
  schoolNameBn: string;
  previousSchools?: string[];
  nameBn: string;
  nameEn: string;
  dob: string;
  birthRegNo: string;
  gender: 'Male' | 'Female';
  fatherName: string;
  motherName: string;
  guardianMobile: string;
  emergencyContact?: string;
  address?: string;
  bloodGroup: string;
  className: string;
  section: string;
  roll: number;
  status: StudentStatus;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  verifiedDate?: string;
  verificationNote?: string;
  approvalStatus?: ApprovalStatus;
  attendancePct: number;
  heightCm: number;
  weightKg: number;
  gpa?: string;
  examResultLabel?: string;
  academicSummary?: string;
  stipendStatus: 'approved' | 'pending' | 'not_applied';
  photoUrl?: string;
  digitalIdSerial?: string;
  lastIdIssuedAt?: string;
  reissuedIdCount?: number;
  admissionHistory: string[];
  documents?: StudentDocument[];
  approvalHistory?: StudentApprovalHistoryItem[];
  suspensionReason?: string;
  deactivationReason?: string;
  guardianUserId?: string;
  academicYear?: string;
  admissionDate?: string;
  fatherNameEn?: string;
  motherNameEn?: string;
  guardianRelation?: string;
  guardianNid?: string;
  presentAddress?: AddressSelection;
  permanentAddress?: AddressSelection;
  previousSchoolInfo?: {
    notApplicable: boolean;
    schoolName?: string;
    lastClass?: string;
    tcNumber?: string;
    leavingYear?: string;
  };
  admittedByTeacherId?: string;
  admittedByTeacherName?: string;
  qrPayload?: string;
  username?: string;
  uniqueIdCode?: string;
  enrollmentStatus?: 'active' | 'promoted' | 'released';
  academicSnapshots?: StudentYearSnapshot[];
}

export interface StudentEnrollmentRecord {
  id: string;
  studentId: string;
  schoolId: string;
  academicYear: string;
  className: string;
  section: string;
  roll: number;
  status: 'active' | 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'promoted' | 'released';
  admissionType?: 'new' | 'transfer_in' | 'promotion';
  gender?: 'Male' | 'Female' | 'Other';
  isCurrent?: boolean;
  previousClassName?: string;
  previousSection?: string;
  withdrawnAt?: string;
  releasedAt?: string;
  admittedByRole: Role;
  admittedByTeacherId?: string;
  admittedByName?: string;
  enrolledAt: string;
  updatedAt?: string;
}

export type TeacherStatus =
  | 'active'
  | 'pending'
  | 'under_review'
  | 'rejected'
  | 'suspended'
  | 'deactivated'
  | 'archived'
  | 'transferred';

export type TeacherApprovalCategory =
  | 'new_registration'
  | 'school_change'
  | 'designation_change'
  | 'subject_change'
  | 'important_info_change'
  | 'appointment_approval'
  | 'promotion_approval'
  | 'transfer_approval'
  | 'leave_absence_approval'
  | 'duty_change'
  | 'workplace_branch_change'
  | 'class_subject_allocation'
  | 'joining_date_correction'
  | 'suspend_or_reinstate'
  | 'profile_reactivation'
  | 'retirement_approval'
  | 'other_school_joining'
  | 'school_admin_role_change';

export interface TeacherApprovalHistoryItem {
  id: string;
  date: string;
  actor: string;
  category: TeacherApprovalCategory | 'status_change' | 'notice' | 'visit' | 'verification';
  actionTitleBn: string;
  actionTitleEn: string;
  fromValue: string;
  toValue: string;
  decision: 'approved' | 'rejected' | 'pending' | 'under_review' | 'completed' | 'verified' | 'flagged';
  note?: string;
}

export interface TeacherChangeRequest {
  id: string;
  teacherId: string;
  teacherCode: string;
  teacherNameBn: string;
  schoolId: string;
  schoolNameBn: string;
  category: TeacherApprovalCategory;
  titleBn: string;
  titleEn: string;
  requestedBy: string;
  submittedAt: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected';
  currentValue: string;
  proposedValue: string;
  targetSchoolId?: string;
  targetSchoolNameBn?: string;
  newDesignation?: string;
  newSubjects?: string[];
  newAssignedClasses?: string[];
  newJoiningDate?: string;
  newBranch?: string;
  newDuty?: string;
  leaveRange?: string;
  reason: string;
}

export interface TeacherRecord {
  id: string;
  teacherCode: string;
  schoolId: string;
  schoolNameBn: string;
  branchName?: string;
  nameBn: string;
  nameEn: string;
  designation: string;
  qualification: string;
  joiningDate: string;
  subjects: string[];
  assignedClasses: string[];
  mobile: string;
  email?: string;
  nidNumber?: string;
  status: TeacherStatus;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  verifiedDate?: string;
  verificationNote?: string;
  approvalStatus?: ApprovalStatus;
  photoUrl?: string;
  coverImageUrl?: string;
  reissuedIdCount?: number;
  lastIdIssuedAt?: string;
  performanceScore: number;
  specialDuty?: string;
  leaveStatus?: string;
  retirementDate?: string;
  isSchoolAdmin?: boolean;
  suspensionReason?: string;
  deactivationReason?: string;
  documents?: string[];
  transferHistory?: string[];
  activityHistory?: string[];
  approvalHistory?: TeacherApprovalHistoryItem[];
  // Part A Personal Info
  dob?: string;
  gender?: 'Male' | 'Female' | 'Other';
  nationality?: string;
  presentAddress?: string;
  permanentAddress?: string;
  // Part B Professional Info (post-login editable)
  academicDegree?: string;
  subjectMajor?: string;
  training?: string;
  experienceYears?: number;
  previousInstitution?: string;
  employmentStatus?: 'Active' | 'On Leave' | 'Suspended' | 'Inactive' | 'Resigned';
  teacherType?: 'Permanent' | 'Contract' | 'Part-time' | 'Substitute';
  globalVerificationStatus?: 'pending' | 'under_review' | 'verified' | 'active' | 'suspended' | 'inactive' | 'deactivated';
  partBCompleted?: boolean;
  username?: string;
  uniqueIdCode?: string;
  ownerUid?: string;
}

export interface TeacherSchoolPermissions {
  addStudent: boolean;
  createNotice: boolean;
  generateDocs: boolean;
  takeAttendance: boolean;
}

export interface TeacherSchoolAssignment {
  id: string;
  teacherId: string;
  teacherCode: string;
  schoolId: string;
  schoolNameBn: string;
  designation: string;
  joiningDate: string;
  department: string;
  assignedClasses: string[];
  assignedSubjects: string[];
  sections: string[];
  room: string;
  classSchedule?: string;
  employmentStatus: 'Active' | 'On Leave' | 'Suspended' | 'Inactive' | 'Resigned';
  approvalStatus: 'pending' | 'approved' | 'rejected';
  appliedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  permissions: TeacherSchoolPermissions;
}

export type SubstituteReason =
  | 'Teacher Absent'
  | 'Emergency'
  | 'Room Unavailable'
  | 'Special Event'
  | 'Exam'
  | 'Administrative Reason'
  | 'Other';

export interface ClassSessionRecord {
  sessionId: string;
  slotId: string;
  date: string;
  startedAt: string;
  endedAt?: string;
  autoAttendanceCount: number;
  autoAttendanceTotal: number;
  presentStudentIds: string[];
  lessonId?: string;
  lessonTopic: string;
  learningObjective: string;
  classworkSummary: string;
  teachingActivity: string;
  teacherPrivateNotes: string;
  homeworkSummary: string;
}

export interface RoutineSlot {
  id: string;
  schoolId?: string;
  dayOfWeek?: string;
  period: number;
  timeRange: string;
  endsAt?: string;
  className: string;
  section: string;
  subjectBn: string;
  subjectEn: string;
  teacherId: string;
  teacherName: string;
  room: string;
  status: 'pending' | 'in_progress' | 'homework_pending' | 'completed' | 'sub_requested' | 'cancelled';
  startedAt?: string;
  lessonTopic?: string;
  homeworkText?: string;
  substituteTeacher?: string;
  substituteTeacherId?: string;
  substituteReason?: string;
  substitutePermissionId?: string;
  cancelledReason?: string;
  cancelledRemarks?: string;
  durationMins?: number;
  session?: ClassSessionRecord;
}

export interface KioskScanEvent {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  roll: number;
  scanTime: string;
  type: 'entry' | 'exit';
  attendanceState: 'present' | 'late';
  schoolId?: string;
  dateIso?: string;
  source?: 'auto_camera' | 'manual_teacher' | 'kiosk';
  guardianNotified?: boolean;
}

export interface StudentAttendanceHistoryEntry {
  id: string;
  studentId: string;
  schoolId: string;
  dateIso: string;
  status: 'present' | 'late' | 'absent';
  scanTime?: string;
  exitTime?: string;
  source: 'auto_camera' | 'manual_teacher' | 'kiosk';
  guardianNotified?: boolean;
  exitNotified?: boolean;
}

export type ExamCategoryType =
  | 'term_1'
  | 'term_2'
  | 'term_3_annual'
  | 'class_test'
  | 'model_test'
  | 'weekly_test'
  | 'monthly_test'
  | 'custom';

export interface ExamMarkEntry {
  studentId: string;
  studentName: string;
  roll: number;
  className?: string;
  subjectBn: string;
  subjectEn: string;
  written: number;
  mcq?: number;
  oral: number;
  continuous: number;
  fullMarks: number;
  passMarks: number;
  previousTotal?: number;
  absent?: boolean;
  markStatus?: 'present' | 'absent' | 'exempted' | 'not_applicable';
  remarks?: string;
}

export interface ExamRecord {
  id: string;
  schoolId?: string;
  academicYear?: string;
  titleBn: string;
  titleEn: string;
  className: string;
  section?: string;
  dateRange: string;
  status: 'draft' | 'finalized' | 'scheduled' | 'marks_entry' | 'published' | 'held';
  finalizedAt?: string;
  finalizedBy?: string;
  publishedAt?: string;
  previousExamId?: string;
  examCategory?: ExamCategoryType;
  isCentralControlled?: boolean;
  centralApproved?: boolean;
  centralPublished?: boolean;
  subjectBn?: string;
  subjectEn?: string;
  examDate?: string;
  startTime?: string;
  durationMins?: number;
  fullMarks?: number;
  instructionsBn?: string;
  instructionsEn?: string;
  createdByRole?: Role;
  createdByName?: string;
  createdByTeacherId?: string;
  participantStudentIds?: string[];
  subjectSubmissions?: SubjectResultSubmission[];
  entries: ExamMarkEntry[];
}

export interface FeeRecord {
  id: string;
  receiptNo: string;
  studentId: string;
  studentName: string;
  className: string;
  categoryBn: string;
  categoryEn: string;
  month: string;
  totalAmount: number;
  paidAmount: number;
  method: 'Cash' | 'bKash' | 'Nagad' | 'Bank' | 'Unpaid';
  transactionRef: string;
  paidDate: string;
  schoolId?: string;
}

export type NoticeTypeCategory = 'central' | 'school' | 'teacher' | 'student' | 'emergency';
export type NoticeLifecycleStatus = 'Draft' | 'Scheduled' | 'Published' | 'Edited' | 'Expired' | 'Cancelled';
export type NoticeAudienceGroup =
  | 'all'
  | 'teachers'
  | 'students'
  | 'guardians'
  | 'class_group'
  | 'specific_users'
  | 'specific_section'
  | 'specific_teacher'
  | 'specific_student'
  | 'school_staff'
  | 'selected_groups';

export interface NoticeImageAttachment {
  id: string;
  dataUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface NoticeHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  action:
    | 'Created'
    | 'Scheduled'
    | 'Published'
    | 'Edited'
    | 'Expired'
    | 'Cancelled'
    | 'Image Added'
    | 'Image Removed'
    | 'Image Replaced';
  summary: string;
}

export interface NoticeItem {
  id: string;
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  category: 'central' | 'exam' | 'holiday' | 'meeting' | 'event' | 'general';
  audience: 'all' | 'teachers' | 'guardians' | 'students';
  date: string;
  schoolId?: string;
  author: string;
  authorRole?: Role;
  authorId?: string;
  noticeType?: NoticeTypeCategory;
  status?: NoticeLifecycleStatus;
  audienceGroup?: NoticeAudienceGroup;
  targetClassNames?: string[];
  targetSections?: string[];
  targetUserIds?: string[];
  targetUserNames?: string[];
  images?: NoticeImageAttachment[];
  allowImageDownload?: boolean;
  scheduledAt?: string;
  expiresAt?: string;
  validityLabel?: string;
  isEmergency?: boolean;
  readByUserIds?: string[];
  history?: NoticeHistoryEntry[];
}

export type NotificationCategory =
  | 'notice'
  | 'academic'
  | 'exam_result'
  | 'routine'
  | 'message'
  | 'account'
  | 'system'
  | 'emergency';

export type NotificationPriority = 'normal' | 'important' | 'emergency';

export interface NotificationPreferences {
  notice: boolean;
  academic: boolean;
  exam_result: boolean;
  routine: boolean;
  message: boolean;
  account: boolean;
  system: boolean;
  emergency: boolean;
}

export interface NotificationItem {
  id: string;
  titleBn: string;
  titleEn: string;
  messageBn: string;
  messageEn: string;
  time: string;
  read: boolean;
  type: 'info' | 'warning' | 'success' | 'alert';
  roleTarget: Role | 'all';
  schoolId?: string;
  teacherId?: string;
  studentId?: string;
  category?: NotificationCategory;
  priority?: NotificationPriority;
  isPinned?: boolean;
  createdAtIso?: string;
  dateLabel?: string;
  targetTab?: string;
  targetAcademicModule?: AcademicModuleId;
  targetNoticeId?: string;
  targetExamId?: string;
  targetStudentId?: string;
}

export interface AssignmentItem {
  id: string;
  studentId: string;
  schoolId?: string;
  titleBn: string;
  titleEn: string;
  subjectBn: string;
  subjectEn: string;
  className?: string;
  dueDate: string;
  status: 'pending' | 'submitted' | 'late';
  isHomework?: boolean;
  score?: number;
  maxScore?: number;
  feedback?: string;
}

export interface LeaveRequestItem {
  id: string;
  schoolId?: string;
  studentId: string;
  studentName: string;
  reasonType: string;
  dateRange: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: string;
  updatedAt?: string;
}

export interface TeacherMessageItem {
  id: string;
  schoolId?: string;
  studentId: string;
  sender: 'guardian' | 'teacher';
  senderName: string;
  text: string;
  time: string;
  createdAt?: string;
}

// === Comprehensive Academic Management Types ===

export type AcademicModuleId =
  | 'academic_dashboard'
  | 'academic_year'
  | 'academic_calendar'
  | 'class_management'
  | 'subject_management'
  | 'teacher_assignment'
  | 'class_routine'
  | 'live_class_monitor'
  | 'todays_lessons'
  | 'curriculum'
  | 'syllabus'
  | 'lesson_management'
  | 'lesson_plan'
  | 'study_materials'
  | 'classwork'
  | 'homework'
  | 'assignment'
  | 'activity'
  | 'class_test'
  | 'question_bank'
  | 'question_paper'
  | 'exam'
  | 'exam_schedule'
  | 'continuous_assessment'
  | 'marks_entry'
  | 'grading_scheme'
  | 'result'
  | 'merit_ranking'
  | 'student_progress'
  | 'certificates'
  | 'learning_outcome'
  | 'remedial_class'
  | 'enrichment_learning'
  | 'project_management'
  | 'presentation_viva'
  | 'academic_promotion'
  | 'academic_reports';

export interface AcademicTermRecord {
  id: string;
  nameBn: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  status: 'completed' | 'active' | 'upcoming';
}

export interface AcademicYearRecord {
  id: string;
  yearLabel: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isArchived: boolean;
  terms: AcademicTermRecord[];
  passRatePct: number;
  avgAttendancePct: number;
}

export type AcademicCalendarEventType =
  | 'academic_year'
  | 'term_semester'
  | 'class_start'
  | 'class_end'
  | 'exam'
  | 'holiday'
  | 'result_publication'
  | 'assignment_deadline'
  | 'school_event'
  | 'assessment_date';

export interface AcademicCalendarEvent {
  id: string;
  academicYearId: string;
  date: string;
  endDate?: string;
  type: AcademicCalendarEventType;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
}

export interface ClassSectionRoomConfig {
  id: string;
  schoolId?: string;
  className: string;
  section: string;
  groupName?: string;
  groups?: ClassStreamGroup[];
  institutionType?: SchoolSetupType;
  academicYear?: string;
  orderIndex?: number;
  status?: 'active' | 'archived';
  roomNo: string;
  capacity: number;
  enrolledCount: number;
  classTeacherId: string;
  classTeacherName: string;
}

export interface AcademicSubjectConfig {
  id: string;
  schoolId?: string;
  code: string;
  nameBn: string;
  nameEn: string;
  className?: string;
  classRange: string;
  institutionType?: SchoolSetupType;
  academicYear?: string;
  category?: string;
  isOptional?: boolean;
  status?: 'active' | 'archived';
  weeklyPeriods: number;
  fullMarks: number;
  passMarks: number;
  type: 'Compulsory' | 'Elective' | 'Co-Curricular' | 'Optional';
}

export interface TeacherSubjectAssignment {
  id: string;
  schoolId?: string;
  academicYear: string;
  teacherId: string;
  teacherName: string;
  subjectCode: string;
  subjectBn: string;
  subjectEn: string;
  className: string;
  section: string;
  weeklyPeriods: number;
  room: string;
  assignedBy: string;
  assignedDate: string;
}

export interface TeacherAttendanceLog {
  id: string;
  teacherId: string;
  date: string;
  status: 'present' | 'late' | 'leave' | 'not_checked_in';
  checkInTime?: string;
  checkOutTime?: string;
  note?: string;
}

export interface ClassworkStudentStatus {
  studentId: string;
  studentName: string;
  roll: number;
  status: 'completed' | 'pending' | 'not_submitted';
  score?: number;
  feedback?: string;
}

export interface ClassworkItem {
  id: string;
  schoolId?: string;
  date: string;
  className: string;
  section: string;
  subjectBn: string;
  subjectEn: string;
  teacherId: string;
  teacherName: string;
  titleBn: string;
  titleEn: string;
  topic: string;
  studentStatuses: ClassworkStudentStatus[];
}

export interface CurriculumUnit {
  id: string;
  subjectBn: string;
  subjectEn: string;
  className: string;
  totalChapters: number;
  completedChapters: number;
  syllabusTitleBn: string;
  learningOutcomesBn: string;
  targetMonth: string;
}

export interface LessonPlanItem {
  id: string;
  className: string;
  subjectBn: string;
  subjectEn: string;
  teacherId: string;
  teacherName: string;
  chapterTitle: string;
  lessonTopic: string;
  learningObjective: string;
  teachingMethod: string;
  durationMins: number;
  status: 'planned' | 'taught' | 'reviewed';
}

export interface StudyMaterialItem {
  id: string;
  titleBn: string;
  titleEn: string;
  className: string;
  subjectBn: string;
  subjectEn: string;
  materialType: 'PDF Note' | 'Worksheet' | 'Video Lesson' | 'Slide Deck';
  uploadedBy: string;
  uploadedDate: string;
}

export interface ClassTestQuizItem {
  id: string;
  titleBn: string;
  titleEn: string;
  className: string;
  subjectBn: string;
  subjectEn: string;
  date: string;
  totalMarks: number;
  avgScore: number;
  status: 'scheduled' | 'completed';
}

export interface QuestionBankItem {
  id: string;
  className: string;
  subjectBn: string;
  subjectEn: string;
  chapter: string;
  questionType: 'MCQ' | 'CQ / Written' | 'Short Answer';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questionText: string;
  marks: number;
}

export interface ExamScheduleItem {
  id: string;
  examTitleBn: string;
  className: string;
  subjectBn: string;
  subjectEn: string;
  date: string;
  timeRange: string;
  room: string;
  invigilator: string;
}

export interface GradingRuleItem {
  id: string;
  minPercent: number;
  maxPercent: number;
  letterGrade: string;
  gradePoint: number;
  remarkBn: string;
  remarkEn: string;
}

export interface ExtraAcademicItem {
  id: string;
  category: 'activity' | 'remedial' | 'enrichment' | 'project' | 'viva' | 'competency';
  className: string;
  subjectBn: string;
  titleBn: string;
  titleEn: string;
  participantInfo: string;
  scheduleOrDue: string;
  status: 'active' | 'completed' | 'upcoming';
}

export interface SubstitutePermissionRecord {
  id: string;
  schoolId: string;
  slotId: string;
  className: string;
  section: string;
  subjectBn: string;
  subjectEn: string;
  ownerTeacherId: string;
  ownerTeacherName: string;
  substituteTeacherId: string;
  substituteTeacherName: string;
  date: string;
  timeRange: string;
  reason: string;
  durationDays: number;
  status: 'pending_admin' | 'approved' | 'revoked';
  createdAt: string;
  reviewedBy?: string;
}

export type DailyLessonStatus = 'pending' | 'completed' | 'submitted' | 'overdue';

export interface DailyLessonHomeworkItem {
  id: string;
  schoolId: string;
  academicYear: string;
  date: string;
  className: string;
  section: string;
  subjectBn: string;
  subjectEn: string;
  teacherId: string;
  teacherName: string;
  lessonTitleBn: string;
  lessonTitleEn: string;
  homeworkTextBn: string;
  homeworkTextEn: string;
  dueDate: string;
  attachmentLabel?: string;
  status: 'published' | 'draft';
  studentStates: Record<string, DailyLessonStatus>;
}

export interface SubjectResultSubmission {
  id: string;
  schoolId: string;
  academicYear: string;
  examId: string;
  className: string;
  subjectBn: string;
  subjectEn: string;
  teacherId: string;
  teacherName: string;
  status: 'pending' | 'submitted' | 'correction_requested' | 'verified';
  submittedAt?: string;
  verifiedBy?: string;
  correctionNote?: string;
}

export interface ResultAuditEntry {
  id: string;
  schoolId: string;
  examId: string;
  className: string;
  subjectEn: string;
  actorName: string;
  actorRole: Role;
  action:
    | 'marks_entered'
    | 'submitted'
    | 'correction_requested'
    | 'verified'
    | 'published'
    | 'unpublished'
    | 'central_locked'
    | 'central_unlocked';
  timestamp: string;
  note?: string;
}

export interface TeacherDailyTaskItem {
  id: string;
  titleBn: string;
  titleEn: string;
  type: 'checkin' | 'class' | 'homework' | 'marks' | 'report';
  status: 'pending' | 'in_progress' | 'completed';
  slotId?: string;
}

export interface TeacherPerformanceMetrics {
  teacherId: string;
  attendancePct: number;
  onTimeStartPct: number;
  classCompletionPct: number;
  homeworkSubmissionPct: number;
  adminEvaluationPct: number;
  overallScorePct: number;
}

export interface GlobalAcademicSearchResult {
  id: string;
  category: 'student' | 'result' | 'assignment' | 'routine' | 'lesson' | 'teacher_assignment' | 'report';
  title: string;
  subtitle: string;
  targetRoleTab?: string;
  targetModule?: AcademicModuleId;
  contextClass?: string;
  contextSubjectEn?: string;
  studentId?: string;
}

export interface AcademicFavoriteItem {
  id: string;
  moduleId: AcademicModuleId;
  labelBn: string;
  labelEn: string;
}

export type AcademicCancelClassReason =
  | 'Teacher Unavailable'
  | 'Emergency'
  | 'Student Issue'
  | 'Technical Problem'
  | 'School Activity'
  | 'Other';

export type AcademicRecordCategory =
  | 'standard'
  | 'result'
  | 'marks'
  | 'exam'
  | 'attendance'
  | 'document';

export type AcademicSecondaryAction =
  | 'change'
  | 'replace'
  | 'duplicate'
  | 'suspend'
  | 'approve'
  | 'cancel'
  | 'lock'
  | 'unlock'
  | 'correction_request'
  | 'void'
  | 'archive'
  | 'history'
  | 'download'
  | 'print'
  | 'delete';

// === Master Routine Management System Types ===

export type RoutineType = 'weekly' | 'monthly' | 'annual';
export type RoutineStatus = 'Draft' | 'Published' | 'Active' | 'Expired' | 'Archived';

export interface RoutineDayConfig {
  id: string;
  nameBn: string;
  nameEn: string;
  shortCode: string;
  order: number;
  isActive: boolean;
}

export interface RoutinePeriodConfig {
  id: string;
  periodNumber: number;
  nameBn: string;
  nameEn: string;
  startTime: string; // HH:MM (24h, e.g. "09:30")
  endTime: string;   // HH:MM (24h, e.g. "10:15")
  durationMins: number;
}

export interface RoutineCellSchedule {
  id: string;
  dayId: string;
  periodId: string;
  className: string;
  section: string;
  subjectBn: string;
  subjectEn: string;
  teacherId: string;
  teacherName: string;
  room: string;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  note?: string;
}

export interface RoutineVersionSnapshot {
  versionNumber: number;
  savedAt: string;
  savedBy: string;
  status: RoutineStatus;
  summaryNote: string;
  days: RoutineDayConfig[];
  periods: RoutinePeriodConfig[];
  schedules: RoutineCellSchedule[];
}

export interface MasterRoutineRecord {
  id: string;
  schoolId: string;
  titleBn: string;
  titleEn: string;
  routineType: RoutineType;
  academicYear: string;
  month?: string;
  className: string;
  section: string;
  status: RoutineStatus;
  isTemporary?: boolean;
  startDate?: string;
  endDate?: string;
  previousActiveRoutineId?: string;
  version: number;
  versions: RoutineVersionSnapshot[];
  days: RoutineDayConfig[];
  periods: RoutinePeriodConfig[];
  schedules: RoutineCellSchedule[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export type RoutineConflictKind =
  | 'teacher_conflict'
  | 'class_conflict'
  | 'room_conflict'
  | 'duplicate_schedule'
  | 'missing_teacher'
  | 'missing_subject'
  | 'missing_time'
  | 'invalid_time';

export interface RoutineConflict {
  kind: RoutineConflictKind;
  messageBn: string;
  messageEn: string;
  cellId?: string;
  conflictingRoutineTitle?: string;
}

// === Official Document, Certificate, Marksheet & ID Card Generation Types ===

export type StudentOfficialDocType =
  | 'prottoyon_patro'
  | 'transfer_certificate'
  | 'testimonial'
  | 'character_certificate'
  | 'studentship_certificate'
  | 'student_id_card'
  | 'marksheet'
  | 'progress_report'
  | 'result_certificate'
  | 'admission_certificate'
  | 'scholarship_certificate'
  | 'participation_certificate'
  | 'achievement_certificate'
  | 'study_completion_certificate'
  | 'other_student_certificate';

export type TeacherOfficialDocType =
  | 'teacher_id_card'
  | 'employment_certificate'
  | 'working_certificate'
  | 'experience_certificate'
  | 'teacher_testimonial'
  | 'release_certificate'
  | 'training_certificate'
  | 'other_teacher_document';

export type OfficialDocumentType = StudentOfficialDocType | TeacherOfficialDocType;
export type OfficialDocumentCategory = 'student' | 'teacher';
export type OfficialDocumentMode = 'auto' | 'template' | 'manual';
export type OfficialDocumentStatus =
  | 'Draft'
  | 'Generated'
  | 'Pending Approval'
  | 'Approved'
  | 'Issued'
  | 'Rejected'
  | 'Cancelled'
  | 'Reissued';

export interface OfficialDocumentAuditEntry {
  id: string;
  timestamp: string;
  actorName: string;
  action: string;
  status: OfficialDocumentStatus;
  note?: string;
}

export interface OfficialDocumentTemplate {
  id: string;
  docType: OfficialDocumentType;
  category: OfficialDocumentCategory;
  nameBn: string;
  nameEn: string;
  bodyTemplate: string;
  lockedPlaceholders: string[];
  prefixCode: string;
}

export interface OfficialDocumentRecord {
  id: string;
  documentNumber: string;
  qrVerifyCode: string;
  category: OfficialDocumentCategory;
  docType: OfficialDocumentType;
  docTitleBn: string;
  docTitleEn: string;
  mode: OfficialDocumentMode;
  status: OfficialDocumentStatus;
  schoolId: string;
  schoolNameBn: string;
  targetEntityId: string;
  targetPermanentId: string;
  targetNameBn: string;
  targetNameEn: string;
  targetMetaSummary: string;
  renderedBody: string;
  customRemarks?: string;
  lockedSystemSnapshot: Record<string, string>;
  issueDate: string;
  issuedBy: string;
  approvedBy?: string;
  reissueOfDocNumber?: string;
  reissueCount?: number;
  cancelReason?: string;
  auditHistory: OfficialDocumentAuditEntry[];
}

// === Exam Routine Management System Types ===

export type ExamRoutineStatus = 'Draft' | 'Approved' | 'Published' | 'Archived';

export interface ExamRoutineSlot {
  id: string;
  subjectBn: string;
  subjectEn: string;
  examDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  durationMins: number;
  fullMarks: number;
  room: string;
  seatAllocation: string;
  invigilatorTeacherId: string;
  invigilatorTeacherName: string;
  examType: 'Written' | 'MCQ' | 'Oral' | 'Practical';
}

export interface ExamRoutineConflict {
  kind: 'invigilator_conflict' | 'room_conflict' | 'class_section_conflict' | 'teacher_double_duty' | 'invalid_time';
  messageBn: string;
  messageEn: string;
  slotId?: string;
}

export interface ExamRoutineRecord {
  id: string;
  schoolId: string;
  academicYear: string;
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  className: string;
  section: string;
  status: ExamRoutineStatus;
  slots: ExamRoutineSlot[];
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

// === User Account Identity, Parent Linking, Operations, School Wizard, Subject Registry & Promotion ===

export type ProfileVerificationStatus =
  | 'verified'
  | 'active'
  | 'approved'
  | 'pending'
  | 'reverification_required'
  | 'suspended'
  | 'deactivated'
  | 'inactive'
  | 'rejected';

export interface UserProfileRecord {
  entityId: string;
  role: 'central_admin' | 'school_admin' | 'teacher' | 'guardian';
  displayName: string;
  username: string;
  uniqueIdCode: string;
  gender: 'Male' | 'Female' | 'Other';
  email: string;
  mobile: string;
  fatherName?: string;
  motherName?: string;
  dob?: string;
  presentAddress?: string;
  permanentAddress?: string;
  emergencyContact?: string;
  photoUrl?: string;
  coverImageUrl?: string;
  avatarPresetId?: string;
  verificationStatus: ProfileVerificationStatus;
  verifiedAt?: string;
  lastUpdatedAt: string;
  reverificationReason?: string;
  accountLifecycleStatus?: AccountLifecycleRecordStatus;
  deletionRequestedAt?: string;
  deletionScheduledAt?: string;
  deletionCancelledAt?: string;
  sessionEpoch?: number;
  mobileVerified?: boolean;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
}

export interface ParentAccountRecord {
  id: string;
  name: string;
  username: string;
  uniqueIdCode: string;
  email?: string;
  mobile: string;
  address?: string;
  gender: 'Male' | 'Female' | 'Other';
  photoUrl?: string;
  coverImageUrl?: string;
  password: string;
  linkedChildIds: string[];
  schoolId?: string;
  verificationStatus: ProfileVerificationStatus;
  suspensionReason?: string;
  deactivationReason?: string;
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  suspendedAt?: string;
  deactivatedAt?: string;
  rejectedAt?: string;
  lastStatusReason?: string;
  lastStatusAction?:
    | 'approved'
    | 'rejected'
    | 'suspended'
    | 'unsuspended'
    | 'deactivated'
    | 'reactivated'
    | 'edited'
    | 'pending';
  lastStatusUpdatedBy?: string;
  lastStatusUpdatedAt?: string;
  createdAt: string;
  updatedAt?: string;
  ownerUid?: string;
}

export interface StudentYearSnapshot {
  academicYear: string;
  className: string;
  section: string;
  roll: number;
  attendancePct: number;
  gpa?: string;
  finalGrade?: string;
  statusAtClose: 'promoted' | 'released';
  recordedAt: string;
}

export interface PromotionReleaseHistoryEntry {
  id: string;
  schoolId: string;
  actionType: 'promote' | 'release';
  sourceAcademicYear: string;
  targetAcademicYear?: string;
  sourceClassName: string;
  targetClassName?: string;
  studentIds: string[];
  studentNames: string[];
  actorName: string;
  timestamp: string;
  note?: string;
}

export type SchoolDailyTeachingStatus =
  | 'not_started'
  | 'running'
  | 'ended_early'
  | 'holiday'
  | 'exam_running';

export interface SchoolDailyOperationsState {
  id?: string;
  schoolId: string;
  dateIso: string;
  isStarted: boolean;
  startedAt?: string;
  startedBy?: string;
  endedEarly: boolean;
  endedEarlyAt?: string;
  endedEarlyBy?: string;
}

export interface HolidayPlanRecord {
  id: string;
  schoolId: string;
  nameBn: string;
  nameEn?: string;
  holidayType: 'Summer' | 'Annual' | 'Winter' | 'Other';
  startDateTime: string;
  endDateTime: string;
  description: string;
  createdBy: string;
  createdAt: string;
  manualOverrideInactive?: boolean;
}

export interface TeacherLeaveRecord {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  startDateTime: string;
  endDateTime: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  earlyReturnRequested?: boolean;
  earlyReturnReason?: string;
  earlyReturnStatus?: 'pending' | 'approved' | 'rejected';
  approvedBy?: string;
  createdAt: string;
}

export interface AttendanceNotificationDedupRecord {
  key: string;
  studentId: string;
  schoolId: string;
  dateIso: string;
  type: 'entry' | 'exit';
  timeText: string;
  sentAtIso: string;
}

export type SchoolSetupType =
  | 'PRIMARY'
  | 'SECONDARY'
  | 'PRIMARY_SECONDARY'
  | 'HIGHER_SECONDARY'
  | 'KINDERGARTEN'
  | 'MADRASA';

export type ClassStreamGroup = 'science' | 'humanities' | 'business' | 'vocational';

export interface ClassSectionDivisionConfig {
  id: string;
  divisionNameBn: string;
  divisionNameEn: string;
  includedGroups: ClassStreamGroup[];
  roomNo?: string;
}

export interface ClassSubjectDraftItem {
  code: string;
  nameBn: string;
  nameEn: string;
  fullMarks?: number;
  passMarks?: number;
}

export interface ClassStructureConfig {
  className: string;
  orderIndex?: number;
  academicYear?: string;
  status?: 'active' | 'archived';
  subjects: ClassSubjectDraftItem[];
  subjectsSavedAt?: string;
  selectedGroups: ClassStreamGroup[];
  groupSubjects: Partial<Record<ClassStreamGroup, ClassSubjectDraftItem[]>>;
  groupsSavedAt?: string;
  sections: ClassSectionDivisionConfig[];
  sectionsSavedAt?: string;
}

export interface SchoolSetupConfig {
  schoolId: string;
  academicYear?: string;
  schoolType: SchoolSetupType | null;
  schoolTypeLocked: boolean;
  selectedClasses: string[];
  archivedClasses?: string[];
  classConfigs: Record<string, ClassStructureConfig>;
  updatedAt: string;
}

export interface MasterSubjectFrameworkItem {
  id: string;
  code: string;
  nameBn: string;
  nameEn: string;
  applicableClasses: string[];
  groupName?: ClassStreamGroup;
  weeklyPeriods: number;
  fullMarks: number;
  passMarks: number;
  type: 'Compulsory' | 'Elective' | 'Co-Curricular' | 'Optional';
  origin: 'government';
}

export interface SchoolSubjectRecord {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  groupName?: ClassStreamGroup;
  institutionType?: SchoolSetupType;
  category?: string;
  notes?: string;
  code: string;
  nameBn: string;
  nameEn: string;
  weeklyPeriods: number;
  fullMarks: number;
  passMarks: number;
  type: 'Compulsory' | 'Elective' | 'Co-Curricular' | 'Optional';
  origin: 'government' | 'institution';
  sourceFrameworkId?: string;
  status: 'active' | 'archived';
  isLocked?: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TeacherSubjectPermissionConfig {
  schoolId: string;
  allowView: boolean;
  allowAdd: boolean;
  allowEdit: boolean;
  allowArchiveOrDelete: boolean;
  allowLock: boolean;
}

export interface SubjectYearLockConfig {
  id?: string;
  schoolId: string;
  academicYear: string;
  yearLocked: boolean;
  lockedClasses: string[];
}

export type AccountLifecycleRecordStatus =
  | 'active'
  | 'temporarily_deactivated'
  | 'deletion_requested'
  | 'pending_deletion'
  | 'deletion_cancelled'
  | 'permanently_deleted';

export interface UserAccountLifecycleRecord {
  userId: string;
  email: string;
  role: Role;
  schoolId?: string;
  status: AccountLifecycleRecordStatus;
  deactivatedAt?: string;
  reactivatedAt?: string;
  deletionRequestedAt?: string;
  deletionScheduledAt?: string;
  deletionCancelledAt?: string;
  reason?: string;
  replacementAdminEmail?: string;
  sessionEpoch: number;
  twoFactorEnabled?: boolean;
  mobileVerified?: boolean;
  updatedAt: string;
}

export interface UserSecurityDeviceRecord {
  deviceId: string;
  userId: string;
  deviceName: string;
  browser: string;
  os: string;
  ipAddress: string;
  locationLabel?: string;
  status: 'active' | 'revoked';
  isCurrent?: boolean;
  sessionEpoch: number;
  lastActiveAt: string;
  createdAt: string;
}

export interface UserLoginEventRecord {
  eventId: string;
  userId: string;
  eventType:
    | 'login_success'
    | 'login_failed'
    | 'password_changed'
    | 'email_change_requested'
    | 'email_changed'
    | 'mobile_verified'
    | 'logout_all_devices'
    | 'two_factor_updated'
    | 'account_temporarily_deactivated'
    | 'account_reactivated'
    | 'account_deletion_requested'
    | 'account_deletion_cancelled';
  deviceName: string;
  browser: string;
  ipAddress: string;
  status: 'success' | 'blocked' | 'warning';
  isUnknownDevice?: boolean;
  note?: string;
  timestamp: string;
}

export type BeneficiaryCategory =
  | 'Government Stipend'
  | 'Free Textbooks'
  | 'Educational Materials'
  | 'Financial Assistance'
  | 'Special Student Support'
  | 'Other';

export type BenefitDistributionFrequency =
  | 'monthly'
  | 'quarterly'
  | 'annual'
  | 'one_time';

export interface BenefitProgramRecord {
  id: string;
  schoolId: string;
  academicYear: string;
  nameBn: string;
  nameEn: string;
  category: BeneficiaryCategory;
  distributionFrequency: BenefitDistributionFrequency;
  defaultAmount?: number;
  unitLabel?: string;
  description?: string;
  status: 'active' | 'paused' | 'archived';
  createdAt: string;
  updatedAt?: string;
}

export interface BeneficiaryRecord {
  id: string;
  schoolId: string;
  academicYear: string;
  studentId: string;
  permanentId?: string;
  studentName: string;
  className: string;
  section: string;
  programId: string;
  programName: string;
  category: BeneficiaryCategory;
  distributionFrequency: BenefitDistributionFrequency;
  eligibilityStatus: 'approved' | 'pending' | 'suspended' | 'discontinued';
  benefitAmount: number;
  startDate: string;
  endDate?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  supportingDocuments?: string[];
  remarks?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BenefitDistributionRecord {
  id: string;
  schoolId: string;
  academicYear: string;
  beneficiaryId: string;
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  programId: string;
  programName: string;
  category: BeneficiaryCategory;
  periodKey: string; // e.g., "2026-04", "2026-Q2", "2026", "one-time"
  monthKey?: string; // "01".."12"
  amount: number;
  itemQuantity?: number;
  distributionStatus: 'received' | 'pending' | 'cancelled';
  distributedAt: string;
  distributedBy: string;
  remarks?: string;
}

export interface TeacherAssignmentHistoryEntry {
  id: string;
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
  changedAt: string;
  reason?: string;
}


import type {
  AcademicCalendarEvent,
  AcademicSubjectConfig,
  AcademicYearRecord,
  ApprovalRequest,
  AssignmentItem,
  BeneficiaryRecord,
  BenefitDistributionRecord,
  BenefitProgramRecord,
  ClassSectionRoomConfig,
  ClassStructureConfig,
  ClassworkItem,
  DailyLessonHomeworkItem,
  ExamMarkEntry,
  ExamRecord,
  ExamRoutineRecord,
  FeeRecord,
  GradingRuleItem,
  LessonPlanItem,
  MasterRoutineRecord,
  NoticeItem,
  ParentAccountRecord,
  ResultAuditEntry,
  Role,
  RoutineSlot,
  SchoolRecord,
  SchoolSetupConfig,
  SchoolSubjectRecord,
  StudentAttendanceHistoryEntry,
  StudentEnrollmentRecord,
  StudentRecord,
  SubjectResultSubmission,
  SubstitutePermissionRecord,
  TeacherAssignmentHistoryEntry,
  TeacherAttendanceLog,
  TeacherLeaveRecord,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSubjectAssignment,
} from '../types';

export type AccountLifecycleStatus =
  | 'active'
  | 'pending'
  | 'suspended'
  | 'rejected'
  | 'deactivated';

export interface UserAccountStatusCheck {
  blocked: boolean;
  reasonBn?: string;
  reasonEn?: string;
}

export function sanitizeFirestoreId(raw: string, fallback = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function toFirestoreSlugId(raw: string, prefix = 'ID', maxLen = 64): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return prefix;
  const asciiOnly = trimmed
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const hasNonAscii = /[^\x20-\x7E]/.test(trimmed);
  if (!hasNonAscii && asciiOnly.length > 0) {
    return asciiOnly.slice(0, maxLen);
  }
  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36);
  const head = asciiOnly ? `${asciiOnly.slice(0, Math.max(8, maxLen - suffix.length - 1))}_` : `${prefix}_`;
  return `${head}${suffix}`.slice(0, maxLen);
}

export function clampBoundedText(raw: unknown, maxLen: number, fallback = ''): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  return (text || fallback).slice(0, maxLen);
}

export function clampSafeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  return trimmed;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefinedDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

export function nonDestructiveMergeRecord<T extends Record<string, unknown>>(
  localItem: T,
  remoteItem: Partial<T>
): T {
  const merged: Record<string, unknown> = { ...localItem };
  for (const [key, val] of Object.entries(remoteItem)) {
    if (val === undefined || val === null) continue;
    if (typeof val === 'string' && val === '' && typeof merged[key] === 'string' && merged[key] !== '') {
      continue;
    }
    merged[key] = val;
  }
  return merged as T;
}

export function mergeDomainArraysById<T extends { id: string }>(
  localList: T[],
  remoteList: T[],
  deletedIds?: Set<string>
): T[] {
  const map = new Map<string, T>();
  for (const item of localList) {
    if (!item?.id || deletedIds?.has(item.id)) continue;
    map.set(item.id, item);
  }
  for (const remote of remoteList) {
    if (!remote?.id || deletedIds?.has(remote.id)) continue;
    const prev = map.get(remote.id);
    map.set(
      remote.id,
      prev
        ? (nonDestructiveMergeRecord(
            prev as unknown as Record<string, unknown>,
            remote as unknown as Record<string, unknown>
          ) as unknown as T)
        : remote
    );
  }
  return Array.from(map.values());
}

export function shouldBypassLocalBlockForEmailLogin(
  identifier: string,
  errorCode?: string,
  errorMessage?: string
): boolean {
  if (errorCode === 'STUDENT_LOGIN_DISABLED') return false;
  if (errorMessage && /separate student login|student/i.test(errorMessage) && errorMessage.includes('disabled')) {
    return false;
  }
  const clean = identifier.trim();
  return clean.includes('@') && clean.includes('.');
}

function pickStr(raw: unknown, fallback = ''): string {
  return typeof raw === 'string' && raw.trim().length > 0 ? raw : fallback;
}

function pickStrArr(raw: unknown, fallback: string[] = []): string[] {
  return Array.isArray(raw) ? raw.map((v) => String(v)) : fallback;
}

export function mapFirestoreSchoolToRecord(
  rs: Record<string, unknown>,
  existing?: SchoolRecord
): SchoolRecord | null {
  const id = pickStr(rs.schoolId, pickStr(rs.id, pickStr(rs._docId, existing?.id ?? '')));
  if (!id) return null;
  const mapped: SchoolRecord = {
    id,
    ownerUid: pickStr(rs.ownerUid, existing?.ownerUid ?? '') || undefined,
    code: pickStr(rs.code, existing?.code ?? id),
    ...(pickStr(rs.schoolPublicId, existing?.schoolPublicId ?? '')
      ? { schoolPublicId: pickStr(rs.schoolPublicId, existing?.schoolPublicId ?? '') }
      : {}),
    ...(pickStr(rs.registrationId, existing?.registrationId ?? '')
      ? { registrationId: pickStr(rs.registrationId, existing?.registrationId ?? '') }
      : {}),
    eiin: pickStr(rs.eiin, existing?.eiin ?? ''),
    nameBn: pickStr(rs.nameBn, existing?.nameBn ?? ''),
    nameEn: pickStr(rs.nameEn, existing?.nameEn ?? ''),
    schoolType: (pickStr(rs.schoolType, existing?.schoolType ?? 'PRIMARY') as SchoolRecord['schoolType']),
    mobile: pickStr(rs.mobile, existing?.mobile ?? ''),
    email: pickStr(rs.email, existing?.email ?? ''),
    cluster: pickStr(rs.cluster, existing?.cluster ?? ''),
    division: pickStr(rs.division, existing?.division ?? ''),
    district: pickStr(rs.district, existing?.district ?? ''),
    upazila: pickStr(rs.upazila, existing?.upazila ?? ''),
    union: pickStr(rs.union, existing?.union ?? ''),
    village: pickStr(rs.village, existing?.village ?? ''),
    fullAddress: pickStr(rs.fullAddress, existing?.fullAddress ?? ''),
    addressSource: (pickStr(rs.addressSource, existing?.addressSource ?? 'AUTOMATIC') as SchoolRecord['addressSource']),
    headTeacher: pickStr(rs.headTeacher, existing?.headTeacher ?? ''),
    headTeacherGender: (pickStr(
      rs.headTeacherGender,
      existing?.headTeacherGender ?? ''
    ) || undefined) as SchoolRecord['headTeacherGender'],
    adminUsername: pickStr(rs.adminUsername, existing?.adminUsername ?? id),
    studentCount:
      typeof rs.studentCount === 'number' ? rs.studentCount : existing?.studentCount ?? 0,
    teacherCount:
      typeof rs.teacherCount === 'number' ? rs.teacherCount : existing?.teacherCount ?? 0,
    classRange: pickStr(rs.classRange, existing?.classRange ?? 'Class 1 - Class 5'),
    approvedClasses:
      Array.isArray(rs.approvedClasses) && rs.approvedClasses.length > 0
        ? pickStrArr(rs.approvedClasses)
        : existing?.approvedClasses ?? ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
    academicYear: pickStr(rs.academicYear, existing?.academicYear ?? '২০২৬'),
    status: (pickStr(rs.status, existing?.status ?? 'pending') as SchoolRecord['status']),
    registrationMethod: (pickStr(
      rs.registrationMethod,
      existing?.registrationMethod ?? 'ONLINE'
    ) as SchoolRecord['registrationMethod']),
    registrationDate: pickStr(rs.registrationDate, existing?.registrationDate ?? '') || undefined,
    verifiedDate: pickStr(rs.verifiedDate, existing?.verifiedDate ?? ''),
    verificationStatus: (pickStr(
      rs.verificationStatus,
      existing?.verificationStatus ?? ''
    ) || undefined) as SchoolRecord['verificationStatus'],
    approvalStatus: (pickStr(
      rs.approvalStatus,
      existing?.approvalStatus ?? ''
    ) || undefined) as SchoolRecord['approvalStatus'],
    resultPublishAllowed:
      typeof rs.resultPublishAllowed === 'boolean'
        ? rs.resultPublishAllowed
        : existing?.resultPublishAllowed,
    documents: Array.isArray(rs.documents) ? pickStrArr(rs.documents) : existing?.documents ?? [],
    coverImageUrl: pickStr(rs.coverImageUrl, existing?.coverImageUrl ?? '') || undefined,
    logoUrl: pickStr(rs.logoUrl, existing?.logoUrl ?? '') || undefined,
    headTeacherPhotoUrl:
      pickStr(rs.headTeacherPhotoUrl, existing?.headTeacherPhotoUrl ?? '') || undefined,
    attendanceRate:
      typeof rs.attendanceRate === 'number' ? rs.attendanceRate : existing?.attendanceRate ?? 0,
  };
  return existing
    ? nonDestructiveMergeRecord(
        existing as unknown as Record<string, unknown>,
        mapped as unknown as Record<string, unknown>
      ) as unknown as SchoolRecord
    : mapped;
}

export function mapFirestoreTeacherToRecord(
  rt: Record<string, unknown>,
  existing?: TeacherRecord
): TeacherRecord | null {
  const id = pickStr(rt.teacherId, pickStr(rt.id, pickStr(rt._docId, existing?.id ?? '')));
  if (!id) return null;
  const mapped: TeacherRecord = {
    id,
    ownerUid: pickStr(rt.ownerUid, existing?.ownerUid ?? '') || undefined,
    teacherCode: pickStr(rt.teacherCode, existing?.teacherCode ?? id),
    schoolId: pickStr(rt.schoolId, existing?.schoolId ?? ''),
    schoolNameBn: pickStr(rt.schoolNameBn, existing?.schoolNameBn ?? pickStr(rt.schoolId, '')),
    nameBn: pickStr(rt.nameBn, existing?.nameBn ?? ''),
    nameEn: pickStr(rt.nameEn, existing?.nameEn ?? ''),
    designation: pickStr(rt.designation, existing?.designation ?? ''),
    qualification: pickStr(rt.qualification, existing?.qualification ?? ''),
    joiningDate: pickStr(rt.joiningDate, existing?.joiningDate ?? new Date().toISOString().slice(0, 10)),
    subjects: Array.isArray(rt.subjects) ? pickStrArr(rt.subjects) : existing?.subjects ?? [],
    assignedClasses: Array.isArray(rt.assignedClasses)
      ? pickStrArr(rt.assignedClasses)
      : existing?.assignedClasses ?? [],
    email: pickStr(rt.email, existing?.email ?? ''),
    mobile: pickStr(rt.mobile, existing?.mobile ?? ''),
    nidNumber: pickStr(rt.nidNumber, existing?.nidNumber ?? '') || undefined,
    dob: pickStr(rt.dob, existing?.dob ?? '') || undefined,
    gender: (pickStr(rt.gender, existing?.gender ?? '') || undefined) as TeacherRecord['gender'],
    nationality: pickStr(rt.nationality, existing?.nationality ?? '') || undefined,
    presentAddress: pickStr(rt.presentAddress, existing?.presentAddress ?? '') || undefined,
    permanentAddress: pickStr(rt.permanentAddress, existing?.permanentAddress ?? '') || undefined,
    username: pickStr(rt.username, existing?.username ?? '') || undefined,
    uniqueIdCode: pickStr(rt.uniqueIdCode, existing?.uniqueIdCode ?? '') || undefined,
    verificationStatus: (pickStr(
      rt.verificationStatus,
      existing?.verificationStatus ?? ''
    ) || undefined) as TeacherRecord['verificationStatus'],
    approvalStatus: (pickStr(
      rt.approvalStatus,
      existing?.approvalStatus ?? ''
    ) || undefined) as TeacherRecord['approvalStatus'],
    globalVerificationStatus: (pickStr(
      rt.globalVerificationStatus,
      existing?.globalVerificationStatus ?? ''
    ) || undefined) as TeacherRecord['globalVerificationStatus'],
    partBCompleted:
      typeof rt.partBCompleted === 'boolean' ? rt.partBCompleted : existing?.partBCompleted,
    academicDegree: pickStr(rt.academicDegree, existing?.academicDegree ?? '') || undefined,
    subjectMajor: pickStr(rt.subjectMajor, existing?.subjectMajor ?? '') || undefined,
    training: pickStr(rt.training, existing?.training ?? '') || undefined,
    experienceYears:
      typeof rt.experienceYears === 'number' ? rt.experienceYears : existing?.experienceYears,
    previousInstitution:
      pickStr(rt.previousInstitution, existing?.previousInstitution ?? '') || undefined,
    employmentStatus: (pickStr(
      rt.employmentStatus,
      existing?.employmentStatus ?? ''
    ) || undefined) as TeacherRecord['employmentStatus'],
    teacherType: (pickStr(
      rt.teacherType,
      existing?.teacherType ?? ''
    ) || undefined) as TeacherRecord['teacherType'],
    documents: Array.isArray(rt.documents) ? pickStrArr(rt.documents) : existing?.documents,
    photoUrl: pickStr(rt.photoUrl, existing?.photoUrl ?? '') || undefined,
    coverImageUrl: pickStr(rt.coverImageUrl, existing?.coverImageUrl ?? '') || undefined,
    status: (pickStr(rt.status, existing?.status ?? 'pending') as TeacherRecord['status']),
    performanceScore:
      typeof rt.performanceScore === 'number'
        ? rt.performanceScore
        : existing?.performanceScore ?? 0,
  };
  return existing
    ? nonDestructiveMergeRecord(
        existing as unknown as Record<string, unknown>,
        mapped as unknown as Record<string, unknown>
      ) as unknown as TeacherRecord
    : mapped;
}

export function mapFirestoreStudentToRecord(
  rs: Record<string, unknown>,
  existing?: StudentRecord
): StudentRecord | null {
  const id = pickStr(rs.studentId, pickStr(rs.id, pickStr(rs._docId, existing?.id ?? '')));
  if (!id) return null;
  const mapped: StudentRecord = {
    id,
    permanentId: pickStr(rs.permanentId, existing?.permanentId ?? id),
    guardianUserId: pickStr(rs.guardianUid, existing?.guardianUserId ?? '') || undefined,
    activationCode: pickStr(rs.activationCode, existing?.activationCode ?? ''),
    activated: typeof rs.activated === 'boolean' ? rs.activated : existing?.activated,
    guardianLinkCode: pickStr(rs.guardianLinkCode, existing?.guardianLinkCode ?? ''),
    digitalIdSerial: pickStr(rs.digitalIdSerial, existing?.digitalIdSerial ?? '') || undefined,
    qrPayload: pickStr(rs.qrPayload, existing?.qrPayload ?? '') || undefined,
    username: pickStr(rs.username, existing?.username ?? '') || undefined,
    schoolId: pickStr(rs.schoolId, existing?.schoolId ?? ''),
    schoolNameBn: pickStr(rs.schoolNameBn, existing?.schoolNameBn ?? pickStr(rs.schoolId, '')),
    nameBn: pickStr(rs.nameBn, existing?.nameBn ?? ''),
    nameEn: pickStr(rs.nameEn, existing?.nameEn ?? ''),
    dob: pickStr(rs.dob, existing?.dob ?? ''),
    birthRegNo: pickStr(rs.birthRegNo, existing?.birthRegNo ?? ''),
    gender: (pickStr(rs.gender, existing?.gender ?? 'Male') as StudentRecord['gender']),
    fatherName: pickStr(rs.fatherName, existing?.fatherName ?? ''),
    motherName: pickStr(rs.motherName, existing?.motherName ?? ''),
    guardianRelation: pickStr(rs.guardianRelation, existing?.guardianRelation ?? '') || undefined,
    emergencyContact: pickStr(rs.emergencyContact, existing?.emergencyContact ?? '') || undefined,
    guardianNid: pickStr(rs.guardianNid, existing?.guardianNid ?? '') || undefined,
    address: pickStr(rs.address, existing?.address ?? '') || undefined,
    bloodGroup: pickStr(rs.bloodGroup, existing?.bloodGroup ?? ''),
    className: pickStr(rs.className, existing?.className ?? ''),
    section: pickStr(rs.section, existing?.section ?? ''),
    roll: typeof rs.roll === 'number' ? rs.roll : existing?.roll ?? 1,
    academicYear: pickStr(rs.academicYear, existing?.academicYear ?? '') || undefined,
    admissionDate: pickStr(rs.admissionDate, existing?.admissionDate ?? '') || undefined,
    guardianMobile: pickStr(rs.guardianMobile, existing?.guardianMobile ?? ''),
    verificationStatus: (pickStr(
      rs.verificationStatus,
      existing?.verificationStatus ?? ''
    ) || undefined) as StudentRecord['verificationStatus'],
    approvalStatus: (pickStr(
      rs.approvalStatus,
      existing?.approvalStatus ?? ''
    ) || undefined) as StudentRecord['approvalStatus'],
    status: (pickStr(rs.status, existing?.status ?? 'active') as StudentRecord['status']),
    attendancePct:
      typeof rs.attendancePct === 'number' ? rs.attendancePct : existing?.attendancePct ?? 0,
    heightCm: typeof rs.heightCm === 'number' ? rs.heightCm : existing?.heightCm ?? 0,
    weightKg: typeof rs.weightKg === 'number' ? rs.weightKg : existing?.weightKg ?? 0,
    stipendStatus: (pickStr(
      rs.stipendStatus,
      existing?.stipendStatus ?? 'not_applied'
    ) as StudentRecord['stipendStatus']),
    admittedByTeacherId:
      pickStr(rs.admittedByTeacherId, existing?.admittedByTeacherId ?? '') || undefined,
    admittedByTeacherName:
      pickStr(rs.admittedByTeacherName, existing?.admittedByTeacherName ?? '') || undefined,
    photoUrl: pickStr(rs.photoUrl, existing?.photoUrl ?? '') || undefined,
    admissionHistory: Array.isArray(rs.admissionHistory)
      ? pickStrArr(rs.admissionHistory)
      : existing?.admissionHistory ?? [],
  };
  return existing
    ? nonDestructiveMergeRecord(
        existing as unknown as Record<string, unknown>,
        mapped as unknown as Record<string, unknown>
      ) as unknown as StudentRecord
    : mapped;
}

export function isAccountLoginBlocked(profile: {
  status?: string | null;
  isActive?: boolean | null;
}): UserAccountStatusCheck {
  if (profile.status === 'pending' || profile.status === 'under_review') {
    return {
      blocked: true,
      reasonBn: 'আপনার অ্যাকাউন্টটি অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে। অনুমোদন সম্পন্ন হলে লগইন করতে পারবেন।',
      reasonEn: 'Your account is pending admin approval. You can sign in once an administrator approves it.',
    };
  }
  if (profile.status === 'suspended') {
    return {
      blocked: true,
      reasonBn: 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত (Suspended) করা হয়েছে।',
      reasonEn: 'Your account has been temporarily suspended by an administrator.',
    };
  }
  if (profile.status === 'rejected') {
    return {
      blocked: true,
      reasonBn: 'আপনার আবেদনটি প্রত্যাখ্যান (Rejected) করা হয়েছে। প্রয়োজনে তথ্য সংশোধন করে পুনরায় আবেদন করুন।',
      reasonEn: 'Your application was rejected. Please review feedback or contact Central Admin.',
    };
  }
  if (profile.status === 'deactivated' || profile.status === 'inactive' || profile.isActive === false) {
    return {
      blocked: true,
      reasonBn: 'আপনার অ্যাকাউন্টটি স্থায়ীভাবে নিষ্ক্রিয় (Inactive/Deactivated) করা হয়েছে। সহায়তার জন্য কেন্দ্রীয় অ্যাডমিনের সাথে যোগাযোগ করুন।',
      reasonEn: 'Your account has been deactivated. Contact Central Admin for assistance.',
    };
  }
  return { blocked: false };
}

export interface ReconciledPortalEntityResult {
  matched: boolean;
  blocked: boolean;
  pendingApproval?: boolean;
  blockedReasonBn?: string;
  blockedReasonEn?: string;
  role?: Role;
  displayName?: string;
  email?: string;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  studentId?: string;
  entityCollection?: 'schools' | 'teachers' | 'parents';
  entityId?: string;
}

const HARD_BLOCKED_STATUSES = new Set(['suspended', 'rejected', 'deactivated', 'inactive', 'archived']);
const PENDING_STATUSES = new Set(['pending', 'under_review', 'revision_requested', 'reverification_required']);

function normLower(val: unknown): string {
  return typeof val === 'string' ? val.trim().toLowerCase() : '';
}

export function reconcileApprovedPortalEntity(input: {
  uid: string;
  email?: string | null;
  existingUserProfile?: {
    role?: string | null;
    status?: string | null;
    isActive?: boolean | null;
    schoolId?: string | null;
    teacherId?: string | null;
    parentId?: string | null;
    studentId?: string | null;
    displayName?: string | null;
  } | null;
  schools?: Array<Record<string, unknown>>;
  teachers?: Array<Record<string, unknown>>;
  parents?: Array<Record<string, unknown>>;
}): ReconciledPortalEntityResult {
  const uid = input.uid.trim();
  const cleanEmail = normLower(input.email);
  const userProfile = input.existingUserProfile ?? null;

  // Never override an explicit hard admin block on users/{uid}
  if (userProfile && HARD_BLOCKED_STATUSES.has(normLower(userProfile.status))) {
    const check = isAccountLoginBlocked({
      status: userProfile.status,
      isActive: userProfile.isActive,
    });
    return {
      matched: true,
      blocked: true,
      blockedReasonBn: check.reasonBn,
      blockedReasonEn: check.reasonEn,
    };
  }

  // If users/{uid} is already active with a concrete portal role, trust it directly
  if (
    userProfile &&
    userProfile.status === 'active' &&
    userProfile.isActive !== false &&
    userProfile.role &&
    userProfile.role !== 'pending'
  ) {
    return {
      matched: true,
      blocked: false,
      role: userProfile.role as Role,
      displayName: (userProfile.displayName ?? undefined) || undefined,
      email: cleanEmail || undefined,
      schoolId: (userProfile.schoolId ?? undefined) || undefined,
      teacherId: (userProfile.teacherId ?? undefined) || undefined,
      parentId: (userProfile.parentId ?? undefined) || undefined,
      studentId: (userProfile.studentId ?? undefined) || undefined,
    };
  }

  const pickByUidOrEmail = (rows: Array<Record<string, unknown>> | undefined) => {
    if (!rows || rows.length === 0) return null;
    const byUid = uid
      ? rows.find((r) => typeof r.ownerUid === 'string' && r.ownerUid.trim() === uid)
      : undefined;
    if (byUid) return byUid;
    if (!cleanEmail) return null;
    return rows.find((r) => normLower(r.email) === cleanEmail) ?? null;
  };

  // 1. Check School Admin records
  const schoolDoc = pickByUidOrEmail(input.schools);
  if (schoolDoc) {
    const schoolId = String(schoolDoc.schoolId ?? schoolDoc.id ?? schoolDoc._docId ?? '').trim();
    const st = normLower(schoolDoc.status);
    const appSt = normLower(schoolDoc.approvalStatus);
    const verSt = normLower(schoolDoc.verificationStatus);
    const displayName =
      String(schoolDoc.headTeacher ?? schoolDoc.nameEn ?? schoolDoc.nameBn ?? 'School Admin').trim() ||
      'School Admin';

    if (HARD_BLOCKED_STATUSES.has(st)) {
      const check = isAccountLoginBlocked({ status: st, isActive: false });
      return {
        matched: true,
        blocked: true,
        blockedReasonBn: check.reasonBn,
        blockedReasonEn: check.reasonEn,
        role: 'school_admin',
        schoolId,
        entityCollection: 'schools',
        entityId: schoolId,
      };
    }
    const isApprovedSchool =
      st === 'active' ||
      st === 'approved' ||
      (appSt === 'approved' && !PENDING_STATUSES.has(st)) ||
      (verSt === 'verified' && !PENDING_STATUSES.has(st));
    if (isApprovedSchool) {
      return {
        matched: true,
        blocked: false,
        role: 'school_admin',
        displayName,
        email: normLower(schoolDoc.email) || cleanEmail || undefined,
        schoolId: schoolId || undefined,
        entityCollection: 'schools',
        entityId: schoolId,
      };
    }
    return {
      matched: true,
      blocked: true,
      pendingApproval: true,
      blockedReasonBn: `${String(schoolDoc.nameBn ?? 'বিদ্যালয়')} অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।`,
      blockedReasonEn: `${String(schoolDoc.nameEn ?? 'School')} account is still pending admin approval.`,
      role: 'school_admin',
      schoolId,
      entityCollection: 'schools',
      entityId: schoolId,
    };
  }

  // 2. Check Teacher records
  const teacherDoc = pickByUidOrEmail(input.teachers);
  if (teacherDoc) {
    const teacherId = String(teacherDoc.teacherId ?? teacherDoc.id ?? teacherDoc._docId ?? '').trim();
    const schoolId = String(teacherDoc.schoolId ?? '').trim();
    const st = normLower(teacherDoc.status);
    const appSt = normLower(teacherDoc.approvalStatus);
    const verSt = normLower(teacherDoc.verificationStatus);
    const displayName =
      String(teacherDoc.nameEn ?? teacherDoc.nameBn ?? 'Teacher').trim() || 'Teacher';

    if (HARD_BLOCKED_STATUSES.has(st)) {
      const check = isAccountLoginBlocked({ status: st, isActive: false });
      return {
        matched: true,
        blocked: true,
        blockedReasonBn: check.reasonBn,
        blockedReasonEn: check.reasonEn,
        role: 'teacher',
        schoolId,
        teacherId,
        entityCollection: 'teachers',
        entityId: teacherId,
      };
    }
    const isApprovedTeacher =
      st === 'active' ||
      st === 'approved' ||
      (appSt === 'approved' && !PENDING_STATUSES.has(st)) ||
      (verSt === 'verified' && !PENDING_STATUSES.has(st));
    if (isApprovedTeacher) {
      return {
        matched: true,
        blocked: false,
        role: 'teacher',
        displayName,
        email: normLower(teacherDoc.email) || cleanEmail || undefined,
        schoolId: schoolId || undefined,
        teacherId: teacherId || undefined,
        entityCollection: 'teachers',
        entityId: teacherId,
      };
    }
    return {
      matched: true,
      blocked: true,
      pendingApproval: true,
      blockedReasonBn: `${String(teacherDoc.nameBn ?? 'শিক্ষক')} অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।`,
      blockedReasonEn: `${String(teacherDoc.nameEn ?? 'Teacher')} account is still pending admin approval.`,
      role: 'teacher',
      schoolId,
      teacherId,
      entityCollection: 'teachers',
      entityId: teacherId,
    };
  }

  // 3. Check Parent / Guardian records
  const parentDoc = pickByUidOrEmail(input.parents);
  if (parentDoc) {
    const parentId = String(parentDoc.parentId ?? parentDoc.id ?? parentDoc._docId ?? '').trim();
    const schoolId = String(parentDoc.schoolId ?? '').trim();
    const verSt = normLower(parentDoc.verificationStatus || parentDoc.status);
    const linked = Array.isArray(parentDoc.linkedChildIds)
      ? parentDoc.linkedChildIds.map((v) => String(v))
      : [];
    const displayName = String(parentDoc.name ?? 'Parent').trim() || 'Parent';

    if (verSt === 'suspended' || verSt === 'deactivated' || verSt === 'inactive' || HARD_BLOCKED_STATUSES.has(verSt)) {
      const check = isAccountLoginBlocked({
        status:
          verSt === 'deactivated' || verSt === 'inactive'
            ? 'deactivated'
            : verSt === 'rejected'
              ? 'rejected'
              : 'suspended',
        isActive: false,
      });
      return {
        matched: true,
        blocked: true,
        blockedReasonBn: check.reasonBn,
        blockedReasonEn: check.reasonEn,
        role: 'guardian',
        parentId,
        entityCollection: 'parents',
        entityId: parentId,
      };
    }
    if (verSt === 'verified' || verSt === 'active' || verSt === 'approved') {
      return {
        matched: true,
        blocked: false,
        role: 'guardian',
        displayName,
        email: normLower(parentDoc.email) || cleanEmail || undefined,
        schoolId: schoolId || undefined,
        parentId: parentId || undefined,
        studentId: linked[0] || undefined,
        entityCollection: 'parents',
        entityId: parentId,
      };
    }
    return {
      matched: true,
      blocked: true,
      pendingApproval: true,
      blockedReasonBn: 'আপনার অভিভাবক অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।',
      blockedReasonEn: 'Your Parent account is still pending admin approval.',
      role: 'guardian',
      parentId,
      entityCollection: 'parents',
      entityId: parentId,
    };
  }

  return {
    matched: false,
    blocked: false,
  };
}

export function maskEmailAddress(email: string): string {
  const clean = email.trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return clean;
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0]}*@${domain}`;
  }
  const head = local.slice(0, 2);
  const tail = local.length > 4 ? local.slice(-2) : '';
  return `${head}***${tail}@${domain}`;
}

export interface RecoveryTargetMatch {
  found: boolean;
  role?: Role;
  entityId?: string;
  displayName?: string;
  email?: string;
  maskedEmail?: string;
  hasEmail: boolean;
}

export function findRecoveryTargetByIdentifier(input: {
  identifier: string;
  schools: Array<Pick<SchoolRecord, 'id' | 'code' | 'schoolPublicId' | 'registrationId' | 'uniqueIdCode' | 'adminUsername' | 'email' | 'mobile' | 'headTeacher' | 'nameBn' | 'nameEn'>>;
  teachers: Array<Pick<TeacherRecord, 'id' | 'teacherCode' | 'username' | 'uniqueIdCode' | 'email' | 'mobile' | 'nameBn' | 'nameEn'>>;
  parents: Array<Pick<ParentAccountRecord, 'id' | 'uniqueIdCode' | 'username' | 'email' | 'mobile' | 'name'>>;
  admins?: Array<{ id?: string; username?: string; email?: string; mobile?: string; name?: string }>;
}): RecoveryTargetMatch {
  const q = input.identifier.trim().toLowerCase();
  if (!q) return { found: false, hasEmail: false };

  const adminMatch = input.admins?.find(
    (a) =>
      normLower(a.email) === q ||
      normLower(a.username) === q ||
      normLower(a.mobile) === q ||
      normLower(a.id) === q
  );
  if (adminMatch) {
    const email = (adminMatch.email ?? '').trim();
    const hasEmail = email.includes('@');
    return {
      found: true,
      role: 'central_admin',
      entityId: adminMatch.id,
      displayName: adminMatch.name || 'Admin',
      ...(hasEmail ? { email, maskedEmail: maskEmailAddress(email) } : {}),
      hasEmail,
    };
  }

  const schoolMatch = input.schools.find(
    (s) =>
      normLower(s.email) === q ||
      normLower(s.code) === q ||
      normLower(s.id) === q ||
      normLower(s.schoolPublicId) === q ||
      normLower(s.registrationId) === q ||
      normLower(s.uniqueIdCode) === q ||
      normLower(s.adminUsername) === q ||
      normLower(s.mobile) === q
  );
  if (schoolMatch) {
    const email = (schoolMatch.email ?? '').trim();
    const hasEmail = email.includes('@');
    return {
      found: true,
      role: 'school_admin',
      entityId: schoolMatch.id,
      displayName: schoolMatch.headTeacher || schoolMatch.nameBn || schoolMatch.nameEn,
      ...(hasEmail ? { email, maskedEmail: maskEmailAddress(email) } : {}),
      hasEmail,
    };
  }

  const teacherMatch = input.teachers.find(
    (t) =>
      normLower(t.email) === q ||
      normLower(t.teacherCode) === q ||
      normLower(t.id) === q ||
      normLower(t.username) === q ||
      normLower(t.uniqueIdCode) === q ||
      normLower(t.mobile) === q
  );
  if (teacherMatch) {
    const email = (teacherMatch.email ?? '').trim();
    const hasEmail = email.includes('@');
    return {
      found: true,
      role: 'teacher',
      entityId: teacherMatch.id,
      displayName: teacherMatch.nameBn || teacherMatch.nameEn,
      ...(hasEmail ? { email, maskedEmail: maskEmailAddress(email) } : {}),
      hasEmail,
    };
  }

  const parentMatch = input.parents.find(
    (p) =>
      normLower(p.email) === q ||
      normLower(p.uniqueIdCode) === q ||
      normLower(p.id) === q ||
      normLower(p.username) === q ||
      normLower(p.mobile) === q
  );
  if (parentMatch) {
    const email = (parentMatch.email ?? '').trim();
    const hasEmail = email.includes('@');
    return {
      found: true,
      role: 'guardian',
      entityId: parentMatch.id,
      displayName: parentMatch.name,
      ...(hasEmail ? { email, maskedEmail: maskEmailAddress(email) } : {}),
      hasEmail,
    };
  }

  if (q.includes('@') && q.includes('.')) {
    const cleanEmail = input.identifier.trim();
    return {
      found: true,
      email: cleanEmail,
      maskedEmail: maskEmailAddress(cleanEmail),
      hasEmail: true,
    };
  }

  return { found: false, hasEmail: false };
}

export const LOCAL_THEME_STORAGE_KEY = 'psms_theme_v1';
export const LOCAL_LANG_STORAGE_KEY = 'psms_lang_v1';
export const LOCAL_PREFS_UPDATED_AT_KEY = 'psms_prefs_updated_at_v1';

export function resolveInitialThemePreference(input: {
  urlTheme?: string | null;
  storedTheme?: string | null;
  settingsTheme?: string | null;
}): 'light' | 'dark' {
  if (input.urlTheme === 'dark' || input.urlTheme === 'light') {
    return input.urlTheme;
  }
  if (input.storedTheme === 'dark' || input.storedTheme === 'light') {
    return input.storedTheme;
  }
  if (input.settingsTheme === 'dark' || input.settingsTheme === 'light') {
    return input.settingsTheme;
  }
  return 'light';
}

export function resolveInitialLanguagePreference(input: {
  urlLang?: string | null;
  storedLang?: string | null;
  settingsLang?: string | null;
}): 'bn' | 'en' {
  if (input.urlLang === 'en' || input.urlLang === 'bn') {
    return input.urlLang;
  }
  if (input.storedLang === 'en' || input.storedLang === 'bn') {
    return input.storedLang;
  }
  if (input.settingsLang === 'en' || input.settingsLang === 'bn') {
    return input.settingsLang;
  }
  return 'bn';
}

export function shouldAdoptRemotePreference(
  localUpdatedAtMs: number | null | undefined,
  remoteUpdatedAt: number | string | null | undefined
): boolean {
  const localMs = typeof localUpdatedAtMs === 'number' && Number.isFinite(localUpdatedAtMs) ? localUpdatedAtMs : 0;
  let remoteMs = 0;
  if (typeof remoteUpdatedAt === 'number' && Number.isFinite(remoteUpdatedAt)) {
    remoteMs = remoteUpdatedAt;
  } else if (typeof remoteUpdatedAt === 'string' && remoteUpdatedAt.trim()) {
    const parsedNum = Number(remoteUpdatedAt);
    remoteMs = Number.isFinite(parsedNum) ? parsedNum : Date.parse(remoteUpdatedAt) || 0;
  }
  if (localMs <= 0) return true;
  if (remoteMs <= 0) return false;
  return remoteMs > localMs;
}

export type ApprovalDecision = 'approve' | 'reject' | 'suspend' | 'deactivate' | 'reactivate';

export interface ApprovalTransitionResult {
  nextUserStatus: AccountLifecycleStatus;
  nextApplicationStatus: 'approved' | 'rejected' | 'suspended' | 'pending';
  nextIsActive: boolean;
  assignedRole: Role | 'pending';
  assignedSchoolId?: string;
}

export function resolveApprovalTransition(input: {
  decision: ApprovalDecision;
  requestedRole: Role | 'pending';
  schoolId?: string;
}): ApprovalTransitionResult {
  const cleanSchoolId = input.schoolId?.trim()
    ? sanitizeFirestoreId(input.schoolId, '').slice(0, 64)
    : undefined;

  if (input.decision === 'approve' || input.decision === 'reactivate') {
    const effectiveRole: Role =
      input.requestedRole === 'pending' ? 'teacher' : input.requestedRole;
    return {
      nextUserStatus: 'active',
      nextApplicationStatus: 'approved',
      nextIsActive: true,
      assignedRole: effectiveRole,
      ...(cleanSchoolId ? { assignedSchoolId: cleanSchoolId } : {}),
    };
  }
  if (input.decision === 'reject') {
    return {
      nextUserStatus: 'rejected',
      nextApplicationStatus: 'rejected',
      nextIsActive: false,
      assignedRole: 'pending',
      ...(cleanSchoolId ? { assignedSchoolId: cleanSchoolId } : {}),
    };
  }
  if (input.decision === 'suspend') {
    return {
      nextUserStatus: 'suspended',
      nextApplicationStatus: 'suspended',
      nextIsActive: false,
      assignedRole: input.requestedRole,
      ...(cleanSchoolId ? { assignedSchoolId: cleanSchoolId } : {}),
    };
  }
  return {
    nextUserStatus: 'deactivated',
    nextApplicationStatus: 'rejected',
    nextIsActive: false,
    assignedRole: input.requestedRole,
    ...(cleanSchoolId ? { assignedSchoolId: cleanSchoolId } : {}),
  };
}

export function buildFirestoreSchoolPayload(school: SchoolRecord, ownerUid: string) {
  const schoolId = sanitizeFirestoreId(school.id, 'SCH').slice(0, 64);
  const status =
    school.status === 'active' ||
    school.status === 'pending' ||
    school.status === 'under_review' ||
    school.status === 'revision_requested' ||
    school.status === 'suspended' ||
    school.status === 'rejected' ||
    school.status === 'deactivated' ||
    school.status === 'archived'
      ? school.status
      : school.status === 'approved' || school.status === 'verified'
        ? 'active'
        : school.status === 'disabled'
          ? 'deactivated'
          : 'pending';

  const coverImageUrl = clampSafeImageUrl(school.coverImageUrl);
  const logoUrl = clampSafeImageUrl(school.logoUrl);
  const headTeacherPhotoUrl = clampSafeImageUrl(school.headTeacherPhotoUrl);

  return stripUndefinedDeep({
    schoolId,
    ownerUid: sanitizeFirestoreId(school.ownerUid || ownerUid, 'uid'),
    nameBn: clampBoundedText(school.nameBn, 200, 'PSMS School'),
    nameEn: clampBoundedText(school.nameEn, 200, 'PSMS School'),
    code: clampBoundedText(school.code, 48, schoolId),
    ...(school.schoolPublicId ? { schoolPublicId: clampBoundedText(school.schoolPublicId, 64) } : {}),
    ...(school.registrationId ? { registrationId: clampBoundedText(school.registrationId, 64) } : {}),
    eiin: clampBoundedText(school.eiin, 32, 'N/A'),
    schoolType: clampBoundedText(school.schoolType, 48, 'PRIMARY'),
    mobile: clampBoundedText(school.mobile, 24, ''),
    email: clampBoundedText(school.email, 254, ''),
    cluster: clampBoundedText(school.cluster, 120, ''),
    division: clampBoundedText(school.division, 80, ''),
    district: clampBoundedText(school.district, 80, ''),
    upazila: clampBoundedText(school.upazila, 80, ''),
    union: clampBoundedText(school.union, 80, ''),
    village: clampBoundedText(school.village, 120, ''),
    fullAddress: clampBoundedText(school.fullAddress, 300, ''),
    addressSource: clampBoundedText(school.addressSource, 32, 'AUTOMATIC'),
    headTeacher: clampBoundedText(school.headTeacher, 120, ''),
    ...(school.headTeacherGender ? { headTeacherGender: clampBoundedText(school.headTeacherGender, 16) } : {}),
    adminUsername: clampBoundedText(school.adminUsername, 80, ''),
    classRange: clampBoundedText(school.classRange, 80, ''),
    approvedClasses: Array.isArray(school.approvedClasses)
      ? school.approvedClasses.slice(0, 200).map((c) => clampBoundedText(c, 48))
      : [],
    academicYear: clampBoundedText(school.academicYear, 32, '2026'),
    registrationMethod: clampBoundedText(school.registrationMethod, 32, 'ONLINE'),
    registrationDate: clampBoundedText(school.registrationDate, 32, ''),
    verifiedDate: clampBoundedText(school.verifiedDate, 32, ''),
    verificationStatus: clampBoundedText(school.verificationStatus, 32, 'pending'),
    approvalStatus: clampBoundedText(school.approvalStatus, 32, 'pending'),
    ...(typeof school.resultPublishAllowed === 'boolean'
      ? { resultPublishAllowed: school.resultPublishAllowed }
      : {}),
    studentCount: Math.min(100000, Math.max(0, Math.trunc(Number(school.studentCount) || 0))),
    teacherCount: Math.min(10000, Math.max(0, Math.trunc(Number(school.teacherCount) || 0))),
    attendanceRate: Math.min(100, Math.max(0, Math.trunc(Number(school.attendanceRate) || 0))),
    documents: Array.isArray(school.documents)
      ? school.documents.slice(0, 30).map((d) => clampBoundedText(d, 160))
      : [],
    ...(coverImageUrl ? { coverImageUrl } : {}),
    ...(logoUrl ? { logoUrl } : {}),
    ...(headTeacherPhotoUrl ? { headTeacherPhotoUrl } : {}),
    status,
  });
}

export function buildFirestoreTeacherPayload(teacher: TeacherRecord, ownerUid: string) {
  const teacherId = sanitizeFirestoreId(teacher.id, 'TCH').slice(0, 64);
  const schoolId = sanitizeFirestoreId(teacher.schoolId, 'SCH').slice(0, 64);
  const status =
    teacher.status === 'active' ||
    teacher.status === 'pending' ||
    teacher.status === 'under_review' ||
    teacher.status === 'suspended' ||
    teacher.status === 'rejected' ||
    teacher.status === 'deactivated' ||
    teacher.status === 'archived'
      ? teacher.status
      : teacher.status === 'transferred'
        ? 'archived'
        : 'pending';

  const photoUrl = clampSafeImageUrl(teacher.photoUrl);
  const coverImageUrl = clampSafeImageUrl(teacher.coverImageUrl);

  return stripUndefinedDeep({
    teacherId,
    schoolId,
    ownerUid: sanitizeFirestoreId(teacher.ownerUid || ownerUid, 'uid'),
    teacherCode: clampBoundedText(teacher.teacherCode, 64, teacherId),
    schoolNameBn: clampBoundedText(teacher.schoolNameBn, 200, ''),
    nameBn: clampBoundedText(teacher.nameBn, 120, 'Teacher'),
    nameEn: clampBoundedText(teacher.nameEn, 120, 'Teacher'),
    designation: clampBoundedText(teacher.designation, 80, 'Assistant Teacher'),
    qualification: clampBoundedText(teacher.qualification, 160, ''),
    joiningDate: clampBoundedText(teacher.joiningDate, 32, ''),
    subjects: Array.isArray(teacher.subjects)
      ? teacher.subjects.slice(0, 100).map((s) => clampBoundedText(s, 80))
      : [],
    assignedClasses: Array.isArray(teacher.assignedClasses)
      ? teacher.assignedClasses.slice(0, 100).map((c) => clampBoundedText(c, 48))
      : [],
    mobile: clampBoundedText(teacher.mobile, 24, ''),
    ...(teacher.email?.trim() ? { email: clampBoundedText(teacher.email, 254) } : {}),
    ...(teacher.nidNumber?.trim() ? { nidNumber: clampBoundedText(teacher.nidNumber, 40) } : {}),
    ...(teacher.dob?.trim() ? { dob: clampBoundedText(teacher.dob, 32) } : {}),
    ...(teacher.gender ? { gender: clampBoundedText(teacher.gender, 16) } : {}),
    ...(teacher.nationality?.trim() ? { nationality: clampBoundedText(teacher.nationality, 48) } : {}),
    ...(teacher.presentAddress?.trim() ? { presentAddress: clampBoundedText(teacher.presentAddress, 300) } : {}),
    ...(teacher.permanentAddress?.trim() ? { permanentAddress: clampBoundedText(teacher.permanentAddress, 300) } : {}),
    ...(teacher.username?.trim() ? { username: clampBoundedText(teacher.username, 80) } : {}),
    ...(teacher.uniqueIdCode?.trim() ? { uniqueIdCode: clampBoundedText(teacher.uniqueIdCode, 64) } : {}),
    verificationStatus: clampBoundedText(teacher.verificationStatus, 32, 'pending'),
    approvalStatus: clampBoundedText(teacher.approvalStatus, 32, 'pending'),
    ...(teacher.globalVerificationStatus
      ? { globalVerificationStatus: clampBoundedText(teacher.globalVerificationStatus, 32) }
      : {}),
    partBCompleted: Boolean(teacher.partBCompleted),
    ...(teacher.academicDegree?.trim() ? { academicDegree: clampBoundedText(teacher.academicDegree, 120) } : {}),
    ...(teacher.subjectMajor?.trim() ? { subjectMajor: clampBoundedText(teacher.subjectMajor, 120) } : {}),
    ...(teacher.training?.trim() ? { training: clampBoundedText(teacher.training, 200) } : {}),
    ...(teacher.experienceYears !== undefined
      ? { experienceYears: Math.min(80, Math.max(0, Math.trunc(Number(teacher.experienceYears) || 0))) }
      : {}),
    ...(teacher.previousInstitution?.trim()
      ? { previousInstitution: clampBoundedText(teacher.previousInstitution, 160) }
      : {}),
    ...(teacher.employmentStatus
      ? { employmentStatus: clampBoundedText(teacher.employmentStatus, 32) }
      : {}),
    ...(teacher.teacherType ? { teacherType: clampBoundedText(teacher.teacherType, 32) } : {}),
    performanceScore: Math.min(100, Math.max(0, Math.trunc(Number(teacher.performanceScore) || 0))),
    documents: Array.isArray(teacher.documents)
      ? teacher.documents.slice(0, 30).map((d) => clampBoundedText(d, 160))
      : [],
    ...(photoUrl ? { photoUrl } : {}),
    ...(coverImageUrl ? { coverImageUrl } : {}),
    status,
    isActive: status === 'active',
  });
}

export function buildFirestoreStudentPayload(student: StudentRecord, ownerUid: string) {
  const studentId = sanitizeFirestoreId(student.id, 'STU').slice(0, 64);
  const schoolId = sanitizeFirestoreId(student.schoolId, 'SCH').slice(0, 64);
  const status =
    student.status === 'active' ||
    student.status === 'pending' ||
    student.status === 'under_review' ||
    student.status === 'suspended' ||
    student.status === 'rejected' ||
    student.status === 'deactivated' ||
    student.status === 'archived'
      ? student.status
      : student.status === 'withdrawn'
        ? 'archived'
        : student.status === 'repeated'
          ? 'active'
          : 'pending';

  const photoUrl = clampSafeImageUrl(student.photoUrl);

  return stripUndefinedDeep({
    studentId,
    schoolId,
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    ...(student.guardianUserId?.trim()
      ? { guardianUid: sanitizeFirestoreId(student.guardianUserId, 'uid') }
      : {}),
    permanentId: clampBoundedText(student.permanentId, 64, studentId),
    schoolNameBn: clampBoundedText(student.schoolNameBn, 200, ''),
    nameBn: clampBoundedText(student.nameBn, 120, 'Student'),
    nameEn: clampBoundedText(student.nameEn, 120, 'Student'),
    ...(student.dob ? { dob: clampBoundedText(student.dob, 32) } : {}),
    ...(student.birthRegNo ? { birthRegNo: clampBoundedText(student.birthRegNo, 64) } : {}),
    ...(student.gender ? { gender: clampBoundedText(student.gender, 16) } : {}),
    ...(student.fatherName ? { fatherName: clampBoundedText(student.fatherName, 120) } : {}),
    ...(student.motherName ? { motherName: clampBoundedText(student.motherName, 120) } : {}),
    ...(student.guardianRelation ? { guardianRelation: clampBoundedText(student.guardianRelation, 48) } : {}),
    ...(student.emergencyContact ? { emergencyContact: clampBoundedText(student.emergencyContact, 24) } : {}),
    ...(student.guardianNid ? { guardianNid: clampBoundedText(student.guardianNid, 40) } : {}),
    ...(student.address ? { address: clampBoundedText(student.address, 300) } : {}),
    ...(student.bloodGroup ? { bloodGroup: clampBoundedText(student.bloodGroup, 16) } : {}),
    className: clampBoundedText(student.className, 64, 'Class 1'),
    section: clampBoundedText(student.section, 32, 'A'),
    roll: Math.min(99999, Math.max(1, Math.trunc(Number(student.roll) || 1))),
    academicYear: clampBoundedText(student.academicYear, 32, '2026'),
    ...(student.admissionDate ? { admissionDate: clampBoundedText(student.admissionDate, 32) } : {}),
    guardianMobile: clampBoundedText(student.guardianMobile, 24, ''),
    ...(student.activationCode ? { activationCode: clampBoundedText(student.activationCode, 64) } : {}),
    activated: Boolean(student.activated),
    ...(student.guardianLinkCode ? { guardianLinkCode: clampBoundedText(student.guardianLinkCode, 64) } : {}),
    ...(student.digitalIdSerial ? { digitalIdSerial: clampBoundedText(student.digitalIdSerial, 80) } : {}),
    ...(student.qrPayload ? { qrPayload: clampBoundedText(student.qrPayload, 240) } : {}),
    ...(student.username ? { username: clampBoundedText(student.username, 64) } : {}),
    verificationStatus: clampBoundedText(student.verificationStatus, 32, 'pending'),
    approvalStatus: clampBoundedText(student.approvalStatus, 32, 'pending'),
    attendancePct: Math.min(100, Math.max(0, Math.trunc(Number(student.attendancePct) || 0))),
    heightCm: Math.min(300, Math.max(0, Math.trunc(Number(student.heightCm) || 0))),
    weightKg: Math.min(300, Math.max(0, Math.trunc(Number(student.weightKg) || 0))),
    stipendStatus: clampBoundedText(student.stipendStatus, 32, 'not_applied'),
    ...(student.admittedByTeacherId
      ? { admittedByTeacherId: clampBoundedText(student.admittedByTeacherId, 64) }
      : {}),
    ...(student.admittedByTeacherName
      ? { admittedByTeacherName: clampBoundedText(student.admittedByTeacherName, 120) }
      : {}),
    ...(photoUrl ? { photoUrl } : {}),
    admissionHistory: Array.isArray(student.admissionHistory)
      ? student.admissionHistory.slice(0, 50).map((item) => clampBoundedText(item, 200))
      : [],
    status,
    isActive: status === 'active',
  });
}

export function mapFirestoreParentToRecord(
  rp: Record<string, unknown>,
  existing?: ParentAccountRecord
): ParentAccountRecord | null {
  const id = pickStr(rp.parentId, pickStr(rp.id, pickStr(rp._docId, existing?.id ?? '')));
  if (!id) return null;
  const rawGender = pickStr(rp.gender, existing?.gender ?? 'Other');
  const gender: ParentAccountRecord['gender'] =
    rawGender === 'Female' || rawGender === 'Male' || rawGender === 'Other' ? rawGender : 'Other';
  const mapped: ParentAccountRecord = {
    id,
    ownerUid: pickStr(rp.ownerUid, existing?.ownerUid ?? '') || undefined,
    schoolId: pickStr(rp.schoolId, existing?.schoolId ?? '') || undefined,
    name: pickStr(rp.name, existing?.name ?? 'Parent'),
    username: pickStr(rp.username, existing?.username ?? id),
    uniqueIdCode: pickStr(rp.uniqueIdCode, existing?.uniqueIdCode ?? id),
    email: pickStr(rp.email, existing?.email ?? '') || undefined,
    mobile: pickStr(rp.mobile, existing?.mobile ?? ''),
    address: pickStr(rp.address, existing?.address ?? '') || undefined,
    gender,
    photoUrl: pickStr(rp.photoUrl, existing?.photoUrl ?? '') || undefined,
    coverImageUrl: pickStr(rp.coverImageUrl, existing?.coverImageUrl ?? '') || undefined,
    password: existing?.password ?? '',
    linkedChildIds: Array.isArray(rp.linkedChildIds)
      ? pickStrArr(rp.linkedChildIds)
      : existing?.linkedChildIds ?? [],
    verificationStatus: (pickStr(
      rp.verificationStatus,
      existing?.verificationStatus ?? 'pending'
    ) as ParentAccountRecord['verificationStatus']),
    suspensionReason: pickStr(rp.suspensionReason, existing?.suspensionReason ?? '') || undefined,
    deactivationReason: pickStr(rp.deactivationReason, existing?.deactivationReason ?? '') || undefined,
    rejectionReason: pickStr(rp.rejectionReason, existing?.rejectionReason ?? '') || undefined,
    approvedBy: pickStr(rp.approvedBy, existing?.approvedBy ?? '') || undefined,
    approvedAt: pickStr(rp.approvedAt, existing?.approvedAt ?? '') || undefined,
    suspendedAt: pickStr(rp.suspendedAt, existing?.suspendedAt ?? '') || undefined,
    deactivatedAt: pickStr(rp.deactivatedAt, existing?.deactivatedAt ?? '') || undefined,
    rejectedAt: pickStr(rp.rejectedAt, existing?.rejectedAt ?? '') || undefined,
    lastStatusReason: pickStr(rp.lastStatusReason, existing?.lastStatusReason ?? '') || undefined,
    lastStatusAction: (pickStr(
      rp.lastStatusAction,
      existing?.lastStatusAction ?? ''
    ) || undefined) as ParentAccountRecord['lastStatusAction'],
    lastStatusUpdatedBy:
      pickStr(rp.lastStatusUpdatedBy, existing?.lastStatusUpdatedBy ?? '') || undefined,
    lastStatusUpdatedAt:
      pickStr(rp.lastStatusUpdatedAt, existing?.lastStatusUpdatedAt ?? '') || undefined,
    createdAt: pickStr(rp.createdAt, existing?.createdAt ?? '') || new Date().toISOString().slice(0, 10),
    updatedAt: pickStr(rp.updatedAt, existing?.updatedAt ?? '') || undefined,
  };
  return existing
    ? (nonDestructiveMergeRecord(
        existing as unknown as Record<string, unknown>,
        mapped as unknown as Record<string, unknown>
      ) as unknown as ParentAccountRecord)
    : mapped;
}

export function buildFirestoreParentPayload(
  parent: ParentAccountRecord,
  ownerUid: string,
  schoolId?: string
) {
  const parentId = sanitizeFirestoreId(parent.id, 'PAR').slice(0, 64);
  const verificationStatus =
    parent.verificationStatus === 'verified' ||
    parent.verificationStatus === 'active' ||
    parent.verificationStatus === 'approved' ||
    parent.verificationStatus === 'pending' ||
    parent.verificationStatus === 'suspended' ||
    parent.verificationStatus === 'deactivated' ||
    parent.verificationStatus === 'inactive' ||
    parent.verificationStatus === 'rejected' ||
    parent.verificationStatus === 'reverification_required'
      ? parent.verificationStatus
      : 'pending';
  const photoUrl = clampSafeImageUrl(parent.photoUrl);
  const coverImageUrl = clampSafeImageUrl(parent.coverImageUrl);
  const resolvedSchoolId = (schoolId ?? parent.schoolId ?? '').trim();
  const gender: 'Male' | 'Female' | 'Other' =
    parent.gender === 'Female' || parent.gender === 'Male' || parent.gender === 'Other'
      ? parent.gender
      : 'Other';

  return stripUndefinedDeep({
    parentId,
    ownerUid: sanitizeFirestoreId(parent.ownerUid || ownerUid, 'uid'),
    name: clampBoundedText(parent.name, 120, 'Guardian'),
    username: clampBoundedText(parent.username, 80, parentId),
    uniqueIdCode: clampBoundedText(parent.uniqueIdCode, 64, parentId),
    gender,
    mobile: clampBoundedText(parent.mobile, 24, ''),
    ...(parent.email?.trim() ? { email: clampBoundedText(parent.email, 254) } : {}),
    ...(parent.address?.trim() ? { address: clampBoundedText(parent.address, 300) } : {}),
    ...(resolvedSchoolId ? { schoolId: sanitizeFirestoreId(resolvedSchoolId, 'SCH').slice(0, 64) } : {}),
    linkedChildIds: Array.isArray(parent.linkedChildIds)
      ? parent.linkedChildIds.slice(0, 25).map((id) => clampBoundedText(id, 64))
      : [],
    verificationStatus,
    ...(parent.suspensionReason?.trim()
      ? { suspensionReason: clampBoundedText(parent.suspensionReason, 300) }
      : {}),
    ...(parent.deactivationReason?.trim()
      ? { deactivationReason: clampBoundedText(parent.deactivationReason, 300) }
      : {}),
    ...(parent.rejectionReason?.trim()
      ? { rejectionReason: clampBoundedText(parent.rejectionReason, 300) }
      : {}),
    ...(parent.approvedBy?.trim()
      ? { approvedBy: clampBoundedText(parent.approvedBy, 120) }
      : {}),
    ...(parent.approvedAt?.trim()
      ? { approvedAt: clampBoundedText(parent.approvedAt, 64) }
      : {}),
    ...(parent.suspendedAt?.trim()
      ? { suspendedAt: clampBoundedText(parent.suspendedAt, 64) }
      : {}),
    ...(parent.deactivatedAt?.trim()
      ? { deactivatedAt: clampBoundedText(parent.deactivatedAt, 64) }
      : {}),
    ...(parent.rejectedAt?.trim()
      ? { rejectedAt: clampBoundedText(parent.rejectedAt, 64) }
      : {}),
    ...(parent.lastStatusReason?.trim()
      ? { lastStatusReason: clampBoundedText(parent.lastStatusReason, 300) }
      : {}),
    ...(parent.lastStatusAction?.trim()
      ? { lastStatusAction: clampBoundedText(parent.lastStatusAction, 48) }
      : {}),
    ...(parent.lastStatusUpdatedBy?.trim()
      ? { lastStatusUpdatedBy: clampBoundedText(parent.lastStatusUpdatedBy, 120) }
      : {}),
    ...(parent.lastStatusUpdatedAt?.trim()
      ? { lastStatusUpdatedAt: clampBoundedText(parent.lastStatusUpdatedAt, 64) }
      : {}),
    ...(photoUrl ? { photoUrl } : {}),
    ...(coverImageUrl ? { coverImageUrl } : {}),
  });
}

export function buildFirestoreClassPayload(
  cls: ClassSectionRoomConfig,
  schoolId: string,
  ownerUid: string
) {
  const classId = sanitizeFirestoreId(cls.id, 'CLS').slice(0, 64);
  return stripUndefinedDeep({
    classId,
    schoolId: sanitizeFirestoreId(cls.schoolId || schoolId, 'SCH').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    className: clampBoundedText(cls.className, 64, 'Class 1'),
    section: clampBoundedText(cls.section, 32, 'A'),
    roomNo: clampBoundedText(cls.roomNo, 32, '101'),
    capacity: Math.min(500, Math.max(1, Math.trunc(Number(cls.capacity) || 40))),
    enrolledCount: Math.min(500, Math.max(0, Math.trunc(Number(cls.enrolledCount) || 0))),
    classTeacherId: clampBoundedText(cls.classTeacherId, 64, ''),
    ...(cls.classTeacherName?.trim()
      ? { classTeacherName: clampBoundedText(cls.classTeacherName, 120) }
      : {}),
    ...(cls.academicYear?.trim()
      ? { academicYear: clampBoundedText(cls.academicYear, 32) }
      : {}),
    ...(cls.groupName?.trim() ? { shift: clampBoundedText(cls.groupName, 32) } : {}),
    ...(cls.institutionType?.trim()
      ? { institutionType: clampBoundedText(cls.institutionType, 32) }
      : {}),
    ...(typeof cls.orderIndex === 'number'
      ? { orderIndex: Math.min(1000, Math.max(0, Math.trunc(cls.orderIndex))) }
      : {}),
    ...(cls.status === 'active' || cls.status === 'archived' ? { status: cls.status } : {}),
    ...(Array.isArray(cls.groups)
      ? { groups: cls.groups.slice(0, 20).map((g) => clampBoundedText(g, 32)) }
      : {}),
  });
}

export function buildFirestoreSubjectPayload(
  subject: AcademicSubjectConfig,
  schoolId: string,
  ownerUid: string
) {
  const subjectId = sanitizeFirestoreId(subject.id, 'SUBJ').slice(0, 64);
  return stripUndefinedDeep({
    subjectId,
    schoolId: sanitizeFirestoreId(subject.schoolId || schoolId, 'SCH').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    code: clampBoundedText(subject.code, 32, subjectId),
    nameBn: clampBoundedText(subject.nameBn, 120, 'Subject'),
    nameEn: clampBoundedText(subject.nameEn, 120, 'Subject'),
    classRange: clampBoundedText(subject.classRange, 64, 'Class 1 - Class 5'),
    ...(subject.className?.trim() ? { className: clampBoundedText(subject.className, 64) } : {}),
    category: clampBoundedText(subject.category || subject.type, 64, 'Compulsory'),
    isCompulsory: subject.type === 'Compulsory',
    isOptional: Boolean(subject.isOptional || subject.type === 'Optional'),
    weeklyPeriods: Math.min(40, Math.max(0, Math.trunc(Number(subject.weeklyPeriods) || 4))),
    fullMarks: Math.min(1000, Math.max(1, Math.trunc(Number(subject.fullMarks) || 100))),
    passMarks: Math.min(1000, Math.max(0, Math.trunc(Number(subject.passMarks) || 33))),
    ...(subject.institutionType?.trim()
      ? { institutionType: clampBoundedText(subject.institutionType, 32) }
      : {}),
    ...(subject.academicYear?.trim()
      ? { academicYear: clampBoundedText(subject.academicYear, 32) }
      : {}),
    ...(subject.status === 'active' || subject.status === 'archived'
      ? { status: subject.status }
      : {}),
  });
}

export function buildFirestoreInstitutionPayload(
  setup: SchoolSetupConfig,
  ownerUid: string,
  school?: SchoolRecord
) {
  const institutionId = sanitizeFirestoreId(setup.schoolId, 'SCH').slice(0, 64);
  return stripUndefinedDeep({
    institutionId,
    schoolId: institutionId,
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    nameBn: clampBoundedText(school?.nameBn, 200, 'PSMS Institution'),
    nameEn: clampBoundedText(school?.nameEn, 200, 'PSMS Institution'),
    institutionType: clampBoundedText(setup.schoolType || school?.schoolType, 48, 'PRIMARY'),
    schoolTypeLocked: Boolean(setup.schoolTypeLocked),
    academicYear: clampBoundedText(school?.academicYear, 32, '2026'),
    activeClasses: Array.isArray(setup.selectedClasses)
      ? setup.selectedClasses.slice(0, 200).map((c) => clampBoundedText(c, 64))
      : [],
    archivedClasses: Array.isArray(setup.archivedClasses)
      ? setup.archivedClasses.slice(0, 200).map((c) => clampBoundedText(c, 64))
      : [],
    status: 'active' as const,
  });
}

export function buildFirestoreInstitutionYearPayload(
  institutionId: string,
  academicYear: string,
  ownerUid: string,
  setup?: SchoolSetupConfig
) {
  const cleanInst = sanitizeFirestoreId(institutionId, 'SCH').slice(0, 64);
  const yearId = toFirestoreSlugId(academicYear || '2026', 'AY', 32);
  return stripUndefinedDeep({
    yearId,
    institutionId: cleanInst,
    schoolId: cleanInst,
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    academicYear: clampBoundedText(academicYear, 32, '2026'),
    institutionType: clampBoundedText(setup?.schoolType, 48, 'PRIMARY'),
    classCount: Array.isArray(setup?.selectedClasses) ? setup.selectedClasses.length : 0,
    isCurrent: true,
    status: 'active' as const,
  });
}

export function buildFirestoreInstitutionClassPayload(
  institutionId: string,
  academicYear: string,
  className: string,
  ownerUid: string,
  cfg?: ClassStructureConfig,
  orderIndex = 0,
  status: 'active' | 'archived' = 'active'
) {
  const cleanInst = sanitizeFirestoreId(institutionId, 'SCH').slice(0, 64);
  const cleanYear = toFirestoreSlugId(academicYear || '2026', 'AY', 32);
  const classId = toFirestoreSlugId(className, 'CLS', 64);
  return stripUndefinedDeep({
    classId,
    institutionId: cleanInst,
    schoolId: cleanInst,
    academicYear: cleanYear,
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    className: clampBoundedText(className, 64, 'Class'),
    orderIndex: Math.min(1000, Math.max(0, Math.trunc(Number(cfg?.orderIndex ?? orderIndex) || 0))),
    status: cfg?.status ?? status,
    groups: Array.isArray(cfg?.selectedGroups)
      ? cfg.selectedGroups.slice(0, 20).map((g) => clampBoundedText(g, 32))
      : [],
    sections: Array.isArray(cfg?.sections)
      ? cfg.sections.slice(0, 50).map((sec) => ({
          id: clampBoundedText(sec.id, 64),
          divisionNameBn: clampBoundedText(sec.divisionNameBn, 64),
          divisionNameEn: clampBoundedText(sec.divisionNameEn, 64),
        }))
      : [],
    subjectCount: Array.isArray(cfg?.subjects) ? cfg.subjects.length : 0,
  });
}

export function buildFirestoreInstitutionSubjectPayload(
  subject: SchoolSubjectRecord,
  ownerUid: string
) {
  const cleanInst = sanitizeFirestoreId(subject.schoolId, 'SCH').slice(0, 64);
  const cleanYear = toFirestoreSlugId(subject.academicYear || '2026', 'AY', 32);
  const classId = toFirestoreSlugId(subject.className || 'general', 'CLS', 64);
  const subjectId = sanitizeFirestoreId(subject.id, 'SUBJ').slice(0, 64);
  return stripUndefinedDeep({
    subjectId,
    institutionId: cleanInst,
    schoolId: cleanInst,
    yearId: cleanYear,
    classId,
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    code: clampBoundedText(subject.code, 32, subjectId),
    nameBn: clampBoundedText(subject.nameBn, 120, 'Subject'),
    nameEn: clampBoundedText(subject.nameEn, 120, 'Subject'),
    className: clampBoundedText(subject.className, 64, 'Class 1'),
    academicYear: clampBoundedText(subject.academicYear, 32, '2026'),
    ...(subject.institutionType ? { institutionType: clampBoundedText(subject.institutionType, 48) } : {}),
    ...(subject.groupName ? { groupName: clampBoundedText(subject.groupName, 32) } : {}),
    ...(subject.category ? { category: clampBoundedText(subject.category, 64) } : {}),
    subjectType: clampBoundedText(subject.type, 32, 'Compulsory'),
    origin: subject.origin === 'government' ? 'government' : 'institution',
    weeklyPeriods: Math.min(40, Math.max(0, Math.trunc(Number(subject.weeklyPeriods) || 4))),
    fullMarks: Math.min(1000, Math.max(1, Math.trunc(Number(subject.fullMarks) || 100))),
    passMarks: Math.min(1000, Math.max(0, Math.trunc(Number(subject.passMarks) || 33))),
    status: subject.status === 'archived' ? 'archived' : 'active',
  });
}

export function buildFirestoreAcademicYearPayload(
  recordKind: 'year' | 'calendar_event',
  item: AcademicYearRecord | AcademicCalendarEvent,
  ownerUid: string,
  schoolId = 'global'
) {
  const yearId = sanitizeFirestoreId(item.id, recordKind === 'year' ? 'AY' : 'ACE').slice(0, 64);
  const safeSchoolId = sanitizeFirestoreId(schoolId || 'global', 'global').slice(0, 64);
  if (recordKind === 'year') {
    const yr = item as AcademicYearRecord;
    return stripUndefinedDeep({
      yearId,
      schoolId: safeSchoolId,
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      recordKind: 'year' as const,
      yearLabel: clampBoundedText(yr.yearLabel, 64, '2026'),
      startDate: clampBoundedText(yr.startDate, 32, '2026-01-01'),
      endDate: clampBoundedText(yr.endDate, 32, '2026-12-31'),
      isCurrent: Boolean(yr.isCurrent),
      isArchived: Boolean(yr.isArchived),
      passRatePct: Math.min(100, Math.max(0, Math.trunc(Number(yr.passRatePct) || 0))),
      avgAttendancePct: Math.min(100, Math.max(0, Math.trunc(Number(yr.avgAttendancePct) || 0))),
      terms: Array.isArray(yr.terms) ? yr.terms.slice(0, 20) : [],
    });
  }
  const ev = item as AcademicCalendarEvent;
  return stripUndefinedDeep({
    yearId,
    schoolId: safeSchoolId,
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    recordKind: 'calendar_event' as const,
    yearLabel: clampBoundedText(ev.academicYearId, 64, ''),
    startDate: clampBoundedText(ev.date, 32, ''),
    ...(ev.endDate ? { endDate: clampBoundedText(ev.endDate, 32) } : {}),
    eventTitleBn: clampBoundedText(ev.titleBn, 200, 'Event'),
    eventTitleEn: clampBoundedText(ev.titleEn, 200, 'Event'),
    eventType: clampBoundedText(ev.type, 32, 'school_event'),
  });
}

export function buildFirestoreTeacherAssignmentPayload(
  recordKind: 'subject_assignment' | 'school_assignment' | 'teacher_attendance' | 'teacher_leave',
  item:
    | TeacherSubjectAssignment
    | TeacherSchoolAssignment
    | TeacherAttendanceLog
    | TeacherLeaveRecord,
  ownerUid: string,
  fallbackSchoolId = 'global'
) {
  const assignmentId = sanitizeFirestoreId(item.id, 'ASG').slice(0, 64);
  if (recordKind === 'subject_assignment') {
    const asg = item as TeacherSubjectAssignment;
    return stripUndefinedDeep({
      assignmentId,
      recordKind: 'subject_assignment' as const,
      schoolId: sanitizeFirestoreId(fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      teacherId: clampBoundedText(asg.teacherId, 64, 'TCH'),
      teacherName: clampBoundedText(asg.teacherName, 120, 'Teacher'),
      className: clampBoundedText(asg.className, 64, 'Class 1'),
      section: clampBoundedText(asg.section, 32, 'A'),
      subjectBn: clampBoundedText(asg.subjectBn, 120, ''),
      subjectEn: clampBoundedText(asg.subjectEn, 120, ''),
      weeklyPeriods: Math.min(80, Math.max(0, Math.trunc(Number(asg.weeklyPeriods) || 0))),
      assignedDate: clampBoundedText(asg.assignedDate, 32, ''),
      room: clampBoundedText(asg.room, 48, ''),
      extra: {
        academicYear: asg.academicYear,
        subjectCode: asg.subjectCode,
        assignedBy: asg.assignedBy,
      },
    });
  }
  if (recordKind === 'school_assignment') {
    const tsa = item as TeacherSchoolAssignment;
    return stripUndefinedDeep({
      assignmentId,
      recordKind: 'school_assignment' as const,
      schoolId: sanitizeFirestoreId(tsa.schoolId || fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      teacherId: clampBoundedText(tsa.teacherId, 64, 'TCH'),
      teacherCode: clampBoundedText(tsa.teacherCode, 64, ''),
      schoolNameBn: clampBoundedText(tsa.schoolNameBn, 200, ''),
      designation: clampBoundedText(tsa.designation, 120, ''),
      department: clampBoundedText(tsa.department, 120, ''),
      room: clampBoundedText(tsa.room, 48, ''),
      assignedClasses: Array.isArray(tsa.assignedClasses) ? tsa.assignedClasses.slice(0, 30) : [],
      assignedSubjects: Array.isArray(tsa.assignedSubjects) ? tsa.assignedSubjects.slice(0, 40) : [],
      sections: Array.isArray(tsa.sections) ? tsa.sections.slice(0, 20) : [],
      approvalStatus: clampBoundedText(tsa.approvalStatus, 32, 'pending'),
      employmentStatus: clampBoundedText(tsa.employmentStatus, 32, 'Active'),
      assignedDate: clampBoundedText(tsa.joiningDate, 32, ''),
      permissions: tsa.permissions ?? {},
      extra: {
        appliedAt: tsa.appliedAt,
        approvedAt: tsa.approvedAt ?? '',
        approvedBy: tsa.approvedBy ?? '',
        rejectionReason: tsa.rejectionReason ?? '',
        classSchedule: tsa.classSchedule ?? '',
      },
    });
  }
  if (recordKind === 'teacher_attendance') {
    const att = item as TeacherAttendanceLog;
    return stripUndefinedDeep({
      assignmentId,
      recordKind: 'teacher_attendance' as const,
      schoolId: sanitizeFirestoreId(fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      teacherId: clampBoundedText(att.teacherId, 64, 'TCH'),
      date: clampBoundedText(att.date, 32, ''),
      attendanceStatus: clampBoundedText(att.status, 32, 'present'),
      ...(att.checkInTime ? { checkInTime: clampBoundedText(att.checkInTime, 32) } : {}),
      ...(att.checkOutTime ? { checkOutTime: clampBoundedText(att.checkOutTime, 32) } : {}),
      ...(att.note ? { extra: { note: clampBoundedText(att.note, 300) } } : {}),
    });
  }
  const lv = item as TeacherLeaveRecord;
  return stripUndefinedDeep({
    assignmentId,
    recordKind: 'teacher_leave' as const,
    schoolId: sanitizeFirestoreId(lv.schoolId || fallbackSchoolId, 'global').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    teacherId: clampBoundedText(lv.teacherId, 64, 'TCH'),
    teacherName: clampBoundedText(lv.teacherName, 120, 'Teacher'),
    date: clampBoundedText(lv.startDateTime, 32, ''),
    approvalStatus: clampBoundedText(lv.status, 32, 'pending'),
    extra: {
      startDateTime: lv.startDateTime,
      endDateTime: lv.endDateTime,
      reason: lv.reason,
      earlyReturnRequested: Boolean(lv.earlyReturnRequested),
      earlyReturnReason: lv.earlyReturnReason ?? '',
      earlyReturnStatus: lv.earlyReturnStatus ?? '',
      approvedBy: lv.approvedBy ?? '',
      createdAt: lv.createdAt,
    },
  });
}

export function buildFirestoreRoutinePayload(
  recordKind: 'master' | 'slot' | 'substitute_permission',
  item: MasterRoutineRecord | RoutineSlot | SubstitutePermissionRecord,
  ownerUid: string,
  fallbackSchoolId = 'global'
) {
  const routineId = sanitizeFirestoreId(item.id, 'RTN').slice(0, 64);
  if (recordKind === 'master') {
    const mr = item as MasterRoutineRecord;
    return stripUndefinedDeep({
      routineId,
      recordKind: 'master' as const,
      schoolId: sanitizeFirestoreId(mr.schoolId || fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      className: clampBoundedText(mr.className, 64, 'Class 1'),
      section: clampBoundedText(mr.section, 32, 'A'),
      titleBn: clampBoundedText(mr.titleBn, 200, 'Master Routine'),
      titleEn: clampBoundedText(mr.titleEn, 200, 'Master Routine'),
      routineType: clampBoundedText(mr.routineType, 48, 'weekly'),
      academicYear: clampBoundedText(mr.academicYear, 32, '2026'),
      version: Math.min(1000, Math.max(1, Math.trunc(Number(mr.version) || 1))),
      status: clampBoundedText(mr.status, 48, 'Active'),
      periods: Array.isArray(mr.schedules) ? mr.schedules.slice(0, 150) : [],
      extra: {
        days: mr.days,
        periodsConfig: mr.periods,
        versions: Array.isArray(mr.versions) ? mr.versions.slice(-5) : [],
        month: mr.month ?? '',
        isTemporary: Boolean(mr.isTemporary),
        startDate: mr.startDate ?? '',
        endDate: mr.endDate ?? '',
        createdBy: mr.createdBy,
        createdAt: mr.createdAt,
        updatedAt: mr.updatedAt,
      },
    });
  }
  if (recordKind === 'slot') {
    const sl = item as RoutineSlot;
    return stripUndefinedDeep({
      routineId,
      recordKind: 'slot' as const,
      schoolId: sanitizeFirestoreId(sl.schoolId || fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      className: clampBoundedText(sl.className, 64, 'Class 1'),
      section: clampBoundedText(sl.section, 32, 'A'),
      status: clampBoundedText(sl.status, 48, 'pending'),
      ...(sl.dayOfWeek ? { day: clampBoundedText(sl.dayOfWeek, 32) } : {}),
      period: Math.min(30, Math.max(0, Math.trunc(Number(sl.period) || 1))),
      timeRange: clampBoundedText(sl.timeRange, 64, ''),
      subjectBn: clampBoundedText(sl.subjectBn, 120, ''),
      subjectEn: clampBoundedText(sl.subjectEn, 120, ''),
      teacherId: clampBoundedText(sl.teacherId, 64, ''),
      teacherName: clampBoundedText(sl.teacherName, 120, ''),
      roomNo: clampBoundedText(sl.room, 48, ''),
      ...(sl.lessonTopic ? { lessonTopic: clampBoundedText(sl.lessonTopic, 400) } : {}),
      ...(sl.homeworkText ? { homeworkText: clampBoundedText(sl.homeworkText, 1000) } : {}),
      ...(sl.substituteTeacher ? { substituteTeacher: clampBoundedText(sl.substituteTeacher, 120) } : {}),
      ...(sl.substituteTeacherId ? { substituteTeacherId: clampBoundedText(sl.substituteTeacherId, 64) } : {}),
      ...(sl.substituteReason ? { substituteReason: clampBoundedText(sl.substituteReason, 240) } : {}),
      ...(sl.cancelledReason ? { cancelReason: clampBoundedText(sl.cancelledReason, 240) } : {}),
      ...(sl.cancelledRemarks ? { cancelRemarks: clampBoundedText(sl.cancelledRemarks, 300) } : {}),
      ...(sl.session ? { session: sl.session } : {}),
      extra: {
        endsAt: sl.endsAt ?? '',
        startedAt: sl.startedAt ?? '',
        durationMins: sl.durationMins ?? 40,
        substitutePermissionId: sl.substitutePermissionId ?? '',
      },
    });
  }
  const sp = item as SubstitutePermissionRecord;
  return stripUndefinedDeep({
    routineId,
    recordKind: 'substitute_permission' as const,
    schoolId: sanitizeFirestoreId(sp.schoolId || fallbackSchoolId, 'global').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    className: clampBoundedText(sp.className, 64, ''),
    section: clampBoundedText(sp.section, 32, ''),
    subjectBn: clampBoundedText(sp.subjectBn, 120, ''),
    subjectEn: clampBoundedText(sp.subjectEn, 120, ''),
    teacherId: clampBoundedText(sp.ownerTeacherId, 64, ''),
    teacherName: clampBoundedText(sp.ownerTeacherName, 120, ''),
    substituteTeacher: clampBoundedText(sp.substituteTeacherName, 120, ''),
    substituteTeacherId: clampBoundedText(sp.substituteTeacherId, 64, ''),
    substituteReason: clampBoundedText(sp.reason, 240, ''),
    day: clampBoundedText(sp.date, 32, ''),
    timeRange: clampBoundedText(sp.timeRange, 64, ''),
    status: clampBoundedText(sp.status, 48, 'pending_admin'),
    extra: {
      slotId: sp.slotId,
      durationDays: sp.durationDays,
      createdAt: sp.createdAt,
      reviewedBy: sp.reviewedBy ?? '',
    },
  });
}

export function buildFirestoreLessonPayload(
  recordKind: 'daily_lesson' | 'lesson_plan' | 'classwork' | 'homework',
  item: DailyLessonHomeworkItem | LessonPlanItem | ClassworkItem | AssignmentItem,
  ownerUid: string,
  fallbackSchoolId = 'global'
) {
  const lessonId = sanitizeFirestoreId(item.id, 'LSN').slice(0, 64);
  if (recordKind === 'daily_lesson') {
    const dl = item as DailyLessonHomeworkItem;
    return stripUndefinedDeep({
      lessonId,
      recordKind: 'daily_lesson' as const,
      schoolId: sanitizeFirestoreId(dl.schoolId || fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      teacherId: clampBoundedText(dl.teacherId, 64, ''),
      teacherName: clampBoundedText(dl.teacherName, 120, ''),
      className: clampBoundedText(dl.className, 64, ''),
      section: clampBoundedText(dl.section, 32, ''),
      subjectBn: clampBoundedText(dl.subjectBn, 120, ''),
      subjectEn: clampBoundedText(dl.subjectEn, 120, ''),
      date: clampBoundedText(dl.date, 32, ''),
      dueDate: clampBoundedText(dl.dueDate, 32, ''),
      titleBn: clampBoundedText(dl.lessonTitleBn, 240, 'Lesson'),
      titleEn: clampBoundedText(dl.lessonTitleEn, 240, 'Lesson'),
      homeworkTextBn: clampBoundedText(dl.homeworkTextBn, 1500, ''),
      homeworkTextEn: clampBoundedText(dl.homeworkTextEn, 1500, ''),
      status: clampBoundedText(dl.status, 48, 'published'),
      studentStates: dl.studentStates ?? {},
      extra: {
        academicYear: dl.academicYear,
        attachmentLabel: dl.attachmentLabel ?? '',
      },
    });
  }
  if (recordKind === 'lesson_plan') {
    const lp = item as LessonPlanItem;
    return stripUndefinedDeep({
      lessonId,
      recordKind: 'lesson_plan' as const,
      schoolId: sanitizeFirestoreId(fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      teacherId: clampBoundedText(lp.teacherId, 64, ''),
      teacherName: clampBoundedText(lp.teacherName, 120, ''),
      className: clampBoundedText(lp.className, 64, ''),
      subjectBn: clampBoundedText(lp.subjectBn, 120, ''),
      subjectEn: clampBoundedText(lp.subjectEn, 120, ''),
      titleBn: clampBoundedText(lp.chapterTitle, 240, 'Lesson Plan'),
      lessonTopic: clampBoundedText(lp.lessonTopic, 500, ''),
      status: clampBoundedText(lp.status, 48, 'planned'),
      extra: {
        learningObjective: lp.learningObjective,
        teachingMethod: lp.teachingMethod,
        durationMins: lp.durationMins,
      },
    });
  }
  if (recordKind === 'classwork') {
    const cw = item as ClassworkItem;
    return stripUndefinedDeep({
      lessonId,
      recordKind: 'classwork' as const,
      schoolId: sanitizeFirestoreId(fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      teacherId: clampBoundedText(cw.teacherId, 64, ''),
      teacherName: clampBoundedText(cw.teacherName, 120, ''),
      className: clampBoundedText(cw.className, 64, ''),
      section: clampBoundedText(cw.section, 32, ''),
      subjectBn: clampBoundedText(cw.subjectBn, 120, ''),
      subjectEn: clampBoundedText(cw.subjectEn, 120, ''),
      date: clampBoundedText(cw.date, 32, ''),
      titleBn: clampBoundedText(cw.titleBn, 240, 'Classwork'),
      titleEn: clampBoundedText(cw.titleEn, 240, 'Classwork'),
      lessonTopic: clampBoundedText(cw.topic, 500, ''),
      studentStatuses: Array.isArray(cw.studentStatuses) ? cw.studentStatuses.slice(0, 300) : [],
    });
  }
  const hw = item as AssignmentItem;
  return stripUndefinedDeep({
    lessonId,
    recordKind: 'homework' as const,
    schoolId: sanitizeFirestoreId(fallbackSchoolId, 'global').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    className: clampBoundedText(hw.className, 64, ''),
    subjectBn: clampBoundedText(hw.subjectBn, 120, ''),
    subjectEn: clampBoundedText(hw.subjectEn, 120, ''),
    dueDate: clampBoundedText(hw.dueDate, 32, ''),
    titleBn: clampBoundedText(hw.titleBn, 240, 'Assignment'),
    titleEn: clampBoundedText(hw.titleEn, 240, 'Assignment'),
    status: clampBoundedText(hw.status, 48, 'pending'),
    extra: {
      studentId: hw.studentId,
      isHomework: Boolean(hw.isHomework),
      score: hw.score ?? null,
      maxScore: hw.maxScore ?? null,
      feedback: hw.feedback ?? '',
    },
  });
}

export function buildFirestoreExamRoutinePayload(routine: ExamRoutineRecord, ownerUid: string) {
  const routineId = sanitizeFirestoreId(routine.id, 'EXRT').slice(0, 64);
  return stripUndefinedDeep({
    routineId,
    schoolId: sanitizeFirestoreId(routine.schoolId || 'global', 'global').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    titleBn: clampBoundedText(routine.examTitleBn, 200, 'Exam Routine'),
    titleEn: clampBoundedText(routine.examTitleEn, 200, 'Exam Routine'),
    className: clampBoundedText(routine.className, 64, 'Class 1'),
    academicYear: clampBoundedText(routine.academicYear, 32, '2026'),
    status: clampBoundedText(routine.status, 48, 'Draft'),
    entries: Array.isArray(routine.slots) ? routine.slots.slice(0, 200) : [],
    extra: {
      examId: routine.examId,
      section: routine.section,
      createdBy: routine.createdBy,
      approvedBy: routine.approvedBy ?? '',
      createdAt: routine.createdAt,
      updatedAt: routine.updatedAt,
      publishedAt: routine.publishedAt ?? '',
    },
  });
}

export function buildFirestoreAttendancePayload(
  entry: StudentAttendanceHistoryEntry,
  recordedByUid: string
) {
  const attendanceId = sanitizeFirestoreId(entry.id, 'ATT').slice(0, 64);
  const status =
    entry.status === 'present' || entry.status === 'late' || entry.status === 'absent'
      ? entry.status
      : 'present';
  const source =
    entry.source === 'auto_camera' ||
    entry.source === 'manual_teacher' ||
    entry.source === 'kiosk'
      ? entry.source
      : 'manual_teacher';

  return stripUndefinedDeep({
    attendanceId,
    schoolId: sanitizeFirestoreId(entry.schoolId, 'SCH').slice(0, 64),
    studentId: sanitizeFirestoreId(entry.studentId, 'STU').slice(0, 64),
    recordedByUid: sanitizeFirestoreId(recordedByUid, 'uid'),
    dateIso: clampBoundedText(entry.dateIso, 20, new Date().toISOString().slice(0, 10)),
    ...(entry.scanTime ? { scanTime: clampBoundedText(entry.scanTime, 32) } : {}),
    status,
    source,
    guardianNotified: Boolean(entry.guardianNotified),
  });
}

export function buildFirestoreExamPayload(exam: ExamRecord, createdByUid: string) {
  const examId = sanitizeFirestoreId(exam.id, 'EXM').slice(0, 64);
  const status =
    exam.status === 'scheduled' ||
    exam.status === 'marks_entry' ||
    exam.status === 'finalized' ||
    exam.status === 'published' ||
    exam.status === 'held'
      ? exam.status
      : 'scheduled';

  return stripUndefinedDeep({
    examId,
    schoolId: sanitizeFirestoreId(exam.schoolId || 'global', 'global').slice(0, 64),
    createdByUid: sanitizeFirestoreId(createdByUid, 'uid'),
    titleBn: clampBoundedText(exam.titleBn, 200, 'Exam'),
    titleEn: clampBoundedText(exam.titleEn, 200, 'Exam'),
    className: clampBoundedText(exam.className, 64, 'All'),
    dateRange: clampBoundedText(exam.dateRange, 100, new Date().toISOString().slice(0, 10)),
    status,
    centralPublished: Boolean(exam.centralPublished),
    fullMarks: Math.min(1000, Math.max(1, Math.trunc(Number(exam.fullMarks) || 100))),
    ...(exam.examCategory ? { examCategory: clampBoundedText(exam.examCategory, 48) } : {}),
    ...(exam.subjectBn ? { subjectBn: clampBoundedText(exam.subjectBn, 120) } : {}),
    ...(exam.subjectEn ? { subjectEn: clampBoundedText(exam.subjectEn, 120) } : {}),
    ...(exam.createdByTeacherId ? { createdByTeacherId: clampBoundedText(exam.createdByTeacherId, 64) } : {}),
    ...(exam.createdByRole ? { createdByRole: clampBoundedText(exam.createdByRole, 32) } : {}),
    ...(exam.createdByName ? { createdByName: clampBoundedText(exam.createdByName, 120) } : {}),
    ...(exam.academicYear ? { academicYear: clampBoundedText(exam.academicYear, 32) } : {}),
    isLocked: Boolean(exam.isCentralControlled && !exam.centralApproved),
    ...(exam.finalizedBy ? { finalizedBy: clampBoundedText(exam.finalizedBy, 120) } : {}),
    ...(exam.finalizedAt ? { finalizedAt: clampBoundedText(exam.finalizedAt, 64) } : {}),
    ...(exam.publishedAt ? { publishedAt: clampBoundedText(exam.publishedAt, 64) } : {}),
    entries: Array.isArray(exam.entries) ? exam.entries.slice(0, 500) : [],
  });
}

export function buildFirestoreResultPayload(
  examId: string,
  schoolId: string,
  entry: ExamMarkEntry,
  publishedByUid: string,
  statusLabel = 'published'
) {
  const cleanExamId = sanitizeFirestoreId(examId, 'EXM').slice(0, 64);
  const cleanStudentId = sanitizeFirestoreId(entry.studentId, 'STU').slice(0, 64);
  const cleanSubjectKey = sanitizeFirestoreId(entry.subjectEn || 'SUBJ', 'SUBJ').slice(0, 24);
  const resultId = sanitizeFirestoreId(`${cleanExamId}_${cleanStudentId}_${cleanSubjectKey}`, 'RES').slice(
    0,
    64
  );

  const written = Math.min(500, Math.max(0, Math.trunc(Number(entry.written) || 0)));
  const mcq = Math.min(500, Math.max(0, Math.trunc(Number(entry.mcq) || 0)));
  const oral = Math.min(500, Math.max(0, Math.trunc(Number(entry.oral) || 0)));
  const continuous = Math.min(500, Math.max(0, Math.trunc(Number(entry.continuous) || 0)));
  const fullMarks = Math.min(1000, Math.max(1, Math.trunc(Number(entry.fullMarks) || 100)));
  const passMarks = Math.min(1000, Math.max(0, Math.trunc(Number(entry.passMarks) || 33)));
  const totalMarks = Math.min(1000, written + mcq + oral + continuous);

  return stripUndefinedDeep({
    resultId,
    examId: cleanExamId,
    schoolId: sanitizeFirestoreId(schoolId || 'global', 'global').slice(0, 64),
    studentId: cleanStudentId,
    publishedByUid: sanitizeFirestoreId(publishedByUid, 'uid'),
    studentName: clampBoundedText(entry.studentName, 120, 'Student'),
    ...(entry.className ? { className: clampBoundedText(entry.className, 64) } : {}),
    roll: Math.min(99999, Math.max(1, Math.trunc(Number(entry.roll) || 1))),
    subjectBn: clampBoundedText(entry.subjectBn, 120, ''),
    subjectEn: clampBoundedText(entry.subjectEn, 80, 'General'),
    written,
    mcq,
    oral,
    continuous,
    passMarks,
    totalMarks,
    fullMarks,
    passed: totalMarks >= passMarks,
    status: clampBoundedText(statusLabel, 32, 'published'),
  });
}

export function buildFirestoreResultSubmissionPayload(
  recordKind: 'submission' | 'grading_rule' | 'result_audit',
  item: SubjectResultSubmission | GradingRuleItem | ResultAuditEntry,
  ownerUid: string,
  fallbackSchoolId = 'global'
) {
  const submissionId = sanitizeFirestoreId(item.id, 'SUBM').slice(0, 64);
  if (recordKind === 'submission') {
    const sub = item as SubjectResultSubmission;
    return stripUndefinedDeep({
      submissionId,
      recordKind: 'submission' as const,
      schoolId: sanitizeFirestoreId(sub.schoolId || fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      examId: clampBoundedText(sub.examId, 64, ''),
      className: clampBoundedText(sub.className, 64, ''),
      subjectBn: clampBoundedText(sub.subjectBn, 120, ''),
      subjectEn: clampBoundedText(sub.subjectEn, 120, ''),
      teacherId: clampBoundedText(sub.teacherId, 64, ''),
      teacherName: clampBoundedText(sub.teacherName, 120, ''),
      status: clampBoundedText(sub.status, 48, 'submitted'),
      extra: {
        academicYear: sub.academicYear,
        submittedAt: sub.submittedAt ?? '',
        verifiedBy: sub.verifiedBy ?? '',
        correctionNote: sub.correctionNote ?? '',
      },
    });
  }
  if (recordKind === 'grading_rule') {
    const gr = item as GradingRuleItem;
    return stripUndefinedDeep({
      submissionId,
      recordKind: 'grading_rule' as const,
      schoolId: sanitizeFirestoreId(fallbackSchoolId, 'global').slice(0, 64),
      ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
      status: clampBoundedText(gr.letterGrade, 48, 'A+'),
      extra: {
        minPercent: gr.minPercent,
        maxPercent: gr.maxPercent,
        letterGrade: gr.letterGrade,
        gradePoint: gr.gradePoint,
        remarkBn: gr.remarkBn,
        remarkEn: gr.remarkEn,
      },
    });
  }
  const aud = item as ResultAuditEntry;
  return stripUndefinedDeep({
    submissionId,
    recordKind: 'result_audit' as const,
    schoolId: sanitizeFirestoreId(aud.schoolId || fallbackSchoolId, 'global').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    examId: clampBoundedText(aud.examId, 64, ''),
    className: clampBoundedText(aud.className, 64, ''),
    subjectEn: clampBoundedText(aud.subjectEn, 120, ''),
    teacherName: clampBoundedText(aud.actorName, 120, ''),
    status: clampBoundedText(aud.action, 48, 'marks_entered'),
    extra: {
      actorRole: aud.actorRole,
      timestamp: aud.timestamp,
      note: aud.note ?? '',
    },
  });
}

export function buildFirestoreFeePayload(
  fee: FeeRecord,
  ownerUid: string,
  guardianUid?: string
) {
  const feeId = sanitizeFirestoreId(fee.id, 'FEE').slice(0, 64);
  return stripUndefinedDeep({
    feeId,
    schoolId: sanitizeFirestoreId(fee.schoolId || 'global', 'global').slice(0, 64),
    studentId: sanitizeFirestoreId(fee.studentId, 'STU').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    ...(guardianUid?.trim() ? { guardianUid: sanitizeFirestoreId(guardianUid, 'uid') } : {}),
    studentName: clampBoundedText(fee.studentName, 120, 'Student'),
    className: clampBoundedText(fee.className, 64, ''),
    titleBn: clampBoundedText(fee.categoryBn || fee.categoryEn, 200, 'Tuition Fee'),
    month: clampBoundedText(fee.month, 48, ''),
    totalAmount: Math.min(1000000, Math.max(0, Math.trunc(Number(fee.totalAmount) || 0))),
    paidAmount: Math.min(1000000, Math.max(0, Math.trunc(Number(fee.paidAmount) || 0))),
    paidDate: clampBoundedText(fee.paidDate, 32, ''),
    method: clampBoundedText(fee.method, 32, 'Unpaid'),
    receiptNo: clampBoundedText(fee.receiptNo, 64, ''),
    transactionRef: clampBoundedText(fee.transactionRef, 80, ''),
  });
}

export type SchoolConfigRecordKind =
  | 'school_setup'
  | 'school_subject'
  | 'subject_lock'
  | 'teacher_permission'
  | 'master_framework'
  | 'daily_ops'
  | 'holiday'
  | 'promotion'
  | 'official_doc';

export function buildFirestoreEnrollmentPayload(
  enrollment: StudentEnrollmentRecord,
  ownerUid: string
) {
  const enrollmentId = sanitizeFirestoreId(enrollment.id, 'ENR').slice(0, 64);
  const studentId = sanitizeFirestoreId(enrollment.studentId, 'STU').slice(0, 64);
  const schoolId = sanitizeFirestoreId(enrollment.schoolId, 'SCH').slice(0, 64);
  return stripUndefinedDeep({
    enrollmentId,
    studentId,
    schoolId,
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    academicYear: clampBoundedText(enrollment.academicYear, 32, '2026'),
    className: clampBoundedText(enrollment.className, 64, ''),
    section: clampBoundedText(enrollment.section, 32, 'Section A'),
    roll: Math.min(99999, Math.max(1, Math.trunc(Number(enrollment.roll) || 1))),
    status: clampBoundedText(enrollment.status, 32, 'pending'),
    ...(enrollment.admissionType
      ? { admissionType: clampBoundedText(enrollment.admissionType, 24) }
      : {}),
    ...(enrollment.gender ? { gender: clampBoundedText(enrollment.gender, 16) } : {}),
    ...(typeof enrollment.isCurrent === 'boolean' ? { isCurrent: enrollment.isCurrent } : {}),
    ...(enrollment.previousClassName
      ? { previousClassName: clampBoundedText(enrollment.previousClassName, 64) }
      : {}),
    ...(enrollment.previousSection
      ? { previousSection: clampBoundedText(enrollment.previousSection, 32) }
      : {}),
    admittedByRole: clampBoundedText(enrollment.admittedByRole, 32, 'school_admin'),
    ...(enrollment.admittedByTeacherId
      ? { admittedByTeacherId: clampBoundedText(enrollment.admittedByTeacherId, 64) }
      : {}),
    ...(enrollment.admittedByName
      ? { admittedByName: clampBoundedText(enrollment.admittedByName, 120) }
      : {}),
    enrolledAt: clampBoundedText(enrollment.enrolledAt, 64, new Date().toISOString()),
  });
}

export function buildFirestoreBenefitProgramPayload(
  program: BenefitProgramRecord,
  ownerUid: string
) {
  return stripUndefinedDeep({
    programId: sanitizeFirestoreId(program.id, 'PROG').slice(0, 64),
    schoolId: sanitizeFirestoreId(program.schoolId, 'SCH').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    academicYear: clampBoundedText(program.academicYear, 32, '2026'),
    nameBn: clampBoundedText(program.nameBn, 120, program.nameEn),
    nameEn: clampBoundedText(program.nameEn, 120, program.nameBn),
    category: clampBoundedText(program.category, 48, 'Government Stipend'),
    distributionFrequency: clampBoundedText(program.distributionFrequency, 24, 'monthly'),
    defaultAmount: Math.max(0, Number(program.defaultAmount || 0)),
    status: clampBoundedText(program.status, 24, 'active'),
  });
}

export function buildFirestoreBeneficiaryPayload(
  beneficiary: BeneficiaryRecord,
  ownerUid: string
) {
  return stripUndefinedDeep({
    beneficiaryId: sanitizeFirestoreId(beneficiary.id, 'BEN').slice(0, 64),
    schoolId: sanitizeFirestoreId(beneficiary.schoolId, 'SCH').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    academicYear: clampBoundedText(beneficiary.academicYear, 32, '2026'),
    studentId: sanitizeFirestoreId(beneficiary.studentId, 'STU').slice(0, 64),
    studentName: clampBoundedText(beneficiary.studentName, 120, 'Student'),
    className: clampBoundedText(beneficiary.className, 64, 'Class 1'),
    section: clampBoundedText(beneficiary.section, 32, 'A'),
    programId: sanitizeFirestoreId(beneficiary.programId, 'PROG').slice(0, 64),
    programName: clampBoundedText(beneficiary.programName, 120, 'Benefit Program'),
    category: clampBoundedText(beneficiary.category, 48, 'Government Stipend'),
    distributionFrequency: clampBoundedText(beneficiary.distributionFrequency, 24, 'monthly'),
    eligibilityStatus: clampBoundedText(beneficiary.eligibilityStatus, 24, 'pending'),
    benefitAmount: Math.max(0, Number(beneficiary.benefitAmount || 0)),
    startDate: clampBoundedText(beneficiary.startDate, 32, new Date().toISOString().slice(0, 10)),
    ...(beneficiary.endDate ? { endDate: clampBoundedText(beneficiary.endDate, 32) } : {}),
  });
}

export function buildFirestoreBenefitDistributionPayload(
  distribution: BenefitDistributionRecord,
  ownerUid: string
) {
  return stripUndefinedDeep({
    distributionId: sanitizeFirestoreId(distribution.id, 'BDIST').slice(0, 64),
    schoolId: sanitizeFirestoreId(distribution.schoolId, 'SCH').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    academicYear: clampBoundedText(distribution.academicYear, 32, '2026'),
    beneficiaryId: sanitizeFirestoreId(distribution.beneficiaryId, 'BEN').slice(0, 64),
    studentId: sanitizeFirestoreId(distribution.studentId, 'STU').slice(0, 64),
    programId: sanitizeFirestoreId(distribution.programId, 'PROG').slice(0, 64),
    category: clampBoundedText(distribution.category, 48, 'Government Stipend'),
    periodKey: clampBoundedText(distribution.periodKey, 32, '2026-01'),
    amount: Math.max(0, Number(distribution.amount || 0)),
    distributionStatus: clampBoundedText(distribution.distributionStatus, 24, 'received'),
    distributedAt: clampBoundedText(distribution.distributedAt, 32, new Date().toISOString().slice(0, 10)),
    distributedBy: clampBoundedText(distribution.distributedBy, 120, 'Admin'),
  });
}

export function buildFirestoreTeacherAssignmentHistoryPayload(
  entry: TeacherAssignmentHistoryEntry,
  ownerUid: string
) {
  return stripUndefinedDeep({
    entryId: sanitizeFirestoreId(entry.id, 'TAH').slice(0, 64),
    schoolId: sanitizeFirestoreId(entry.schoolId, 'SCH').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    academicYear: clampBoundedText(entry.academicYear, 32, '2026'),
    className: clampBoundedText(entry.className, 64, 'Class 1'),
    section: clampBoundedText(entry.section, 32, 'A'),
    assignmentType: clampBoundedText(entry.assignmentType, 32, 'subject_teacher'),
    newTeacherId: sanitizeFirestoreId(entry.newTeacherId, 'TCH').slice(0, 64),
    newTeacherName: clampBoundedText(entry.newTeacherName, 120, 'Teacher'),
    changedBy: clampBoundedText(entry.changedBy, 120, 'Admin'),
    changedAt: clampBoundedText(entry.changedAt, 32, new Date().toISOString().slice(0, 10)),
  });
}

export function buildFirestoreSchoolConfigPayload(
  recordKind: SchoolConfigRecordKind,
  configId: string,
  schoolId: string,
  ownerUid: string,
  payload: Record<string, unknown>
) {
  const cleanBaseId = sanitizeFirestoreId(configId, 'CFG').slice(0, 88);
  const scopedConfigId =
    recordKind === 'school_setup' && !cleanBaseId.startsWith('setup__')
      ? `setup__${cleanBaseId}`
      : recordKind === 'teacher_permission' && !cleanBaseId.startsWith('perm__')
        ? `perm__${cleanBaseId}`
        : cleanBaseId;
  return stripUndefinedDeep({
    configId: scopedConfigId.slice(0, 96),
    recordKind,
    schoolId: sanitizeFirestoreId(schoolId || 'global', 'global').slice(0, 64),
    ownerUid: sanitizeFirestoreId(ownerUid, 'uid'),
    payload: stripUndefinedDeep(payload),
  });
}

export function buildFirestoreNoticePayload(notice: NoticeItem, createdByUid: string) {
  const noticeId = sanitizeFirestoreId(notice.id, 'NTC').slice(0, 64);
  const isSchoolScopedNotice =
    Boolean(notice.schoolId?.trim()) && notice.noticeType !== 'central';
  const audience =
    notice.audience === 'teachers' ||
    notice.audience === 'students' ||
    notice.audience === 'guardians'
      ? notice.audience
      : isSchoolScopedNotice
        ? 'school'
        : 'all';
  const priority = notice.isEmergency ? 'urgent' : 'normal';
  const status = notice.status === 'Expired' || notice.status === 'Cancelled' ? 'archived' : 'published';

  return stripUndefinedDeep({
    noticeId,
    createdByUid: sanitizeFirestoreId(createdByUid, 'uid'),
    ...(notice.schoolId?.trim()
      ? { schoolId: sanitizeFirestoreId(notice.schoolId, 'SCH').slice(0, 64) }
      : {}),
    title: clampBoundedText(notice.titleBn || notice.titleEn, 200, 'Notice'),
    body: clampBoundedText(notice.bodyBn || notice.bodyEn, 2000, 'Details'),
    titleBn: clampBoundedText(notice.titleBn, 200, 'Notice'),
    titleEn: clampBoundedText(notice.titleEn, 200, 'Notice'),
    bodyBn: clampBoundedText(notice.bodyBn, 2000, 'Details'),
    bodyEn: clampBoundedText(notice.bodyEn, 2000, 'Details'),
    category: clampBoundedText(notice.category, 32, 'general'),
    audience,
    ...(notice.audienceGroup ? { audienceGroup: clampBoundedText(notice.audienceGroup, 32) } : {}),
    ...(Array.isArray(notice.targetClassNames)
      ? { targetClasses: notice.targetClassNames.slice(0, 20).map((c) => clampBoundedText(c, 48)) }
      : {}),
    date: clampBoundedText(notice.date, 32, new Date().toISOString().slice(0, 10)),
    author: clampBoundedText(notice.author, 120, 'Admin'),
    ...(notice.authorRole ? { authorRole: clampBoundedText(notice.authorRole, 32) } : {}),
    isEmergency: Boolean(notice.isEmergency),
    ...(notice.validityLabel ? { validityLabel: clampBoundedText(notice.validityLabel, 80) } : {}),
    ...(notice.status ? { noticeStatus: clampBoundedText(notice.status, 32) } : {}),
    allowImageDownload: Boolean(notice.allowImageDownload ?? true),
    priority,
    status,
  });
}

export function buildFirestoreApplicationPayload(
  app: ApprovalRequest,
  applicantUid: string,
  requestedRole: Role = 'teacher'
) {
  const applicationId = sanitizeFirestoreId(app.id, 'APP').slice(0, 64);
  const status =
    app.status === 'approved' || app.status === 'verified'
      ? 'approved'
      : app.status === 'rejected'
        ? 'rejected'
        : app.status === 'suspended'
          ? 'suspended'
          : app.status === 'under_review'
            ? 'under_review'
            : 'pending';

  return stripUndefinedDeep({
    applicationId,
    applicantUid: sanitizeFirestoreId(applicantUid, 'uid').slice(0, 128),
    requestedRole,
    applicationType: app.type,
    schoolId: sanitizeFirestoreId(app.schoolId || 'global', 'global').slice(0, 64),
    applicantName: clampBoundedText(app.applicantName, 120, 'Applicant'),
    targetEntityId: sanitizeFirestoreId(app.targetEntityId || app.id, applicationId).slice(0, 64),
    status,
    details: clampBoundedText(app.details, 600, 'Submitted'),
  });
}

export function buildFirestoreAppSettingsPayload(input: {
  updatedByUid: string;
  webAppUrl: string;
  androidApkUrl: string;
  githubRepoUrl?: string;
  apiBaseUrl?: string;
  systemSettings?: Record<string, unknown>;
}) {
  return stripUndefinedDeep({
    updatedByUid: sanitizeFirestoreId(input.updatedByUid, 'uid'),
    webAppUrl: clampBoundedText(input.webAppUrl, 500, ''),
    androidApkUrl: clampBoundedText(input.androidApkUrl, 500, ''),
    ...(input.githubRepoUrl !== undefined
      ? { githubRepoUrl: clampBoundedText(input.githubRepoUrl, 500, '') }
      : {}),
    ...(input.apiBaseUrl !== undefined
      ? { apiBaseUrl: clampBoundedText(input.apiBaseUrl, 500, '') }
      : {}),
    ...(input.systemSettings ? { systemSettings: stripUndefinedDeep(input.systemSettings) } : {}),
  });
}

export function buildFirestoreActivityLogPayload(input: {
  actorUid: string;
  actorRole: Role;
  actionType: string;
  targetType: 'user' | 'school' | 'teacher' | 'student' | 'notice' | 'exam' | 'application' | 'storage' | 'system';
  targetId: string;
  summary: string;
  schoolId?: string;
}) {
  return stripUndefinedDeep({
    actorUid: sanitizeFirestoreId(input.actorUid, 'uid'),
    actorRole: input.actorRole,
    actionType: clampBoundedText(input.actionType, 80, 'UPDATE'),
    targetType: input.targetType,
    targetId: sanitizeFirestoreId(input.targetId, 'target').slice(0, 128),
    summary: clampBoundedText(input.summary, 300, 'System action'),
    ...(input.schoolId?.trim()
      ? { schoolId: sanitizeFirestoreId(input.schoolId, 'SCH').slice(0, 64) }
      : {}),
  });
}

// === Free Spark Plan Firestore Media Vault & Validators ===

export type StorageAssetCategory =
  | 'profile_photos'
  | 'profile_covers'
  | 'school_covers'
  | 'school_logos'
  | 'documents'
  | 'notices';

export const MAX_SPARK_INLINE_BYTES = 450 * 1024;
export const MAX_SPARK_IMAGE_PICK_BYTES = 10 * 1024 * 1024;
export const MAX_SPARK_DATAURL_CHARS = 700_000;

export const ALLOWED_STORAGE_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_STORAGE_DOC_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export interface StorageValidationOutcome {
  valid: boolean;
  errorBn?: string;
  errorEn?: string;
  maxBytes: number;
}

export function validateStorageUploadCandidate(
  mimeType: string,
  sizeBytes: number,
  category: StorageAssetCategory
): StorageValidationOutcome {
  const isDoc = category === 'documents';
  const cleanMime = (mimeType || '').trim().toLowerCase();
  const isPdf = cleanMime === 'application/pdf';
  const maxBytes = isPdf
    ? MAX_SPARK_INLINE_BYTES
    : category === 'school_logos'
      ? 3 * 1024 * 1024
      : category === 'profile_covers' || category === 'school_covers'
        ? 5 * 1024 * 1024
        : MAX_SPARK_IMAGE_PICK_BYTES;
  const allowedList: readonly string[] = isDoc
    ? ALLOWED_STORAGE_DOC_MIMES
    : ALLOWED_STORAGE_IMAGE_MIMES;

  if (!allowedList.includes(cleanMime)) {
    return {
      valid: false,
      maxBytes,
      errorBn: isDoc
        ? 'শুধুমাত্র PDF, JPG, PNG বা WEBP ডকুমেন্ট আপলোড করা যাবে।'
        : 'শুধুমাত্র JPG, PNG বা WEBP ছবি আপলোড করা যাবে।',
      errorEn: isDoc
        ? 'Only PDF, JPG, PNG, or WEBP documents are allowed.'
        : 'Only JPG, PNG, or WEBP images are allowed.',
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
    if (isPdf) {
      return {
        valid: false,
        maxBytes,
        errorBn: 'PDF ফাইলের আকার সর্বোচ্চ ৪৫০ KB হতে পারবে।',
        errorEn: 'PDF documents must be 450 KB or smaller.',
      };
    }
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      maxBytes,
      errorBn: `ছবির আকার ১ বাইট থেকে ${maxMb} MB-এর মধ্যে হতে হবে (স্বয়ংক্রিয়ভাবে কম্প্রেস হবে)।`,
      errorEn: `Image file must be between 1 byte and ${maxMb} MB (auto-compressed automatically).`,
    };
  }
  return { valid: true, maxBytes };
}

export function buildStorageObjectPath(
  category: StorageAssetCategory,
  scopeId: string,
  fileName: string
): string {
  const safeScope = sanitizeFirestoreId(scopeId, 'shared').slice(0, 64);
  const rawName = (fileName || 'file.bin').trim();
  const extMatch = rawName.toLowerCase().match(/\.(jpe?g|png|webp|pdf)$/);
  const ext = extMatch ? extMatch[1] : category === 'documents' ? 'pdf' : 'jpg';
  const baseName = rawName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48) || 'asset';
  const stamp = Date.now().toString(36);
  return `${category}/${safeScope}/${baseName}_${stamp}.${ext}`;
}

export function buildFirestoreMediaAssetPayload(input: {
  assetId: string;
  ownerUid: string;
  category: StorageAssetCategory;
  scopeId: string;
  schoolId?: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  sizeBytes: number;
  dataUrl: string;
}) {
  const assetId = sanitizeFirestoreId(input.assetId, 'asset').slice(0, 128);
  const ownerUid = sanitizeFirestoreId(input.ownerUid, 'uid').slice(0, 128);
  const scopeId = sanitizeFirestoreId(input.scopeId, ownerUid).slice(0, 64);
  const schoolId = input.schoolId?.trim()
    ? sanitizeFirestoreId(input.schoolId, '').slice(0, 64)
    : undefined;
  const safeBytes = Math.min(500_000, Math.max(1, Math.trunc(Number(input.sizeBytes) || 1)));
  return {
    assetId,
    ownerUid,
    category: input.category,
    scopeId,
    ...(schoolId ? { schoolId } : {}),
    fileName: clampBoundedText(input.fileName, 160, `${input.category}.jpg`),
    mimeType: input.mimeType,
    sizeBytes: safeBytes,
    dataUrl: String(input.dataUrl || '').slice(0, MAX_SPARK_DATAURL_CHARS),
  };
}

// === Firebase App Check Evaluation ===

export interface AppCheckConfigEvaluation {
  configured: boolean;
  mode: 'recaptcha_enterprise' | 'recaptcha_v3' | 'debug_token' | 'unconfigured';
  siteKeyMasked: string;
}

export function evaluateAppCheckConfig(
  recaptchaSiteKey?: string | null,
  debugToken?: string | null,
  providerMode: 'enterprise' | 'v3' = 'v3'
): AppCheckConfigEvaluation {
  const cleanKey = (recaptchaSiteKey ?? '').trim();
  const cleanDebug = (debugToken ?? '').trim();
  if (cleanKey.length >= 10) {
    return {
      configured: true,
      mode: providerMode === 'enterprise' ? 'recaptcha_enterprise' : 'recaptcha_v3',
      siteKeyMasked: `${cleanKey.slice(0, 6)}...${cleanKey.slice(-4)}`,
    };
  }
  if (cleanDebug.length > 0) {
    return {
      configured: true,
      mode: 'debug_token',
      siteKeyMasked: 'debug-token-active',
    };
  }
  return {
    configured: false,
    mode: 'unconfigured',
    siteKeyMasked: 'not-set',
  };
}

// === Permanent Cascade Delete Plan Builder (100% Free Spark Plan: Firestore + RTDB) ===

export interface CascadeDeletePlan {
  targetType: 'user' | 'school' | 'teacher' | 'student';
  targetId: string;
  firestoreDocPaths: string[];
  rtdbPaths: string[];
  mediaAssetScopes: string[];
}

export function buildCascadeDeletePlan(
  targetType: 'user' | 'school' | 'teacher' | 'student',
  targetId: string,
  schoolId?: string
): CascadeDeletePlan {
  const cleanId = sanitizeFirestoreId(targetId, 'target');
  const cleanSchool = schoolId?.trim() ? sanitizeFirestoreId(schoolId, 'SCH') : undefined;

  if (targetType === 'user') {
    return {
      targetType,
      targetId: cleanId,
      firestoreDocPaths: [
        `users/${cleanId}`,
        `users/${cleanId}/private/preferences`,
        `cloud_backups/${cleanId}`,
        `admins/${cleanId}`,
      ],
      rtdbPaths: [
        `users/${cleanId}`,
        `account_snapshots/${cleanId}`,
        `user_change_logs/${cleanId}`,
        `rtdb_sync_tests/${cleanId}`,
        `presence/${cleanId}`,
      ],
      mediaAssetScopes: [cleanId],
    };
  }

  if (targetType === 'school') {
    return {
      targetType,
      targetId: cleanId,
      firestoreDocPaths: [`schools/${cleanId}`],
      rtdbPaths: [`schools/${cleanId}`],
      mediaAssetScopes: [cleanId],
    };
  }

  if (targetType === 'teacher') {
    return {
      targetType,
      targetId: cleanId,
      firestoreDocPaths: [`teachers/${cleanId}`],
      rtdbPaths: cleanSchool ? [`schools/${cleanSchool}/teachers/${cleanId}`] : [],
      mediaAssetScopes: [cleanId],
    };
  }

  return {
    targetType: 'student',
    targetId: cleanId,
    firestoreDocPaths: [`students/${cleanId}`],
    rtdbPaths: cleanSchool ? [`schools/${cleanSchool}/students/${cleanId}`] : [],
    mediaAssetScopes: [cleanId],
  };
}

export const IMMUTABLE_IDENTITY_KEYS = [
  'ownerUid',
  'createdByUid',
  'recordedByUid',
  'publishedByUid',
  'applicantUid',
] as const;

const PLACEHOLDER_IDENTITY_VALUES = new Set(['pending', 'unclaimed', 'unknown']);

export function buildNormalizedUpsertDocument<TCreatedAt, TUpdatedAt>(input: {
  payload: Record<string, unknown>;
  existingData: Record<string, unknown> | null;
  getDocResolved: boolean;
  currentUid: string;
  isBootAdmin?: boolean;
  omitCreatedAtWhenUnresolved?: boolean;
  createdAtFallback: TCreatedAt;
  updatedAtValue: TUpdatedAt;
}): {
  document: Record<string, unknown>;
  mergeWrite: boolean;
} {
  const cleanPayload = stripUndefinedDeep(input.payload);
  const preservedIdentity: Record<string, unknown> = {};

  if (input.existingData) {
    for (const key of IMMUTABLE_IDENTITY_KEYS) {
      const rawExisting = input.existingData[key];
      if (typeof rawExisting !== 'string' || !rawExisting.trim()) continue;
      const existingVal = rawExisting.trim();
      const incomingVal =
        typeof cleanPayload[key] === 'string' ? String(cleanPayload[key]).trim() : '';
      const isPlaceholderExisting = PLACEHOLDER_IDENTITY_VALUES.has(existingVal.toLowerCase());
      const allowOwnerBackfill =
        key === 'ownerUid' &&
        incomingVal.length > 0 &&
        !PLACEHOLDER_IDENTITY_VALUES.has(incomingVal.toLowerCase()) &&
        (isPlaceholderExisting ||
          (existingVal === input.currentUid && incomingVal !== input.currentUid) ||
          (Boolean(input.isBootAdmin) && incomingVal !== input.currentUid));
      if (!allowOwnerBackfill) {
        preservedIdentity[key] = existingVal;
      }
    }
  }

  const shouldIncludeCreatedAt =
    input.getDocResolved ||
    Boolean(input.existingData?.createdAt) ||
    !input.omitCreatedAtWhenUnresolved;

  return {
    document: {
      ...cleanPayload,
      ...preservedIdentity,
      ...(shouldIncludeCreatedAt
        ? { createdAt: input.existingData?.createdAt ?? input.createdAtFallback }
        : {}),
      updatedAt: input.updatedAtValue,
    },
    mergeWrite: !input.getDocResolved,
  };
}


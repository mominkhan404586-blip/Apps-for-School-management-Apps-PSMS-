import type { Role } from '../types';
import { BOOT_ADMIN_EMAIL, VALID_APP_ROLES, type AuthenticatedSession } from './authGuard';

export const RTDB_DATABASE_URL =
  'https://school-management-apk-default-rtdb.asia-southeast1.firebasedatabase.app';

export type RealtimeUserRole = Role | 'pending';
export type RealtimeUserStatus = 'active' | 'pending' | 'suspended' | 'rejected' | 'deactivated';

export interface RealtimeUserAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  recoveryEmail?: string;
  recoveryPhone?: string;
  role: RealtimeUserRole;
  status: RealtimeUserStatus;
  isActive?: boolean;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  studentId?: string;
  linkedStudentIds?: Record<string, boolean>;
  updatedByUid?: string;
  createdAt?: number | string;
  updatedAt: number | string;
}

export interface RealtimeUserAccountInput {
  displayName: string;
  email: string;
  phone?: string;
  recoveryEmail?: string;
  recoveryPhone?: string;
  role?: RealtimeUserRole;
  status?: RealtimeUserStatus;
  isActive?: boolean;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  studentId?: string;
  linkedStudentIds?: Record<string, boolean>;
}

export interface RealtimeFieldDiffItem {
  field: 'displayName' | 'email' | 'phone' | 'role' | 'status';
  labelBn: string;
  labelEn: string;
  oldValue: string;
  newValue: string;
  changed: boolean;
  valid: boolean;
  statusLabelBn: string;
  statusLabelEn: string;
  messageBn: string;
  messageEn: string;
}

export interface RealtimeValidationResult {
  valid: boolean;
  errors: Record<string, { bn: string; en: string }>;
  fieldDiffs: RealtimeFieldDiffItem[];
  validCount: number;
  invalidCount: number;
  changedCount: number;
  normalized: {
    displayName: string;
    email: string;
    phone: string;
    recoveryEmail: string;
    recoveryPhone: string;
    role: RealtimeUserRole;
    status: RealtimeUserStatus;
  };
}

export interface RealtimeUserChangeLog {
  id: string;
  uid: string;
  changedByUid: string;
  field: string;
  oldValue: string;
  newValue: string;
  validationStatus: 'valid' | 'invalid';
  updatedAt: number | string;
}

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_CHARS_REGEX = /^[+0-9()\-\s]{6,24}$/;
const BD_MOBILE_DIGITS_REGEX = /^(?:\+?88)?01[3-9]\d{8}$/;

export function isValidEmailAddress(email: string): boolean {
  const clean = email.trim();
  return clean.length >= 3 && clean.length <= 254 && EMAIL_REGEX.test(clean);
}

export function isValidPhoneNumber(phone: string): boolean {
  const clean = phone.trim();
  if (!clean) return true; // optional when empty
  if (!PHONE_CHARS_REGEX.test(clean)) return false;
  const digits = clean.replace(/[\s-]/g, '');
  if (digits.startsWith('01') || digits.startsWith('+8801') || digits.startsWith('8801')) {
    return BD_MOBILE_DIGITS_REGEX.test(digits);
  }
  return /^\+?\d{7,15}$/.test(digits);
}

export function isValidRealtimeRole(role: string): role is RealtimeUserRole {
  return role === 'pending' || (VALID_APP_ROLES as readonly string[]).includes(role);
}

export function isValidRealtimeStatus(status: string): status is RealtimeUserStatus {
  return (
    status === 'active' ||
    status === 'pending' ||
    status === 'suspended' ||
    status === 'rejected' ||
    status === 'deactivated'
  );
}

export function validateRealtimeUserAccountUpdate(
  current: Partial<RealtimeUserAccountRecord>,
  next: RealtimeUserAccountInput
): RealtimeValidationResult {
  const errors: Record<string, { bn: string; en: string }> = {};

  const prevDisplayName = (current.displayName ?? '').trim();
  const nextDisplayName = (next.displayName ?? '').trim();

  const prevEmail = (current.email ?? '').trim();
  const nextEmail = (next.email ?? '').trim();

  const prevPhone = (current.phone ?? current.recoveryPhone ?? '').trim();
  const nextPhone = (next.phone ?? next.recoveryPhone ?? '').trim();

  const prevRecoveryEmail = (current.recoveryEmail ?? current.email ?? '').trim();
  const nextRecoveryEmail = (next.recoveryEmail ?? nextEmail).trim();

  const prevRole: RealtimeUserRole = isValidRealtimeRole(String(current.role ?? ''))
    ? (current.role as RealtimeUserRole)
    : 'pending';
  const rawNextRole = String(next.role ?? prevRole);
  const nextRole: RealtimeUserRole = isValidRealtimeRole(rawNextRole) ? rawNextRole : prevRole;

  const prevStatus: RealtimeUserStatus = isValidRealtimeStatus(String(current.status ?? ''))
    ? (current.status as RealtimeUserStatus)
    : 'active';
  const rawNextStatus = String(next.status ?? prevStatus);
  const nextStatus: RealtimeUserStatus = isValidRealtimeStatus(rawNextStatus)
    ? rawNextStatus
    : prevStatus;

  const nameValid = nextDisplayName.length >= 2 && nextDisplayName.length <= 120;
  if (!nameValid) {
    errors.displayName = {
      bn: 'নাম অবশ্যই ২ থেকে ১২০ অক্ষরের মধ্যে হতে হবে।',
      en: 'Display name must be between 2 and 120 characters.',
    };
  }

  const emailValid = isValidEmailAddress(nextEmail);
  if (!emailValid) {
    errors.email = {
      bn: 'সঠিক ইমেইল ফরম্যাট দিন (যেমন: name@gmail.com)।',
      en: 'Enter a valid email address (e.g., name@gmail.com).',
    };
  }

  if (nextRecoveryEmail && !isValidEmailAddress(nextRecoveryEmail)) {
    errors.recoveryEmail = {
      bn: 'রিকভারি ইমেইল ফরম্যাট সঠিক নয়।',
      en: 'Recovery email format is invalid.',
    };
  }

  const phoneValid = isValidPhoneNumber(nextPhone);
  if (!phoneValid) {
    errors.phone = {
      bn: 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 01712345678)।',
      en: 'Enter a valid 11-digit BD mobile number (e.g., 01712345678).',
    };
  }

  const roleValid = isValidRealtimeRole(rawNextRole);
  if (!roleValid) {
    errors.role = {
      bn: 'অবৈধ রোল নির্বাচন করা হয়েছে।',
      en: 'Invalid role selected.',
    };
  }

  const statusValid = isValidRealtimeStatus(rawNextStatus);
  if (!statusValid) {
    errors.status = {
      bn: 'অবৈধ অ্যাকাউন্ট স্ট্যাটাস দেওয়া হয়েছে।',
      en: 'Invalid account status provided.',
    };
  }

  const fieldDiffs: RealtimeFieldDiffItem[] = [
    {
      field: 'displayName',
      labelBn: 'প্রদর্শিত নাম',
      labelEn: 'Display Name',
      oldValue: prevDisplayName || '—',
      newValue: nextDisplayName || '—',
      changed: prevDisplayName !== nextDisplayName,
      valid: nameValid,
      statusLabelBn: nameValid ? '✓ সঠিক' : '✗ ভুল',
      statusLabelEn: nameValid ? '✓ Valid' : '✗ Invalid',
      messageBn: nameValid
        ? prevDisplayName !== nextDisplayName
          ? 'নাম পরিবর্তনের জন্য সঠিক এবং প্রস্তুত'
          : 'সঠিক আছে (অপরিবর্তিত)'
        : errors.displayName.bn,
      messageEn: nameValid
        ? prevDisplayName !== nextDisplayName
          ? 'Valid and ready to update'
          : 'Valid (unchanged)'
        : errors.displayName.en,
    },
    {
      field: 'email',
      labelBn: 'ইমেইল ঠিকানা',
      labelEn: 'Email Address',
      oldValue: prevEmail || '—',
      newValue: nextEmail || '—',
      changed: prevEmail.toLowerCase() !== nextEmail.toLowerCase(),
      valid: emailValid,
      statusLabelBn: emailValid ? '✓ সঠিক' : '✗ ভুল',
      statusLabelEn: emailValid ? '✓ Valid' : '✗ Invalid',
      messageBn: emailValid
        ? prevEmail.toLowerCase() !== nextEmail.toLowerCase()
          ? 'ইমেইল ফরম্যাট সঠিক — পরিবর্তন হবে'
          : 'সঠিক আছে (অপরিবর্তিত)'
        : errors.email.bn,
      messageEn: emailValid
        ? prevEmail.toLowerCase() !== nextEmail.toLowerCase()
          ? 'Valid email format — will update'
          : 'Valid (unchanged)'
        : errors.email.en,
    },
    {
      field: 'phone',
      labelBn: 'মোবাইল নম্বর',
      labelEn: 'Mobile Number',
      oldValue: prevPhone || '—',
      newValue: nextPhone || '—',
      changed: prevPhone !== nextPhone,
      valid: phoneValid,
      statusLabelBn: phoneValid ? '✓ সঠিক' : '✗ ভুল',
      statusLabelEn: phoneValid ? '✓ Valid' : '✗ Invalid',
      messageBn: phoneValid
        ? prevPhone !== nextPhone
          ? 'মোবাইল নম্বর সঠিক — সাথে সাথে আপডেট হবে'
          : 'সঠিক আছে (অপরিবর্তিত)'
        : errors.phone.bn,
      messageEn: phoneValid
        ? prevPhone !== nextPhone
          ? 'Valid phone number — will sync immediately'
          : 'Valid (unchanged)'
        : errors.phone.en,
    },
    {
      field: 'role',
      labelBn: 'অ্যাকাউন্ট রোল',
      labelEn: 'Account Role',
      oldValue: prevRole,
      newValue: rawNextRole,
      changed: prevRole !== rawNextRole,
      valid: roleValid,
      statusLabelBn: roleValid ? '✓ সঠিক' : '✗ ভুল',
      statusLabelEn: roleValid ? '✓ Valid' : '✗ Invalid',
      messageBn: roleValid
        ? prevRole !== rawNextRole
          ? 'রোল পরিবর্তনের জন্য বৈধ'
          : 'সঠিক আছে (অপরিবর্তিত)'
        : errors.role.bn,
      messageEn: roleValid
        ? prevRole !== rawNextRole
          ? 'Valid role change'
          : 'Valid (unchanged)'
        : errors.role.en,
    },
    {
      field: 'status',
      labelBn: 'অ্যাকাউন্ট স্ট্যাটাস',
      labelEn: 'Account Status',
      oldValue: prevStatus,
      newValue: rawNextStatus,
      changed: prevStatus !== rawNextStatus,
      valid: statusValid,
      statusLabelBn: statusValid ? '✓ সঠিক' : '✗ ভুল',
      statusLabelEn: statusValid ? '✓ Valid' : '✗ Invalid',
      messageBn: statusValid
        ? prevStatus !== rawNextStatus
          ? 'স্ট্যাটাস তাৎক্ষণিক কার্যকর হবে'
          : 'সঠিক আছে (অপরিবর্তিত)'
        : errors.status.bn,
      messageEn: statusValid
        ? prevStatus !== rawNextStatus
          ? 'Status will apply immediately'
          : 'Valid (unchanged)'
        : errors.status.en,
    },
  ];

  const validCount = fieldDiffs.filter((d) => d.valid).length;
  const invalidCount = fieldDiffs.filter((d) => !d.valid).length;
  const changedCount = fieldDiffs.filter((d) => d.changed).length;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    fieldDiffs,
    validCount,
    invalidCount,
    changedCount,
    normalized: {
      displayName: nextDisplayName,
      email: nextEmail,
      phone: nextPhone,
      recoveryEmail: nextRecoveryEmail,
      recoveryPhone: nextPhone,
      role: nextRole,
      status: nextStatus,
    },
  };
}

export function normalizeRtdbUserRecord(
  uid: string,
  raw: Record<string, unknown> | null | undefined
): RealtimeUserAccountRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const displayName = typeof raw.displayName === 'string' && raw.displayName.trim()
    ? raw.displayName.trim()
    : 'PSMS User';
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  const roleStr = typeof raw.role === 'string' ? raw.role : 'pending';
  const statusStr = typeof raw.status === 'string' ? raw.status : 'pending';

  return {
    uid,
    email,
    displayName,
    phone: typeof raw.phone === 'string' ? raw.phone : undefined,
    recoveryEmail: typeof raw.recoveryEmail === 'string' ? raw.recoveryEmail : undefined,
    recoveryPhone: typeof raw.recoveryPhone === 'string' ? raw.recoveryPhone : undefined,
    role: isValidRealtimeRole(roleStr) ? roleStr : 'pending',
    status: isValidRealtimeStatus(statusStr) ? statusStr : 'pending',
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : statusStr === 'active',
    schoolId: typeof raw.schoolId === 'string' ? raw.schoolId : undefined,
    teacherId: typeof raw.teacherId === 'string' ? raw.teacherId : undefined,
    parentId: typeof raw.parentId === 'string' ? raw.parentId : undefined,
    studentId: typeof raw.studentId === 'string' ? raw.studentId : undefined,
    linkedStudentIds:
      raw.linkedStudentIds && typeof raw.linkedStudentIds === 'object' && !Array.isArray(raw.linkedStudentIds)
        ? Object.fromEntries(
            Object.entries(raw.linkedStudentIds as Record<string, unknown>)
              .filter(([, val]) => val === true)
              .map(([key]) => [key, true])
          )
        : undefined,
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : undefined,
    createdAt: typeof raw.createdAt === 'number' || typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt:
      typeof raw.updatedAt === 'number' || typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export interface RealtimeSyncTestProbe {
  probeId: string;
  actorUid: string;
  actorEmail: string;
  message: string;
  clientSentAtMs: number;
  serverAckAt?: number | string;
}

export interface RealtimeSessionSyncOutcome {
  changed: boolean;
  suspended: boolean;
  nextSession: AuthenticatedSession | null;
}

export function applyRealtimeUserToSession(
  currentSession: AuthenticatedSession | null,
  rtdbUser: RealtimeUserAccountRecord | null
): RealtimeSessionSyncOutcome {
  if (!currentSession || !rtdbUser) {
    return { changed: false, suspended: false, nextSession: currentSession };
  }
  if (rtdbUser.uid !== currentSession.uid) {
    return { changed: false, suspended: false, nextSession: currentSession };
  }
  if (
    rtdbUser.status === 'suspended' ||
    rtdbUser.status === 'rejected' ||
    rtdbUser.status === 'deactivated' ||
    rtdbUser.isActive === false
  ) {
    return { changed: true, suspended: true, nextSession: null };
  }

  const nextRole: Role = rtdbUser.role !== 'pending' ? rtdbUser.role : currentSession.role;
  const nextDisplayName = rtdbUser.displayName || currentSession.displayName;
  const nextEmail = rtdbUser.email || currentSession.email;
  const nextPhone = rtdbUser.phone || rtdbUser.recoveryPhone || currentSession.phone;
  const nextSchoolId = rtdbUser.schoolId !== undefined ? rtdbUser.schoolId || undefined : currentSession.schoolId;
  const nextTeacherId = rtdbUser.teacherId !== undefined ? rtdbUser.teacherId || undefined : currentSession.teacherId;
  const nextStudentId = rtdbUser.studentId !== undefined ? rtdbUser.studentId || undefined : currentSession.studentId;
  const nextGuardianMobile =
    nextRole === 'guardian'
      ? rtdbUser.phone || rtdbUser.recoveryPhone || currentSession.guardianMobile
      : currentSession.guardianMobile;

  const changed =
    currentSession.displayName !== nextDisplayName ||
    currentSession.email !== nextEmail ||
    currentSession.phone !== nextPhone ||
    currentSession.role !== nextRole ||
    currentSession.schoolId !== nextSchoolId ||
    currentSession.teacherId !== nextTeacherId ||
    currentSession.studentId !== nextStudentId ||
    currentSession.guardianMobile !== nextGuardianMobile;

  if (!changed) {
    return { changed: false, suspended: false, nextSession: currentSession };
  }

  return {
    changed: true,
    suspended: false,
    nextSession: {
      ...currentSession,
      displayName: nextDisplayName,
      email: nextEmail,
      ...(nextPhone ? { phone: nextPhone } : {}),
      role: nextRole,
      ...(nextSchoolId ? { schoolId: nextSchoolId } : {}),
      ...(nextTeacherId ? { teacherId: nextTeacherId } : {}),
      ...(nextStudentId ? { studentId: nextStudentId } : {}),
      ...(nextGuardianMobile ? { guardianMobile: nextGuardianMobile } : {}),
    },
  };
}

const V = 'auth!=null&&auth.token.email_verified==true';
const SA = `auth.token.email=='${BOOT_ADMIN_EMAIL}'||root.child('admins').child(auth.uid).child('accessLevel').val()=='Super Central Admin'`;
const RA = `root.child('admins').child(auth.uid).exists()`;
const U = `root.child('users').child(auth.uid)`;
const ACT = `${U}.child('status').val()=='active'`;
const UR = `${U}.child('role').val()`;
const US = `${U}.child('schoolId').val()`;
const S_MEM = `${ACT}&&${US}==$schoolId`;
const S_ADM = `${S_MEM}&&${UR}=='school_admin'`;
const S_STAFF = `(${UR}=='school_admin'||${UR}=='teacher')`;
const S_FAM = `${UR}=='guardian'`;
const KEEP_SCH = `data.child('schoolId').val()==newData.child('schoolId').val()`;
const KEEP_TCH = `data.child('teacherId').val()==newData.child('teacherId').val()`;
const KEEP_PAR = `data.child('parentId').val()==newData.child('parentId').val()`;
const KEEP_STU = `data.child('studentId').val()==newData.child('studentId').val()`;
const KEEP_LNK = `data.child('linkedStudentIds').val()==newData.child('linkedStudentIds').val()`;
const KEEP_ACT = `(!data.child('isActive').exists()?(!newData.child('isActive').exists()||newData.child('isActive').val()==false):data.child('isActive').val()==newData.child('isActive').val())`;
const GUARDIAN_CHILD_BY_PARAM = `(${U}.child('studentId').val()==$studentId||${U}.child('linkedStudentIds').child($studentId).val()==true)`;
const GUARDIAN_CHILD_BY_DATA = `(data.child('studentId').val()==${U}.child('studentId').val()||${U}.child('linkedStudentIds').child(data.child('studentId').val()).val()==true)`;
const v = (expr: string) => `${V}&&(${expr})`;
const TS_VAL = '(newData.isNumber()||newData.isString())';
const EMAIL_RX = '/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/';
const PHONE_RX = '/^[+0-9()\\-\\s]{6,24}$/';
const ENTITY_STATUS_VALIDATE =
  "newData.isString()&&newData.val().matches(/^(active|pending|under_review|revision_requested|suspended|rejected|deactivated|archived)$/)";

export const RTDB_COLLECTION_MAP: Record<string, string> = {
  schools: 'profile',
  teachers: 'teachers',
  students: 'students',
  parents: 'parents',
  enrollments: 'enrollments',
  classes: 'classes',
  subjects: 'subjects',
  academic_years: 'academic_years',
  teacher_assignments: 'teacher_assignments',
  routines: 'routines',
  lessons: 'lessons',
  exams: 'exams',
  exam_routines: 'exams',
  attendance: 'attendance',
  results: 'results',
  result_publications: 'result_publications',
  result_versions: 'result_versions',
  fees: 'fees',
  notices: 'notices',
  issuedDocuments: 'certificates',
  issued_documents: 'certificates',
  document_applications: 'document_applications',
  document_settings: 'document_settings',
  student_leave_requests: 'leave_requests',
  guardian_messages: 'guardian_messages',
  benefit_programs: 'benefit_programs',
  beneficiaries: 'beneficiaries',
  benefit_distributions: 'benefit_distributions',
  school_configs: 'school_config',
};

/**
 * Resolves the canonical Realtime Database path for a Firestore collection entity.
 * Returns null if the collection is not mirrored to RTDB or missing required scope.
 */
export function buildRtdbEntityPath(
  collectionName: string,
  docId: string,
  schoolId?: string
): string | null {
  const cleanId = (docId || '').trim();
  if (!cleanId) return null;
  if (collectionName === 'users') return `users/${cleanId}`;
  if (collectionName === 'admins') return `admins/${cleanId}`;
  if (collectionName === 'user_account_lifecycle' || collectionName === 'user_lifecycle') {
    return `user_lifecycle/${cleanId}`;
  }
  if (collectionName === 'recycle_bin_accounts') return `recycle_bin_accounts/${cleanId}`;
  if (collectionName === 'applications') return `applications/${cleanId}`;
  if (collectionName === 'activityLogs' || collectionName === 'activity_logs') {
    return `activity_logs/${cleanId}`;
  }
  if (collectionName === 'notifications') return `notifications/${cleanId}`;
  if (collectionName === 'media_assets') return `media_assets/${cleanId}`;
  if (collectionName === 'app_settings') return `app_settings/${cleanId}`;
  const cleanSchool = (schoolId || '').trim();
  if (!cleanSchool) return null;
  if (collectionName === 'schools') return `schools/${cleanId}/profile`;
  const sub = RTDB_COLLECTION_MAP[collectionName];
  if (!sub) return null;
  return `schools/${cleanSchool}/${sub}/${cleanId}`;
}

export const REALTIME_DATABASE_RULES_OBJECT = {
  rules: {
    '.read': false,
    '.write': false,
    admins: {
      '.read': v(SA),
      '.write': v(SA),
      $uid: {
        '.read': `${V}&&auth.uid==$uid`,
        '.validate': "newData.hasChildren(['uid','email','displayName','accessLevel','updatedAt'])",
        uid: { '.validate': 'newData.isString()&&newData.val()==$uid' },
        email: { '.validate': `newData.isString()&&newData.val().length<=254&&newData.val().matches(${EMAIL_RX})` },
        displayName: { '.validate': 'newData.isString()&&newData.val().length>=2&&newData.val().length<=120' },
        accessLevel: {
          '.validate': 'newData.isString()&&newData.val().matches(/^(Super Central Admin|Audit Officer|Regional Reviewer)$/)',
        },
        createdAt: { '.validate': TS_VAL },
        updatedAt: { '.validate': TS_VAL },
        $other: { '.validate': false },
      },
    },
    users: {
      '.indexOn': ['role', 'status', 'schoolId', 'email'],
      '.read': v(`${SA}||${RA}`),
      $uid: {
        '.read': v(`auth.uid==$uid||(${ACT}&&${UR}=='school_admin'&&data.child('schoolId').val()==${US})`),
        '.write': v(
          `${SA}||(newData.exists()&&((${ACT}&&${UR}=='school_admin'&&(!data.exists()||(data.child('schoolId').val()==${US}&&(data.child('role').val()=='teacher'||data.child('role').val()=='guardian'||data.child('role').val()=='pending')))&&newData.child('schoolId').val()==${US}&&(newData.child('role').val()=='teacher'||newData.child('role').val()=='guardian'))||(auth.uid==$uid&&((!data.exists()&&newData.child('role').val()=='pending'&&newData.child('status').val()=='pending'&&(!newData.child('isActive').exists()||newData.child('isActive').val()==false)&&!newData.child('schoolId').exists()&&!newData.child('teacherId').exists()&&!newData.child('parentId').exists()&&!newData.child('studentId').exists()&&!newData.child('linkedStudentIds').exists())||(data.exists()&&newData.child('role').val()==data.child('role').val()&&newData.child('status').val()==data.child('status').val()&&${KEEP_ACT}&&${KEEP_SCH}&&${KEEP_TCH}&&${KEEP_PAR}&&${KEEP_STU}&&${KEEP_LNK})))))`
        ),
        '.validate': "newData.hasChildren(['uid','email','displayName','role','status','updatedAt'])",
        uid: { '.validate': 'newData.isString()&&newData.val()==$uid' },
        email: { '.validate': `newData.isString()&&newData.val().length<=254&&newData.val().matches(${EMAIL_RX})` },
        displayName: { '.validate': 'newData.isString()&&newData.val().length>=2&&newData.val().length<=120' },
        phone: { '.validate': `newData.isString()&&(newData.val()==''||newData.val().matches(${PHONE_RX}))` },
        recoveryEmail: { '.validate': `newData.isString()&&(newData.val()==''||(newData.val().length<=254&&newData.val().matches(${EMAIL_RX})))` },
        recoveryPhone: { '.validate': `newData.isString()&&(newData.val()==''||newData.val().matches(${PHONE_RX}))` },
        role: {
          '.validate': 'newData.isString()&&newData.val().matches(/^(central_admin|school_admin|teacher|guardian|pending)$/)',
        },
        status: {
          '.validate': 'newData.isString()&&newData.val().matches(/^(active|pending|suspended|rejected|deactivated|deleted)$/)',
        },
        isActive: { '.validate': 'newData.isBoolean()' },
        schoolId: { '.validate': 'newData.isString()&&newData.val().length<=64' },
        teacherId: { '.validate': 'newData.isString()&&newData.val().length<=64' },
        parentId: { '.validate': 'newData.isString()&&newData.val().length<=64' },
        studentId: { '.validate': 'newData.isString()&&newData.val().length<=64' },
        linkedStudentIds: {
          $studentId: { '.validate': 'newData.val()==true&&$studentId.length<=64' },
        },
        updatedByUid: { '.validate': 'newData.isString()&&newData.val().length<=128' },
        createdAt: { '.validate': TS_VAL },
        updatedAt: { '.validate': TS_VAL },
        $other: { '.validate': false },
      },
    },
    applications: {
      '.indexOn': ['status', 'schoolId', 'applicationType', 'updatedAt'],
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
      $appId: {
        '.read': v(`data.child('applicantUid').val()==auth.uid||(${ACT}&&${UR}=='school_admin'&&data.child('schoolId').val()==${US})`),
        '.write': v(
          `(${ACT}&&${UR}=='school_admin'&&((newData.exists()&&newData.child('schoolId').val()==${US}&&(!data.exists()||data.child('schoolId').val()==${US}))||(!newData.exists()&&data.child('schoolId').val()==${US})))||(newData.exists()&&!data.exists()&&newData.child('applicantUid').val()==auth.uid&&newData.child('status').val()=='pending')`
        ),
        '.validate': "newData.hasChildren(['applicationId','applicantUid','applicationType','status','updatedAt'])&&newData.child('applicationId').val()==$appId&&newData.child('status').isString()&&newData.child('status').val().matches(/^(pending|under_review|approved|rejected|suspended|deactivated|cancelled)$/)",
      },
    },
    activity_logs: {
      '.indexOn': ['actorUid', 'schoolId', 'actionType', 'updatedAt'],
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
      $logId: {
        '.write': `${V}&&newData.exists()&&!data.exists()&&newData.child('actorUid').val()==auth.uid`,
        '.validate': "newData.hasChildren(['logId','actorUid','actorRole','actionType','targetType','targetId','summary','updatedAt'])&&newData.child('logId').val()==$logId&&newData.child('actorUid').val()==auth.uid&&newData.child('summary').isString()&&newData.child('summary').val().length<=320",
      },
    },
    schools: {
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
      $schoolId: {
        profile: {
          '.read': `${V}&&${S_MEM}`,
          '.write': `${V}&&${S_ADM}&&newData.exists()&&(!data.exists()||newData.child('status').val()==data.child('status').val())`,
          '.validate': "newData.hasChildren(['schoolId','nameBn','status','updatedAt'])&&newData.child('schoolId').val()==$schoolId&&newData.child('nameBn').isString()&&newData.child('nameBn').val().length<=200",
          status: { '.validate': ENTITY_STATUS_VALIDATE },
          updatedAt: { '.validate': TS_VAL },
        },
        teachers: {
          '.indexOn': ['status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $teacherId: {
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(${UR}=='teacher'&&${U}.child('teacherId').val()==$teacherId&&newData.exists()&&(!data.exists()||newData.child('status').val()==data.child('status').val())))`,
            '.validate': "newData.hasChildren(['teacherId','schoolId','nameBn','status','updatedAt'])&&newData.child('teacherId').val()==$teacherId&&newData.child('schoolId').val()==$schoolId&&newData.child('nameBn').isString()&&newData.child('nameBn').val().length<=120",
            status: { '.validate': ENTITY_STATUS_VALIDATE },
            updatedAt: { '.validate': TS_VAL },
          },
        },
        students: {
          '.indexOn': ['status', 'className', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $studentId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_PARAM}`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&${UR}=='teacher'))`,
            '.validate': "newData.hasChildren(['studentId','schoolId','nameBn','status','updatedAt'])&&newData.child('studentId').val()==$studentId&&newData.child('schoolId').val()==$schoolId&&newData.child('nameBn').isString()&&newData.child('nameBn').val().length<=120",
            status: { '.validate': ENTITY_STATUS_VALIDATE },
            updatedAt: { '.validate': TS_VAL },
          },
        },
        classes: {
          '.indexOn': ['className', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $classId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['classId','schoolId','className','updatedAt'])&&newData.child('classId').val()==$classId&&newData.child('schoolId').val()==$schoolId&&newData.child('className').isString()&&newData.child('className').val().length<=64",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        subjects: {
          '.indexOn': ['code', 'className', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $subjectId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['subjectId','schoolId','nameBn','updatedAt'])&&newData.child('subjectId').val()==$subjectId&&newData.child('schoolId').val()==$schoolId&&newData.child('nameBn').isString()&&newData.child('nameBn').val().length<=120",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        routines: {
          '.indexOn': ['className', 'recordKind', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $routineId: {
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&${UR}=='teacher'))`,
            '.validate': "newData.hasChildren(['routineId','schoolId','recordKind','updatedAt'])&&newData.child('routineId').val()==$routineId&&newData.child('schoolId').val()==$schoolId",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        lessons: {
          '.indexOn': ['recordKind', 'className', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $lessonId: {
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&${UR}=='teacher'))`,
            '.validate': "newData.hasChildren(['lessonId','schoolId','recordKind','updatedAt'])&&newData.child('lessonId').val()==$lessonId&&newData.child('schoolId').val()==$schoolId",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        exams: {
          '.indexOn': ['className', 'status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $examId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['examId','schoolId','title','updatedAt'])&&newData.child('examId').val()==$examId&&newData.child('schoolId').val()==$schoolId&&newData.child('title').isString()&&newData.child('title').val().length<=200",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        attendance: {
          '.indexOn': ['studentId', 'date', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $recordId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&${UR}=='teacher'))`,
            '.validate': "newData.hasChildren(['studentId','schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId&&newData.child('studentId').isString()&&newData.child('studentId').val().length<=64",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        results: {
          '.indexOn': ['studentId', 'examId', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $recordId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&data.child('published').val()==true&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&${UR}=='teacher'))`,
            '.validate': "newData.hasChildren(['studentId','schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId&&newData.child('studentId').isString()&&newData.child('studentId').val().length<=64",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        result_publications: {
          '.indexOn': ['examId', 'status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $publicationId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['publicationId','schoolId','examId','status','updatedAt'])&&newData.child('publicationId').val()==$publicationId&&newData.child('schoolId').val()==$schoolId",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        notices: {
          '.indexOn': ['updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $noticeId: {
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&${UR}=='teacher'))`,
            '.validate': "newData.hasChildren(['noticeId','schoolId','title','updatedAt'])&&newData.child('noticeId').val()==$noticeId&&newData.child('schoolId').val()==$schoolId&&newData.child('title').isString()&&newData.child('title').val().length<=240",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        certificates: {
          '.indexOn': ['studentId', 'status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $docId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['documentId','schoolId','studentId','status','updatedAt'])&&newData.child('documentId').val()==$docId&&newData.child('schoolId').val()==$schoolId",
            updatedAt: { '.validate': TS_VAL },
          },
        },
        activity_logs: {
          '.indexOn': ['actorUid', 'actionType', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $logId: {
            '.write': `${V}&&${S_MEM}&&${S_STAFF}&&newData.exists()&&!data.exists()&&newData.child('actorUid').val()==auth.uid`,
            '.validate': "newData.hasChildren(['logId','schoolId','actorUid','actorRole','actionType','targetType','targetId','summary','updatedAt'])&&newData.child('logId').val()==$logId&&newData.child('schoolId').val()==$schoolId&&newData.child('actorUid').val()==auth.uid&&newData.child('summary').isString()&&newData.child('summary').val().length<=320",
          },
        },
        parents: {
          '.indexOn': ['status', 'phone', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $parentId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${U}.child('parentId').val()==$parentId`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(${UR}=='guardian'&&${U}.child('parentId').val()==$parentId&&newData.exists()&&(!data.exists()||newData.child('verificationStatus').val()==data.child('verificationStatus').val())))`,
            '.validate': "newData.hasChildren(['parentId','schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        enrollments: {
          '.indexOn': ['studentId', 'className', 'status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $enrollmentId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&${UR}=='teacher'))`,
            '.validate': "newData.hasChildren(['studentId','schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        academic_years: {
          '.indexOn': ['isCurrent', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $yearId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        teacher_assignments: {
          '.indexOn': ['teacherId', 'className', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $assignmentId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        exam_routines: {
          '.indexOn': ['examId', 'className', 'updatedAt'],
          '.read': `${V}&&${S_MEM}`,
          $routineId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        fees: {
          '.indexOn': ['studentId', 'status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $feeId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['studentId','schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        result_versions: {
          '.indexOn': ['publicationId', 'examId', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $versionId: {
            '.write': `${V}&&${S_ADM}`,
            '.validate': "newData.hasChildren(['schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        document_applications: {
          '.indexOn': ['studentId', 'status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $docAppId: {
            '.read': `${V}&&${S_MEM}&&(${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}||data.child('applicantUid').val()==auth.uid)`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||(newData.exists()&&!data.exists()&&newData.child('applicantUid').val()==auth.uid&&newData.child('status').val()=='pending'))`,
            '.validate': "newData.hasChildren(['schoolId','status','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        document_settings: {
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          '.write': `${V}&&${S_ADM}`,
        },
        leave_requests: {
          '.indexOn': ['studentId', 'status', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $reqId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||${UR}=='teacher'||(newData.exists()&&!data.exists()&&${S_FAM}))`,
            '.validate': "newData.hasChildren(['schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        guardian_messages: {
          '.indexOn': ['studentId', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $msgId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_MEM}&&(${UR}=='school_admin'||${UR}=='teacher'||(newData.exists()&&!data.exists()&&${S_FAM}))`,
            '.validate': "newData.hasChildren(['schoolId','updatedAt'])&&newData.child('schoolId').val()==$schoolId",
          },
        },
        benefit_programs: {
          '.read': `${V}&&${S_MEM}`,
          '.write': `${V}&&${S_ADM}`,
        },
        beneficiaries: {
          '.indexOn': ['programId', 'studentId', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $bId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_ADM}`,
          },
        },
        benefit_distributions: {
          '.indexOn': ['programId', 'studentId', 'updatedAt'],
          '.read': `${V}&&${S_MEM}&&${S_STAFF}`,
          $dId: {
            '.read': `${V}&&${S_MEM}&&${S_FAM}&&${GUARDIAN_CHILD_BY_DATA}`,
            '.write': `${V}&&${S_ADM}`,
          },
        },
        school_config: {
          '.read': `${V}&&${S_MEM}`,
          '.write': `${V}&&${S_ADM}`,
        },
      },
    },
    account_snapshots: {
      '.read': v(SA),
      '.write': v(SA),
      $uid: {
        '.read': `${V}&&auth.uid==$uid`,
        '.write': `${V}&&auth.uid==$uid&&newData.exists()`,
        '.validate': "newData.hasChildren(['uid','role','displayName','updatedAt'])",
        uid: { '.validate': 'newData.isString()&&newData.val()==$uid' },
        role: { '.validate': 'newData.isString()&&newData.val().length<=32' },
        displayName: { '.validate': 'newData.isString()&&newData.val().length<=120' },
        email: { '.validate': 'newData.isString()&&newData.val().length<=254' },
        schoolId: { '.validate': 'newData.isString()&&newData.val().length<=64' },
        language: { '.validate': "newData.val()=='bn'||newData.val()=='en'" },
        themePreference: { '.validate': 'newData.isString()&&newData.val().matches(/^(light|dark|system)$/)' },
        settingsJson: { '.validate': 'newData.isString()&&newData.val().length<=20000' },
        updatedAt: { '.validate': TS_VAL },
        $other: { '.validate': false },
      },
    },
    user_change_logs: {
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
      $uid: {
        '.indexOn': ['updatedAt'],
        '.read': v(`auth.uid==$uid||(${ACT}&&${UR}=='school_admin'&&root.child('users').child($uid).child('schoolId').val()==${US})`),
        $logId: {
          '.write': `${V}&&newData.exists()&&!data.exists()&&newData.child('changedByUid').val()==auth.uid&&(auth.uid==$uid||(${ACT}&&${UR}=='school_admin'&&root.child('users').child($uid).child('schoolId').val()==${US}))`,
          '.validate': "newData.hasChildren(['uid','changedByUid','field','oldValue','newValue','validationStatus','updatedAt'])",
          uid: { '.validate': 'newData.isString()&&newData.val()==$uid' },
          changedByUid: { '.validate': 'newData.isString()&&newData.val().length<=128' },
          field: { '.validate': 'newData.isString()&&newData.val().length<=64' },
          oldValue: { '.validate': 'newData.isString()&&newData.val().length<=500' },
          newValue: { '.validate': 'newData.isString()&&newData.val().length<=500' },
          validationStatus: { '.validate': "newData.val()=='valid'||newData.val()=='invalid'" },
          updatedAt: { '.validate': TS_VAL },
          $other: { '.validate': false },
        },
      },
    },
    rtdb_sync_tests: {
      '.read': v(SA),
      '.write': v(SA),
      $uid: {
        '.read': `${V}&&auth.uid==$uid`,
        '.write': `${V}&&auth.uid==$uid&&newData.exists()`,
        '.validate': "newData.hasChildren(['probeId','actorUid','message','clientSentAtMs','serverAckAt'])",
        probeId: { '.validate': 'newData.isString()&&newData.val().length<=80' },
        actorUid: { '.validate': 'newData.isString()&&newData.val()==$uid' },
        actorEmail: { '.validate': 'newData.isString()&&newData.val().length<=254' },
        message: { '.validate': 'newData.isString()&&newData.val().length<=240' },
        clientSentAtMs: { '.validate': 'newData.isNumber()' },
        serverAckAt: { '.validate': TS_VAL },
        $other: { '.validate': false },
      },
    },
    presence: {
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
      $uid: {
        '.read': `${V}&&auth.uid==$uid`,
        '.write': `${V}&&auth.uid==$uid`,
        '.validate': "newData.hasChildren(['online','lastSeen'])",
        online: { '.validate': 'newData.isBoolean()' },
        lastSeen: { '.validate': TS_VAL },
        $other: { '.validate': false },
      },
    },
    media_assets: {
      '.indexOn': ['ownerUid', 'schoolId', 'category', 'storageProvider', 'updatedAt'],
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
      $assetId: {
        '.read': v(`data.child('ownerUid').val()==auth.uid||(${ACT}&&data.child('schoolId').val()==${US})`),
        '.write': v(`(newData.exists()&&newData.child('ownerUid').val()==auth.uid&&(!data.exists()||data.child('ownerUid').val()==auth.uid))||(!newData.exists()&&data.child('ownerUid').val()==auth.uid)`),
        '.validate': "newData.hasChildren(['assetId','ownerUid','category','fileName','externalUrl','updatedAt'])&&newData.child('assetId').val()==$assetId&&newData.child('externalUrl').isString()&&newData.child('externalUrl').val().length<=2048&&newData.child('externalUrl').val().matches(/^https:\\/\\/.+/)&&newData.child('fileName').isString()&&newData.child('fileName').val().length<=160",
      },
    },
    notifications: {
      '.indexOn': ['targetUid', 'schoolId', 'read', 'updatedAt'],
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
      $notifId: {
        '.read': v(`data.child('targetUid').val()==auth.uid||(${ACT}&&data.child('schoolId').val()==${US})`),
        '.write': v(`(newData.exists()&&data.exists()&&data.child('targetUid').val()==auth.uid&&newData.child('targetUid').val()==data.child('targetUid').val())||(newData.exists()&&${ACT}&&(${UR}=='school_admin'||${UR}=='teacher')&&newData.child('schoolId').val()==${US})`),
        '.validate': "newData.hasChildren(['notificationId','title','updatedAt'])&&newData.child('notificationId').val()==$notifId",
      },
    },
    user_lifecycle: {
      '.read': v(SA),
      '.write': v(SA),
      $uid: {
        '.read': `${V}&&auth.uid==$uid`,
        '.write': `${V}&&auth.uid==$uid&&newData.exists()`,
        '.validate': "newData.hasChildren(['uid','status','updatedAt'])&&newData.child('uid').val()==$uid",
      },
    },
    recycle_bin_accounts: {
      '.indexOn': ['deletedAt', 'role', 'schoolId'],
      '.read': v(SA),
      '.write': v(SA),
    },
    security_sessions: {
      '.read': v(SA),
      '.write': v(SA),
      $uid: {
        '.read': `${V}&&auth.uid==$uid`,
        '.write': `${V}&&auth.uid==$uid`,
      },
    },
    app_settings: {
      '.read': V,
      '.write': v(SA),
    },
    migration_meta: {
      '.read': v(`${SA}||${RA}`),
      '.write': v(SA),
    },
    locations_meta: {
      '.read': V,
      '.write': v(SA),
    },
  },
};

export const REALTIME_DATABASE_RULES_JSON = JSON.stringify(REALTIME_DATABASE_RULES_OBJECT);

export const REALTIME_DATABASE_RULES_PRETTY_JSON = JSON.stringify(
  REALTIME_DATABASE_RULES_OBJECT,
  null,
  2
);


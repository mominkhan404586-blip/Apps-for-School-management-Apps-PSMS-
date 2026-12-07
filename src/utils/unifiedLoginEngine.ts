import type {
  ApprovalRequest,
  ParentAccountRecord,
  Role,
  SchoolRecord,
  StudentRecord,
  TeacherRecord,
} from '../types';
import { authenticateSchoolAccount } from './adminAndTeacherIdentityEngine';
import {
  BOOT_ADMIN_EMAIL,
  authenticateGuardianAccount,
  authenticateTeacherAccount,
} from './authGuard';
import { authenticateRegisteredParent } from './parentLinkingEngine';
import {
  checkLoginThrottle,
  clearLoginThrottle,
  hashPortalSecret,
  isDefaultFactoryPortalPassword,
  isSaltedPortalSecretHash,
  recordFailedLoginAttempt,
  verifyPortalSecret,
  type LoginThrottleStatus,
} from './portalCrypto';

export {
  checkLoginThrottle,
  clearLoginThrottle,
  hashPortalSecret,
  isDefaultFactoryPortalPassword,
  isSaltedPortalSecretHash,
  recordFailedLoginAttempt,
  verifyPortalSecret,
  type LoginThrottleStatus,
};

export type UnifiedLoginOutcome =
  | {
      kind: 'portal_authenticated';
      role: Role;
      displayName: string;
      schoolId?: string;
      teacherId?: string;
      studentId?: string;
      guardianMobile?: string;
      parentId?: string;
      linkedStudentIds?: string[];
    }
  | {
      kind: 'firebase_email';
      email: string;
    }
  | {
      kind: 'error';
      errorBn: string;
      errorEn: string;
    };

export interface ResolveUnifiedLoginParams {
  identifier: string;
  password: string;
  schools: SchoolRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  parents?: ParentAccountRecord[];
  passwordOverrides?: Record<string, string>;
}

export function buildPasswordOverrideKey(
  role: 'school_admin' | 'teacher' | 'guardian',
  id: string
): string {
  return `${role}:${id.trim().toLowerCase()}`;
}

export function resolveUnifiedPortalLogin(
  params: ResolveUnifiedLoginParams
): UnifiedLoginOutcome {
  const rawId = params.identifier.trim();
  const rawPass = params.password.trim();
  const idLower = rawId.toLowerCase();
  const overrides = params.passwordOverrides ?? {};

  if (!rawId || !rawPass) {
    return {
      kind: 'error',
      errorBn: 'অনুগ্রহ করে ইউজারনেম / মোবাইল নম্বর / ইমেইল এবং পাসওয়ার্ড দিন।',
      errorEn: 'Please enter username / mobile number / email and password.',
    };
  }

  // 1. Super Central Admin always authenticates through Firebase Auth
  if (idLower === BOOT_ADMIN_EMAIL.toLowerCase()) {
    return {
      kind: 'firebase_email',
      email: rawId,
    };
  }

  // 2. School Admin Account
  const matchedSchoolRecord = params.schools.find(
    (s) =>
      (s.schoolPublicId && s.schoolPublicId.toLowerCase() === idLower) ||
      s.code.toLowerCase() === idLower ||
      s.id.toLowerCase() === idLower ||
      (s.uniqueIdCode && s.uniqueIdCode.toLowerCase() === idLower) ||
      (s.registrationId && s.registrationId.toLowerCase() === idLower) ||
      s.adminUsername.toLowerCase() === idLower ||
      s.email.toLowerCase() === idLower
  );

  if (matchedSchoolRecord) {
    if (
      matchedSchoolRecord.status === 'pending' ||
      matchedSchoolRecord.status === 'under_review' ||
      matchedSchoolRecord.status === 'revision_requested'
    ) {
      return {
        kind: 'error',
        errorBn: `${matchedSchoolRecord.nameBn} অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।`,
        errorEn: `${matchedSchoolRecord.nameEn} is pending admin approval and cannot sign in yet.`,
      };
    }
    if (
      matchedSchoolRecord.status === 'suspended' ||
      matchedSchoolRecord.status === 'deactivated' ||
      matchedSchoolRecord.status === 'archived' ||
      matchedSchoolRecord.status === 'rejected'
    ) {
      return {
        kind: 'error',
        errorBn: `${matchedSchoolRecord.nameBn} বর্তমানে ${matchedSchoolRecord.status} অবস্থায় রয়েছে — লগইন অনুমোদিত নয়।`,
        errorEn: `${matchedSchoolRecord.nameEn} is currently ${matchedSchoolRecord.status}.`,
      };
    }

    if (matchedSchoolRecord.ownerUid && matchedSchoolRecord.email) {
      return {
        kind: 'firebase_email',
        email: matchedSchoolRecord.email,
      };
    }

    const overrideKey = buildPasswordOverrideKey('school_admin', matchedSchoolRecord.id);
    const customPass = overrides[overrideKey];
    if (customPass) {
      if (verifyPortalSecret(rawPass, customPass)) {
        return {
          kind: 'portal_authenticated',
          role: 'school_admin',
          displayName: matchedSchoolRecord.headTeacher,
          schoolId: matchedSchoolRecord.id,
        };
      }
      if (idLower.includes('@') && matchedSchoolRecord.email?.includes('@')) {
        return {
          kind: 'firebase_email',
          email: matchedSchoolRecord.email,
        };
      }
      return {
        kind: 'error',
        errorBn: 'বিদ্যালয় অ্যাকাউন্টের পাসওয়ার্ড সঠিক নয়।',
        errorEn: 'Incorrect school account password.',
      };
    }

    const schoolAuth = authenticateSchoolAccount(params.schools, rawId, rawPass);
    if (schoolAuth.ok && schoolAuth.school) {
      return {
        kind: 'portal_authenticated',
        role: 'school_admin',
        displayName: schoolAuth.school.headTeacher,
        schoolId: schoolAuth.school.id,
      };
    }
    if (
      matchedSchoolRecord.email?.includes('@') &&
      (idLower.includes('@') || !matchedSchoolRecord.loginPassword)
    ) {
      return {
        kind: 'firebase_email',
        email: matchedSchoolRecord.email,
      };
    }
    return {
      kind: 'error',
      errorBn: schoolAuth.errorBn ?? 'বিদ্যালয় লগইন তথ্য সঠিক নয়।',
      errorEn: schoolAuth.errorEn ?? 'Invalid school login credentials.',
    };
  }

  // 3. Teacher Account
  const matchedTeacherRecord = params.teachers.find((t) => {
    const code = t.teacherCode.toLowerCase();
    const id = t.id.toLowerCase();
    const username = (t.username ?? '').toLowerCase();
    const uniqueId = (t.uniqueIdCode ?? '').toLowerCase();
    const mobile = t.mobile.toLowerCase();
    const email = (t.email ?? '').toLowerCase();
    return (
      code === idLower ||
      id === idLower ||
      (username.length > 0 && username === idLower) ||
      (uniqueId.length > 0 && uniqueId === idLower) ||
      mobile === idLower ||
      (email.length > 0 && email === idLower)
    );
  });

  if (matchedTeacherRecord) {
    if (
      matchedTeacherRecord.status === 'pending' ||
      matchedTeacherRecord.status === 'under_review'
    ) {
      return {
        kind: 'error',
        errorBn: `${matchedTeacherRecord.nameBn}-এর শিক্ষক অ্যাকাউন্ট এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।`,
        errorEn: `${matchedTeacherRecord.nameEn}'s teacher account is pending admin approval.`,
      };
    }
    if (
      matchedTeacherRecord.status === 'deactivated' ||
      matchedTeacherRecord.status === 'archived' ||
      matchedTeacherRecord.status === 'rejected' ||
      matchedTeacherRecord.status === 'suspended'
    ) {
      return {
        kind: 'error',
        errorBn: `${matchedTeacherRecord.nameBn} বর্তমানে ${matchedTeacherRecord.status} অবস্থায় আছেন — লগইন অনুমোদিত নয়।`,
        errorEn: `${matchedTeacherRecord.nameEn} is currently ${matchedTeacherRecord.status}.`,
      };
    }

    if (matchedTeacherRecord.ownerUid && matchedTeacherRecord.email) {
      return {
        kind: 'firebase_email',
        email: matchedTeacherRecord.email,
      };
    }

    const overrideKey = buildPasswordOverrideKey('teacher', matchedTeacherRecord.id);
    const customPass = overrides[overrideKey];
    if (customPass) {
      if (verifyPortalSecret(rawPass, customPass)) {
        return {
          kind: 'portal_authenticated',
          role: 'teacher',
          displayName: matchedTeacherRecord.nameEn,
          schoolId: matchedTeacherRecord.schoolId,
          teacherId: matchedTeacherRecord.id,
        };
      }
      if (idLower.includes('@') && matchedTeacherRecord.email?.includes('@')) {
        return {
          kind: 'firebase_email',
          email: matchedTeacherRecord.email,
        };
      }
      return {
        kind: 'error',
        errorBn: 'শিক্ষক অ্যাকাউন্টের পাসওয়ার্ড সঠিক নয়।',
        errorEn: 'Incorrect teacher account password.',
      };
    }

    const teacherAuth = authenticateTeacherAccount(params.teachers, rawId, rawPass);
    if (teacherAuth.ok && teacherAuth.teacher) {
      return {
        kind: 'portal_authenticated',
        role: 'teacher',
        displayName: teacherAuth.teacher.nameEn,
        schoolId: teacherAuth.teacher.schoolId,
        teacherId: teacherAuth.teacher.id,
      };
    }
    if (matchedTeacherRecord.email?.includes('@')) {
      return {
        kind: 'firebase_email',
        email: matchedTeacherRecord.email,
      };
    }
    return {
      kind: 'error',
      errorBn: teacherAuth.errorBn ?? 'শিক্ষক লগইন তথ্য সঠিক নয়।',
      errorEn: teacherAuth.errorEn ?? 'Invalid teacher login credentials.',
    };
  }

  // 4. Separate Student Login is strictly disabled (4 roles only: Super Central Admin, School Admin, Teacher, Parent)
  const matchedStudentRecord = params.students.find(
    (s) =>
      s.permanentId.toLowerCase() === idLower ||
      s.id.toLowerCase() === idLower ||
      (s.digitalIdSerial ?? '').toLowerCase() === idLower
  );

  if (matchedStudentRecord) {
    return {
      kind: 'error',
      errorBn:
        'শিক্ষার্থীর জন্য আলাদা লগইন ব্যবস্থা নেই। বিদ্যালয়, শিক্ষক অথবা Parent পোর্টালের মাধ্যমে শিক্ষার্থীর তথ্য পরিচালনা করুন।',
      errorEn:
        'Separate Student login is disabled. Student records are managed via School Admin, Teacher, or Parent accounts.',
    };
  }

  // 5. Registered Parent Accounts
  if (params.parents && params.parents.length > 0) {
    const parentMatched = params.parents.find(
      (p) =>
        p.id.toLowerCase() === idLower ||
        p.username.toLowerCase() === idLower ||
        p.uniqueIdCode.toLowerCase() === idLower ||
        p.mobile.toLowerCase() === idLower ||
        (p.email ?? '').toLowerCase() === idLower
    );
    if (parentMatched) {
      if (
        parentMatched.verificationStatus === 'pending' ||
        parentMatched.verificationStatus === 'reverification_required'
      ) {
        return {
          kind: 'error',
          errorBn: 'আপনার অভিভাবক অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।',
          errorEn: 'Your Parent account is pending admin approval.',
        };
      }
      if (parentMatched.verificationStatus === 'suspended') {
        return {
          kind: 'error',
          errorBn: 'আপনার অভিভাবক অ্যাকাউন্টটি সাময়িকভাবে স্থগিত (Suspended) করা হয়েছে।',
          errorEn: 'Your Parent account has been suspended by an administrator.',
        };
      }
      if (parentMatched.ownerUid && parentMatched.email) {
        return {
          kind: 'firebase_email',
          email: parentMatched.email,
        };
      }
      const parentAuth = authenticateRegisteredParent(
        params.parents,
        params.students,
        rawId,
        rawPass,
        overrides
      );
      if (parentAuth.ok && parentAuth.parent) {
        return {
          kind: 'portal_authenticated',
          role: 'guardian',
          displayName: parentAuth.parent.name,
          parentId: parentAuth.parent.id,
          guardianMobile: parentAuth.parent.mobile,
          studentId: parentAuth.linkedStudentIds[0],
          linkedStudentIds: parentAuth.linkedStudentIds,
        };
      }
      const parentOverride =
        overrides[buildPasswordOverrideKey('guardian', parentMatched.id)] ||
        overrides[buildPasswordOverrideKey('guardian', parentMatched.mobile)];
      if (
        parentMatched.email?.includes('@') &&
        (idLower.includes('@') || (!parentOverride && !parentMatched.password))
      ) {
        return {
          kind: 'firebase_email',
          email: parentMatched.email,
        };
      }
      return {
        kind: 'error',
        errorBn: parentAuth.errorBn ?? 'Parent পাসওয়ার্ড সঠিক নয়।',
        errorEn: parentAuth.errorEn ?? 'Incorrect Parent password.',
      };
    }
  }

  // 6. Legacy Student-Linked Parent Mobile / Link Code Fallback (Parent role only)
  const guardianLinked = params.students.filter(
    (s) =>
      (s.guardianMobile && s.guardianMobile.toLowerCase() === idLower) ||
      (s.guardianLinkCode && s.guardianLinkCode.toLowerCase() === idLower)
  );

  if (guardianLinked.length > 0) {
    const primaryMobile = guardianLinked[0].guardianMobile;
    const guardianOverride = overrides[buildPasswordOverrideKey('guardian', primaryMobile)];
    if (guardianOverride) {
      if (verifyPortalSecret(rawPass, guardianOverride)) {
        return {
          kind: 'portal_authenticated',
          role: 'guardian',
          displayName: 'Parent',
          schoolId: guardianLinked[0].schoolId,
          studentId: guardianLinked[0].id,
          guardianMobile: primaryMobile,
          linkedStudentIds: guardianLinked.map((s) => s.id),
        };
      }
      return {
        kind: 'error',
        errorBn: 'Parent অ্যাকাউন্টের পাসওয়ার্ড সঠিক নয়।',
        errorEn: 'Incorrect Parent password.',
      };
    }

    const guardianAuth = authenticateGuardianAccount(params.students, rawId, rawPass);
    if (guardianAuth.ok) {
      return {
        kind: 'portal_authenticated',
        role: 'guardian',
        displayName: 'Parent',
        schoolId: guardianLinked[0].schoolId,
        studentId: guardianAuth.linkedStudentIds?.[0],
        guardianMobile: guardianAuth.guardianMobile,
        linkedStudentIds: guardianAuth.linkedStudentIds,
      };
    }

    return {
      kind: 'error',
      errorBn: guardianAuth.errorBn ?? 'পাসওয়ার্ড সঠিক নয়।',
      errorEn: guardianAuth.errorEn ?? 'Incorrect password.',
    };
  }

  // 6b. School Admin Mobile Fallback (checked after teacher/parent/guardian mobile so shared fixtures stay intact)
  const schoolByMobile = params.schools.find(
    (s) => s.mobile && s.mobile.trim().toLowerCase() === idLower
  );
  if (schoolByMobile) {
    if (
      schoolByMobile.status === 'pending' ||
      schoolByMobile.status === 'under_review' ||
      schoolByMobile.status === 'revision_requested'
    ) {
      return {
        kind: 'error',
        errorBn: `${schoolByMobile.nameBn} অ্যাকাউন্টটি এখনো অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।`,
        errorEn: `${schoolByMobile.nameEn} is pending admin approval and cannot sign in yet.`,
      };
    }
    if (
      schoolByMobile.status === 'suspended' ||
      schoolByMobile.status === 'deactivated' ||
      schoolByMobile.status === 'archived' ||
      schoolByMobile.status === 'rejected'
    ) {
      return {
        kind: 'error',
        errorBn: `${schoolByMobile.nameBn} বর্তমানে ${schoolByMobile.status} অবস্থায় রয়েছে — লগইন অনুমোদিত নয়।`,
        errorEn: `${schoolByMobile.nameEn} is currently ${schoolByMobile.status}.`,
      };
    }
    if (schoolByMobile.ownerUid && schoolByMobile.email) {
      return {
        kind: 'firebase_email',
        email: schoolByMobile.email,
      };
    }
    const mobileSchoolOverride = overrides[buildPasswordOverrideKey('school_admin', schoolByMobile.id)];
    if (mobileSchoolOverride) {
      if (verifyPortalSecret(rawPass, mobileSchoolOverride)) {
        return {
          kind: 'portal_authenticated',
          role: 'school_admin',
          displayName: schoolByMobile.headTeacher,
          schoolId: schoolByMobile.id,
        };
      }
      return {
        kind: 'error',
        errorBn: 'বিদ্যালয় অ্যাকাউন্টের পাসওয়ার্ড সঠিক নয়।',
        errorEn: 'Incorrect school account password.',
      };
    }
    const expectedSchoolPass = schoolByMobile.loginPassword ?? 'school@123';
    if (expectedSchoolPass && verifyPortalSecret(rawPass, expectedSchoolPass)) {
      return {
        kind: 'portal_authenticated',
        role: 'school_admin',
        displayName: schoolByMobile.headTeacher,
        schoolId: schoolByMobile.id,
      };
    }
    if (schoolByMobile.email?.includes('@') && !schoolByMobile.loginPassword) {
      return {
        kind: 'firebase_email',
        email: schoolByMobile.email,
      };
    }
    return {
      kind: 'error',
      errorBn: 'পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে সঠিক বিদ্যালয় পাসওয়ার্ড দিন।',
      errorEn: 'Incorrect password for this school.',
    };
  }

  // 7. Any email address not matched locally routes to Firebase Email/Password Sign-In
  if (rawId.includes('@') && rawId.includes('.')) {
    return {
      kind: 'firebase_email',
      email: rawId,
    };
  }

  return {
    kind: 'error',
    errorBn: 'প্রদত্ত ইউজারনেম, মোবাইল নম্বর বা ইমেইলের কোনো অ্যাকাউন্ট পাওয়া যায়নি।',
    errorEn: 'No matching Super Admin, School, Teacher, or Parent account found.',
  };
}

export interface PasswordChangeValidationResult {
  ok: boolean;
  errorBn?: string;
  errorEn?: string;
}

export function validatePasswordChangeInput(params: {
  identifier: string;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): PasswordChangeValidationResult {
  if (!params.identifier.trim()) {
    return {
      ok: false,
      errorBn: 'আপনার ইউজারনেম / মোবাইল নম্বর / ইমেইল লিখুন।',
      errorEn: 'Please enter your username / mobile / email.',
    };
  }
  if (!params.currentPassword.trim()) {
    return {
      ok: false,
      errorBn: 'বর্তমান পাসওয়ার্ড লিখুন।',
      errorEn: 'Please enter your current password.',
    };
  }
  if (params.newPassword.trim().length < 6) {
    return {
      ok: false,
      errorBn: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      errorEn: 'New password must be at least 6 characters.',
    };
  }
  if (params.newPassword.trim() === params.currentPassword.trim()) {
    return {
      ok: false,
      errorBn: 'নতুন পাসওয়ার্ডটি বর্তমান পাসওয়ার্ডের চেয়ে ভিন্ন হতে হবে।',
      errorEn: 'New password must differ from the current password.',
    };
  }
  if (params.newPassword.trim() !== params.confirmPassword.trim()) {
    return {
      ok: false,
      errorBn: 'নতুন পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড মেলেনি।',
      errorEn: 'New password and confirm password do not match.',
    };
  }
  return { ok: true };
}

export const REMEMBERED_LOGIN_IDENTIFIER_KEY = 'psms_remembered_login_identifier_v1';

export function loadRememberedLoginIdentifier(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return '';
    return window.localStorage.getItem(REMEMBERED_LOGIN_IDENTIFIER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveRememberedLoginIdentifier(identifier: string, remember: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clean = identifier.trim();
    if (remember && clean) {
      window.localStorage.setItem(REMEMBERED_LOGIN_IDENTIFIER_KEY, clean);
    } else {
      window.localStorage.removeItem(REMEMBERED_LOGIN_IDENTIFIER_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode issues
  }
}

export interface LoginIdentifierValidationResult {
  valid: boolean;
  kind:
    | 'empty'
    | 'email'
    | 'phone'
    | 'code_or_username'
    | 'invalid_email'
    | 'invalid_phone'
    | 'too_short';
  messageBn: string;
  messageEn: string;
}

export function validateLoginIdentifierRealtime(
  rawIdentifier: string
): LoginIdentifierValidationResult {
  const val = rawIdentifier.trim();
  if (!val) {
    return {
      valid: false,
      kind: 'empty',
      messageBn: 'ইউজারনেম, ১১ ডিজিটের মোবাইল নম্বর বা ইমেইল লিখুন।',
      messageEn: 'Enter a username, 11-digit mobile number, or email address.',
    };
  }

  if (val.includes('@')) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailPattern.test(val)) {
      return {
        valid: false,
        kind: 'invalid_email',
        messageBn: 'সঠিক ইমেইল ফরম্যাট দিন (যেমন: name@domain.com)।',
        messageEn: 'Enter a valid email address (e.g. name@domain.com).',
      };
    }
    return {
      valid: true,
      kind: 'email',
      messageBn: 'সঠিক ইমেইল ফরম্যাট',
      messageEn: 'Valid email format',
    };
  }

  if (/^[+\d\s\-()]+$/.test(val)) {
    const digits = val.replace(/\D/g, '');
    const validBd = digits.startsWith('01')
      ? /^01[3-9]\d{8}$/.test(digits)
      : digits.length >= 10 && digits.length <= 15;
    if (!validBd) {
      return {
        valid: false,
        kind: 'invalid_phone',
        messageBn: 'সঠিক মোবাইল নম্বর দিন (যেমন: 01712345678, ১১ ডিজিট)।',
        messageEn: 'Enter a valid mobile number (e.g. 01712345678, 11 digits).',
      };
    }
    return {
      valid: true,
      kind: 'phone',
      messageBn: 'সঠিক মোবাইল নম্বর',
      messageEn: 'Valid mobile number',
    };
  }

  if (val.length < 3 || /\s/.test(val)) {
    return {
      valid: false,
      kind: 'too_short',
      messageBn: 'আইডি বা ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে (ফাঁকা স্থান ছাড়া)।',
      messageEn: 'Username or ID must be at least 3 characters with no spaces.',
    };
  }

  return {
    valid: true,
    kind: 'code_or_username',
    messageBn: 'সঠিক আইডি / ইউজারনেম ফরম্যাট',
    messageEn: 'Valid ID / username format',
  };
}

export type ApprovalCheckCategory = 'school' | 'teacher' | 'student';

export interface RegistrationApprovalStatusResult {
  found: boolean;
  category: ApprovalCheckCategory;
  title: string;
  subtitle: string;
  codeOrId: string;
  status: string;
  statusLabelBn: string;
  statusLabelEn: string;
  stepIndex: 1 | 2 | 3 | 4;
  isRejected: boolean;
  submittedDate: string;
  updatedDate: string;
  detailLines: { labelBn: string; labelEn: string; value: string }[];
}

function mapStatusToStep(status: string): {
  stepIndex: 1 | 2 | 3 | 4;
  isRejected: boolean;
  labelBn: string;
  labelEn: string;
} {
  const s = status.toLowerCase();
  if (s === 'active' || s === 'verified') {
    return { stepIndex: 4, isRejected: false, labelBn: 'অনুমোদিত ও সক্রিয়', labelEn: 'Approved & Active' };
  }
  if (s === 'approved') {
    return { stepIndex: 3, isRejected: false, labelBn: 'অনুমোদিত', labelEn: 'Approved' };
  }
  if (s === 'under_review' || s === 'revision_requested') {
    return { stepIndex: 2, isRejected: false, labelBn: 'পর্যালোচনাধীন', labelEn: 'Under Review' };
  }
  if (s === 'rejected' || s === 'suspended' || s === 'deactivated' || s === 'archived') {
    return { stepIndex: 2, isRejected: true, labelBn: 'স্থগিত / বাতিল', labelEn: 'Rejected / Suspended' };
  }
  return { stepIndex: 1, isRejected: false, labelBn: 'আবেদন জমা হয়েছে', labelEn: 'Pending Review' };
}

export function lookupRegistrationApprovalStatus(params: {
  category: ApprovalCheckCategory;
  query: string;
  schools: SchoolRecord[];
  requests: ApprovalRequest[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
}): RegistrationApprovalStatusResult | null {
  const q = params.query.trim().toLowerCase();
  if (!q) return null;

  if (params.category === 'school') {
    const reqMatch = params.requests.find(
      (r) =>
        r.id.toLowerCase() === q ||
        r.schoolId.toLowerCase() === q ||
        r.schoolName.toLowerCase().includes(q)
    );
    const schoolMatch =
      params.schools.find(
        (s) =>
          s.code.toLowerCase() === q ||
          (s.schoolPublicId ?? '').toLowerCase() === q ||
          (s.registrationId ?? '').toLowerCase() === q ||
          s.id.toLowerCase() === q ||
          s.mobile.toLowerCase() === q ||
          s.email.toLowerCase() === q ||
          s.nameBn.toLowerCase().includes(q) ||
          s.nameEn.toLowerCase().includes(q)
      ) ?? (reqMatch ? params.schools.find((s) => s.id === reqMatch.schoolId) : undefined);

    if (!schoolMatch && !reqMatch) return null;

    const status = schoolMatch?.status ?? reqMatch?.status ?? 'pending';
    const mapped = mapStatusToStep(status);
    return {
      found: true,
      category: 'school',
      title: schoolMatch?.nameBn ?? reqMatch?.schoolName ?? 'School Application',
      subtitle: schoolMatch ? `${schoolMatch.district}, ${schoolMatch.upazila}` : reqMatch?.applicantName ?? '',
      codeOrId: schoolMatch?.schoolPublicId ?? schoolMatch?.code ?? reqMatch?.id ?? '-',
      status,
      statusLabelBn: mapped.labelBn,
      statusLabelEn: mapped.labelEn,
      stepIndex: mapped.stepIndex,
      isRejected: mapped.isRejected,
      submittedDate: schoolMatch?.registrationDate ?? reqMatch?.submittedAt ?? '-',
      updatedDate: schoolMatch?.verifiedDate ?? schoolMatch?.registrationDate ?? '-',
      detailLines: [
        { labelBn: 'স্কুল কোড', labelEn: 'School Code', value: schoolMatch?.code ?? '-' },
        { labelBn: 'প্রধান শিক্ষক', labelEn: 'Head Teacher', value: schoolMatch?.headTeacher ?? '-' },
        { labelBn: 'মোবাইল', labelEn: 'Mobile', value: schoolMatch?.mobile ?? '-' },
      ],
    };
  }

  if (params.category === 'teacher') {
    const teacher = params.teachers.find(
      (t) =>
        t.teacherCode.toLowerCase() === q ||
        t.id.toLowerCase() === q ||
        t.mobile.toLowerCase() === q ||
        (t.email ?? '').toLowerCase() === q ||
        t.nameBn.toLowerCase().includes(q) ||
        t.nameEn.toLowerCase().includes(q)
    );
    if (!teacher) return null;

    const school = params.schools.find((s) => s.id === teacher.schoolId);
    const mapped = mapStatusToStep(teacher.status);
    return {
      found: true,
      category: 'teacher',
      title: teacher.nameBn,
      subtitle: `${teacher.designation} · ${school?.nameBn ?? teacher.schoolId}`,
      codeOrId: teacher.teacherCode,
      status: teacher.status,
      statusLabelBn: mapped.labelBn,
      statusLabelEn: mapped.labelEn,
      stepIndex: mapped.stepIndex,
      isRejected: mapped.isRejected,
      submittedDate: teacher.joiningDate || '-',
      updatedDate: teacher.approvalHistory?.[0]?.date ?? teacher.joiningDate ?? '-',
      detailLines: [
        { labelBn: 'Teacher ID', labelEn: 'Teacher ID', value: teacher.teacherCode },
        { labelBn: 'বিদ্যালয়', labelEn: 'School', value: school?.nameBn ?? teacher.schoolId },
        { labelBn: 'মোবাইল', labelEn: 'Mobile', value: teacher.mobile },
      ],
    };
  }

  const student = params.students.find(
    (st) =>
      st.permanentId.toLowerCase() === q ||
      st.id.toLowerCase() === q ||
      (st.digitalIdSerial ?? '').toLowerCase() === q ||
      st.guardianMobile.toLowerCase() === q ||
      (st.birthRegNo ?? '').toLowerCase() === q ||
      st.nameBn.toLowerCase().includes(q) ||
      st.nameEn.toLowerCase().includes(q)
  );
  if (!student) return null;

  const school = params.schools.find((s) => s.id === student.schoolId);
  const mapped = mapStatusToStep(student.status);
  return {
    found: true,
    category: 'student',
    title: student.nameBn,
    subtitle: `${student.className} (${student.section}) · ${school?.nameBn ?? student.schoolId}`,
    codeOrId: student.permanentId,
    status: student.status,
    statusLabelBn: mapped.labelBn,
    statusLabelEn: mapped.labelEn,
    stepIndex: mapped.stepIndex,
    isRejected: mapped.isRejected,
    submittedDate: student.admissionDate || '-',
    updatedDate: student.admissionDate || '-',
    detailLines: [
      { labelBn: 'Student ID', labelEn: 'Student ID', value: student.permanentId },
      { labelBn: 'বিদ্যালয়', labelEn: 'School', value: school?.nameBn ?? student.schoolId },
      { labelBn: 'অভিভাবক মোবাইল', labelEn: 'Guardian Mobile', value: student.guardianMobile },
    ],
  };
}

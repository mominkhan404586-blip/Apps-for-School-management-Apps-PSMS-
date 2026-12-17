import type { Role } from '../types';
import { BOOT_ADMIN_EMAIL } from './authGuard';

export type AccountLifecycleStatus =
  | 'active'
  | 'temporarily_deactivated'
  | 'deletion_requested'
  | 'pending_deletion'
  | 'deletion_cancelled'
  | 'permanently_deleted';

export const GRACE_DELETION_DAYS = 30;

export const LOCKED_SYSTEM_PROFILE_FIELDS = [
  'role',
  'uid',
  'userId',
  'schoolId',
  'teacherId',
  'studentId',
  'parentId',
  'uniqueIdCode',
  'status',
  'isActive',
  'permissions',
  'accessLevel',
  'isMainOwner',
] as const;

export const ALLOWED_PERSONAL_PROFILE_FIELDS = [
  'displayName',
  'fatherName',
  'motherName',
  'dob',
  'gender',
  'phone',
  'email',
  'presentAddress',
  'permanentAddress',
  'emergencyContact',
  'photoUrl',
] as const;

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  labelBn: string;
  labelEn: string;
  meetsMinimum: boolean;
  isStrong: boolean;
  suggestionsBn: string[];
  suggestionsEn: string[];
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = password || '';
  const hasMinLen = value.length >= 6;
  const hasGoodLen = value.length >= 8;
  const hasLongLen = value.length >= 12;
  const hasLower = /[a-z]/.test(value);
  const hasUpper = /[A-Z]/.test(value);
  const hasDigit = /\d/.test(value);
  const hasSymbol = /[^a-zA-Z0-9]/.test(value);

  const suggestionsBn: string[] = [];
  const suggestionsEn: string[] = [];

  if (!hasGoodLen) {
    suggestionsBn.push('কমপক্ষে ৮ অক্ষর ব্যবহার করুন');
    suggestionsEn.push('Use at least 8 characters');
  }
  if (!hasUpper || !hasLower) {
    suggestionsBn.push('বড় ও ছোট হাতের অক্ষর (A-Z, a-z) মেশান');
    suggestionsEn.push('Mix uppercase and lowercase letters');
  }
  if (!hasDigit) {
    suggestionsBn.push('অন্তত একটি সংখ্যা (0-9) যোগ করুন');
    suggestionsEn.push('Add at least one number');
  }
  if (!hasSymbol) {
    suggestionsBn.push('নিরাপত্তার জন্য একটি বিশেষ চিহ্ন (@#$!) ব্যবহার করুন');
    suggestionsEn.push('Include a special symbol (@#$!)');
  }

  let points = 0;
  if (hasMinLen) points += 1;
  if (hasGoodLen) points += 1;
  if (hasLower && hasUpper) points += 1;
  if (hasDigit) points += 1;
  if (hasSymbol || hasLongLen) points += 1;

  const score = (value.length === 0 ? 0 : Math.min(4, Math.max(1, points - 1))) as 0 | 1 | 2 | 3 | 4;

  const labels: Record<0 | 1 | 2 | 3 | 4, { bn: string; en: string }> = {
    0: { bn: 'পাসওয়ার্ড লিখুন', en: 'Enter a password' },
    1: { bn: 'দুর্বল (Weak)', en: 'Weak' },
    2: { bn: 'মাঝারি (Fair)', en: 'Fair' },
    3: { bn: 'ভালো (Good)', en: 'Good' },
    4: { bn: 'শক্তিশালী (Strong)', en: 'Strong' },
  };

  return {
    score,
    labelBn: labels[score].bn,
    labelEn: labels[score].en,
    meetsMinimum: hasMinLen,
    isStrong: score >= 3 && hasGoodLen,
    suggestionsBn,
    suggestionsEn,
  };
}

export interface PersonalProfilePatchInput {
  displayName?: string;
  fatherName?: string;
  motherName?: string;
  dob?: string;
  gender?: 'Male' | 'Female' | 'Other' | '';
  phone?: string;
  email?: string;
  presentAddress?: string;
  permanentAddress?: string;
  emergencyContact?: string;
  photoUrl?: string;
  [extraKey: string]: unknown;
}

export interface PersonalProfileValidationResult {
  valid: boolean;
  sanitized: {
    displayName: string;
    fatherName: string;
    motherName: string;
    dob: string;
    gender: 'Male' | 'Female' | 'Other';
    phone: string;
    email: string;
    presentAddress: string;
    permanentAddress: string;
    emergencyContact: string;
    photoUrl?: string;
  };
  blockedLockedFieldsAttempted: string[];
  errorBn?: string;
  errorEn?: string;
}

export function validatePersonalProfilePatch(
  _role: Role,
  patch: PersonalProfilePatchInput
): PersonalProfileValidationResult {
  const blockedLockedFieldsAttempted = LOCKED_SYSTEM_PROFILE_FIELDS.filter(
    (field) => field in patch && patch[field] !== undefined
  );

  const displayName = String(patch.displayName ?? '').trim().slice(0, 120);
  const fatherName = String(patch.fatherName ?? '').trim().slice(0, 120);
  const motherName = String(patch.motherName ?? '').trim().slice(0, 120);
  const dob = String(patch.dob ?? '').trim().slice(0, 20);
  const rawGender = String(patch.gender ?? '').trim();
  const gender: 'Male' | 'Female' | 'Other' =
    rawGender === 'Female' || rawGender === 'Other' ? rawGender : 'Male';
  const phone = String(patch.phone ?? '').trim().slice(0, 24);
  const email = String(patch.email ?? '').trim().toLowerCase().slice(0, 254);
  const presentAddress = String(patch.presentAddress ?? '').trim().slice(0, 240);
  const permanentAddress = String(patch.permanentAddress ?? '').trim().slice(0, 240);
  const emergencyContact = String(patch.emergencyContact ?? '').trim().slice(0, 64);
  const rawPhoto = typeof patch.photoUrl === 'string' ? patch.photoUrl.trim() : '';
  const photoUrl =
    rawPhoto.length > 0
      ? rawPhoto.startsWith('data:image/')
        ? rawPhoto.slice(0, 700_000)
        : rawPhoto.slice(0, 2048)
      : undefined;

  if (displayName.length < 2) {
    return {
      valid: false,
      sanitized: {
        displayName,
        fatherName,
        motherName,
        dob,
        gender,
        phone,
        email,
        presentAddress,
        permanentAddress,
        emergencyContact,
        photoUrl,
      },
      blockedLockedFieldsAttempted,
      errorBn: 'পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।',
      errorEn: 'Full name must be at least 2 characters.',
    };
  }

  if (phone && !/^[+\d\s\-()]{6,24}$/.test(phone)) {
    return {
      valid: false,
      sanitized: {
        displayName,
        fatherName,
        motherName,
        dob,
        gender,
        phone,
        email,
        presentAddress,
        permanentAddress,
        emergencyContact,
        photoUrl,
      },
      blockedLockedFieldsAttempted,
      errorBn: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।',
      errorEn: 'Enter a valid phone number (e.g., 017XXXXXXXX).',
    };
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      valid: false,
      sanitized: {
        displayName,
        fatherName,
        motherName,
        dob,
        gender,
        phone,
        email,
        presentAddress,
        permanentAddress,
        emergencyContact,
        photoUrl,
      },
      blockedLockedFieldsAttempted,
      errorBn: 'সঠিক ইমেইল ঠিকানা দিন।',
      errorEn: 'Please provide a valid email address.',
    };
  }

  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    return {
      valid: false,
      sanitized: {
        displayName,
        fatherName,
        motherName,
        dob,
        gender,
        phone,
        email,
        presentAddress,
        permanentAddress,
        emergencyContact,
        photoUrl,
      },
      blockedLockedFieldsAttempted,
      errorBn: 'জন্ম তারিখ YYYY-MM-DD বিন্যাসে দিন।',
      errorEn: 'Date of birth must be in YYYY-MM-DD format.',
    };
  }

  return {
    valid: true,
    sanitized: {
      displayName,
      fatherName,
      motherName,
      dob,
      gender,
      phone,
      email,
      presentAddress,
      permanentAddress,
      emergencyContact,
      photoUrl,
    },
    blockedLockedFieldsAttempted,
  };
}

export interface SelfLifecycleGuardInput {
  action: 'temporarily_deactivate' | 'request_permanent_deletion';
  role: Role;
  email?: string;
  isMainOwner?: boolean;
  otherActiveSuperAdminsCount?: number;
  otherActiveSchoolAdminsCount?: number;
  replacementAdminEmail?: string;
}

export interface SelfLifecycleGuardResult {
  allowed: boolean;
  reasonCode?:
    | 'PRIMARY_SUPER_ADMIN_PROTECTED'
    | 'LAST_SUPER_ADMIN_REQUIRES_SUCCESSION'
    | 'LAST_SCHOOL_ADMIN_REQUIRES_HANDOVER';
  reasonBn?: string;
  reasonEn?: string;
  schoolDataPreservedSummaryBn: string;
  schoolDataPreservedSummaryEn: string;
}

export function evaluateSelfDeactivationOrDeletionGuard(
  input: SelfLifecycleGuardInput
): SelfLifecycleGuardResult {
  const cleanEmail = (input.email ?? '').trim().toLowerCase();
  const isBootPrimaryOwner =
    cleanEmail === BOOT_ADMIN_EMAIL.toLowerCase() || Boolean(input.isMainOwner);

  const preservedBn =
    input.role === 'teacher'
      ? 'শিক্ষকের নেওয়া উপস্থিতি, পরীক্ষার নম্বর, ফলাফল, পাঠদান ডায়েরি ও বিদ্যালয়ের কোনো তথ্য মুছে যাবে না।'
      : input.role === 'guardian'
        ? 'সন্তানের ভর্তি, উপস্থিতি, পরীক্ষার ফলাফল ও একাডেমিক ইতিহাস সম্পূর্ণ অক্ষত থাকবে।'
        : 'বিদ্যালয়ের সকল শিক্ষার্থী, শিক্ষক, ফলাফল, উপস্থিতি ও নথি সম্পূর্ণ অক্ষত ও সচল থাকবে।';

  const preservedEn =
    input.role === 'teacher'
      ? 'Teacher attendance logs, exam marks, lesson diaries, and school records remain completely intact.'
      : input.role === 'guardian'
        ? 'Your child’s admission, attendance, exam results, and academic history remain completely intact.'
        : 'All school students, teachers, attendance, exam results, and records remain preserved.';

  if (input.role === 'central_admin') {
    if (isBootPrimaryOwner && input.action === 'request_permanent_deletion') {
      return {
        allowed: false,
        reasonCode: 'PRIMARY_SUPER_ADMIN_PROTECTED',
        reasonBn:
          'প্রাথমিক Super Central Admin অ্যাকাউন্ট সরাসরি স্থায়ীভাবে ডিলিট করা যাবে না। সিস্টেমের নিরাপত্তা রক্ষায় আগে যাচাইকৃত উত্তরাধিকারী সুপার অ্যাডমিন হস্তান্তর নিশ্চিত করুন।',
        reasonEn:
          'The Primary Super Central Admin account cannot be permanently self-deleted to protect system governance.',
        schoolDataPreservedSummaryBn: preservedBn,
        schoolDataPreservedSummaryEn: preservedEn,
      };
    }
    const otherSupers = input.otherActiveSuperAdminsCount ?? 0;
    const hasVerifiedReplacement = Boolean(
      input.replacementAdminEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.replacementAdminEmail.trim())
    );
    if (otherSupers < 1 && !hasVerifiedReplacement) {
      return {
        allowed: false,
        reasonCode: 'LAST_SUPER_ADMIN_REQUIRES_SUCCESSION',
        reasonBn:
          'সিস্টেমে অন্তত একজন সক্রিয় Super Central Admin থাকা আবশ্যক। আরেকজন সক্রিয় সুপার অ্যাডমিন যুক্ত না করে এই অ্যাকাউন্ট বন্ধ বা ডিলিট করা যাবে না।',
        reasonEn:
          'At least one active Super Central Admin must remain. Assign another active Super Central Admin first.',
        schoolDataPreservedSummaryBn: preservedBn,
        schoolDataPreservedSummaryEn: preservedEn,
      };
    }
  }

  if (input.role === 'school_admin') {
    const otherSchoolAdmins = input.otherActiveSchoolAdminsCount ?? 0;
    const hasHandoverAdmin = Boolean(
      input.replacementAdminEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.replacementAdminEmail.trim())
    );
    if (otherSchoolAdmins < 1 && !hasHandoverAdmin) {
      return {
        allowed: false,
        reasonCode: 'LAST_SCHOOL_ADMIN_REQUIRES_HANDOVER',
        reasonBn:
          'বিদ্যালয় পরিচালনার ধারাবাহিকতা রক্ষায় স্কুল অ্যাডমিন অ্যাকাউন্ট সাময়িক বন্ধ বা ডিলিট করার আগে বিদ্যালয়ের আরেকজন সক্রিয়/হস্তান্তরযোগ্য স্কুল অ্যাডমিন নির্ধারণ করা আবশ্যক।',
        reasonEn:
          'To keep school operations uninterrupted, designate or verify another active School Admin before deactivating or deleting.',
        schoolDataPreservedSummaryBn: preservedBn,
        schoolDataPreservedSummaryEn: preservedEn,
      };
    }
  }

  return {
    allowed: true,
    schoolDataPreservedSummaryBn: preservedBn,
    schoolDataPreservedSummaryEn: preservedEn,
  };
}

export function computeGraceDeletionDates(
  nowIso = new Date().toISOString(),
  graceDays = GRACE_DELETION_DAYS
): { deletionRequestedAt: string; deletionScheduledAt: string } {
  const baseMs = Date.parse(nowIso) || Date.now();
  const scheduledMs = baseMs + Math.max(1, graceDays) * 24 * 60 * 60 * 1000;
  return {
    deletionRequestedAt: new Date(baseMs).toISOString(),
    deletionScheduledAt: new Date(scheduledMs).toISOString(),
  };
}

export function calculateGraceDaysRemaining(
  deletionScheduledAt: string | undefined,
  nowIso = new Date().toISOString()
): number {
  if (!deletionScheduledAt) return 0;
  const targetMs = Date.parse(deletionScheduledAt);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) return 0;
  const diff = targetMs - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export type LifecycleLoginDecision =
  | { decision: 'allow' }
  | { decision: 'reactivation_required'; messageBn: string; messageEn: string }
  | {
      decision: 'deletion_grace_pending';
      daysRemaining: number;
      deletionScheduledAt: string;
      messageBn: string;
      messageEn: string;
    }
  | { decision: 'permanently_deleted'; messageBn: string; messageEn: string };

export function canLoginWithLifecycleStatus(
  status: AccountLifecycleStatus | string | undefined,
  deletionScheduledAt?: string,
  nowIso = new Date().toISOString()
): LifecycleLoginDecision {
  const normalized = (status || 'active').trim().toLowerCase() as AccountLifecycleStatus;

  if (normalized === 'temporarily_deactivated') {
    return {
      decision: 'reactivation_required',
      messageBn:
        'আপনার অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় (Temporarily Deactivated) করা আছে। পুনরায় প্রবেশ করতে পরিচয় যাচাই করে অ্যাকাউন্ট সক্রিয় (Reactivate) করুন।',
      messageEn:
        'Your account is temporarily deactivated. Verify your identity to reactivate and sign in.',
    };
  }

  if (normalized === 'deletion_requested' || normalized === 'pending_deletion') {
    const daysRemaining = calculateGraceDaysRemaining(deletionScheduledAt, nowIso);
    if (!deletionScheduledAt || daysRemaining > 0) {
      return {
        decision: 'deletion_grace_pending',
        daysRemaining: daysRemaining || GRACE_DELETION_DAYS,
        deletionScheduledAt: deletionScheduledAt || computeGraceDeletionDates(nowIso).deletionScheduledAt,
        messageBn: `আপনার অ্যাকাউন্টটি স্থায়ীভাবে মুছে ফেলার (Deletion Requested) প্রক্রিয়ায় আছে — বাকি ${daysRemaining || GRACE_DELETION_DAYS} দিন। চাইলে এখনই "অ্যাকাউন্ট ডিলিট বাতিল করুন" অপশন দিয়ে পুনরুদ্ধার করতে পারেন।`,
        messageEn: `Your account is scheduled for permanent deletion (${daysRemaining || GRACE_DELETION_DAYS} days remaining). You can cancel deletion now to restore full access.`,
      };
    }
    return {
      decision: 'permanently_deleted',
      messageBn:
        '৩০ দিনের গ্রেস সময়সীমা শেষ হওয়ায় এই অ্যাকাউন্টটি স্থায়ীভাবে মুছে ফেলা হয়েছে।',
      messageEn:
        'The 30-day grace period has expired and this account has been permanently deleted.',
    };
  }

  if (normalized === 'permanently_deleted') {
    return {
      decision: 'permanently_deleted',
      messageBn: 'এই অ্যাকাউন্টটি স্থায়ীভাবে মুছে ফেলা হয়েছে।',
      messageEn: 'This account has been permanently deleted.',
    };
  }

  return { decision: 'allow' };
}

export interface DeviceSessionRecord {
  id: string;
  deviceName: string;
  browser: string;
  os: string;
  platform: 'Web Browser' | 'Android App';
  lastActiveAt: string;
  ipMasked: string;
  trusted: boolean;
  isCurrent?: boolean;
}

export interface LoginHistoryEvent {
  id: string;
  timestamp: string;
  deviceName: string;
  platform: 'Web Browser' | 'Android App';
  ipMasked: string;
  status: 'Success' | 'Blocked' | 'Password Changed' | 'Sessions Revoked';
  isUnknownDeviceAlert?: boolean;
}

export function parseDeviceLabelFromUserAgent(
  ua: string,
  platformHint: 'Web Browser' | 'Android App' = 'Web Browser'
): { deviceName: string; browser: string; os: string; platform: 'Web Browser' | 'Android App' } {
  const cleanUa = (ua || '').trim();
  const isAndroid = /Android/i.test(cleanUa);
  const isIphone = /iPhone|iPad|iOS/i.test(cleanUa);
  const isWindows = /Windows/i.test(cleanUa);
  const isMac = /Macintosh|Mac OS X/i.test(cleanUa);
  const isLinux = /Linux/i.test(cleanUa) && !isAndroid;

  const os = isAndroid
    ? 'Android'
    : isIphone
      ? 'iOS'
      : isWindows
        ? 'Windows'
        : isMac
          ? 'macOS'
          : isLinux
            ? 'Linux'
            : 'Desktop/Mobile';

  const browser = /Edg\//i.test(cleanUa)
    ? 'Edge'
    : /Chrome\//i.test(cleanUa)
      ? 'Chrome'
      : /Firefox\//i.test(cleanUa)
        ? 'Firefox'
        : /Safari\//i.test(cleanUa)
          ? 'Safari'
          : platformHint === 'Android App'
            ? 'PSMS APK'
            : 'Web Browser';

  const platform: 'Web Browser' | 'Android App' =
    platformHint === 'Android App' || /PSMS-Android-APK|wv\)/i.test(cleanUa)
      ? 'Android App'
      : 'Web Browser';

  return {
    deviceName: `${browser} on ${os}`,
    browser,
    os,
    platform,
  };
}

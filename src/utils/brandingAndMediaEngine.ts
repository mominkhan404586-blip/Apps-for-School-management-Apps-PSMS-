import type { Role, SchoolRecord } from '../types';

export type BrandingImageKind = 'profile_photo' | 'profile_cover' | 'school_logo' | 'school_cover';

export const ALLOWED_BRANDING_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_PICK_BYTES: Record<BrandingImageKind, number> = {
  profile_photo: 5 * 1024 * 1024,
  profile_cover: 5 * 1024 * 1024,
  school_logo: 3 * 1024 * 1024,
  school_cover: 5 * 1024 * 1024,
};

export interface ImageFileValidationResult {
  valid: boolean;
  errorBn?: string;
  errorEn?: string;
  maxBytes: number;
}

/**
 * Validates format (JPG/PNG/WEBP) and size for profile photos, cover photos,
 * school logos, and school covers before compression and upload.
 */
export function validateImageFileCandidate(
  mimeType: string,
  sizeBytes: number,
  kind: BrandingImageKind
): ImageFileValidationResult {
  const maxBytes = MAX_IMAGE_PICK_BYTES[kind];
  const cleanMime = (mimeType || '').trim().toLowerCase();
  const maxMb = Math.round(maxBytes / (1024 * 1024));

  if (!(ALLOWED_BRANDING_IMAGE_MIMES as readonly string[]).includes(cleanMime)) {
    return {
      valid: false,
      maxBytes,
      errorBn: 'অসমর্থিত ফাইল ফরম্যাট! শুধুমাত্র JPG, PNG অথবা WEBP ছবি আপলোড করা যাবে।',
      errorEn: 'Unsupported file format! Only JPG, PNG, or WEBP images are allowed.',
    };
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      valid: false,
      maxBytes,
      errorBn: 'খালি বা ত্রুটিপূর্ণ ছবি নির্বাচন করা হয়েছে। অনুগ্রহ করে একটি সঠিক ছবি দিন।',
      errorEn: 'Empty or invalid image file selected. Please choose a valid image.',
    };
  }

  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      maxBytes,
      errorBn: `ছবির আকার অনেক বড়! সর্বোচ্চ ${maxMb} MB আকারের ছবি নির্বাচন করুন (সংরক্ষণের সময় স্বয়ংক্রিয়ভাবে অপ্টিমাইজ হবে)।`,
      errorEn: `Image is too large! Maximum allowed size is ${maxMb} MB (auto-optimized on save).`,
    };
  }

  return { valid: true, maxBytes };
}

/**
 * Strict per-school logo resolver.
 * Never returns another school's logo and never substitutes a fake/demo logo.
 */
export function resolveSchoolLogoUrl(
  school: Pick<SchoolRecord, 'id' | 'logoUrl'> | null | undefined,
  expectedSchoolId?: string
): string | undefined {
  if (!school || !school.id) return undefined;
  if (expectedSchoolId && school.id !== expectedSchoolId) {
    return undefined;
  }
  const url = typeof school.logoUrl === 'string' ? school.logoUrl.trim() : '';
  return url.length > 0 ? url : undefined;
}

/**
 * Strict owner-only permission guard for personal profile photo and cover photo edits.
 * Even admins cannot edit another user's personal profile photo or cover photo.
 */
export function canUserEditOwnProfileMedia(params: {
  actorId?: string | null;
  targetId?: string | null;
  actorUid?: string | null;
  targetOwnerUid?: string | null;
}): boolean {
  const actorId = (params.actorId ?? '').trim();
  const targetId = (params.targetId ?? '').trim();
  const actorUid = (params.actorUid ?? '').trim();
  const targetOwnerUid = (params.targetOwnerUid ?? '').trim();

  if (actorUid && targetOwnerUid && actorUid === targetOwnerUid) {
    return true;
  }
  if (actorId && targetId && actorId === targetId) {
    return true;
  }
  return false;
}

/**
 * Strict school-scoped branding permission guard for school logo & school cover edits.
 * Central Admin may manage any school's branding; School Admin may ONLY manage their own schoolId.
 */
export function canUserManageSchoolBranding(params: {
  actorRole: Role;
  actorSchoolId?: string | null;
  targetSchoolId?: string | null;
}): boolean {
  const targetSchoolId = (params.targetSchoolId ?? '').trim();
  if (!targetSchoolId) return false;
  if (params.actorRole === 'central_admin') return true;
  if (params.actorRole === 'school_admin') {
    const actorSchoolId = (params.actorSchoolId ?? '').trim();
    return actorSchoolId.length > 0 && actorSchoolId === targetSchoolId;
  }
  return false;
}

export const SCHOOL_LOGO_PROMPT_DISMISS_PREFIX = 'psms_logo_prompt_dismissed_v1_';

export function buildLogoPromptDismissStorageKey(schoolId: string): string {
  const safe = String(schoolId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  return `${SCHOOL_LOGO_PROMPT_DISMISS_PREFIX}${safe || 'unknown'}`;
}

export function shouldShowOptionalLogoSetupPrompt(params: {
  role: Role;
  school: Pick<SchoolRecord, 'id' | 'logoUrl'> | null | undefined;
  dismissed: boolean;
}): boolean {
  if (params.role !== 'school_admin') return false;
  if (!params.school?.id) return false;
  if (params.dismissed) return false;
  return !resolveSchoolLogoUrl(params.school, params.school.id);
}

/**
 * Resolves the singleton Firestore media_assets document ID for replaceable
 * profile photos, profile covers, school covers, and school logos so old files
 * are overwritten or deleted cleanly without orphaned clutter.
 */
export function resolveReplaceableAssetId(
  category: 'profile_photos' | 'profile_covers' | 'school_covers' | 'school_logos',
  scopeId: string
): string {
  const safeScope = String(scopeId || 'shared')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${category}_${safeScope || 'shared'}`.slice(0, 128);
}

export function isLocalAssetStorageKey(urlOrEmpty?: string | null): boolean {
  if (!urlOrEmpty) return false;
  const trimmed = urlOrEmpty.trim();
  return trimmed.startsWith('data:') || trimmed.startsWith('media_assets/') || trimmed.startsWith('local:');
}

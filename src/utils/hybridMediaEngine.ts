/**
 * Pure Hybrid File Storage & External URL Engine.
 * Zero React or Firebase SDK imports — safely testable with `node:test`.
 *
 * Supports two clean, strictly distinguished storage backends:
 *  1. `firebase_storage` — Compressed files uploaded to Firebase Cloud Storage (requires bucket/billing).
 *  2. `external_url`     — HTTPS links hosted on Google Drive, Cloudinary, ImgBB, GitHub, Dropbox,
 *                          Firebase Hosting, or any external CDN (100% free, zero Storage bucket cost,
 *                          never re-uploaded to Firebase and never stored as Base64 in Firestore/RTDB).
 */

export type HybridStorageSource = 'firebase_storage' | 'external_url';

export type ExternalUrlProvider =
  | 'google_drive'
  | 'google_photos'
  | 'cloudinary'
  | 'imgbb'
  | 'github'
  | 'dropbox'
  | 'onedrive'
  | 'firebase_storage'
  | 'firebase_hosting'
  | 'postimg'
  | 'imgur'
  | 'external_https';

export type HybridMediaFileType = 'image' | 'pdf' | 'document' | 'unknown';

export type ExternalUrlPreviewMode = 'direct_image' | 'embed_preview' | 'external_link';

export type HybridMediaCategory =
  | 'profile_photos'
  | 'profile_covers'
  | 'school_covers'
  | 'school_logos'
  | 'documents'
  | 'certificates'
  | 'notices';

export interface ExternalUrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  originalUrl: string;
  openUrl?: string;
  previewUrl?: string;
  downloadUrl?: string;
  previewMode?: ExternalUrlPreviewMode;
  isSharePageOnly?: boolean;
  provider?: ExternalUrlProvider;
  providerLabelBn?: string;
  providerLabelEn?: string;
  fileType?: HybridMediaFileType;
  storageSource?: HybridStorageSource;
  convertedFromShareLink?: boolean;
  permissionHintBn?: string;
  permissionHintEn?: string;
  errorBn?: string;
  errorEn?: string;
}

export interface StorageBucketFailureClassification {
  isBucketOrBillingUnavailable: boolean;
  isPermissionDenied: boolean;
  recommendExternalUrl: boolean;
  errorCode: string;
  messageBn: string;
  messageEn: string;
}

export interface HybridMediaAssetMetadata {
  assetId: string;
  ownerUid: string;
  schoolId?: string;
  scopeId: string;
  category: HybridMediaCategory;
  storageSource: HybridStorageSource;
  storageProvider: ExternalUrlProvider;
  fileType: HybridMediaFileType;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  url: string;
  storagePath?: string;
  verifiedAtIso?: string;
  updatedAtIso: string;
}

export const ALLOWED_HYBRID_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_STORAGE_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB pre-compression cap
export const MAX_STORAGE_LOGO_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB pre-compression cap
export const MAX_STORAGE_DOC_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB PDF/document cap
export const MAX_EXTERNAL_URL_LENGTH = 2048;

const PROVIDER_LABELS: Record<ExternalUrlProvider, { bn: string; en: string }> = {
  google_drive: { bn: 'Google Drive', en: 'Google Drive' },
  google_photos: { bn: 'Google Photos', en: 'Google Photos' },
  cloudinary: { bn: 'Cloudinary CDN', en: 'Cloudinary CDN' },
  imgbb: { bn: 'ImgBB', en: 'ImgBB' },
  github: { bn: 'GitHub Raw / Pages', en: 'GitHub Raw / Pages' },
  dropbox: { bn: 'Dropbox', en: 'Dropbox' },
  onedrive: { bn: 'OneDrive / SharePoint', en: 'OneDrive / SharePoint' },
  firebase_storage: { bn: 'Firebase Storage', en: 'Firebase Storage' },
  firebase_hosting: { bn: 'Firebase Hosting', en: 'Firebase Hosting' },
  postimg: { bn: 'Postimages', en: 'Postimages' },
  imgur: { bn: 'Imgur', en: 'Imgur' },
  external_https: { bn: 'এক্সটার্নাল HTTPS লিংক', en: 'External HTTPS URL' },
};

const BLOCKED_EXECUTABLE_EXTENSIONS_RE =
  /\.(exe|msi|bat|cmd|sh|ps1|vbs|scr|dll|jar|hta|com|pif|reg|apk)$/i;

export function getProviderLabel(provider: ExternalUrlProvider): { bn: string; en: string } {
  return PROVIDER_LABELS[provider] ?? PROVIDER_LABELS.external_https;
}

/**
 * Rejects Base64 data URIs for Firestore/RTDB persistence to protect quotas and bandwidth.
 */
export function isBase64DataUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  return /^data:[a-z0-9/+.-]+;base64,/i.test(raw.trim());
}

/**
 * Blocks unsafe URL schemes and internal/private IP literals (SSRF/XSS hygiene).
 */
function isUnsafeOrPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // Reject IPv4 RFC1918 / link-local ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

/**
 * Identifies whether a stored URL comes from Firebase Storage or an external provider.
 */
export function detectStorageSourceFromUrl(raw?: string | null): HybridStorageSource | 'inline_legacy' | 'none' {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return 'none';
  if (clean.startsWith('data:')) return 'inline_legacy';
  if (clean.startsWith('local:') || clean.startsWith('media_assets/')) return 'inline_legacy';
  if (
    clean.includes('firebasestorage.googleapis.com') ||
    clean.includes('.firebasestorage.app') ||
    clean.startsWith('gs://')
  ) {
    return 'firebase_storage';
  }
  return 'external_url';
}

/**
 * Detects external hosting provider from a parsed HTTPS URL.
 */
export function detectExternalProvider(url: URL): ExternalUrlProvider {
  const host = url.hostname.toLowerCase();
  if (host.includes('firebasestorage.googleapis.com') || host.endsWith('.firebasestorage.app')) {
    return 'firebase_storage';
  }
  if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) {
    return 'firebase_hosting';
  }
  if (host === 'photos.google.com' || host === 'photos.app.goo.gl') {
    return 'google_photos';
  }
  if (
    host.includes('drive.google.com') ||
    host.includes('docs.google.com') ||
    host.includes('lh3.googleusercontent.com') ||
    host.includes('drive.usercontent.google.com')
  ) {
    return 'google_drive';
  }
  if (host.includes('cloudinary.com')) return 'cloudinary';
  if (host.includes('ibb.co') || host.includes('imgbb.com')) return 'imgbb';
  if (host.includes('githubusercontent.com') || host.includes('github.com') || host.endsWith('.github.io')) {
    return 'github';
  }
  if (host.includes('dropbox.com') || host.includes('dropboxusercontent.com')) return 'dropbox';
  if (
    host === '1drv.ms' ||
    host === 'onedrive.live.com' ||
    host.endsWith('.onedrive.live.com') ||
    host.endsWith('.sharepoint.com')
  ) {
    return 'onedrive';
  }
  if (host.includes('postimg.cc') || host.includes('postimages.org')) return 'postimg';
  if (host === 'imgur.com' || host.endsWith('.imgur.com')) return 'imgur';
  return 'external_https';
}

function hasImageFileExtension(pathname: string): boolean {
  return /\.(jpe?g|png|webp|avif|gif|bmp)$/i.test(pathname);
}

function isDangerousExecutablePath(url: URL): boolean {
  try {
    const decoded = decodeURIComponent(url.pathname).toLowerCase();
    return BLOCKED_EXECUTABLE_EXTENSIONS_RE.test(decoded);
  } catch {
    return BLOCKED_EXECUTABLE_EXTENSIONS_RE.test(url.pathname.toLowerCase());
  }
}

/**
 * Identifies share-page URLs that are NOT direct image/file binaries and cannot be rendered inline via <img>.
 */
export function isSharePageOnlyUrl(parsed: URL, provider: ExternalUrlProvider): boolean {
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();

  // Google Photos share links are webpage links, never direct image URLs.
  if (provider === 'google_photos') return true;

  // Google Drive folder links cannot be previewed as an image/single file.
  if (host === 'drive.google.com' && /\/drive\/(u\/\d+\/)?folders\//.test(path)) {
    return true;
  }

  // Dropbox folder links (/sh/, /scl/fo/) are share pages, not direct files.
  if (
    (host === 'dropbox.com' || host === 'www.dropbox.com') &&
    (/^\/sh\//.test(path) || /^\/scl\/fo\//.test(path))
  ) {
    return true;
  }

  // OneDrive short links (1drv.ms) and SharePoint folder/view pages without direct file extension.
  if (host === '1drv.ms') return true;
  if (
    (host === 'onedrive.live.com' || host.endsWith('.onedrive.live.com') || host.endsWith('.sharepoint.com')) &&
    !hasImageFileExtension(path) &&
    !/\.pdf$/i.test(path)
  ) {
    return true;
  }

  // Imgur albums, galleries, or non-extension page links are NOT direct images.
  if (provider === 'imgur') {
    if (host === 'i.imgur.com' && hasImageFileExtension(path)) return false;
    if (/^\/(a|gallery|t)\//.test(path)) return true;
    if (!hasImageFileExtension(path)) return true;
  }

  return false;
}

/**
 * Infers file type (image/pdf/document) from URL pathname or expected category.
 * Strictly avoids treating Google Photos share pages, Drive folders, or Imgur albums as images.
 */
export function inferFileTypeFromUrl(url: URL, fallbackCategory?: HybridMediaCategory): HybridMediaFileType {
  const provider = detectExternalProvider(url);
  const lowerPath = decodeURIComponent(url.pathname).toLowerCase();

  if (provider === 'google_photos') return 'unknown';
  if (url.hostname.toLowerCase() === 'drive.google.com' && /\/drive\/(u\/\d+\/)?folders\//.test(lowerPath)) {
    return 'document';
  }
  if (url.hostname.toLowerCase() === 'docs.google.com') {
    return 'document';
  }
  if (hasImageFileExtension(lowerPath)) return 'image';
  if (/\.pdf$/.test(lowerPath)) return 'pdf';
  if (/\.(docx?|xlsx?|pptx?|txt|csv)$/.test(lowerPath)) return 'document';

  const host = url.hostname.toLowerCase();
  if (provider === 'imgur') {
    return host === 'i.imgur.com' && hasImageFileExtension(lowerPath) ? 'image' : 'unknown';
  }
  if (provider === 'onedrive') {
    return 'unknown';
  }
  if (isSharePageOnlyUrl(url, provider)) {
    return 'unknown';
  }
  if (host.includes('ibb.co') || host.includes('cloudinary.com') || host.includes('postimg.cc')) {
    if (lowerPath.includes('/raw/') || lowerPath.endsWith('.pdf')) return 'pdf';
    return 'image';
  }
  if (
    fallbackCategory === 'profile_photos' ||
    fallbackCategory === 'profile_covers' ||
    fallbackCategory === 'school_covers' ||
    fallbackCategory === 'school_logos'
  ) {
    return 'image';
  }
  if (fallbackCategory === 'documents' || fallbackCategory === 'certificates') {
    return 'document';
  }
  return 'unknown';
}

function getPermissionHintForProvider(provider: ExternalUrlProvider): { bn?: string; en?: string } {
  switch (provider) {
    case 'google_drive':
      return {
        bn: 'Google Drive ফাইলটি প্রাইভেট হলে প্রিভিউ কাজ করবে না। ফাইল ওনার নিজে "Anyone with the link" পারমিশন দেবেন — PSMS কখনো ফাইল স্বয়ংক্রিয়ভাবে Public করে না।',
        en: 'Private Google Drive files require access permission. Only the owner can enable "Anyone with the link" — PSMS never makes external files public automatically.',
      };
    case 'google_photos':
      return {
        bn: 'Google Photos-এর শেয়ার লিংক সরাসরি Image URL নয়; এটি External Link হিসেবে সংরক্ষিত হবে। প্রাইভেট অ্যালবামের ক্ষেত্রে ভিউয়ারের পারমিশন প্রয়োজন।',
        en: 'Google Photos share links are webpage links, not direct image URLs. They are saved as External Links and respect owner sharing permissions.',
      };
    case 'dropbox':
      return {
        bn: 'Dropbox ফাইলটি প্রাইভেট হলে খুলতে বা প্রিভিউ করতে লগইন/অনুমতি লাগতে পারে।',
        en: 'If this Dropbox item is private, viewers will need sharing permission to access it.',
      };
    case 'onedrive':
      return {
        bn: 'OneDrive / SharePoint লিংক সরাসরি ইমেজ প্রিভিউ না দিলে "খুলুন" বাটনে ক্লিক করে দেখুন। প্রাইভেট ফাইলে মাইক্রোসফট অ্যাক্সেস পারমিশন প্রয়োজন।',
        en: 'OneDrive / SharePoint share links open externally when direct preview is unavailable. Private items require Microsoft access permission.',
      };
    default:
      return {};
  }
}

/**
 * Converts common cloud share links (Google Drive, Dropbox, GitHub blob, Imgur direct ext)
 * into direct embeddable HTTPS URLs while preserving honest External Link handling for share pages.
 */
export function normalizeExternalShareUrl(
  parsed: URL,
  preferredType: HybridMediaFileType = 'image'
): {
  url: string;
  converted: boolean;
  openUrl: string;
  previewUrl?: string;
  downloadUrl?: string;
  previewMode: ExternalUrlPreviewMode;
  isSharePageOnly: boolean;
} {
  const host = parsed.hostname.toLowerCase();
  const original = parsed.toString();
  const provider = detectExternalProvider(parsed);
  const shareOnly = isSharePageOnlyUrl(parsed, provider);

  // Google Photos — strictly preserve as external link (never pretend it's a direct image)
  if (provider === 'google_photos') {
    return {
      url: original,
      converted: false,
      openUrl: original,
      previewMode: 'external_link',
      isSharePageOnly: true,
    };
  }

  // Google Drive folders
  if (host === 'drive.google.com' && /\/drive\/(u\/\d+\/)?folders\//.test(parsed.pathname.toLowerCase())) {
    return {
      url: original,
      converted: false,
      openUrl: original,
      previewMode: 'external_link',
      isSharePageOnly: true,
    };
  }

  // Google Drive single file: /file/d/<ID>/view or ?id=<ID>
  if (host === 'drive.google.com') {
    const fileMatch = /\/file\/d\/([a-zA-Z0-9_-]{10,})/.exec(parsed.pathname);
    const idParam = parsed.searchParams.get('id');
    const fileId = fileMatch?.[1] || (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam) ? idParam : null);
    if (fileId) {
      const openUrl = `https://drive.google.com/file/d/${fileId}/view`;
      const previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;
      const downloadUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;
      if (preferredType === 'image') {
        return {
          url: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`,
          converted: true,
          openUrl,
          previewUrl,
          downloadUrl,
          previewMode: 'direct_image',
          isSharePageOnly: false,
        };
      }
      return {
        url: `https://drive.google.com/uc?export=view&id=${fileId}`,
        converted: true,
        openUrl,
        previewUrl,
        downloadUrl,
        previewMode: 'embed_preview',
        isSharePageOnly: false,
      };
    }
  }

  // Google Docs / Sheets / Slides
  if (host === 'docs.google.com') {
    const docMatch = /^\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]{10,})/.exec(parsed.pathname);
    if (docMatch) {
      const kind = docMatch[1];
      const docId = docMatch[2];
      return {
        url: original,
        converted: false,
        openUrl: original,
        previewUrl: `https://docs.google.com/${kind}/d/${docId}/preview`,
        downloadUrl:
          kind === 'document'
            ? `https://docs.google.com/document/d/${docId}/export?format=pdf`
            : kind === 'spreadsheets'
              ? `https://docs.google.com/spreadsheets/d/${docId}/export?format=xlsx`
              : `https://docs.google.com/presentation/d/${docId}/export/pdf`,
        previewMode: 'embed_preview',
        isSharePageOnly: false,
      };
    }
  }

  // Dropbox: folder vs single file
  if (host === 'www.dropbox.com' || host === 'dropbox.com') {
    if (shareOnly) {
      return {
        url: original,
        converted: false,
        openUrl: original,
        previewMode: 'external_link',
        isSharePageOnly: true,
      };
    }
    const next = new URL(original);
    next.hostname = 'dl.dropboxusercontent.com';
    next.searchParams.delete('dl');
    const dlUrlObj = new URL(original);
    dlUrlObj.searchParams.set('dl', '1');
    const previewMode: ExternalUrlPreviewMode =
      preferredType === 'image'
        ? 'direct_image'
        : preferredType === 'pdf'
          ? 'embed_preview'
          : 'external_link';
    return {
      url: next.toString(),
      converted: next.toString() !== original,
      openUrl: original,
      previewUrl: previewMode === 'embed_preview' ? next.toString() : undefined,
      downloadUrl: dlUrlObj.toString(),
      previewMode,
      isSharePageOnly: false,
    };
  }

  // OneDrive / SharePoint
  if (provider === 'onedrive') {
    let downloadUrl: string | undefined;
    if (host === 'onedrive.live.com' || host.endsWith('.onedrive.live.com')) {
      const dlObj = new URL(original);
      dlObj.searchParams.set('download', '1');
      downloadUrl = dlObj.toString();
    }
    const previewMode: ExternalUrlPreviewMode =
      hasImageFileExtension(parsed.pathname) ? 'direct_image' : 'external_link';
    return {
      url: original,
      converted: false,
      openUrl: original,
      downloadUrl,
      previewMode,
      isSharePageOnly: shareOnly,
    };
  }

  // Imgur: direct file vs album/gallery page
  if (provider === 'imgur') {
    if (shareOnly) {
      return {
        url: original,
        converted: false,
        openUrl: original,
        previewMode: 'external_link',
        isSharePageOnly: true,
      };
    }
    if (host === 'imgur.com' && hasImageFileExtension(parsed.pathname)) {
      const directUrl = `https://i.imgur.com${parsed.pathname}`;
      return {
        url: directUrl,
        converted: true,
        openUrl: original,
        downloadUrl: directUrl,
        previewMode: 'direct_image',
        isSharePageOnly: false,
      };
    }
    return {
      url: original,
      converted: false,
      openUrl: original,
      downloadUrl: original,
      previewMode: 'direct_image',
      isSharePageOnly: false,
    };
  }

  // GitHub blob page -> raw.githubusercontent.com
  if (host === 'github.com') {
    const blobMatch = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(parsed.pathname);
    if (blobMatch) {
      const rawUrl = `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
      const previewMode: ExternalUrlPreviewMode =
        preferredType === 'image'
          ? 'direct_image'
          : preferredType === 'pdf'
            ? 'embed_preview'
            : 'external_link';
      return {
        url: rawUrl,
        converted: true,
        openUrl: original,
        previewUrl: previewMode === 'embed_preview' ? rawUrl : undefined,
        downloadUrl: rawUrl,
        previewMode,
        isSharePageOnly: false,
      };
    }
  }

  // Default HTTPS direct URL handling
  const previewMode: ExternalUrlPreviewMode =
    preferredType === 'image'
      ? 'direct_image'
      : preferredType === 'pdf'
        ? 'embed_preview'
        : 'external_link';
  return {
    url: original,
    converted: false,
    openUrl: original,
    previewUrl: previewMode === 'embed_preview' ? original : undefined,
    downloadUrl: preferredType === 'image' || preferredType === 'pdf' ? original : undefined,
    previewMode,
    isSharePageOnly: false,
  };
}

/**
 * Full validation + provider detection + share-link conversion for External URLs.
 */
export function validateAndNormalizeExternalUrl(
  rawInput: string,
  options?: {
    category?: HybridMediaCategory;
    requireImage?: boolean;
  }
): ExternalUrlValidationResult {
  const originalUrl = String(rawInput || '').trim();
  if (!originalUrl) {
    return {
      valid: false,
      originalUrl,
      errorBn: 'অনুগ্রহ করে একটি সঠিক HTTPS ফাইল বা ছবির URL দিন।',
      errorEn: 'Please enter a valid HTTPS file or image URL.',
    };
  }

  if (isBase64DataUrl(originalUrl) || originalUrl.startsWith('data:')) {
    return {
      valid: false,
      originalUrl,
      errorBn: 'Base64 Data URL অনুমোদিত নয়। খরচ কমাতে বাহ্যিক HTTPS লিংক অথবা Firebase Storage ব্যবহার করুন।',
      errorEn: 'Base64 data URLs are not allowed. Use an external HTTPS link or Firebase Storage to avoid database bloat.',
    };
  }

  if (originalUrl.length > MAX_EXTERNAL_URL_LENGTH) {
    return {
      valid: false,
      originalUrl,
      errorBn: `URL-এর দৈর্ঘ্য সর্বোচ্চ ${MAX_EXTERNAL_URL_LENGTH} অক্ষর হতে পারবে।`,
      errorEn: `URL length must not exceed ${MAX_EXTERNAL_URL_LENGTH} characters.`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(originalUrl);
  } catch {
    return {
      valid: false,
      originalUrl,
      errorBn: 'অবৈধ URL ফরম্যাট! লিংকটি https:// দিয়ে শুরু হতে হবে।',
      errorEn: 'Invalid URL format! The link must start with https://.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      originalUrl,
      errorBn: 'নিরাপত্তার জন্য শুধুমাত্র https:// লিংক অনুমোদিত (http:// নয়)।',
      errorEn: 'Only secure https:// URLs are allowed (http:// is blocked).',
    };
  }

  if (isUnsafeOrPrivateHost(parsed.hostname)) {
    return {
      valid: false,
      originalUrl,
      errorBn: 'লোকাল বা প্রাইভেট নেটওয়ার্ক ঠিকানা অনুমোদিত নয়। একটি পাবলিক HTTPS লিংক দিন।',
      errorEn: 'Local or private network URLs are not allowed. Please provide a public HTTPS link.',
    };
  }

  if (isDangerousExecutablePath(parsed)) {
    return {
      valid: false,
      originalUrl,
      errorBn: 'নিরাপত্তার জন্য এক্সিকিউটেবল বা স্ক্রিপ্ট ফাইল (.exe/.bat/.sh/.apk ইত্যাদি) লিংক অনুমোদিত নয়।',
      errorEn: 'Executable or script file links (.exe/.bat/.sh/.apk, etc.) are blocked for security.',
    };
  }

  const rawProvider = detectExternalProvider(parsed);
  const rawShareOnly = isSharePageOnlyUrl(parsed, rawProvider);
  const rawFileType = inferFileTypeFromUrl(parsed, options?.category);

  // Google Photos share links, Imgur albums, Drive folders, Dropbox folders & OneDrive short links
  // are NOT direct image URLs — never silently treat them as images in image-only slots.
  if (options?.requireImage && rawShareOnly) {
    const isGooglePhotos = rawProvider === 'google_photos';
    return {
      valid: false,
      originalUrl,
      provider: rawProvider,
      isSharePageOnly: true,
      previewMode: 'external_link',
      errorBn: isGooglePhotos
        ? 'Google Photos-এর শেয়ার লিংক সরাসরি Image URL নয়। ছবিটি ImgBB/Cloudinary/Google Drive একক ফাইল লিংক বা সরাসরি HTTPS Image URL হিসেবে দিন।'
        : 'এটি একটি শেয়ার পেজ/ফোল্ডার লিংক — সরাসরি Image URL নয়। ছবির প্রিভিউর জন্য ডাইরেক্ট HTTPS Image URL দিন।',
      errorEn: isGooglePhotos
        ? 'Google Photos share links are webpage links, not direct image URLs. Use a direct HTTPS image URL (e.g., ImgBB, Cloudinary, i.imgur.com, or a single Google Drive file link).'
        : 'This is a share/folder page link, not a direct image URL. Please provide a direct HTTPS image link.',
    };
  }

  const preferredType: HybridMediaFileType = options?.requireImage ? 'image' : rawFileType;
  const normalized = normalizeExternalShareUrl(parsed, preferredType);
  const finalParsed = new URL(normalized.url);
  const provider = detectExternalProvider(finalParsed);
  const storageSource: HybridStorageSource =
    provider === 'firebase_storage' ? 'firebase_storage' : 'external_url';
  const fileType = normalized.isSharePageOnly
    ? rawFileType
    : options?.requireImage
      ? 'image'
      : inferFileTypeFromUrl(finalParsed, options?.category);
  const labels = getProviderLabel(provider);
  const permHints = getPermissionHintForProvider(provider);

  if (options?.requireImage && rawFileType === 'pdf') {
    return {
      valid: false,
      originalUrl,
      errorBn: 'এখানে শুধুমাত্র ছবির (JPG/PNG/WEBP) লিংক দেওয়া যাবে, PDF লিংক নয়।',
      errorEn: 'Please provide an image URL (JPG/PNG/WEBP), not a PDF link.',
    };
  }

  return {
    valid: true,
    originalUrl,
    normalizedUrl: normalized.url,
    openUrl: normalized.openUrl,
    previewUrl: normalized.previewUrl,
    downloadUrl: normalized.downloadUrl,
    previewMode: normalized.previewMode,
    isSharePageOnly: normalized.isSharePageOnly,
    provider,
    providerLabelBn: labels.bn,
    providerLabelEn: labels.en,
    fileType,
    storageSource,
    convertedFromShareLink: normalized.converted,
    permissionHintBn: permHints.bn,
    permissionHintEn: permHints.en,
  };
}

/**
 * Pure presentation helper for any saved external URL (even from Firestore metadata or legacy records).
 * Determines safe Open / Preview / Download URLs and whether inline preview is supported.
 */
export function resolveExternalUrlPresentation(
  rawUrl?: string | null,
  options?: { category?: HybridMediaCategory; fileType?: HybridMediaFileType }
): {
  valid: boolean;
  provider: ExternalUrlProvider;
  providerLabelBn: string;
  providerLabelEn: string;
  fileType: HybridMediaFileType;
  previewMode: ExternalUrlPreviewMode;
  isSharePageOnly: boolean;
  openUrl: string;
  previewUrl?: string;
  downloadUrl?: string;
  permissionHintBn?: string;
  permissionHintEn?: string;
} {
  const clean = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const check = validateAndNormalizeExternalUrl(clean, {
    category: options?.category,
    requireImage: false,
  });
  if (!check.valid || !check.normalizedUrl || !check.provider) {
    const labels = getProviderLabel('external_https');
    return {
      valid: false,
      provider: 'external_https',
      providerLabelBn: labels.bn,
      providerLabelEn: labels.en,
      fileType: options?.fileType ?? 'unknown',
      previewMode: 'external_link',
      isSharePageOnly: true,
      openUrl: '',
    };
  }
  const resolvedType: HybridMediaFileType =
    check.isSharePageOnly
      ? check.fileType ?? 'unknown'
      : options?.fileType && options.fileType !== 'unknown'
        ? options.fileType
        : check.fileType ?? 'unknown';
  const labels = getProviderLabel(check.provider);
  return {
    valid: true,
    provider: check.provider,
    providerLabelBn: labels.bn,
    providerLabelEn: labels.en,
    fileType: resolvedType,
    previewMode:
      check.isSharePageOnly
        ? 'external_link'
        : check.previewMode ?? (resolvedType === 'image' ? 'direct_image' : resolvedType === 'pdf' ? 'embed_preview' : 'external_link'),
    isSharePageOnly: Boolean(check.isSharePageOnly),
    openUrl: check.openUrl || check.normalizedUrl,
    previewUrl: check.previewUrl,
    downloadUrl: check.downloadUrl,
    permissionHintBn: check.permissionHintBn,
    permissionHintEn: check.permissionHintEn,
  };
}

/**
 * Classifies Firebase Storage errors so the app gracefully advises External URL
 * instead of prompting or auto-enabling paid Blaze billing.
 */
export function classifyStorageUploadFailure(rawError: unknown): StorageBucketFailureClassification {
  const raw = rawError instanceof Error ? rawError.message : String(rawError ?? '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('bucket-not-found') ||
    lower.includes('no default bucket') ||
    lower.includes('billing') ||
    lower.includes('blaze') ||
    lower.includes('payment') ||
    lower.includes('quota-exceeded') ||
    lower.includes('project-not-found') ||
    lower.includes('storage/unknown') ||
    lower.includes('402') ||
    lower.includes('404')
  ) {
    return {
      isBucketOrBillingUnavailable: true,
      isPermissionDenied: false,
      recommendExternalUrl: true,
      errorCode: 'STORAGE_BUCKET_UNAVAILABLE',
      messageBn:
        'Firebase Storage Bucket এখন চালু নেই অথবা ফ্রি প্ল্যানে উপলব্ধ নয়। কোনো পেইড প্ল্যান চালু না করে বিনামূল্যে "External URL" ট্যাব থেকে ছবি বা ডকুমেন্টের লিংক যুক্ত করুন।',
      messageEn:
        'Firebase Storage bucket is not active or unavailable on the free plan. Without enabling paid billing, switch to "External URL" to attach your image or document link for free.',
    };
  }

  if (
    lower.includes('storage/unauthorized') ||
    lower.includes('permission') ||
    lower.includes('403') ||
    lower.includes('unauthenticated')
  ) {
    return {
      isBucketOrBillingUnavailable: false,
      isPermissionDenied: true,
      recommendExternalUrl: true,
      errorCode: 'STORAGE_PERMISSION_DENIED',
      messageBn:
        'এই ফাইলের জন্য Firebase Storage আপলোডের অনুমতি পাওয়া যায়নি (ইমেইল ভেরিফিকেশন ও Role/School Claim যাচাই করুন), অথবা "External URL" ব্যবহার করুন।',
      messageEn:
        'Firebase Storage denied this upload (verify your email and role/school claim), or use "External URL" instead.',
    };
  }

  return {
    isBucketOrBillingUnavailable: false,
    isPermissionDenied: false,
    recommendExternalUrl: true,
    errorCode: 'STORAGE_UPLOAD_FAILED',
    messageBn: `Firebase Storage আপলোড ব্যর্থ হয়েছে: ${raw.slice(0, 180)} — বিকল্প হিসেবে "External URL" ব্যবহার করতে পারেন।`,
    messageEn: `Firebase Storage upload failed: ${raw.slice(0, 180)} — you can use "External URL" as an alternative.`,
  };
}

/**
 * Builds a clean, Base64-free Firestore metadata payload for `media_assets/{assetId}`.
 */
export function buildHybridMediaMetadataDoc(input: {
  assetId: string;
  ownerUid: string;
  scopeId: string;
  schoolId?: string;
  category: HybridMediaCategory;
  storageSource: HybridStorageSource;
  storageProvider: ExternalUrlProvider;
  fileType: HybridMediaFileType;
  mimeType: string;
  fileName: string;
  sizeBytes?: number;
  url: string;
  storagePath?: string;
  verifiedAtIso?: string;
}): Record<string, unknown> {
  const cleanUrl = String(input.url || '').trim();
  if (!cleanUrl || isBase64DataUrl(cleanUrl)) {
    throw new Error('Base64 data URLs are prohibited in hybrid media metadata.');
  }
  const safeAssetId = input.assetId.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeOwnerUid = input.ownerUid.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeScopeId = input.scopeId.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const safeSchoolId = input.schoolId?.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);

  const payload: Record<string, unknown> = {
    assetId: safeAssetId || 'asset',
    ownerUid: safeOwnerUid || 'uid',
    scopeId: safeScopeId || safeOwnerUid || 'shared',
    ...(safeSchoolId ? { schoolId: safeSchoolId } : {}),
    category: input.category,
    storageSource: input.storageSource,
    storageProvider: input.storageProvider,
    fileType: input.fileType,
    fileName: (input.fileName || `${input.category}_asset`).trim().slice(0, 160),
    mimeType: (input.mimeType || (input.fileType === 'pdf' ? 'application/pdf' : 'image/webp')).slice(0, 80),
    sizeBytes: Math.max(0, Math.min(20 * 1024 * 1024, Math.trunc(Number(input.sizeBytes) || 0))),
    externalUrl: cleanUrl.slice(0, MAX_EXTERNAL_URL_LENGTH),
    ...(input.storagePath ? { storagePath: input.storagePath.trim().slice(0, 320) } : {}),
    ...(input.verifiedAtIso ? { verifiedAtIso: input.verifiedAtIso.slice(0, 40) } : {}),
  };
  return payload;
}

/**
 * Generates a deterministic SHA-like lightweight content fingerprint (size + prefix + tail)
 * to prevent duplicate file uploads within the same session/scope without heavy CPU cost.
 */
export function computeLightweightFileFingerprint(params: {
  scopeId: string;
  category: string;
  fileName: string;
  sizeBytes: number;
  lastModified?: number;
}): string {
  const raw = `${params.scopeId}|${params.category}|${params.fileName.toLowerCase()}|${params.sizeBytes}|${params.lastModified ?? 0}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fp_${(h >>> 0).toString(36)}_${params.sizeBytes.toString(36)}`;
}

/**
 * Safely checks whether a URL is strictly an HTTPS external URL (never javascript:, data:, or http:).
 */
export function isSafeExternalHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const check = validateAndNormalizeExternalUrl(raw);
  return Boolean(check.valid && check.normalizedUrl);
}

/**
 * Extracts a clean, human-readable filename from an HTTPS URL pathname (fallback to category label).
 */
export function extractFileNameFromUrl(
  rawUrl: string,
  fallbackBase = 'external_file'
): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (last && last.length >= 2 && last !== 'view' && last !== 'thumbnail' && last !== 'uc') {
      const decoded = decodeURIComponent(last).replace(/[^a-zA-Z0-9._\-\u0980-\u09FF ]/g, '_').trim();
      if (decoded.length >= 2) {
        return decoded.slice(0, 120);
      }
    }
  } catch {
    // ignore malformed URL
  }
  return fallbackBase.slice(0, 120);
}

/**
 * Formats optional file size cleanly (shows zero-storage badge when size is unknown / external).
 */
export function formatOptionalFileSize(sizeBytes?: number | null): string {
  const n = Number(sizeBytes);
  if (!Number.isFinite(n) || n <= 0) return 'External (0 KB Firebase)';
  if (n < 1024) return `${Math.trunc(n)} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export interface BrokenLinkProbeClassification {
  status: 'reachable' | 'restricted' | 'broken' | 'cors_unverified';
  statusCode?: number;
  requiresPermission?: boolean;
  noteBn: string;
  noteEn: string;
}

/**
 * Classifies HTTP status or network/CORS outcomes from external file link checks honestly.
 */
export function classifyLinkProbeResult(input: {
  ok?: boolean;
  httpStatus?: number;
  threwCorsOrNetwork?: boolean;
}): BrokenLinkProbeClassification {
  if (input.ok) {
    return {
      status: 'reachable',
      statusCode: input.httpStatus,
      noteBn: 'লিংকটি সক্রিয় ও খোলা যাচ্ছে।',
      noteEn: 'Link is reachable and valid.',
    };
  }
  if (typeof input.httpStatus === 'number' && (input.httpStatus === 401 || input.httpStatus === 403)) {
    return {
      status: 'restricted',
      statusCode: input.httpStatus,
      requiresPermission: true,
      noteBn: `ফাইলটি প্রাইভেট বা পারমিশন-নিয়ন্ত্রিত (HTTP ${input.httpStatus}) — অ্যাক্সেসের জন্য ফাইল ওনারের অনুমতি বা "Anyone with the link" প্রয়োজন।`,
      noteEn: `File is private or permission-restricted (HTTP ${input.httpStatus}) — viewer permission or "Anyone with the link" is required.`,
    };
  }
  if (typeof input.httpStatus === 'number' && (input.httpStatus === 404 || input.httpStatus === 410 || input.httpStatus >= 500)) {
    return {
      status: 'broken',
      statusCode: input.httpStatus,
      noteBn: `লিংকটি কাজ করছে না (HTTP ${input.httpStatus}) — নতুন HTTPS URL দিন।`,
      noteEn: `Broken link detected (HTTP ${input.httpStatus}) — please update the HTTPS URL.`,
    };
  }
  return {
    status: 'cors_unverified',
    statusCode: input.httpStatus,
    noteBn: 'সার্ভারের CORS নীতির কারণে ব্রাউজার থেকে হেডার যাচাই হয়নি; "খুলুন" বাটনে ক্লিক করে নিশ্চিত করুন (প্রাইভেট ফাইল হলে অনুমতি লাগতে পারে)।',
    noteEn: 'Browser could not verify headers due to CORS; click "Open" to confirm it loads (private files may require permission).',
  };
}


import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  type QueryConstraint,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, db, storage } from './firebase';
import {
  buildStorageObjectPath,
  sanitizeFirestoreId,
  validateStorageUploadCandidate,
  type StorageAssetCategory,
} from './utils/firebaseDataSync';
import {
  buildHybridMediaMetadataDoc,
  classifyLinkProbeResult,
  classifyStorageUploadFailure,
  computeLightweightFileFingerprint,
  detectStorageSourceFromUrl,
  extractFileNameFromUrl,
  getProviderLabel,
  isBase64DataUrl,
  validateAndNormalizeExternalUrl,
  type BrokenLinkProbeClassification,
  type ExternalUrlProvider,
  type HybridMediaCategory,
  type HybridMediaFileType,
  type HybridStorageSource,
} from './utils/hybridMediaEngine';
import {
  recordDiagnosticEvent,
  recordFirestoreLatency,
} from './utils/firebaseEnterpriseEngine';
import {
  listMediaAssetsFromRtdb,
  removeMediaAssetFromRtdb,
  saveMediaAssetToRtdb,
} from './rtdbPrimaryRepository';

export interface StorageUploadResult {
  ok: boolean;
  cloudCommitted?: boolean;
  retryAttempts?: number;
  url?: string;
  path?: string;
  storagePath?: string;
  assetId?: string;
  contentType?: string;
  sizeBytes?: number;
  storageSource?: HybridStorageSource;
  storageProvider?: ExternalUrlProvider;
  fileType?: HybridMediaFileType;
  storedIn?: 'firebase_storage' | 'external_url' | 'firestore_and_local' | 'local_spark_cache';
  recommendExternalUrl?: boolean;
  errorCode?: string;
  errorBn?: string;
  errorEn?: string;
}

export type MediaStorageBackendMode =
  | 'hybrid_storage_and_external_url'
  | 'external_url_only'
  | 'spark_firestore_vault'
  | 'blaze_cloud_storage';

export const MEDIA_STORAGE_BACKEND: MediaStorageBackendMode =
  storage ? 'hybrid_storage_and_external_url' : 'external_url_only';

const HYBRID_MEDIA_CACHE_KEY = 'psms_hybrid_media_cache_v2';
const FINGERPRINT_CACHE_KEY = 'psms_upload_fingerprints_v1';

interface CachedHybridAsset {
  assetId: string;
  path: string;
  storagePath?: string;
  category: HybridMediaCategory;
  scopeId: string;
  schoolId?: string;
  fileName: string;
  mimeType: string;
  fileType: HybridMediaFileType;
  sizeBytes: number;
  storageSource: HybridStorageSource;
  storageProvider: ExternalUrlProvider;
  url: string;
  updatedAtIso: string;
}

let lastStorageBucketState: 'unknown' | 'available' | 'unavailable' = storage ? 'unknown' : 'unavailable';

export function getStorageBucketAvailability(): {
  configured: boolean;
  bucketName: string;
  status: 'unknown' | 'available' | 'unavailable';
  mode: MediaStorageBackendMode;
} {
  return {
    configured: Boolean(storage),
    bucketName: storage?.app?.options?.storageBucket || '',
    status: lastStorageBucketState,
    mode: MEDIA_STORAGE_BACKEND,
  };
}

function readLocalMediaCache(): Record<string, CachedHybridAsset> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(HYBRID_MEDIA_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CachedHybridAsset>) : {};
  } catch {
    return {};
  }
}

function writeLocalMediaCacheEntry(entry: CachedHybridAsset): void {
  if (typeof window === 'undefined') return;
  try {
    // Never cache Base64 data blobs in localStorage to save storage quota
    if (isBase64DataUrl(entry.url)) return;
    const current = readLocalMediaCache();
    current[entry.assetId] = entry;
    const entries = Object.values(current).sort((a, b) =>
      b.updatedAtIso.localeCompare(a.updatedAtIso)
    );
    const trimmed: Record<string, CachedHybridAsset> = {};
    for (const item of entries.slice(0, 60)) {
      trimmed[item.assetId] = item;
    }
    window.localStorage.setItem(HYBRID_MEDIA_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota failures gracefully
  }
}

function removeLocalMediaCacheEntry(assetIdOrPath: string): CachedHybridAsset | null {
  if (typeof window === 'undefined') return null;
  try {
    const current = readLocalMediaCache();
    const cleanId = sanitizeFirestoreId(assetIdOrPath, '');
    let removed: CachedHybridAsset | null = null;
    Object.keys(current).forEach((k) => {
      if (
        k === assetIdOrPath ||
        k === cleanId ||
        current[k]?.path === assetIdOrPath ||
        current[k]?.storagePath === assetIdOrPath
      ) {
        removed = current[k];
        delete current[k];
      }
    });
    if (removed) {
      window.localStorage.setItem(HYBRID_MEDIA_CACHE_KEY, JSON.stringify(current));
    }
    return removed;
  } catch {
    return null;
  }
}

function readFingerprintCache(): Record<string, { url: string; path: string; assetId: string; mimeType: string; sizeBytes: number; storageSource: HybridStorageSource; storageProvider: ExternalUrlProvider; fileType: HybridMediaFileType }> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FINGERPRINT_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeFingerprintCache(
  fp: string,
  entry: { url: string; path: string; assetId: string; mimeType: string; sizeBytes: number; storageSource: HybridStorageSource; storageProvider: ExternalUrlProvider; fileType: HybridMediaFileType }
): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readFingerprintCache();
    current[fp] = entry;
    const keys = Object.keys(current);
    if (keys.length > 50) {
      keys.slice(0, keys.length - 50).forEach((k) => delete current[k]);
    }
    window.localStorage.setItem(FINGERPRINT_CACHE_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

export function resolveSingletonAssetId(
  category: StorageAssetCategory | HybridMediaCategory,
  scopeId: string
): string {
  const safeScope = sanitizeFirestoreId(scopeId, 'shared').slice(0, 64);
  return sanitizeFirestoreId(`${category}_${safeScope}`, 'asset').slice(0, 128);
}

function resolveAssetId(category: HybridMediaCategory, scopeId: string): string {
  const safeScope = sanitizeFirestoreId(scopeId, 'shared').slice(0, 64);
  if (
    category === 'profile_photos' ||
    category === 'profile_covers' ||
    category === 'school_covers' ||
    category === 'school_logos'
  ) {
    return resolveSingletonAssetId(category, safeScope);
  }
  return sanitizeFirestoreId(`${category}_${safeScope}_${Date.now().toString(36)}`, 'doc').slice(0, 128);
}

function parseDataUrlMeta(dataUrl: string): { mimeType: string; approxBytes: number } {
  const match = /^data:([^;,]+);base64,(.*)$/i.exec(dataUrl.trim());
  if (!match) return { mimeType: 'application/octet-stream', approxBytes: 0 };
  const mimeType = match[1].toLowerCase();
  const approxBytes = Math.floor((match[2].length * 3) / 4);
  return { mimeType, approxBytes };
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not encode file.'));
    };
    reader.onerror = () => reject(new Error('Failed reading file.'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const match = /^data:([^;,]+);base64,(.*)$/i.exec(dataUrl);
  if (!match) return new Blob([], { type: fallbackMime });
  const mime = match[1] || fallbackMime;
  const bin = atob(match[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Compresses image files to optimized WebP/JPEG blobs before Firebase Storage upload
 * to minimize Storage footprint and bandwidth cost.
 */
async function compressImageFileForStorage(
  file: Blob,
  mimeType: string,
  category: HybridMediaCategory
): Promise<{ blob: Blob; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; sizeBytes: number }> {
  if (typeof document === 'undefined' || !mimeType.startsWith('image/')) {
    return {
      blob: file,
      mimeType: mimeType === 'image/png' || mimeType === 'image/webp' ? mimeType : 'image/jpeg',
      sizeBytes: Math.max(1, file.size),
    };
  }

  const rawDataUrl = await readBlobAsDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim =
        category === 'profile_photos'
          ? 512
          : category === 'school_logos'
            ? 512
            : category === 'profile_covers' || category === 'school_covers'
              ? 1440
              : 1280;
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round((img.width || 320) * ratio));
      const targetH = Math.max(1, Math.round((img.height || 320) * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          blob: file,
          mimeType: mimeType === 'image/png' || mimeType === 'image/webp' ? mimeType : 'image/jpeg',
          sizeBytes: Math.max(1, file.size),
        });
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const isTransparentLogo =
        category === 'school_logos' && (mimeType === 'image/png' || mimeType === 'image/webp');
      const targetMime: 'image/webp' | 'image/jpeg' = isTransparentLogo ? 'image/webp' : 'image/webp';
      const quality = category === 'school_logos' ? 0.88 : 0.8;

      const finishWith = (outBlob: Blob | null) => {
        if (outBlob && outBlob.size > 0 && outBlob.size < file.size) {
          const outMime =
            outBlob.type === 'image/webp' || outBlob.type === 'image/png' || outBlob.type === 'image/jpeg'
              ? outBlob.type
              : targetMime;
          resolve({ blob: outBlob, mimeType: outMime, sizeBytes: outBlob.size });
          return;
        }
        resolve({
          blob: file,
          mimeType:
            mimeType === 'image/webp' || mimeType === 'image/png' || mimeType === 'image/jpeg'
              ? mimeType
              : 'image/jpeg',
          sizeBytes: Math.max(1, file.size),
        });
      };

      canvas.toBlob(
        (webpBlob) => {
          if (webpBlob && webpBlob.type === 'image/webp') {
            finishWith(webpBlob);
          } else {
            canvas.toBlob(
              (fallbackBlob) => finishWith(fallbackBlob),
              isTransparentLogo ? 'image/png' : 'image/jpeg',
              quality
            );
          }
        },
        targetMime,
        quality
      );
    };
    img.onerror = () => {
      resolve({
        blob: file,
        mimeType: mimeType === 'image/png' || mimeType === 'image/webp' ? mimeType : 'image/jpeg',
        sizeBytes: Math.max(1, file.size),
      });
    };
    img.src = rawDataUrl;
  });
}

/**
 * Persists lightweight metadata ONLY (URL, provider, source, fileType, ownerUid, schoolId)
 * to Firestore `media_assets/{assetId}`. Strictly prohibits Base64 blobs.
 */
async function persistMediaMetadataToFirestore(params: {
  assetId: string;
  scopeId: string;
  schoolId?: string;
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
}): Promise<{ cloudCommitted: boolean; errorMessage?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { cloudCommitted: false, errorMessage: 'Verified Firebase sign-in required to sync metadata.' };
  }
  const metadata = buildHybridMediaMetadataDoc({
    assetId: params.assetId,
    ownerUid: user.uid,
    scopeId: params.scopeId,
    schoolId: params.schoolId,
    category: params.category,
    storageSource: params.storageSource,
    storageProvider: params.storageProvider,
    fileType: params.fileType,
    mimeType: params.mimeType,
    fileName: params.fileName,
    sizeBytes: params.sizeBytes,
    url: params.url,
    storagePath: params.storagePath,
    verifiedAtIso: params.verifiedAtIso,
  });

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    await setDoc(doc(db, 'media_assets', String(metadata.assetId)), {
      ...metadata,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );
    recordFirestoreLatency(latencyMs, 'write');
    return { cloudCommitted: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    recordDiagnosticEvent({
      category: 'upload',
      severity: 'warning',
      code: 'MEDIA_METADATA_SYNC_FAILED',
      message: msg,
      path: `media_assets/${params.assetId}`,
    });
    return { cloudCommitted: false, errorMessage: msg };
  }
}

/**
 * Checks whether an External HTTPS image URL actually loads in the browser (zero upload, zero CORS leak).
 */
export async function verifyExternalImageUrl(
  rawUrl: string,
  timeoutMs = 7000
): Promise<{ reachable: boolean; noteBn: string; noteEn: string }> {
  const check = validateAndNormalizeExternalUrl(rawUrl, { requireImage: false });
  if (!check.valid || !check.normalizedUrl) {
    return {
      reachable: false,
      noteBn: check.errorBn ?? 'অবৈধ URL।',
      noteEn: check.errorEn ?? 'Invalid URL.',
    };
  }
  if (typeof document === 'undefined') {
    return {
      reachable: true,
      noteBn: 'URL ফরম্যাট সঠিক।',
      noteEn: 'URL format looks valid.',
    };
  }
  if (check.fileType === 'pdf' || check.fileType === 'document') {
    return {
      reachable: true,
      noteBn: 'ডকুমেন্ট HTTPS লিংক যাচাইকৃত (নতুন ট্যাবে খুলে দেখুন)।',
      noteEn: 'Document HTTPS link validated (open in new tab to inspect).',
    };
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        reachable: false,
        noteBn: 'ছবি লোড হতে বেশি সময় লাগছে বা লিংকটি পাবলিক নয়।',
        noteEn: 'Image timed out or is not publicly accessible.',
      });
    }, timeoutMs);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({
        reachable: true,
        noteBn: `ছবি সফলভাবে যাচাই হয়েছে (${img.naturalWidth}×${img.naturalHeight} px)।`,
        noteEn: `Image verified successfully (${img.naturalWidth}×${img.naturalHeight} px).`,
      });
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({
        reachable: false,
        noteBn: 'এই লিংক থেকে ছবি লোড করা যায়নি। শেয়ারিং পারমিশন (Anyone with the link) বা ডাইরেক্ট লিংক যাচাই করুন।',
        noteEn: 'Could not load image from this URL. Check public sharing permission or direct link.',
      });
    };
    img.src = check.normalizedUrl!;
  });
}

/**
 * Links an External HTTPS URL (Google Drive, Cloudinary, ImgBB, GitHub, etc.)
 * WITHOUT re-uploading the file to Firebase Storage and WITHOUT storing Base64.
 */
export async function saveExternalUrlAsset(params: {
  url: string;
  category: HybridMediaCategory;
  scopeId?: string;
  schoolId?: string;
  fileName?: string;
  sizeBytes?: number;
  requireImage?: boolean;
}): Promise<StorageUploadResult> {
  const check = validateAndNormalizeExternalUrl(params.url, {
    category: params.category,
    requireImage: params.requireImage,
  });
  if (!check.valid || !check.normalizedUrl || !check.provider) {
    return {
      ok: false,
      cloudCommitted: false,
      errorBn: check.errorBn ?? 'অবৈধ এক্সটার্নাল URL।',
      errorEn: check.errorEn ?? 'Invalid external URL.',
    };
  }

  const targetScope = (params.scopeId?.trim() || auth.currentUser?.uid || 'shared').slice(0, 64);
  const assetId = resolveAssetId(params.category, targetScope);
  const storageSource: HybridStorageSource = check.storageSource ?? 'external_url';
  const fileType: HybridMediaFileType = check.fileType ?? 'unknown';
  const mimeType =
    fileType === 'pdf'
      ? 'application/pdf'
      : fileType === 'image'
        ? 'image/webp'
        : 'application/octet-stream';
  const defaultName = `${params.category}_${getProviderLabel(check.provider).en.replace(/\s+/g, '_').toLowerCase()}`;
  const fileName =
    params.fileName?.trim() || extractFileNameFromUrl(check.normalizedUrl, defaultName);
  const safeSizeBytes = Math.max(0, Math.min(20 * 1024 * 1024, Math.trunc(Number(params.sizeBytes) || 0)));

  const nowIso = new Date().toISOString();
  writeLocalMediaCacheEntry({
    assetId,
    path: `external:${assetId}`,
    category: params.category,
    scopeId: targetScope,
    schoolId: params.schoolId,
    fileName,
    mimeType,
    fileType,
    sizeBytes: safeSizeBytes,
    storageSource,
    storageProvider: check.provider,
    url: check.normalizedUrl,
    updatedAtIso: nowIso,
  });

  const metaOutcome = await persistMediaMetadataToFirestore({
    assetId,
    scopeId: targetScope,
    schoolId: params.schoolId,
    category: params.category,
    storageSource,
    storageProvider: check.provider,
    fileType,
    mimeType,
    fileName,
    sizeBytes: safeSizeBytes,
    url: check.normalizedUrl,
    verifiedAtIso: nowIso,
  });

  // Also persist metadata to the unified RTDB /media_assets/{assetId} node (zero Base64, never re-uploads).
  let rtdbCommitted = false;
  if (auth.currentUser?.emailVerified) {
    const rtdbRes = await saveMediaAssetToRtdb({
      assetId,
      ownerUid: auth.currentUser.uid,
      schoolId: params.schoolId,
      scopeId: targetScope,
      category: params.category,
      storageSource,
      storageProvider: check.provider,
      fileType,
      mimeType,
      fileName,
      sizeBytes: safeSizeBytes,
      externalUrl: check.normalizedUrl,
      verifiedAtIso: nowIso,
    }).catch(() => ({ ok: false, queued: false }));
    rtdbCommitted = Boolean(rtdbRes.ok);
  }

  return {
    ok: true,
    cloudCommitted: metaOutcome.cloudCommitted || rtdbCommitted,
    url: check.normalizedUrl,
    path: `external:${check.provider}/${assetId}`,
    assetId,
    contentType: mimeType,
    sizeBytes: 0,
    storageSource,
    storageProvider: check.provider,
    fileType,
    storedIn: 'external_url',
    ...(metaOutcome.errorMessage
      ? {
          errorBn: 'লিংকটি যুক্ত হয়েছে (ক্লাউড মেটাডেটা সিঙ্ক করতে ভেরিফায়েড সাইন-ইন প্রয়োজন)।',
          errorEn: 'External link attached (verified sign-in required to sync metadata to cloud).',
        }
      : {}),
  };
}

/**
 * Uploads a compressed image or PDF to real Firebase Storage (`firebase/storage`)
 * and stores ONLY the download URL + metadata in Firestore `media_assets/{assetId}`.
 *
 * Strictly NEVER falls back to storing Base64 in Firestore or RTDB, and NEVER activates
 * paid Blaze billing. When Storage bucket/billing is unavailable, returns a clear
 * bilingual recommendation to switch to External URL.
 */
async function uploadBlobToFirebaseStorage(params: {
  blob: Blob;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  fileName: string;
  category: HybridMediaCategory;
  scopeId: string;
  schoolId?: string;
  fingerprint?: string;
  onProgress?: (pct: number) => void;
}): Promise<StorageUploadResult> {
  if (!storage) {
    lastStorageBucketState = 'unavailable';
    const classified = classifyStorageUploadFailure('storage/bucket-not-found');
    return {
      ok: false,
      cloudCommitted: false,
      recommendExternalUrl: true,
      errorCode: classified.errorCode,
      errorBn: classified.messageBn,
      errorEn: classified.messageEn,
    };
  }

  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      cloudCommitted: false,
      recommendExternalUrl: true,
      errorCode: 'AUTH_REQUIRED',
      errorBn: 'Firebase Storage আপলোডের জন্য ইমেইল-ভেরিফায়েড লগইন প্রয়োজন। লগইন ছাড়া "External URL" ব্যবহার করতে পারেন।',
      errorEn: 'Verified Firebase sign-in is required for Firebase Storage uploads. You can use "External URL" instead.',
    };
  }

  // Deduplication check: reuse already-uploaded identical file in the same scope
  if (params.fingerprint) {
    const cached = readFingerprintCache()[params.fingerprint];
    if (cached && cached.url && detectStorageSourceFromUrl(cached.url) === 'firebase_storage') {
      params.onProgress?.(100);
      return {
        ok: true,
        cloudCommitted: true,
        url: cached.url,
        path: cached.path,
        storagePath: cached.path,
        assetId: cached.assetId,
        contentType: cached.mimeType,
        sizeBytes: cached.sizeBytes,
        storageSource: 'firebase_storage',
        storageProvider: 'firebase_storage',
        fileType: cached.fileType,
        storedIn: 'firebase_storage',
      };
    }
  }

  const objectPath = buildStorageObjectPath(
    params.category === 'certificates' ? 'documents' : params.category,
    params.scopeId,
    params.fileName
  );
  const finalObjectPath =
    params.category === 'certificates'
      ? objectPath.replace(/^documents\//, 'certificates/')
      : objectPath;
  const assetId = resolveAssetId(params.category, params.scopeId);
  const targetRef = storageRef(storage, finalObjectPath);

  try {
    params.onProgress?.(12);
    const task = uploadBytesResumable(targetRef, params.blob, {
      contentType: params.mimeType,
      cacheControl: 'public,max-age=604800,immutable',
      customMetadata: {
        ownerUid: user.uid,
        scopeId: params.scopeId,
        schoolId: params.schoolId || '',
        category: params.category,
      },
    });

    await new Promise<void>((resolve, reject) => {
      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0) {
            const pct = Math.min(92, Math.max(12, Math.round((snap.bytesTransferred / snap.totalBytes) * 90)));
            params.onProgress?.(pct);
          }
        },
        (err) => reject(err),
        () => resolve()
      );
    });

    const downloadUrl = await getDownloadURL(task.snapshot.ref);
    lastStorageBucketState = 'available';
    const fileType: HybridMediaFileType =
      params.mimeType === 'application/pdf' ? 'pdf' : 'image';
    const nowIso = new Date().toISOString();

    writeLocalMediaCacheEntry({
      assetId,
      path: finalObjectPath,
      storagePath: finalObjectPath,
      category: params.category,
      scopeId: params.scopeId,
      schoolId: params.schoolId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      fileType,
      sizeBytes: params.blob.size,
      storageSource: 'firebase_storage',
      storageProvider: 'firebase_storage',
      url: downloadUrl,
      updatedAtIso: nowIso,
    });

    if (params.fingerprint) {
      writeFingerprintCache(params.fingerprint, {
        url: downloadUrl,
        path: finalObjectPath,
        assetId,
        mimeType: params.mimeType,
        sizeBytes: params.blob.size,
        storageSource: 'firebase_storage',
        storageProvider: 'firebase_storage',
        fileType,
      });
    }

    const metaOutcome = await persistMediaMetadataToFirestore({
      assetId,
      scopeId: params.scopeId,
      schoolId: params.schoolId,
      category: params.category,
      storageSource: 'firebase_storage',
      storageProvider: 'firebase_storage',
      fileType,
      mimeType: params.mimeType,
      fileName: params.fileName,
      sizeBytes: params.blob.size,
      url: downloadUrl,
      storagePath: finalObjectPath,
      verifiedAtIso: nowIso,
    });

    const rtdbRes = await saveMediaAssetToRtdb({
      assetId,
      ownerUid: user.uid,
      schoolId: params.schoolId,
      scopeId: params.scopeId,
      category: params.category,
      storageSource: 'firebase_storage',
      storageProvider: 'firebase_storage',
      fileType,
      mimeType: params.mimeType,
      fileName: params.fileName,
      sizeBytes: params.blob.size,
      externalUrl: downloadUrl,
      storagePath: finalObjectPath,
      verifiedAtIso: nowIso,
    }).catch(() => ({ ok: false, queued: false }));

    params.onProgress?.(100);
    return {
      ok: true,
      cloudCommitted: metaOutcome.cloudCommitted || Boolean(rtdbRes.ok),
      url: downloadUrl,
      path: finalObjectPath,
      storagePath: finalObjectPath,
      assetId,
      contentType: params.mimeType,
      sizeBytes: params.blob.size,
      storageSource: 'firebase_storage',
      storageProvider: 'firebase_storage',
      fileType,
      storedIn: 'firebase_storage',
      ...(metaOutcome.errorMessage
        ? {
            errorBn: 'ফাইল Firebase Storage-এ আপলোড হয়েছে, কিন্তু Firestore মেটাডেটা সিঙ্ক হয়নি।',
            errorEn: 'File uploaded to Firebase Storage, but Firestore metadata sync failed.',
          }
        : {}),
    };
  } catch (error) {
    const classified = classifyStorageUploadFailure(error);
    if (classified.isBucketOrBillingUnavailable) {
      lastStorageBucketState = 'unavailable';
    }
    recordDiagnosticEvent({
      category: 'upload',
      severity: 'error',
      code: classified.errorCode,
      message: error instanceof Error ? error.message : String(error),
      path: finalObjectPath,
    });
    return {
      ok: false,
      cloudCommitted: false,
      recommendExternalUrl: classified.recommendExternalUrl,
      errorCode: classified.errorCode,
      errorBn: classified.messageBn,
      errorEn: classified.messageEn,
    };
  }
}

export async function uploadFileToStorage(params: {
  file: File;
  category: StorageAssetCategory;
  scopeId?: string;
  schoolId?: string;
  onProgress?: (pct: number) => void;
  maxRetries?: number;
}): Promise<StorageUploadResult> {
  const isPdf = params.file.type.trim().toLowerCase() === 'application/pdf';
  if (isPdf && params.file.size > 10 * 1024 * 1024) {
    return {
      ok: false,
      cloudCommitted: false,
      recommendExternalUrl: true,
      errorBn: 'PDF ফাইলের আকার সর্বোচ্চ ১০ MB হতে পারবে (বড় ফাইলের জন্য External URL ব্যবহার করুন)।',
      errorEn: 'PDF files must be 10 MB or smaller (use External URL for larger files).',
    };
  }

  if (!isPdf) {
    const check = validateStorageUploadCandidate(params.file.type, params.file.size, params.category);
    if (!check.valid) {
      return {
        ok: false,
        cloudCommitted: false,
        errorBn: check.errorBn,
        errorEn: check.errorEn,
      };
    }
  }

  const targetScope = (params.scopeId?.trim() || auth.currentUser?.uid || 'shared').slice(0, 64);
  const fingerprint = computeLightweightFileFingerprint({
    scopeId: targetScope,
    category: params.category,
    fileName: params.file.name,
    sizeBytes: params.file.size,
    lastModified: params.file.lastModified,
  });

  if (isPdf) {
    return await uploadBlobToFirebaseStorage({
      blob: params.file,
      mimeType: 'application/pdf',
      fileName: params.file.name,
      category: params.category,
      scopeId: targetScope,
      schoolId: params.schoolId,
      fingerprint,
      onProgress: params.onProgress,
    });
  }

  const compressed = await compressImageFileForStorage(
    params.file,
    params.file.type,
    params.category
  );
  return await uploadBlobToFirebaseStorage({
    blob: compressed.blob,
    mimeType: compressed.mimeType,
    fileName: params.file.name,
    category: params.category,
    scopeId: targetScope,
    schoolId: params.schoolId,
    fingerprint,
    onProgress: params.onProgress,
  });
}

export async function uploadDataUrlToStorage(params: {
  dataUrl: string;
  category: StorageAssetCategory;
  scopeId?: string;
  schoolId?: string;
  fileName?: string;
  onProgress?: (pct: number) => void;
  maxRetries?: number;
}): Promise<StorageUploadResult> {
  // If user already passed an External or Firebase HTTPS URL, link it without re-uploading!
  if (/^https:\/\//i.test(params.dataUrl.trim())) {
    return await saveExternalUrlAsset({
      url: params.dataUrl,
      category: params.category,
      scopeId: params.scopeId,
      schoolId: params.schoolId,
      fileName: params.fileName,
    });
  }

  const { mimeType, approxBytes } = parseDataUrlMeta(params.dataUrl);
  const check = validateStorageUploadCandidate(mimeType, approxBytes || 1024, params.category);
  if (!check.valid) {
    return {
      ok: false,
      cloudCommitted: false,
      errorBn: check.errorBn,
      errorEn: check.errorEn,
    };
  }

  const targetScope = (params.scopeId?.trim() || auth.currentUser?.uid || 'shared').slice(0, 64);
  const rawBlob = dataUrlToBlob(params.dataUrl, mimeType);
  const compressed =
    mimeType === 'application/pdf'
      ? { blob: rawBlob, mimeType: 'application/pdf' as const, sizeBytes: rawBlob.size }
      : await compressImageFileForStorage(rawBlob, mimeType, params.category);
  const ext =
    compressed.mimeType === 'image/webp'
      ? 'webp'
      : compressed.mimeType === 'image/png'
        ? 'png'
        : compressed.mimeType === 'application/pdf'
          ? 'pdf'
          : 'jpg';
  const fileName = params.fileName || `${params.category}_${targetScope}.${ext}`;

  return await uploadBlobToFirebaseStorage({
    blob: compressed.blob,
    mimeType: compressed.mimeType,
    fileName,
    category: params.category,
    scopeId: targetScope,
    schoolId: params.schoolId,
    onProgress: params.onProgress,
  });
}

/**
 * Removes metadata from Firestore and ONLY deletes the remote binary object
 * when the asset is actually hosted in Firebase Storage (never touches external providers).
 */
export async function deleteStorageObject(
  assetPathOrId: string,
  options?: { storageSource?: HybridStorageSource; storagePath?: string }
): Promise<boolean> {
  const raw = assetPathOrId.trim();
  if (!raw) return false;
  const cleanId = raw
    .replace(/^media_assets\//, '')
    .replace(/^local:/, '')
    .replace(/^external:[^/]+\//, '');
  const removedCache = removeLocalMediaCacheEntry(cleanId) || removeLocalMediaCacheEntry(raw);

  const resolvedSource: HybridStorageSource | 'inline_legacy' | 'none' =
    options?.storageSource ||
    removedCache?.storageSource ||
    detectStorageSourceFromUrl(options?.storagePath || raw);
  const resolvedStoragePath =
    options?.storagePath ||
    removedCache?.storagePath ||
    (raw.includes('/') && !raw.startsWith('media_assets/') && !raw.startsWith('external:') && !raw.startsWith('local:')
      ? raw
      : undefined);

  let storageDeleted = false;
  if (storage && resolvedSource === 'firebase_storage' && resolvedStoragePath) {
    try {
      await deleteObject(storageRef(storage, resolvedStoragePath));
      storageDeleted = true;
    } catch {
      // File may already be deleted or bucket unavailable
    }
  }

  let firestoreDeleted = false;
  let rtdbDeleted = false;
  const user = auth.currentUser;
  if (user && user.emailVerified) {
    try {
      await removeMediaAssetFromRtdb(cleanId);
      rtdbDeleted = true;
    } catch {
      // Best-effort RTDB cleanup
    }
    try {
      await deleteDoc(doc(db, 'media_assets', sanitizeFirestoreId(cleanId, cleanId)));
      firestoreDeleted = true;
    } catch {
      // ignore if doc missing
    }
  }

  return Boolean(removedCache || storageDeleted || firestoreDeleted || rtdbDeleted);
}

export async function deleteStorageFolderPrefix(scopeId: string): Promise<number> {
  const cleanScope = sanitizeFirestoreId(scopeId, '');
  if (!cleanScope) return 0;

  let deleted = 0;
  const localCache = readLocalMediaCache();
  Object.values(localCache).forEach((item) => {
    if (item.scopeId === cleanScope || item.assetId.includes(cleanScope)) {
      if (removeLocalMediaCacheEntry(item.assetId)) {
        deleted += 1;
      }
    }
  });

  const user = auth.currentUser;
  if (user && user.emailVerified) {
    try {
      const snap = await getDocs(
        query(collection(db, 'media_assets'), where('ownerUid', '==', user.uid), limit(100))
      );
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as {
          scopeId?: string;
          storageSource?: HybridStorageSource;
          storagePath?: string;
        };
        if (data.scopeId === cleanScope) {
          if (storage && data.storageSource === 'firebase_storage' && data.storagePath) {
            await deleteObject(storageRef(storage, data.storagePath)).catch(() => {});
          }
          await deleteDoc(docSnap.ref).catch(() => {});
          deleted += 1;
        }
      }
    } catch {
      // Best-effort cleanup
    }
  }
  return deleted;
}

export interface MediaAssetLibraryItem {
  assetId: string;
  ownerUid: string;
  schoolId?: string;
  scopeId: string;
  category: HybridMediaCategory;
  storageSource: HybridStorageSource;
  storageProvider: ExternalUrlProvider;
  fileType: HybridMediaFileType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  storagePath?: string;
  updatedAtIso: string;
  sourceOrigin: 'rtdb' | 'firestore' | 'local_cache';
}

/**
 * Checks whether an external HTTPS Image, PDF, or Document URL is reachable.
 * Never downloads large payloads or re-uploads files to Firebase Storage.
 */
export async function verifyExternalFileUrl(
  rawUrl: string,
  expectedType: HybridMediaFileType = 'unknown'
): Promise<BrokenLinkProbeClassification> {
  const check = validateAndNormalizeExternalUrl(rawUrl, {
    requireImage: false,
  });
  if (!check.valid || !check.normalizedUrl) {
    return {
      status: 'broken',
      noteBn: check.errorBn ?? 'অবৈধ URL।',
      noteEn: check.errorEn ?? 'Invalid URL.',
    };
  }

  // Share-page links (Google Photos, Drive/Dropbox folders, OneDrive 1drv.ms, Imgur albums)
  // cannot be verified as direct image binaries without misleading false-broken errors.
  if (check.isSharePageOnly) {
    return {
      status: 'cors_unverified',
      noteBn:
        check.permissionHintBn ??
        'এটি একটি External Share Link — সরাসরি প্রিভিউ/হেডার যাচাই হয় না। "খুলুন" বাটনে ক্লিক করে অ্যাক্সেস যাচাই করুন।',
      noteEn:
        check.permissionHintEn ??
        'This is an external share link — direct binary check is unavailable. Click "Open" to verify access.',
    };
  }

  const targetUrl = check.normalizedUrl;
  const resolvedType = expectedType === 'unknown' ? check.fileType ?? 'unknown' : expectedType;
  const isCloudProvider =
    check.provider === 'google_drive' ||
    check.provider === 'dropbox' ||
    check.provider === 'onedrive';

  if (resolvedType === 'image' && check.previewMode === 'direct_image') {
    const imgCheck = await verifyExternalImageUrl(targetUrl);
    if (imgCheck.reachable) {
      return classifyLinkProbeResult({ ok: true, httpStatus: 200 });
    }
    if (isCloudProvider) {
      return {
        status: 'restricted',
        requiresPermission: true,
        noteBn:
          'ছবিটি লোড করা যায়নি — ফাইলটি প্রাইভেট বা পারমিশন-নিয়ন্ত্রিত হতে পারে। ফাইল ওনারের অনুমতি যাচাই করুন অথবা "খুলুন" বাটনে দেখুন।',
        noteEn:
          'Could not load image — the file may be private or permission-restricted. Verify owner sharing permission or click "Open".',
      };
    }
    return {
      status: 'broken',
      noteBn: imgCheck.noteBn,
      noteEn: imgCheck.noteEn,
    };
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch(targetUrl, {
      method: 'HEAD',
      mode: 'cors',
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    return classifyLinkProbeResult({ ok: resp.ok, httpStatus: resp.status });
  } catch {
    return classifyLinkProbeResult({ threwCorsOrNetwork: true });
  }
}

/**
 * Lists saved External URL & optional Storage metadata from Firestore `media_assets`
 * (bounded query, merged cleanly with offline local cache).
 */
export async function listMediaAssetsMetadata(options?: {
  schoolId?: string;
  category?: HybridMediaCategory;
  maxItems?: number;
}): Promise<MediaAssetLibraryItem[]> {
  const maxItems = Math.max(5, Math.min(100, options?.maxItems ?? 50));
  const merged = new Map<string, MediaAssetLibraryItem>();

  const localCache = readLocalMediaCache();
  Object.values(localCache).forEach((entry) => {
    if (options?.schoolId && entry.schoolId && entry.schoolId !== options.schoolId) return;
    if (options?.category && entry.category !== options.category) return;
    if (!entry.url || isBase64DataUrl(entry.url)) return;
    merged.set(entry.assetId, {
      assetId: entry.assetId,
      ownerUid: auth.currentUser?.uid || 'local',
      schoolId: entry.schoolId,
      scopeId: entry.scopeId,
      category: entry.category,
      storageSource:
        entry.storageSource ??
        (detectStorageSourceFromUrl(entry.url) === 'firebase_storage'
          ? 'firebase_storage'
          : 'external_url'),
      storageProvider: entry.storageProvider ?? 'external_https',
      fileType: entry.fileType ?? 'unknown',
      fileName: entry.fileName || entry.assetId,
      mimeType: entry.mimeType || 'application/octet-stream',
      sizeBytes: Number(entry.sizeBytes) || 0,
      url: entry.url,
      storagePath: entry.storagePath,
      updatedAtIso: entry.updatedAtIso || new Date().toISOString(),
      sourceOrigin: 'local_cache',
    });
  });

  const user = auth.currentUser;
  if (user && user.emailVerified) {
    // Firestore mirror read (preserved safely until legacy removal is approved)
    try {
      const constraints: QueryConstraint[] = [limit(maxItems)];
      if (options?.schoolId) {
        constraints.unshift(where('schoolId', '==', options.schoolId));
      } else {
        constraints.unshift(where('ownerUid', '==', user.uid));
      }
      const snap = await getDocs(query(collection(db, 'media_assets'), ...constraints));
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const rawUrl = String(d.externalUrl ?? d.dataUrl ?? '').trim();
        if (!rawUrl || isBase64DataUrl(rawUrl)) return;
        const cat = String(d.category ?? 'documents') as HybridMediaCategory;
        if (options?.category && cat !== options.category) return;
        const assetId = String(d.assetId ?? docSnap.id);
        merged.set(assetId, {
          assetId,
          ownerUid: String(d.ownerUid ?? user.uid),
          schoolId: d.schoolId ? String(d.schoolId) : undefined,
          scopeId: String(d.scopeId ?? user.uid),
          category: cat,
          storageSource:
            d.storageSource === 'firebase_storage' ? 'firebase_storage' : 'external_url',
          storageProvider: (String(d.storageProvider ?? 'external_https') as ExternalUrlProvider),
          fileType: (String(d.fileType ?? 'unknown') as HybridMediaFileType),
          fileName: String(d.fileName ?? assetId),
          mimeType: String(d.mimeType ?? 'application/octet-stream'),
          sizeBytes: Math.max(0, Number(d.sizeBytes) || 0),
          url: rawUrl,
          storagePath: d.storagePath ? String(d.storagePath) : undefined,
          updatedAtIso: String(d.verifiedAtIso ?? new Date().toISOString()),
          sourceOrigin: 'firestore',
        });
      });
    } catch {
      // Fall back cleanly to RTDB & local cache when offline or permission-scoped
    }

    // RTDB primary read (overrides Firestore mirror if present with same assetId)
    try {
      const rtdbRows = await listMediaAssetsFromRtdb({
        schoolId: options?.schoolId,
        ownerUid: options?.schoolId ? undefined : user.uid,
        maxItems,
      });
      rtdbRows.forEach((d) => {
        const rawUrl = String(d.externalUrl ?? '').trim();
        if (!rawUrl || isBase64DataUrl(rawUrl)) return;
        const cat = String(d.category ?? 'documents') as HybridMediaCategory;
        if (options?.category && cat !== options.category) return;
        const assetId = String(d.assetId ?? '');
        if (!assetId) return;
        const tsMs = Number(d.updatedAt);
        merged.set(assetId, {
          assetId,
          ownerUid: String(d.ownerUid ?? user.uid),
          schoolId: d.schoolId ? String(d.schoolId) : undefined,
          scopeId: String(d.scopeId ?? user.uid),
          category: cat,
          storageSource:
            d.storageSource === 'firebase_storage' ? 'firebase_storage' : 'external_url',
          storageProvider: (String(d.storageProvider ?? 'external_https') as ExternalUrlProvider),
          fileType: (String(d.fileType ?? 'unknown') as HybridMediaFileType),
          fileName: String(d.fileName ?? assetId),
          mimeType: String(d.mimeType ?? 'application/octet-stream'),
          sizeBytes: Math.max(0, Number(d.sizeBytes) || 0),
          url: rawUrl,
          storagePath: d.storagePath ? String(d.storagePath) : undefined,
          updatedAtIso: String(
            d.verifiedAtIso ?? (Number.isFinite(tsMs) && tsMs > 0 ? new Date(tsMs).toISOString() : new Date().toISOString())
          ),
          sourceOrigin: 'rtdb',
        });
      });
    } catch {
      // Keep merged Firestore + local cache entries on error
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) => Date.parse(b.updatedAtIso) - Date.parse(a.updatedAtIso)
  );
}


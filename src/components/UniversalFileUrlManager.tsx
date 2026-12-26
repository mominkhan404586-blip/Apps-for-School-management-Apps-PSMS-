import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import {
  extractFileNameFromUrl,
  formatOptionalFileSize,
  getProviderLabel,
  isSafeExternalHttpUrl,
  resolveExternalUrlPresentation,
  validateAndNormalizeExternalUrl,
  type HybridMediaCategory,
  type HybridMediaFileType,
} from '../utils/hybridMediaEngine';
import {
  deleteStorageObject,
  listMediaAssetsMetadata,
  saveExternalUrlAsset,
  uploadFileToStorage,
  verifyExternalFileUrl,
  type MediaAssetLibraryItem,
  type StorageUploadResult,
} from '../firebaseStorage';
import { MediaSourceBadge } from './HybridMediaSourceControl';

export interface UniversalFileUrlManagerProps {
  lang: Language;
  category: HybridMediaCategory;
  scopeId?: string;
  schoolId?: string;
  titleBn?: string;
  titleEn?: string;
  /** Restricts URL/upload validation to images only (JPG/PNG/WEBP). Default false (allows PDF/docs too). */
  requireImage?: boolean;
  /** Shows optional Firebase Storage upload tab. Default true (secondary/optional). */
  allowOptionalStorageUpload?: boolean;
  /** Current attached URL for preview/replace/remove. */
  currentUrl?: string;
  currentFileName?: string;
  /** Accepted file extensions for optional device upload. */
  accept?: string;
  onAttached: (result: StorageUploadResult) => void;
  onRemove?: () => void;
  testIdPrefix?: string;
  compact?: boolean;
}

/**
 * Universal File Management Component for PSMS (Firebase Spark Free Plan first).
 * - External HTTPS URL is ALWAYS the Primary & Recommended default option.
 * - Explains clearly that External URL saves Firebase Storage quota (0 KB upload).
 * - Optional Firebase Storage upload remains available as a secondary tab.
 * - Stores ONLY URL + metadata in Firestore (`media_assets`), never re-uploads external URLs,
 *   and never stores Base64 in Firestore/RTDB.
 */
export const UniversalFileUrlManager: React.FC<UniversalFileUrlManagerProps> = ({
  lang,
  category,
  scopeId,
  schoolId,
  titleBn,
  titleEn,
  requireImage = false,
  allowOptionalStorageUpload = true,
  currentUrl = '',
  currentFileName = '',
  accept,
  onAttached,
  onRemove,
  testIdPrefix = 'universal-file-mgr',
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'url' | 'storage'>('url');
  const [urlInput, setUrlInput] = useState(
    currentUrl && !currentUrl.startsWith('data:') ? currentUrl : ''
  );
  const [fileNameInput, setFileNameInput] = useState(currentFileName);
  const [sizeKbInput, setSizeKbInput] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const [showEmbedPreview, setShowEmbedPreview] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [status, setStatus] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
    normalizedUrl?: string;
    openUrl?: string;
    downloadUrl?: string;
    fileType?: HybridMediaFileType;
  } | null>(null);

  const acceptedTypes =
    accept ?? (requireImage ? 'image/jpeg,image/png,image/webp' : 'application/pdf,image/jpeg,image/png,image/webp');

  const liveValidation = urlInput.trim()
    ? validateAndNormalizeExternalUrl(urlInput, { category, requireImage })
    : null;
  const activePreviewUrl =
    liveValidation?.valid && liveValidation.normalizedUrl ? liveValidation.normalizedUrl : '';
  const detectedType: HybridMediaFileType =
    liveValidation?.fileType ?? (requireImage ? 'image' : 'unknown');
  const activePreviewMode = liveValidation?.previewMode ?? 'external_link';
  const activeOpenUrl = liveValidation?.openUrl || activePreviewUrl;
  const activeEmbedUrl = liveValidation?.previewUrl || '';
  const activeDownloadUrl = liveValidation?.downloadUrl || '';

  const handleCheckLink = async () => {
    setStatus(null);
    setPreviewFailed(false);
    const check = validateAndNormalizeExternalUrl(urlInput, { category, requireImage });
    if (!check.valid || !check.normalizedUrl) {
      setStatus({
        type: 'err',
        text: b(check.errorBn ?? 'অবৈধ HTTPS URL।', check.errorEn ?? 'Invalid HTTPS URL.', lang),
      });
      return;
    }
    setVerifying(true);
    try {
      const probe = await verifyExternalFileUrl(
        check.normalizedUrl,
        requireImage ? 'image' : check.fileType
      );
      const convNote = check.convertedFromShareLink
        ? b(
            ' (শেয়ার লিংক স্বয়ংক্রিয়ভাবে ডাইরেক্ট লিংকে রূপান্তর হয়েছে)',
            ' (share link auto-converted to direct link)',
            lang
          )
        : '';
      setStatus({
        type:
          probe.status === 'reachable'
            ? 'ok'
            : probe.status === 'broken'
              ? 'err'
              : 'warn',
        text: `${b(probe.noteBn, probe.noteEn, lang)}${convNote}`,
        normalizedUrl: check.normalizedUrl,
        openUrl: check.openUrl || check.normalizedUrl,
        downloadUrl: check.downloadUrl,
        fileType: check.fileType,
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveExternalUrl = async () => {
    setStatus(null);
    setSaving(true);
    try {
      const check = validateAndNormalizeExternalUrl(urlInput, { category, requireImage });
      if (!check.valid || !check.normalizedUrl) {
        setStatus({
          type: 'err',
          text: b(check.errorBn ?? 'অবৈধ HTTPS URL।', check.errorEn ?? 'Invalid HTTPS URL.', lang),
        });
        return;
      }
      const parsedSizeKb = Number(sizeKbInput);
      const sizeBytes =
        Number.isFinite(parsedSizeKb) && parsedSizeKb > 0
          ? Math.round(parsedSizeKb * 1024)
          : 0;
      const resolvedFileName =
        fileNameInput.trim() || extractFileNameFromUrl(check.normalizedUrl, `${category}_file`);

      const res = await saveExternalUrlAsset({
        url: check.normalizedUrl,
        category,
        scopeId,
        schoolId,
        fileName: resolvedFileName,
        sizeBytes,
        requireImage,
      });
      if (!res.ok || !res.url) {
        setStatus({
          type: 'err',
          text: b(
            res.errorBn ?? 'External URL যুক্ত করা যায়নি।',
            res.errorEn ?? 'Could not save External URL.',
            lang
          ),
        });
        return;
      }
      setStatus({
        type: res.cloudCommitted === false ? 'warn' : 'ok',
        text: b(
          res.cloudCommitted === false
            ? res.errorBn ?? 'লিংক যুক্ত হয়েছে (Firestore মেটাডেটা সিঙ্ক করতে ভেরিফায়েড লগইন প্রয়োজন)।'
            : check.isSharePageOnly
              ? 'External Share Link সফলভাবে সংরক্ষিত হয়েছে — সরাসরি প্রিভিউর বদলে "খুলুন" অপশন দেখাবে (0 KB Storage খরচ)।'
              : 'External URL সফলভাবে সংরক্ষিত হয়েছে — Firebase Storage-এ 0 KB খরচ হয়েছে!',
          res.cloudCommitted === false
            ? res.errorEn ?? 'Link attached (verified sign-in required to sync metadata to Firestore).'
            : check.isSharePageOnly
              ? 'External share link saved — will show "Open Link" option (0 KB Firebase Storage used).'
              : 'External URL saved successfully — 0 KB Firebase Storage used!',
          lang
        ),
        normalizedUrl: res.url,
        openUrl: check.openUrl || res.url,
        downloadUrl: check.downloadUrl,
        fileType: res.fileType,
      });
      onAttached(res);
    } finally {
      setSaving(false);
    }
  };

  const handleOptionalStorageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatus(null);
    setSaving(true);
    setUploadPct(10);
    try {
      const res = await uploadFileToStorage({
        file,
        category: category === 'certificates' ? 'documents' : category,
        scopeId,
        schoolId,
        onProgress: (pct) => setUploadPct(pct),
      });
      if (!res.ok || !res.url) {
        setStatus({
          type: 'err',
          text: b(
            res.errorBn ??
              'Firebase Storage আপলোড ব্যর্থ হয়েছে — বিনামূল্যে "External URL" ট্যাব ব্যবহার করুন।',
            res.errorEn ??
              'Firebase Storage upload failed — switch to "External URL" tab for free.',
            lang
          ),
        });
        if (res.recommendExternalUrl) {
          setMode('url');
        }
        return;
      }
      setUrlInput(res.url);
      setFileNameInput(file.name);
      setStatus({
        type: res.cloudCommitted === false ? 'warn' : 'ok',
        text: b(
          'Firebase Storage-এ ফাইল আপলোড সম্পন্ন হয়েছে।',
          'File uploaded to Firebase Storage successfully.',
          lang
        ),
        normalizedUrl: res.url,
        fileType: res.fileType,
      });
      onAttached(res);
    } finally {
      setSaving(false);
      setUploadPct(0);
    }
  };

  const safeCurrentUrl = isSafeExternalHttpUrl(currentUrl) ? currentUrl : '';

  return (
    <div
      data-testid={`${testIdPrefix}-container`}
      className={`rounded-2xl border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/35 dark:bg-emerald-950/15 ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      {/* Header + Mode Switcher (External URL ALWAYS first & recommended) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {titleBn || titleEn
                ? b(titleBn ?? titleEn ?? '', titleEn ?? titleBn ?? '', lang)
                : b('ফাইল / ছবি সংযুক্তি ব্যবস্থাপনা', 'File & Media Attachment Manager', lang)}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold">
              <Sparkles className="w-2.5 h-2.5" />
              {b('Recommended · Free Plan', 'Recommended · Free Plan', lang)}
            </span>
          </div>
          <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300/90 mt-0.5">
            {b(
              'External HTTPS URL ব্যবহার করলে Firebase Storage-এ ফাইল আপলোড হয় না — Storage খরচ শূন্য (0 KB) থাকে।',
              'Using an External HTTPS URL skips Firebase Storage upload — keeping Storage usage at 0 KB on the Free Plan.',
              lang
            )}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 shrink-0">
          <button
            type="button"
            data-testid={`${testIdPrefix}-tab-url`}
            onClick={() => setMode('url')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
              mode === 'url'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{b('External URL (প্রস্তাবিত)', 'External URL (Recommended)', lang)}</span>
          </button>
          {allowOptionalStorageUpload && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-tab-storage`}
              onClick={() => setMode('storage')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                mode === 'storage'
                  ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{b('Storage (ঐচ্ছিক)', 'Storage (Optional)', lang)}</span>
            </button>
          )}
        </div>
      </div>

      {mode === 'url' ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className={compact ? 'sm:col-span-12' : 'sm:col-span-7'}>
              <input
                type="url"
                value={urlInput}
                data-testid={`${testIdPrefix}-url-input`}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setPreviewFailed(false);
                  setShowEmbedPreview(false);
                  if (status) setStatus(null);
                }}
                placeholder={b(
                  requireImage
                    ? 'https://... (Google Drive ফাইল, Cloudinary, ImgBB, i.imgur.com, GitHub ছবির লিংক)'
                    : 'https://... (Google Drive, Google Photos, Dropbox, OneDrive, Imgur, GitHub লিংক)',
                  requireImage
                    ? 'https://... (Direct image, Google Drive file, Cloudinary, ImgBB, i.imgur.com, GitHub)'
                    : 'https://... (Google Drive, Google Photos, Dropbox, OneDrive, Imgur, GitHub share link)',
                  lang
                )}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
            {!compact && (
              <>
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={fileNameInput}
                    onChange={(e) => setFileNameInput(e.target.value)}
                    placeholder={b('ফাইলের নাম (ঐচ্ছিক)', 'File name (optional)', lang)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min={0}
                    max={20480}
                    value={sizeKbInput}
                    onChange={(e) => setSizeKbInput(e.target.value)}
                    placeholder={b('KB (ঐচ্ছিক)', 'Size KB', lang)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              {b(
                'HTTPS · Google Drive, Google Photos, Dropbox, OneDrive, Imgur, Cloudinary, ImgBB, GitHub সমর্থিত · ফাইল স্বয়ংক্রিয়ভাবে Public করা হয় না',
                'HTTPS only · Google Drive, Google Photos, Dropbox, OneDrive, Imgur, Cloudinary, ImgBB & GitHub · Never auto-publicized',
                lang
              )}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {urlInput.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setUrlInput('');
                    setFileNameInput('');
                    setSizeKbInput('');
                    setStatus(null);
                    setPreviewFailed(false);
                    setShowEmbedPreview(false);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {b('মুছুন', 'Clear', lang)}
                </button>
              )}
              <button
                type="button"
                disabled={verifying || saving || !urlInput.trim()}
                data-testid={`${testIdPrefix}-verify-btn`}
                onClick={() => void handleCheckLink()}
                className="h-8 px-3 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {verifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{b('লিংক যাচাই', 'Check Link', lang)}</span>
              </button>
              <button
                type="button"
                disabled={saving || !urlInput.trim()}
                data-testid={`${testIdPrefix}-save-btn`}
                onClick={() => void handleSaveExternalUrl()}
                className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
                <span>{b('External URL সংরক্ষণ', 'Save External URL', lang)}</span>
              </button>
              {onRemove && currentUrl && (
                <button
                  type="button"
                  onClick={onRemove}
                  className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{b('সরান', 'Remove', lang)}</span>
                </button>
              )}
            </div>
          </div>

          {/* Instant Validation Warning for Invalid / Non-Direct Image URLs */}
          {liveValidation && !liveValidation.valid && !status && (
            <div
              role="alert"
              data-testid={`${testIdPrefix}-inline-error`}
              className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{b(liveValidation.errorBn ?? 'অবৈধ URL।', liveValidation.errorEn ?? 'Invalid URL.', lang)}</span>
            </div>
          )}

          {/* Live Smart Preview (Direct Image / Embeddable Cloud Preview / Honest External Link Card) */}
          {activePreviewUrl && (
            <div
              data-testid={`${testIdPrefix}-preview`}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {activePreviewMode === 'direct_image' && detectedType === 'image' && !previewFailed ? (
                    <img
                      src={activePreviewUrl}
                      alt={fileNameInput || 'Preview'}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewFailed(true)}
                      className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      {activePreviewMode === 'external_link' ? (
                        <Link2 className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                      ) : detectedType === 'pdf' ? (
                        <FileText className="w-6 h-6 text-rose-600 dark:text-rose-400" />
                      ) : previewFailed ? (
                        <Lock className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 space-y-0.5 text-[11px]">
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                      <span className="truncate">
                        {fileNameInput.trim() ||
                          extractFileNameFromUrl(activeOpenUrl || activePreviewUrl, `${category}_file`)}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                        {liveValidation?.isSharePageOnly ? 'External Link' : detectedType}
                      </span>
                      {liveValidation?.provider && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {b(
                            getProviderLabel(liveValidation.provider).bn,
                            getProviderLabel(liveValidation.provider).en,
                            lang
                          )}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {previewFailed
                        ? b(
                            'প্রিভিউ লোড হয়নি — ফাইলটি প্রাইভেট/পারমিশন-নিয়ন্ত্রিত হতে পারে বা সরাসরি Image URL নয়। "খুলুন" বাটনে দেখুন।',
                            'Preview could not load — the file may be private/permission-restricted or not a direct image URL. Click "Open" to inspect.',
                            lang
                          )
                        : activePreviewMode === 'external_link'
                          ? b(
                              'সরাসরি প্রিভিউ সমর্থিত নয় — External Link হিসেবে সংরক্ষিত হবে।',
                              'Direct inline preview unavailable — saved as an External Link with Open Link action.',
                              lang
                            )
                          : b(
                              `${liveValidation?.provider ? getProviderLabel(liveValidation.provider).bn : 'External'} · Firebase Storage-এ পুনরায় আপলোড হবে না`,
                              `${liveValidation?.provider ? getProviderLabel(liveValidation.provider).en : 'External'} · Will NOT be re-uploaded to Firebase Storage`,
                              lang
                            )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {activeEmbedUrl && isSafeExternalHttpUrl(activeEmbedUrl) && (
                    <button
                      type="button"
                      onClick={() => setShowEmbedPreview((v) => !v)}
                      className="h-8 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showEmbedPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showEmbedPreview ? b('লুকান', 'Hide', lang) : b('প্রিভিউ', 'Preview', lang)}</span>
                    </button>
                  )}
                  <a
                    href={activeOpenUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{b('খুলুন', 'Open', lang)}</span>
                  </a>
                  {activeDownloadUrl && isSafeExternalHttpUrl(activeDownloadUrl) && (
                    <a
                      href={activeDownloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{b('ডাউনলোড', 'Download', lang)}</span>
                    </a>
                  )}
                </div>
              </div>

              {liveValidation?.permissionHintBn && (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 px-2.5 py-1.5 flex items-start gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                  <Lock className="w-3 h-3 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>{b(liveValidation.permissionHintBn, liveValidation.permissionHintEn ?? '', lang)}</span>
                </div>
              )}

              {showEmbedPreview && activeEmbedUrl && isSafeExternalHttpUrl(activeEmbedUrl) && (
                <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <iframe
                    src={activeEmbedUrl}
                    title={fileNameInput || 'External document preview'}
                    sandbox="allow-scripts allow-same-origin allow-popups"
                    referrerPolicy="no-referrer"
                    className="w-full h-64 border-0"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-xs">
            <div className="font-bold text-slate-800 dark:text-slate-100">
              {b(
                'ঐচ্ছিক: ডিভাইস থেকে Firebase Storage-এ আপলোড',
                'Optional: Upload from device to Firebase Storage',
                lang
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {b(
                'Firebase Spark (Free) প্ল্যানে Storage Bucket না থাকলে আপলোড ব্যর্থ হবে — কোনো পেইড বিলিং চালু করা হবে না। তখন "External URL" ট্যাব ব্যবহার করুন।',
                'If the Storage bucket is unavailable on Spark Free Plan, upload will gracefully advise switching to "External URL". No paid billing is ever activated.',
                lang
              )}
            </p>
          </div>
          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptedTypes}
              className="hidden"
              onChange={(e) => void handleOptionalStorageUpload(e)}
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {saving
                  ? `${uploadPct}%`
                  : b('ফাইল নির্বাচন করুন', 'Choose File', lang)}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Existing Saved File Bar */}
      {!activePreviewUrl && safeCurrentUrl && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            {requireImage ? (
              <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            )}
            <span className="truncate font-medium text-slate-700 dark:text-slate-200">
              {currentFileName || extractFileNameFromUrl(safeCurrentUrl, 'saved_file')}
            </span>
            <MediaSourceBadge url={safeCurrentUrl} lang={lang} />
          </div>
          <a
            href={safeCurrentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-700 dark:text-blue-300 font-semibold inline-flex items-center gap-1 underline shrink-0"
          >
            <ExternalLink className="w-3 h-3" />
            <span>{b('খুলুন', 'Open', lang)}</span>
          </a>
        </div>
      )}

      {status && (
        <div
          role={status.type === 'err' ? 'alert' : 'status'}
          data-testid={`${testIdPrefix}-status`}
          className={`flex flex-wrap items-start justify-between gap-2 p-2.5 rounded-lg text-[11px] font-medium border ${
            status.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : status.type === 'warn'
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          <div className="flex items-start gap-1.5 min-w-0">
            {status.type === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            )}
            <span className="break-words">{status.text}</span>
          </div>
          {(status.openUrl || status.normalizedUrl) && isSafeExternalHttpUrl(status.openUrl || status.normalizedUrl) && (
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={status.openUrl || status.normalizedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline font-semibold shrink-0"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{b('ফাইল খুলুন', 'Open Link', lang)}</span>
              </a>
              {status.downloadUrl && isSafeExternalHttpUrl(status.downloadUrl) && (
                <a
                  href={status.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline font-semibold shrink-0"
                >
                  <Download className="w-3 h-3" />
                  <span>{b('ডাউনলোড', 'Download', lang)}</span>
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface UniversalExternalFileLibraryProps {
  lang: Language;
  schoolId?: string;
  category?: HybridMediaCategory;
  titleBn?: string;
  titleEn?: string;
  refreshTick?: number;
  allowDelete?: boolean;
  onToast?: (msg: string) => void;
}

/**
 * Reusable Firestore `media_assets` External URL & Optional Storage Library.
 * Displays File Name, Type, Provider, Owner/School ID, Optional Size, Date,
 * Broken Link check, Open button, and Remove button.
 */
export const UniversalExternalFileLibrary: React.FC<UniversalExternalFileLibraryProps> = ({
  lang,
  schoolId,
  category,
  titleBn = 'সংরক্ষিত ফাইল ও External URL লাইব্রেরি',
  titleEn = 'Saved Files & External URL Library',
  refreshTick = 0,
  allowDelete = true,
  onToast,
}) => {
  const [items, setItems] = useState<MediaAssetLibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [brokenImgIds, setBrokenImgIds] = useState<Record<string, boolean>>({});
  const [linkHealth, setLinkHealth] = useState<Record<string, 'reachable' | 'restricted' | 'broken' | 'cors_unverified'>>({});

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listMediaAssetsMetadata({ schoolId, category, maxItems: 60 });
      setItems(list);
    } finally {
      setLoading(false);
    }
  }, [schoolId, category]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary, refreshTick]);

  const handleVerifyItem = async (item: MediaAssetLibraryItem) => {
    setCheckingId(item.assetId);
    try {
      const res = await verifyExternalFileUrl(item.url, item.fileType);
      setLinkHealth((prev) => ({ ...prev, [item.assetId]: res.status }));
      onToast?.(b(res.noteBn, res.noteEn, lang));
    } finally {
      setCheckingId(null);
    }
  };

  const handleDeleteItem = async (item: MediaAssetLibraryItem) => {
    const ok = await deleteStorageObject(item.assetId, {
      storageSource: item.storageSource,
      storagePath: item.storagePath,
    });
    if (ok) {
      setItems((prev) => prev.filter((x) => x.assetId !== item.assetId));
      onToast?.(
        b(`${item.fileName} তালিকা থেকে সরানো হয়েছে।`, `${item.fileName} removed from library.`, lang)
      );
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">
            {b(titleBn, titleEn, lang)} ({items.length})
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadLibrary()}
          disabled={loading}
          className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>{b('রিফ্রেশ', 'Refresh', lang)}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {b(
            'এখনও কোনো ফাইল বা External URL সংরক্ষিত হয়নি। উপরের ফর্ম থেকে HTTPS লিংক যুক্ত করুন।',
            'No files or External URLs saved yet. Attach an HTTPS link above.',
            lang
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[340px] overflow-y-auto">
          {items.map((item) => {
            const safeUrl = isSafeExternalHttpUrl(item.url) ? item.url : '';
            const pres = resolveExternalUrlPresentation(item.url, {
              category: item.category,
              fileType: item.fileType,
            });
            const health = linkHealth[item.assetId];
            const showThumb =
              pres.previewMode === 'direct_image' &&
              pres.fileType === 'image' &&
              safeUrl &&
              !brokenImgIds[item.assetId];
            const isPreviewOpen = previewingId === item.assetId;
            return (
              <div
                key={item.assetId}
                className="px-4 py-2.5 space-y-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {showThumb ? (
                      <img
                        src={safeUrl}
                        alt={item.fileName}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImgIds((prev) => ({ ...prev, [item.assetId]: true }))
                        }
                        className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        {pres.previewMode === 'external_link' ? (
                          <Link2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{item.fileName}</span>
                        <MediaSourceBadge url={item.url} lang={lang} />
                        {pres.isSharePageOnly && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                            {b('External Link', 'External Link', lang)}
                          </span>
                        )}
                        {health === 'reachable' && (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            ✓ OK
                          </span>
                        )}
                        {health === 'restricted' && (
                          <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            {b('পারমিশন প্রয়োজন', 'Permission Required', lang)}
                          </span>
                        )}
                        {health === 'broken' && (
                          <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            ⚠ Broken
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {item.category} · {pres.isSharePageOnly ? 'LINK' : item.fileType.toUpperCase()} · {formatOptionalFileSize(item.sizeBytes)}
                        {item.schoolId ? ` · School: ${item.schoolId}` : ''} ·{' '}
                        {item.updatedAtIso.slice(0, 10)}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {pres.previewUrl && isSafeExternalHttpUrl(pres.previewUrl) && (
                      <button
                        type="button"
                        onClick={() => setPreviewingId(isPreviewOpen ? null : item.assetId)}
                        className="h-7 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isPreviewOpen ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>{isPreviewOpen ? b('লুকান', 'Hide', lang) : b('প্রিভিউ', 'Preview', lang)}</span>
                      </button>
                    )}
                    {pres.openUrl && isSafeExternalHttpUrl(pres.openUrl) && (
                      <a
                        href={pres.openUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-7 px-2.5 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{b('খুলুন', 'Open', lang)}</span>
                      </a>
                    )}
                    {pres.downloadUrl && isSafeExternalHttpUrl(pres.downloadUrl) && (
                      <a
                        href={pres.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-7 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1"
                        title={b('ডাউনলোড', 'Download', lang)}
                      >
                        <Download className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={checkingId === item.assetId}
                      onClick={() => void handleVerifyItem(item)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                    >
                      {checkingId === item.assetId ? '...' : b('যাচাই', 'Check', lang)}
                    </button>
                    {allowDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item)}
                        className="h-7 px-2 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 cursor-pointer"
                        aria-label="Delete metadata"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                {isPreviewOpen && pres.previewUrl && isSafeExternalHttpUrl(pres.previewUrl) && (
                  <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                    <iframe
                      src={pres.previewUrl}
                      title={item.fileName}
                      sandbox="allow-scripts allow-same-origin allow-popups"
                      referrerPolicy="no-referrer"
                      className="w-full h-64 border-0"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

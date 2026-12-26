import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import {
  detectStorageSourceFromUrl,
  getProviderLabel,
  validateAndNormalizeExternalUrl,
  type HybridMediaCategory,
} from '../utils/hybridMediaEngine';
import {
  saveExternalUrlAsset,
  verifyExternalImageUrl,
  type StorageUploadResult,
} from '../firebaseStorage';

export interface MediaSourceBadgeProps {
  url?: string | null;
  lang: Language;
  className?: string;
}

/**
 * Cleanly identifies whether a displayed image/document comes from
 * Firebase Storage, an External HTTPS URL provider, or a legacy inline asset.
 */
export const MediaSourceBadge: React.FC<MediaSourceBadgeProps> = ({
  url,
  lang,
  className = '',
}) => {
  const source = detectStorageSourceFromUrl(url);
  if (source === 'none') return null;

  if (source === 'firebase_storage') {
    return (
      <span
        data-testid="media-source-badge-firebase"
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[10px] font-bold ${className}`}
      >
        <CloudUpload className="w-3 h-3" />
        <span>{b('Firebase Storage', 'Firebase Storage', lang)}</span>
      </span>
    );
  }

  if (source === 'inline_legacy') {
    return (
      <span
        data-testid="media-source-badge-legacy"
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px] font-bold ${className}`}
      >
        <AlertCircle className="w-3 h-3" />
        <span>{b('পুরাতন লোকাল/ইনলাইন', 'Legacy Local/Inline', lang)}</span>
      </span>
    );
  }

  let providerLabel = b('এক্সটার্নাল URL', 'External URL', lang);
  try {
    const parsed = new URL(String(url).trim());
    const check = validateAndNormalizeExternalUrl(parsed.toString());
    if (check.provider) {
      const labels = getProviderLabel(check.provider);
      providerLabel = b(`লিংক · ${labels.bn}`, `External · ${labels.en}`, lang);
    }
  } catch {
    // fallback label
  }

  return (
    <span
      data-testid="media-source-badge-external"
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold ${className}`}
    >
      <Globe className="w-3 h-3" />
      <span>{providerLabel}</span>
    </span>
  );
};

export interface ExternalUrlAttachFormProps {
  lang: Language;
  category: HybridMediaCategory;
  scopeId?: string;
  schoolId?: string;
  requireImage?: boolean;
  initialUrl?: string;
  placeholderBn?: string;
  placeholderEn?: string;
  onAttached: (result: StorageUploadResult) => void;
  testIdPrefix?: string;
}

/**
 * Reusable zero-cost External HTTPS URL attachment form.
 * Supports Google Drive share links, Cloudinary, ImgBB, GitHub Raw, Dropbox, Firebase Hosting, etc.
 * Validates, verifies reachability, shows live preview, and stores ONLY metadata (never re-uploads).
 */
export const ExternalUrlAttachForm: React.FC<ExternalUrlAttachFormProps> = ({
  lang,
  category,
  scopeId,
  schoolId,
  requireImage = true,
  initialUrl = '',
  placeholderBn = 'https://res.cloudinary.com/... বা Google Drive / ImgBB শেয়ার লিংক',
  placeholderEn = 'https://res.cloudinary.com/... or Google Drive / ImgBB share link',
  onAttached,
  testIdPrefix = 'external-url',
}) => {
  const [urlInput, setUrlInput] = useState(
    initialUrl && !initialUrl.startsWith('data:') ? initialUrl : ''
  );
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [status, setStatus] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
    normalizedUrl?: string;
  } | null>(null);

  const liveValidation = urlInput.trim()
    ? validateAndNormalizeExternalUrl(urlInput, { category, requireImage })
    : null;
  const livePreviewUrl =
    requireImage &&
    liveValidation?.valid &&
    liveValidation.previewMode === 'direct_image' &&
    liveValidation.normalizedUrl
      ? liveValidation.normalizedUrl
      : '';

  const handleVerify = async () => {
    setStatus(null);
    setPreviewFailed(false);
    const check = validateAndNormalizeExternalUrl(urlInput, { category, requireImage });
    if (!check.valid || !check.normalizedUrl) {
      setStatus({
        type: 'err',
        text: b(check.errorBn ?? 'অবৈধ URL।', check.errorEn ?? 'Invalid URL.', lang),
      });
      return;
    }
    setVerifying(true);
    try {
      const reach = await verifyExternalImageUrl(check.normalizedUrl);
      const convNote = check.convertedFromShareLink
        ? b(' (শেয়ার লিংক স্বয়ংক্রিয়ভাবে ডাইরেক্ট লিংকে রূপান্তর হয়েছে)', ' (converted from share link)', lang)
        : '';
      setStatus({
        type: reach.reachable ? 'ok' : 'warn',
        text: `${b(reach.noteBn, reach.noteEn, lang)}${convNote}`,
        normalizedUrl: check.normalizedUrl,
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSave = async () => {
    setStatus(null);
    setSaving(true);
    try {
      const res = await saveExternalUrlAsset({
        url: urlInput,
        category,
        scopeId,
        schoolId,
        requireImage,
      });
      if (!res.ok || !res.url) {
        setStatus({
          type: 'err',
          text: b(
            res.errorBn ?? 'এক্সটার্নাল লিংক যুক্ত করা যায়নি।',
            res.errorEn ?? 'Could not attach external link.',
            lang
          ),
        });
        return;
      }
      setStatus({
        type: res.cloudCommitted === false ? 'warn' : 'ok',
        text: b(
          res.cloudCommitted === false
            ? res.errorBn ?? 'লিংক যুক্ত হয়েছে (ক্লাউড মেটাডেটা সিঙ্ক বাকি)।'
            : 'এক্সটার্নাল URL সফলভাবে যুক্ত হয়েছে (কোনো Storage MB খরচ হয়নি)।',
          res.cloudCommitted === false
            ? res.errorEn ?? 'External link attached (cloud metadata pending sign-in).'
            : 'External URL attached successfully (zero Storage bandwidth used).',
          lang
        ),
        normalizedUrl: res.url,
      });
      onAttached(res);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid={`${testIdPrefix}-form`}
      className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
          <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            {b(
              'এক্সটার্নাল HTTPS লিংক যুক্ত করুন (ফ্রি / কোনো Storage খরচ নেই)',
              'Attach External HTTPS URL (Free / Zero Storage Cost)',
              lang
            )}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="w-3 h-3" />
          {b('Drive · Photos · Dropbox · OneDrive · Imgur', 'Drive · Photos · Dropbox · OneDrive · Imgur', lang)}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="url"
          value={urlInput}
          data-testid={`${testIdPrefix}-input`}
          onChange={(e) => {
            setUrlInput(e.target.value);
            setPreviewFailed(false);
            if (status) setStatus(null);
          }}
          placeholder={b(placeholderBn, placeholderEn, lang)}
          className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          {urlInput.trim() && (
            <button
              type="button"
              onClick={() => {
                setUrlInput('');
                setStatus(null);
                setPreviewFailed(false);
              }}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {b('মুছুন', 'Clear', lang)}
            </button>
          )}
          <button
            type="button"
            disabled={verifying || saving || !urlInput.trim()}
            data-testid={`${testIdPrefix}-verify-btn`}
            onClick={() => void handleVerify()}
            className="h-9 px-3 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-200 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{b('যাচাই', 'Verify', lang)}</span>
          </button>
          <button
            type="button"
            disabled={saving || !urlInput.trim()}
            data-testid={`${testIdPrefix}-save-btn`}
            onClick={() => void handleSave()}
            className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
            <span>{b('লিংক যুক্ত করুন', 'Use URL', lang)}</span>
          </button>
        </div>
      </div>

      {livePreviewUrl && (
        <div
          data-testid={`${testIdPrefix}-preview`}
          className="flex items-center gap-3 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
        >
          {!previewFailed ? (
            <img
              src={livePreviewUrl}
              alt={b('Image URL প্রিভিউ', 'Image URL preview', lang)}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setPreviewFailed(true)}
              className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center text-[10px] text-amber-800 dark:text-amber-300 text-center px-1 shrink-0">
              {b('প্রিভিউ ব্যর্থ', 'Preview failed', lang)}
            </div>
          )}
          <div className="min-w-0 text-[11px] space-y-0.5">
            <div className="font-bold text-slate-800 dark:text-slate-100">
              {previewFailed
                ? b('এই লিংক থেকে ছবি লোড করা যায়নি (সরাসরি Image URL দিন)।', 'Could not load image from this URL (use a direct HTTPS image link).', lang)
                : b('লাইভ প্রিভিউ প্রস্তুত — Firebase Storage-এ পুনরায় আপলোড হবে না।', 'Live preview ready — will NOT be re-uploaded to Firebase Storage.', lang)}
            </div>
            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
              {livePreviewUrl}
            </div>
          </div>
        </div>
      )}

      {status && (
        <div
          role={status.type === 'err' ? 'alert' : 'status'}
          data-testid={`${testIdPrefix}-status`}
          className={`flex flex-wrap items-start justify-between gap-2 p-2 rounded-lg text-[11px] font-medium border ${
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
          {status.normalizedUrl && (
            <a
              href={status.normalizedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline font-semibold shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{b('খুলুন', 'Open', lang)}</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};

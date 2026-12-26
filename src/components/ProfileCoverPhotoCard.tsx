import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Crop,
  Image as ImageIcon,
  Link2,
  Loader2,
  Palette,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Language, Role } from '../types';
import { b } from '../i18n/translations';
import { validateImageFileCandidate } from '../utils/brandingAndMediaEngine';
import {
  deleteStorageObject,
  resolveSingletonAssetId,
  uploadDataUrlToStorage,
  uploadFileToStorage,
} from '../firebaseStorage';
import { ImageCropModal } from './ImageCropModal';
import { ExternalUrlAttachForm, MediaSourceBadge } from './HybridMediaSourceControl';

export type CoverFocusPosition = 'top' | 'center' | 'bottom';

export interface ProfileCoverPhotoCardProps {
  lang: Language;
  role: Role;
  displayName: string;
  actorId: string;
  schoolId?: string;
  profilePhotoUrl?: string;
  coverImageUrl?: string;
  canEdit: boolean;
  onChangeCoverPhoto?: (nextUrl: string) => void;
  onOpenPhotoEditor?: () => void;
  onToast?: (bn: string, en: string) => void;
  testId?: string;
}

const ROLE_LABELS: Partial<Record<Role, { bn: string; en: string }>> = {
  central_admin: { bn: 'সুপার অ্যাডমিন', en: 'Super Admin' },
  school_admin: { bn: 'স্কুল অ্যাডমিন', en: 'School Admin' },
  teacher: { bn: 'শিক্ষক', en: 'Teacher' },
  guardian: { bn: 'অভিভাবক', en: 'Parent / Guardian' },
};

const PERSONAL_COVER_PRESETS: Array<{ id: string; labelBn: string; labelEn: string; url: string }> = [
  {
    id: 'academic-blue',
    labelBn: 'একাডেমিক ব্লু ও জিওমেট্রি',
    labelEn: 'Academic Blue Geometry',
    url: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f2942"/><stop offset="55%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#0f766e"/></linearGradient></defs><rect width="1200" height="320" fill="url(#g)"/><circle cx="1020" cy="70" r="140" fill="#ffffff" fill-opacity="0.07"/><circle cx="180" cy="280" r="160" fill="#34d399" fill-opacity="0.12"/><path d="M0 240 Q300 180 600 230 T1200 200 L1200 320 L0 320 Z" fill="#0f172a" fill-opacity="0.22"/></svg>')}`,
  },
  {
    id: 'emerald-campus',
    labelBn: 'সবুজ ক্যাম্পাস হরাইজন',
    labelEn: 'Emerald Campus Horizon',
    url: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0.8"><stop offset="0%" stop-color="#064e3b"/><stop offset="50%" stop-color="#047857"/><stop offset="100%" stop-color="#0e7490"/></linearGradient></defs><rect width="1200" height="320" fill="url(#g)"/><polygon points="0,320 0,210 240,165 520,235 840,150 1200,220 1200,320" fill="#022c22" fill-opacity="0.35"/><circle cx="960" cy="80" r="65" fill="#fef08a" fill-opacity="0.16"/></svg>')}`,
  },
  {
    id: 'slate-minimal',
    labelBn: 'স্ল্যাট মিনিমাল নোটবুক',
    labelEn: 'Slate Minimal Lines',
    url: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#334155"/></linearGradient></defs><rect width="1200" height="320" fill="url(#g)"/><g stroke="#94a3b8" stroke-opacity="0.16" stroke-width="1.5"><line x1="0" y1="64" x2="1200" y2="64"/><line x1="0" y1="128" x2="1200" y2="128"/><line x1="0" y1="192" x2="1200" y2="192"/><line x1="0" y1="256" x2="1200" y2="256"/></g><circle cx="240" cy="110" r="90" fill="#38bdf8" fill-opacity="0.1"/><circle cx="980" cy="210" r="120" fill="#818cf8" fill-opacity="0.12"/></svg>')}`,
  },
  {
    id: 'sunrise-warm',
    labelBn: 'সোনালী সকাল (Warm Horizon)',
    labelEn: 'Golden Morning Horizon',
    url: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="55%" stop-color="#9a3412"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs><rect width="1200" height="320" fill="url(#g)"/><circle cx="620" cy="270" r="170" fill="#fde68a" fill-opacity="0.18"/><path d="M0 265 Q400 200 760 250 T1200 215 L1200 320 L0 320 Z" fill="#1e1b4b" fill-opacity="0.3"/></svg>')}`,
  },
];

function focusStorageKey(actorId: string): string {
  return `psms_cover_focus_v1_${(actorId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

export const ProfileCoverPhotoCard: React.FC<ProfileCoverPhotoCardProps> = ({
  lang,
  role,
  displayName,
  actorId,
  schoolId,
  profilePhotoUrl,
  coverImageUrl,
  canEdit,
  onChangeCoverPhoto,
  onOpenPhotoEditor,
  onToast,
  testId = 'profile-cover-photo-card',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [urlFormOpen, setUrlFormOpen] = useState(true);
  const [removedBackupUrl, setRemovedBackupUrl] = useState<string | null>(null);
  const [focusPos, setFocusPos] = useState<CoverFocusPosition>(() => {
    if (typeof window === 'undefined') return 'center';
    try {
      const saved = window.localStorage.getItem(focusStorageKey(actorId));
      return saved === 'top' || saved === 'bottom' || saved === 'center' ? saved : 'center';
    } catch {
      return 'center';
    }
  });

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const hasCover = Boolean(coverImageUrl && coverImageUrl.trim().length > 0);
  const roleLabel = ROLE_LABELS[role] ?? { bn: 'ব্যবহারকারী', en: 'User' };
  const objectPosClass =
    focusPos === 'top' ? 'object-top' : focusPos === 'bottom' ? 'object-bottom' : 'object-center';

  const handleSetFocusPos = (pos: CoverFocusPosition) => {
    setFocusPos(pos);
    try {
      window.localStorage.setItem(focusStorageKey(actorId), pos);
    } catch {
      // ignore
    }
  };

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit || !onChangeCoverPhoto) return;

    setErrorMsg('');
    const check = validateImageFileCandidate(file.type, file.size, 'profile_cover');
    if (!check.valid) {
      setErrorMsg(b(check.errorBn ?? 'অবৈধ ছবি।', check.errorEn ?? 'Invalid image.', lang));
      return;
    }

    setBusy(true);
    setProgress(10);
    try {
      const res = await uploadFileToStorage({
        file,
        category: 'profile_covers',
        scopeId: actorId,
        schoolId,
        onProgress: (pct) => setProgress(pct),
      });
      if (!res.ok || !res.url) {
        setErrorMsg(
          b(
            res.errorBn ?? 'কভার ফটো আপলোড করা যায়নি। আবার চেষ্টা করুন।',
            res.errorEn ?? 'Failed to upload cover photo. Please try again.',
            lang
          )
        );
        return;
      }

      setRemovedBackupUrl(null);
      onChangeCoverPhoto(res.url);
      onToast?.(
        res.storedIn === 'local_spark_cache' && res.errorBn
          ? 'কভার ফটো এই ডিভাইসে সংরক্ষিত হয়েছে (ক্লাউড সিঙ্ক পুনরায় চেষ্টা করুন)।'
          : 'আপনার প্রোফাইল কভার ফটো সফলভাবে সংরক্ষিত হয়েছে।',
        res.storedIn === 'local_spark_cache' && res.errorBn
          ? 'Cover photo saved locally on this device (retry cloud sync when signed in).'
          : 'Your profile cover photo has been saved.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        b(`কভার ফটো সংরক্ষণ ব্যর্থ হয়েছে: ${msg}`, `Cover photo upload failed: ${msg}`, lang)
      );
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const handleSaveCroppedDataUrl = async (dataUrl: string) => {
    if (!canEdit || !onChangeCoverPhoto || !dataUrl) return;
    setErrorMsg('');
    setBusy(true);
    setProgress(25);
    try {
      const res = await uploadDataUrlToStorage({
        dataUrl,
        category: 'profile_covers',
        scopeId: actorId,
        schoolId,
        onProgress: (pct) => setProgress(pct),
      });
      setRemovedBackupUrl(null);
      onChangeCoverPhoto(res.ok && res.url ? res.url : dataUrl);
      onToast?.(
        'ক্রপ করা কভার ফটো সফলভাবে সংরক্ষিত হয়েছে।',
        'Cropped cover photo saved successfully.'
      );
    } catch {
      onChangeCoverPhoto(dataUrl);
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const handleRemoveCover = async () => {
    if (!canEdit || !onChangeCoverPhoto) return;
    setErrorMsg('');
    const previousUrl = coverImageUrl || null;
    setBusy(true);
    try {
      const singletonId = resolveSingletonAssetId('profile_covers', actorId);
      await deleteStorageObject(singletonId).catch(() => {});
      onChangeCoverPhoto('');
      setConfirmRemove(false);
      if (previousUrl) {
        setRemovedBackupUrl(previousUrl);
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        undoTimerRef.current = setTimeout(() => setRemovedBackupUrl(null), 8000);
      }
      onToast?.(
        'আপনার প্রোফাইল কভার ফটো সরানো হয়েছে।',
        'Your profile cover photo has been removed.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        b(`কভার ফটো সরাতে সমস্যা হয়েছে: ${msg}`, `Could not remove cover photo: ${msg}`, lang)
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUndoRemove = () => {
    if (!removedBackupUrl || !onChangeCoverPhoto) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const restore = removedBackupUrl;
    setRemovedBackupUrl(null);
    void handleSaveCroppedDataUrl(restore);
  };

  return (
    <div
      data-testid={testId}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs"
    >
      {/* Separate Personal Cover Photo Banner */}
      <div className="relative h-36 sm:h-48 bg-gradient-to-br from-slate-800 via-blue-950 to-emerald-950 flex items-start justify-end p-3">
        {hasCover ? (
          <img
            src={coverImageUrl}
            alt={b(`${displayName} কভার ফটো`, `${displayName} cover photo`, lang)}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover ${objectPosClass} transition-all duration-300`}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="flex items-center gap-2 text-white/55 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-950/25">
              <ImageIcon className="w-4 h-4" />
              <span>
                {b('কোনো কভার ফটো সেট করা হয়নি', 'No cover photo set yet', lang)}
              </span>
            </div>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent pointer-events-none" />

        {canEdit && onChangeCoverPhoto && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              data-testid={`${testId}-file-input`}
              className="hidden"
              onChange={handleSelectFile}
            />
            <div className="relative z-10 flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={busy}
                data-testid={`${testId}-url-btn`}
                onClick={() => setUrlFormOpen((v) => !v)}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-800 border border-emerald-300/35 text-white text-[11px] font-semibold backdrop-blur-xs cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{b('লিংক', 'URL', lang)}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                data-testid={`${testId}-gallery-btn`}
                onClick={() => setGalleryOpen(true)}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 border border-white/20 text-white text-[11px] font-semibold backdrop-blur-xs cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{b('গ্যালারি', 'Presets', lang)}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                data-testid={`${testId}-crop-btn`}
                onClick={() => setCropOpen(true)}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 border border-white/20 text-white text-[11px] font-semibold backdrop-blur-xs cursor-pointer"
              >
                <Crop className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{b('ক্রপ', 'Crop', lang)}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                data-testid={`${testId}-upload-btn`}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-950/75 hover:bg-slate-900 border border-white/25 text-white text-[11px] font-semibold backdrop-blur-xs cursor-pointer disabled:opacity-60"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>
                  {busy
                    ? `${progress}%`
                    : hasCover
                      ? b('পরিবর্তন', 'Change', lang)
                      : b('কভার যোগ', 'Upload', lang)}
                </span>
              </button>
              {hasCover && !confirmRemove && (
                <button
                  type="button"
                  disabled={busy}
                  data-testid={`${testId}-remove-btn`}
                  onClick={() => setConfirmRemove(true)}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-red-950/80 hover:bg-red-700 border border-red-300/30 text-white text-[11px] font-semibold backdrop-blur-xs cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{b('সরান', 'Remove', lang)}</span>
                </button>
              )}
              {confirmRemove && (
                <div className="flex items-center gap-1 bg-slate-950/90 border border-red-400/50 rounded-lg px-2 py-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRemoveCover}
                    className="h-6 px-2 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {b('নিশ্চিত', 'Confirm', lang)}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmRemove(false)}
                    className="h-6 px-2 rounded bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {b('বাতিল', 'Cancel', lang)}
                  </button>
                </div>
              )}
            </div>

            {hasCover && (
              <div className="absolute bottom-2.5 right-3 z-10 inline-flex items-center gap-0.5 rounded-lg bg-slate-950/70 border border-white/20 p-0.5 text-[10px] text-white backdrop-blur-xs">
                {(['top', 'center', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => handleSetFocusPos(pos)}
                    className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors ${
                      focusPos === pos ? 'bg-emerald-600 text-white' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {pos === 'top'
                      ? b('উপরে', 'Top', lang)
                      : pos === 'bottom'
                        ? b('নিচে', 'Bottom', lang)
                        : b('মাঝে', 'Center', lang)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Undo remove banner */}
      {removedBackupUrl && (
        <div
          data-testid={`${testId}-undo-banner`}
          className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200"
        >
          <span>{b('কভার ফটো সরানো হয়েছে।', 'Cover photo removed.', lang)}</span>
          <button
            type="button"
            onClick={handleUndoRemove}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            {b('ফিরিয়ে আনুন (Undo)', 'Undo', lang)}
          </button>
        </div>
      )}

      {/* Profile Photo (Stored Separately from Cover Photo) + Identity */}
      <div className="px-4 sm:px-5 pb-4 pt-0 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-end gap-3.5 min-w-0">
          <div className="relative -mt-9 sm:-mt-11 shrink-0">
            {profilePhotoUrl ? (
              <img
                src={profilePhotoUrl}
                alt={displayName}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-18 h-18 sm:w-22 sm:h-22 rounded-2xl object-cover border-4 border-white dark:border-slate-900 shadow-md bg-slate-100 dark:bg-slate-800"
              />
            ) : (
              <div className="w-18 h-18 sm:w-22 sm:h-22 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xl sm:text-2xl border-4 border-white dark:border-slate-900 shadow-md">
                {(displayName || 'U').slice(0, 2)}
              </div>
            )}
            {canEdit && onOpenPhotoEditor && (
              <button
                type="button"
                onClick={onOpenPhotoEditor}
                aria-label={b('প্রোফাইল ছবি পরিবর্তন', 'Change Profile Photo', lang)}
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center border-2 border-white dark:border-slate-900 shadow cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="min-w-0 pb-1 pt-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {displayName}
            </h3>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {b('আইডি:', 'ID:', lang)} {actorId}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold">
                {b(roleLabel.bn, roleLabel.en, lang)}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {b('কভার ও প্রোফাইল ছবি আলাদা সংরক্ষিত', 'Separate cover & profile photo', lang)}
              </span>
              {hasCover && <MediaSourceBadge url={coverImageUrl} lang={lang} />}
            </div>
          </div>
        </div>

        {canEdit && onOpenPhotoEditor && (
          <button
            type="button"
            onClick={onOpenPhotoEditor}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{b('প্রোফাইল ছবি পরিবর্তন', 'Change Profile Photo', lang)}</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          data-testid={`${testId}-error`}
          className="mx-4 sm:mx-5 mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {canEdit && onChangeCoverPhoto && urlFormOpen && (
        <div className="px-4 sm:px-5 pb-3.5">
          <ExternalUrlAttachForm
            lang={lang}
            category="profile_covers"
            scopeId={actorId}
            schoolId={schoolId}
            requireImage
            initialUrl={coverImageUrl}
            testIdPrefix={`${testId}-external-url`}
            onAttached={(res) => {
              if (res.url) {
                setRemovedBackupUrl(null);
                onChangeCoverPhoto(res.url);
                setUrlFormOpen(false);
                onToast?.(
                  'এক্সটার্নাল URL থেকে কভার ফটো যুক্ত হয়েছে।',
                  'Cover photo linked from External URL.'
                );
              }
            }}
          />
        </div>
      )}

      {canEdit && (
        <div className="px-4 sm:px-5 pb-3.5 text-[11px] text-slate-500 dark:text-slate-400">
          {b(
            'অনুমোদিত ফরম্যাট: JPG, PNG, WEBP · সর্বোচ্চ ৫ MB। ক্রপ, ফোকাস পজিশন (উপরে/মাঝে/নিচে) এবং গ্যালারি প্রিসেট ব্যবহার করতে পারবেন।',
            'Allowed: JPG, PNG, WEBP · Max 5 MB. Supports cropping, focus position (Top/Center/Bottom), and clean preset covers.',
            lang
          )}
        </div>
      )}

      {/* Personal Cover Preset Gallery Modal */}
      {galleryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={b('ব্যক্তিগত কভার গ্যালারি', 'Personal Cover Presets', lang)}
          className="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Palette className="w-4 h-4 text-emerald-600" />
                {b('পছন্দের কভার প্রিসেট নির্বাচন করুন', 'Choose a Clean Cover Preset', lang)}
              </h4>
              <button
                type="button"
                aria-label={b('বন্ধ করুন', 'Close', lang)}
                onClick={() => setGalleryOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PERSONAL_COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setGalleryOpen(false);
                    onChangeCoverPhoto?.(preset.url);
                    onToast?.(
                      'কভার প্রিসেট প্রয়োগ করা হয়েছে।',
                      'Cover preset applied.'
                    );
                  }}
                  className="text-left rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 hover:border-emerald-500 transition-colors cursor-pointer group"
                >
                  <img
                    src={preset.url}
                    alt={preset.labelEn}
                    className="w-full h-24 object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="p-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {b(preset.labelBn, preset.labelEn, lang)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Crop & Reposition Modal */}
      <ImageCropModal
        isOpen={cropOpen}
        mode="banner"
        titleBn="ব্যক্তিগত কভার ফটো ক্রপ ও অবস্থান সমন্বয়"
        titleEn="Crop & Reposition Personal Cover Photo"
        currentImageUrl={coverImageUrl}
        onSave={(url) => void handleSaveCroppedDataUrl(url)}
        onRemove={hasCover ? () => void handleRemoveCover() : undefined}
        onClose={() => setCropOpen(false)}
      />
    </div>
  );
};

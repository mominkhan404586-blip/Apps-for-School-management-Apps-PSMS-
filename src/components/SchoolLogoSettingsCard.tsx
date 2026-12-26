import React, { useRef, useState } from 'react';
import { AlertCircle, Building2, Loader2, Trash2, Upload } from 'lucide-react';
import type { Language, SchoolRecord } from '../types';
import { b } from '../i18n/translations';
import { validateImageFileCandidate } from '../utils/brandingAndMediaEngine';
import {
  deleteStorageObject,
  resolveSingletonAssetId,
  uploadFileToStorage,
} from '../firebaseStorage';
import { SchoolLogoBadge } from './SchoolLogoBadge';
import { ExternalUrlAttachForm, MediaSourceBadge } from './HybridMediaSourceControl';

export interface SchoolLogoSettingsCardProps {
  lang: Language;
  school: SchoolRecord;
  canManage: boolean;
  onUpdateLogo: (schoolId: string, logoUrl: string) => void;
  onToast?: (bn: string, en: string) => void;
}

type LogoPreviewBg = 'light' | 'dark' | 'checker';

export const SchoolLogoSettingsCard: React.FC<SchoolLogoSettingsCardProps> = ({
  lang,
  school,
  canManage,
  onUpdateLogo,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [previewBg, setPreviewBg] = useState<LogoPreviewBg>('light');
  const [showUrlForm, setShowUrlForm] = useState(true);

  const hasCustomLogo = Boolean(school.logoUrl && school.logoUrl.trim().length > 0);

  const handleSelectLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canManage) return;

    setErrorMsg('');
    const check = validateImageFileCandidate(file.type, file.size, 'school_logo');
    if (!check.valid) {
      setErrorMsg(b(check.errorBn ?? 'অবৈধ লোগো।', check.errorEn ?? 'Invalid logo.', lang));
      return;
    }

    setBusy(true);
    setProgress(10);
    try {
      const res = await uploadFileToStorage({
        file,
        category: 'school_logos',
        scopeId: school.id,
        schoolId: school.id,
        onProgress: (pct) => setProgress(pct),
      });
      if (!res.ok || !res.url) {
        setErrorMsg(
          b(
            res.errorBn ?? 'বিদ্যালয়ের লোগো আপলোড করা যায়নি।',
            res.errorEn ?? 'Could not upload school logo.',
            lang
          )
        );
        return;
      }

      onUpdateLogo(school.id, res.url);
      onToast?.(
        res.storedIn === 'local_spark_cache' && res.errorBn
          ? 'বিদ্যালয়ের লোগো এই ডিভাইসে সংরক্ষিত হয়েছে (ক্লাউড সিঙ্ক পুনরায় চেষ্টা করুন)।'
          : 'বিদ্যালয়ের লোগো সফলভাবে সংরক্ষিত হয়েছে এবং ড্যাশবোর্ড ও প্রিন্টেড ডকুমেন্টে আপডেট হয়েছে।',
        res.storedIn === 'local_spark_cache' && res.errorBn
          ? 'School logo saved locally on this device (retry cloud sync when signed in).'
          : 'School logo saved and updated across Dashboard and printed documents.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        b(`লোগো সংরক্ষণ ব্যর্থ হয়েছে: ${msg}`, `Logo save failed: ${msg}`, lang)
      );
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const handleRemoveLogo = async () => {
    if (!canManage) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const singletonId = resolveSingletonAssetId('school_logos', school.id);
      await deleteStorageObject(singletonId).catch(() => {});
      onUpdateLogo(school.id, '');
      setConfirmRemove(false);
      onToast?.(
        'বিদ্যালয়ের লোগো সরানো হয়েছে। এখন ডিফল্ট বিদ্যালয় আইকন প্রদর্শিত হবে।',
        'School logo removed. A clean default school icon will be shown.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        b(`লোগো সরাতে সমস্যা হয়েছে: ${msg}`, `Failed to remove logo: ${msg}`, lang)
      );
    } finally {
      setBusy(false);
    }
  };

  const previewSurfaceClass =
    previewBg === 'dark'
      ? 'bg-slate-900 text-white border-slate-700'
      : previewBg === 'checker'
        ? 'bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] text-slate-900 border-slate-300'
        : 'bg-white text-slate-900 border-slate-200';

  return (
    <div
      data-testid="settings-school-logo-section"
      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            {b('বিদ্যালয়ের নিজস্ব লোগো (School Logo)', 'School Custom Logo', lang)}
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {b(
              'ড্যাশবোর্ড, নোটিশ, মার্কশিট, রেজাল্ট শিট, ID কার্ড, সনদপত্র ও প্রিন্টেড ডকুমেন্টে ব্যবহৃত হবে।',
              'Strictly scoped to this school across Dashboard, Notices, Marksheets, Result Sheets, ID Cards, and Certificates.',
              lang
            )}
          </p>
        </div>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          {school.schoolPublicId ?? school.code}
        </span>
      </div>

      {/* Main Upload / Preview Strip with Light / Dark / Checkerboard Transparency Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className={`p-2 rounded-xl border transition-colors ${previewSurfaceClass}`}>
            <SchoolLogoBadge
              school={school}
              expectedSchoolId={school.id}
              sizeClass="w-16 h-16"
              iconClass="w-7 h-7"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {b(school.nameBn, school.nameEn, lang)}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {hasCustomLogo
                  ? b('নিজস্ব লোগো সক্রিয় আছে', 'Custom logo is active', lang)
                  : b('কোনো কাস্টম লোগো নেই (ডিফল্ট আইকন)', 'No custom logo set (default icon)', lang)}
              </span>
              {hasCustomLogo && <MediaSourceBadge url={school.logoUrl} lang={lang} />}
            </div>
            <div className="flex items-center gap-1 pt-0.5">
              {(['light', 'dark', 'checker'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPreviewBg(mode)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                    previewBg === mode
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {mode === 'light'
                    ? b('সাদা', 'Light', lang)
                    : mode === 'dark'
                      ? b('ডার্ক', 'Dark', lang)
                      : b('স্বচ্ছ', 'Grid', lang)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              data-testid="settings-logo-file-input"
              className="hidden"
              onChange={handleSelectLogo}
            />
            <button
              type="button"
              disabled={busy}
              data-testid="settings-logo-external-url-toggle"
              onClick={() => setShowUrlForm((v) => !v)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <span>{showUrlForm ? b('External URL (প্রস্তাবিত)', 'External URL (Recommended)', lang) : b('External URL দিন', 'Use External URL', lang)}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              data-testid="settings-upload-logo-btn"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>
                {busy
                  ? `${progress}%`
                  : hasCustomLogo
                    ? b('Storage আপলোড (ঐচ্ছিক)', 'Storage Upload (Optional)', lang)
                    : b('Storage আপলোড (ঐচ্ছিক)', 'Upload (Optional)', lang)}
              </span>
            </button>

            {hasCustomLogo && !confirmRemove && (
              <button
                type="button"
                disabled={busy}
                data-testid="settings-remove-logo-btn"
                onClick={() => setConfirmRemove(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{b('সরান', 'Remove', lang)}</span>
              </button>
            )}

            {confirmRemove && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  data-testid="settings-confirm-remove-logo-btn"
                  onClick={handleRemoveLogo}
                  className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  {b('নিশ্চিত সরান', 'Confirm Remove', lang)}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmRemove(false)}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {b('বাতিল', 'Cancel', lang)}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {canManage && showUrlForm && (
        <ExternalUrlAttachForm
          lang={lang}
          category="school_logos"
          scopeId={school.id}
          schoolId={school.id}
          requireImage
          initialUrl={school.logoUrl}
          testIdPrefix="school-logo-external-url"
          onAttached={(res) => {
            if (res.url) {
              onUpdateLogo(school.id, res.url);
              setShowUrlForm(false);
              onToast?.(
                'এক্সটার্নাল URL থেকে বিদ্যালয়ের লোগো যুক্ত হয়েছে।',
                'School logo linked from External URL.'
              );
            }
          }}
        />
      )}

      {/* Live Letterhead / Certificate Header Preview */}
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-3.5 bg-white dark:bg-slate-950 relative overflow-hidden">
        {hasCustomLogo && (
          <img
            src={school.logoUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 w-20 h-20 object-contain opacity-[0.06]"
          />
        )}
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          {b('লাইভ লেটারহেড / সনদপত্র হেডার প্রিভিউ', 'Live Letterhead & Certificate Header Preview', lang)}
        </div>
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <SchoolLogoBadge
            school={school}
            expectedSchoolId={school.id}
            sizeClass="w-11 h-11"
            iconClass="w-5 h-5"
            printFriendly
          />
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {b(school.nameBn, school.nameEn, lang)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {school.fullAddress || b('বিদ্যালয়ের ঠিকানা', 'School Address', lang)} · EIIN: {school.eiin || '—'} · Code: {school.code}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          data-testid="settings-school-logo-error"
          className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};

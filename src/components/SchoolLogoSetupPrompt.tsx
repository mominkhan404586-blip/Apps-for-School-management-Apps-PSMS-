import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Building2, Link2, Loader2, Settings, Upload, X } from 'lucide-react';
import type { Language, Role, SchoolRecord } from '../types';
import { b } from '../i18n/translations';
import {
  buildLogoPromptDismissStorageKey,
  shouldShowOptionalLogoSetupPrompt,
  validateImageFileCandidate,
} from '../utils/brandingAndMediaEngine';
import { uploadFileToStorage } from '../firebaseStorage';
import { ExternalUrlAttachForm } from './HybridMediaSourceControl';

export interface SchoolLogoSetupPromptProps {
  lang: Language;
  role: Role;
  school: SchoolRecord | null | undefined;
  onSaveLogoUrl: (schoolId: string, logoUrl: string) => void;
  onOpenSettings?: () => void;
  onToast?: (bn: string, en: string) => void;
}

/**
 * Optional, skippable first-login prompt for School Admin when their school
 * does not have a custom logo set yet. Never blocks access to the dashboard.
 */
export const SchoolLogoSetupPrompt: React.FC<SchoolLogoSetupPromptProps> = ({
  lang,
  role,
  school,
  onSaveLogoUrl,
  onOpenSettings,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showUrlForm, setShowUrlForm] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!school?.id) {
      setDismissed(true);
      return;
    }
    try {
      const key = buildLogoPromptDismissStorageKey(school.id);
      setDismissed(window.localStorage.getItem(key) === '1');
    } catch {
      setDismissed(false);
    }
  }, [school?.id]);

  if (!shouldShowOptionalLogoSetupPrompt({ role, school, dismissed }) || !school) {
    return null;
  }

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(buildLogoPromptDismissStorageKey(school.id), '1');
    } catch {
      // ignore storage quota errors
    }
    setDismissed(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    const check = validateImageFileCandidate(file.type, file.size, 'school_logo');
    if (!check.valid) {
      setErrorMsg(b(check.errorBn ?? 'অবৈধ লোগো।', check.errorEn ?? 'Invalid logo.', lang));
      return;
    }

    setBusy(true);
    try {
      const res = await uploadFileToStorage({
        file,
        category: 'school_logos',
        scopeId: school.id,
        schoolId: school.id,
      });
      if (!res.ok || !res.url) {
        setErrorMsg(
          b(
            res.errorBn ?? 'লোগো আপলোড ব্যর্থ হয়েছে।',
            res.errorEn ?? 'Failed to upload logo.',
            lang
          )
        );
        return;
      }
      onSaveLogoUrl(school.id, res.url);
      handleDismiss();
      onToast?.(
        'বিদ্যালয়ের লোগো সফলভাবে সেট করা হয়েছে!',
        'School logo has been set successfully!'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        b(`লোগো আপলোড ব্যর্থ হয়েছে: ${msg}`, `Logo upload failed: ${msg}`, lang)
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-testid="school-logo-setup-prompt"
      className="rounded-2xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/35 p-4 flex flex-col gap-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('আপনার বিদ্যালয়ের লোগো সেট করুন (ঐচ্ছিক)', "Set your school's logo (Optional)", lang)}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              {b(
                'ড্যাশবোর্ড, নোটিশ, ফলাফল শিট, রিপোর্ট, সনদপত্র ও প্রিন্টেড ডকুমেন্টে আপনার বিদ্যালয়ের নিজস্ব লোগো দেখাবে। ডিভাইস থেকে আপলোড অথবা সরাসরি HTTPS Image URL ব্যবহার করতে পারেন।',
                'Your logo appears on dashboards, notices, result sheets, reports, and certificates. Upload from device or attach an HTTPS Image URL.',
                lang
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            data-testid="school-logo-prompt-url-toggle-btn"
            onClick={() => setShowUrlForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{b('Image URL (প্রস্তাবিত)', 'Image URL (Recommended)', lang)}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            data-testid="school-logo-prompt-upload-btn"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{b('Storage আপলোড (ঐচ্ছিক)', 'Upload (Optional)', lang)}</span>
          </button>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{b('সেটিংস', 'Settings', lang)}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="school-logo-prompt-skip-btn"
            onClick={handleDismiss}
            className="inline-flex items-center gap-1 h-9 px-3 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{b('পরে সেট করব', 'Skip for Now', lang)}</span>
          </button>
        </div>
      </div>

      {showUrlForm && (
        <ExternalUrlAttachForm
          lang={lang}
          category="school_logos"
          scopeId={school.id}
          schoolId={school.id}
          requireImage
          testIdPrefix="school-logo-prompt-url"
          onAttached={(res) => {
            if (res.ok && res.url) {
              onSaveLogoUrl(school.id, res.url);
              handleDismiss();
              onToast?.(
                'Image URL থেকে বিদ্যালয়ের লোগো যুক্ত হয়েছে!',
                'School logo linked from HTTPS Image URL!'
              );
            }
          }}
        />
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
};

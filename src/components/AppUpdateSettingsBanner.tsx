import React from 'react';
import {
  ArrowDownCircle,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import { formatUpdateTimestamp } from '../utils/appUpdateEngine';
import type { AppUpdateController } from '../hooks/useAppUpdate';

export interface AppUpdateSettingsBannerProps {
  lang: Language;
  appUpdate: AppUpdateController;
}

export const AppUpdateSettingsBanner: React.FC<AppUpdateSettingsBannerProps> = ({
  lang,
  appUpdate,
}) => {
  const {
    installedVersion,
    lastUpdatedAtIso,
    lastCheckedAtIso,
    remoteManifest,
    updateAvailable,
    versionHigher,
    isCapacitorNative,
    status,
    checkForUpdates,
    applyUpdateNow,
  } = appUpdate;

  const isChecking = status === 'checking';
  const isUpdating = status === 'updating';
  const isOffline = status === 'offline';

  const notes =
    lang === 'bn' ? remoteManifest?.notesBn ?? [] : remoteManifest?.notesEn ?? [];

  return (
    <section
      data-testid="settings-app-update-banner"
      className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
        updateAvailable
          ? 'bg-gradient-to-br from-emerald-50 via-teal-50/70 to-sky-50 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-sky-950/40 border-emerald-300 dark:border-emerald-700'
          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
              updateAvailable
                ? 'bg-emerald-600 text-white'
                : isOffline
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {updateAvailable ? (
              <ArrowDownCircle className="w-5 h-5" />
            ) : isOffline ? (
              <WifiOff className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {updateAvailable
                  ? b('নতুন অ্যাপ আপডেট পাওয়া গেছে!', 'New App Update Available!', lang)
                  : isOffline
                    ? b('অফলাইন মোড — আপডেট চেক স্থগিত', 'Offline Mode — Update Check Paused', lang)
                    : b('অ্যাপ আপ-টু-ডেট আছে', 'Your App Is Up to Date', lang)}
              </h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 tabular-nums">
                v{installedVersion}
              </span>
              {updateAvailable && remoteManifest && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-600 text-white tabular-nums">
                  <Sparkles className="w-3 h-3" />
                  v{remoteManifest.version}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {b('সর্বশেষ আপডেট:', 'Last Updated:', lang)}{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatUpdateTimestamp(lastUpdatedAtIso, lang)}
                  </strong>
                </span>
              </span>

              {updateAvailable && remoteManifest?.releasedAtIso && (
                <span className="inline-flex items-center gap-1 tabular-nums text-emerald-800 dark:text-emerald-300">
                  <ArrowDownCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {b('নতুন আপডেট এসেছে:', 'Update Released:', lang)}{' '}
                    <strong>{formatUpdateTimestamp(remoteManifest.releasedAtIso, lang)}</strong>
                  </span>
                </span>
              )}

              {!updateAvailable && lastCheckedAtIso && (
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {b('সর্বশেষ যাচাই:', 'Last checked:', lang)}{' '}
                  {formatUpdateTimestamp(lastCheckedAtIso, lang)}
                </span>
              )}
            </div>

            {updateAvailable && notes.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc list-inside">
                {notes.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 pt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {b(
                  'অ্যাপ আনইনস্টল না করেই ও আপনার লগইন/ডেটা অক্ষুণ্ণ রেখেই আপডেট হবে।',
                  'Updates in place without uninstalling — your login and saved data remain safe.',
                  lang
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {updateAvailable && (
            <button
              type="button"
              disabled={isUpdating}
              data-testid="settings-apply-update-btn"
              onClick={() => void applyUpdateNow()}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>
                {isUpdating
                  ? b('আপডেট হচ্ছে...', 'Updating...', lang)
                  : b('এখনই আপডেট করুন', 'Update Now', lang)}
              </span>
            </button>
          )}

          {updateAvailable && isCapacitorNative && versionHigher && remoteManifest?.apkUrl && (
            <a
              href={remoteManifest.apkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{b('নতুন APK আপডেট', 'Update APK', lang)}</span>
            </a>
          )}

          <button
            type="button"
            disabled={isChecking || isUpdating}
            data-testid="settings-check-update-btn"
            onClick={() => void checkForUpdates()}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>
              {isChecking
                ? b('চেক হচ্ছে...', 'Checking...', lang)
                : b('আপডেট চেক করুন', 'Check for Updates', lang)}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};

import React, { useMemo } from 'react';
import { ArrowRight, Database } from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import {
  getSchoolBackupReminderStatus,
  readLastSchoolBackupMeta,
} from '../utils/schoolBackupAndExport';

export interface SchoolBackupReminderBannerProps {
  lang: Language;
  schoolId: string;
  onOpenBackupTab: () => void;
}

export const SchoolBackupReminderBanner: React.FC<SchoolBackupReminderBannerProps> = ({
  lang,
  schoolId,
  onOpenBackupTab,
}) => {
  const status = useMemo(() => {
    const meta = readLastSchoolBackupMeta(schoolId);
    return getSchoolBackupReminderStatus(meta);
  }, [schoolId]);

  if (!status.isDue) return null;

  return (
    <div
      data-testid="weekly-backup-reminder-banner"
      className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100 text-xs"
    >
      <div className="flex items-start sm:items-center gap-2.5">
        <Database className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
        <p className="leading-snug">
          {status.reason === 'never'
            ? b(
                'সাপ্তাহিক ব্যাকআপ রিমাইন্ডার: এখনো আপনার বিদ্যালয়ের ফ্রি JSON ব্যাকআপ ডাউনলোড করা হয়নি। নিরাপদ রাখতে সপ্তাহে একবার সংরক্ষণ করুন।',
                'Weekly backup reminder: no free JSON backup has been downloaded yet for your school. Save one copy weekly for safety.',
                lang
              )
            : b(
                `সাপ্তাহিক ব্যাকআপ রিমাইন্ডার: সর্বশেষ ব্যাকআপ নেওয়ার পর ${status.daysSinceBackup} দিন পেরিয়ে গেছে। নতুন কপি সংরক্ষণ করুন।`,
                `Weekly backup reminder: ${status.daysSinceBackup} days since your last local JSON backup. Save a fresh copy now.`,
                lang
              )}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpenBackupTab}
        className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0 cursor-pointer"
      >
        <span>{b('ব্যাকআপ নিন', 'Go to Backup', lang)}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

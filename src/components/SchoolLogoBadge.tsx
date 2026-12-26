import React, { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import type { SchoolRecord } from '../types';
import { resolveSchoolLogoUrl } from '../utils/brandingAndMediaEngine';

export interface SchoolLogoBadgeProps {
  school?: Pick<SchoolRecord, 'id' | 'nameBn' | 'nameEn' | 'logoUrl'> | null;
  expectedSchoolId?: string;
  sizeClass?: string;
  roundedClass?: string;
  iconClass?: string;
  className?: string;
  printFriendly?: boolean;
}

/**
 * Strictly school-scoped custom logo badge.
 * Displays the school's uploaded logoUrl ONLY for the matching school.id,
 * falling back to a clean default school icon when no custom logo is configured.
 */
export const SchoolLogoBadge: React.FC<SchoolLogoBadgeProps> = ({
  school,
  expectedSchoolId,
  sizeClass = 'w-11 h-11',
  roundedClass = 'rounded-xl',
  iconClass = 'w-5 h-5',
  className = '',
  printFriendly = false,
}) => {
  const logoUrl = resolveSchoolLogoUrl(school, expectedSchoolId);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl, school?.id]);

  const altText = school?.nameEn || school?.nameBn || 'School Logo';

  if (logoUrl && !imgFailed) {
    return (
      <div
        data-testid="school-logo-badge-custom"
        className={`${sizeClass} ${roundedClass} ${
          printFriendly
            ? 'bg-white border border-slate-300'
            : 'bg-white/95 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 shadow-xs'
        } flex items-center justify-center overflow-hidden shrink-0 p-1 ${className}`}
      >
        <img
          src={logoUrl}
          alt={altText}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      data-testid="school-logo-badge-default"
      aria-label={altText}
      className={`${sizeClass} ${roundedClass} ${
        printFriendly
          ? 'bg-slate-100 border border-slate-400 text-slate-700'
          : 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
      } flex items-center justify-center shrink-0 ${className}`}
    >
      <Building2 className={iconClass} />
    </div>
  );
};

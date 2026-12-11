import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { Language } from '../types';
import { b } from '../i18n/translations';
import { getContextualHelpGuide } from '../utils/onboardingEngine';

interface ContextualHelpButtonProps {
  topicId: string;
  lang: Language;
  className?: string;
}

export const ContextualHelpButton: React.FC<ContextualHelpButtonProps> = ({
  topicId,
  lang,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const guide = getContextualHelpGuide(topicId);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!guide) return null;

  const rules = lang === 'en' ? guide.rulesEn : guide.rulesBn;

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={b(`${guide.titleBn} নির্দেশিকা`, `${guide.titleEn} Help`, lang)}
        aria-expanded={open}
        data-testid={`contextual-help-btn-${topicId}`}
        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 inline-flex items-center justify-center transition-colors cursor-pointer"
        title={b('দ্রুত সহায়তা ও নির্দেশিকা', 'Quick Help & Guide', lang)}
      >
        <HelpCircle className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={b(guide.titleBn, guide.titleEn, lang)}
          data-testid={`contextual-help-popover-${topicId}`}
          className="absolute right-0 top-9 z-40 w-72 sm:w-80 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-4 text-left"
        >
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h5 className="text-xs font-extrabold text-slate-900 dark:text-white">
                {b(guide.titleBn, guide.titleEn, lang)}
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                {b(guide.summaryBn, guide.summaryEn, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={b('বন্ধ করুন', 'Close', lang)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ul className="mt-2.5 space-y-1.5 text-[11px] text-slate-700 dark:text-slate-200">
            {rules.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-0.5 w-4 h-4 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] inline-flex items-center justify-center shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  HelpCircle,
  Home,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Rocket,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { Language, Role } from '../types';
import { b } from '../i18n/translations';
import {
  getTutorialsForRole,
  type TutorialStepDefinition,
} from '../utils/onboardingEngine';

const STEP_ICONS: Record<TutorialStepDefinition['iconKey'], React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  schools: Building2,
  approval: ShieldCheck,
  admin: UserCheck,
  teachers: Users,
  parents: Users,
  students: GraduationCap,
  classes: Home,
  attendance: Clock,
  exams: Award,
  routine: CalendarDays,
  notices: Megaphone,
  reports: TrendingUp,
  settings: Settings,
  security: Shield,
  teaching: BookOpen,
  homework: ClipboardCheck,
  messages: MessageSquare,
  child: GraduationCap,
};

function getRoleDisplayLabel(role: Role, lang: Language): string {
  switch (role) {
    case 'central_admin':
      return b('সুপার সেন্ট্রাল অ্যাডমিন (Super Admin)', 'Super Central Admin', lang);
    case 'school_admin':
      return b('স্কুল অ্যাডমিন / প্রধান শিক্ষক', 'School Admin', lang);
    case 'teacher':
      return b('শিক্ষক (Teacher)', 'Teacher', lang);
    case 'guardian':
      return b('অভিভাবক (Parent / Guardian)', 'Parent / Guardian', lang);
    default:
      return role;
  }
}

interface FirstLoginWelcomeModalProps {
  open: boolean;
  userName: string;
  role: Role;
  lang: Language;
  hideFutureIntroduction: boolean;
  onToggleHideFuture: (next: boolean) => void;
  onStartTutorial: () => void;
  onSkipTutorial: () => void;
}

export const FirstLoginWelcomeModal: React.FC<FirstLoginWelcomeModalProps> = ({
  open,
  userName,
  role,
  lang,
  hideFutureIntroduction,
  onToggleHideFuture,
  onStartTutorial,
  onSkipTutorial,
}) => {
  if (!open) return null;
  const totalSteps = getTutorialsForRole(role).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to PSMS"
      data-testid="first-login-welcome-modal"
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-6 py-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-100">
              <Rocket className="w-4 h-4" />
              <span>{b('প্রথম লগইন পরিচিতি গাইড', 'First Login Guide', lang)}</span>
            </div>
            <button
              type="button"
              onClick={onSkipTutorial}
              aria-label={b('বন্ধ করুন', 'Close', lang)}
              className="p-1 rounded-lg hover:bg-white/15 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <h2 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight">
            Welcome to PSMS
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-emerald-50/90">
            {b(
              `স্বাগতম, ${userName}! আপনার রোল: ${getRoleDisplayLabel(role, lang)}`,
              `Welcome, ${userName}! Role: ${getRoleDisplayLabel(role, lang)}`,
              lang
            )}
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {b(
              `আপনার অ্যাকাউন্টের জন্য ${totalSteps} ধাপের একটি সহজ ইন্টারঅ্যাক্টিভ টিউটোরিয়াল প্রস্তুত রয়েছে। এতে শুধু আপনার অনুমোদিত ফিচারগুলো কীভাবে ব্যবহার করবেন তা ধাপে ধাপে দেখানো হবে।`,
              `A ${totalSteps}-step interactive walkthrough is ready for your role, covering only your authorized dashboard tools step by step.`,
              lang
            )}
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideFutureIntroduction}
              onChange={(e) => onToggleHideFuture(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              {b(
                'ভবিষ্যতে আর স্বাগতম টিউটোরিয়াল দেখাবেন না (পরে Help Center থেকে চালু করা যাবে)',
                "Don't show welcome introduction automatically again (available anytime in Help Center)",
                lang
              )}
            </span>
          </label>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              data-testid="welcome-skip-tutorial-btn"
              onClick={onSkipTutorial}
              className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              {b('এখনই নয় / Skip for Now', 'Skip for Now', lang)}
            </button>
            <button
              type="button"
              data-testid="welcome-start-tutorial-btn"
              onClick={onStartTutorial}
              className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{b('টিউটোরিয়াল শুরু করুন (Start Tutorial)', 'Start Tutorial', lang)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface InteractiveGuidedTourOverlayProps {
  open: boolean;
  role: Role;
  lang: Language;
  currentStepIndex: number;
  onSelectTab: (tab: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onFinish: () => void;
}

export const InteractiveGuidedTourOverlay: React.FC<InteractiveGuidedTourOverlayProps> = ({
  open,
  role,
  lang,
  currentStepIndex,
  onSelectTab,
  onNext,
  onPrev,
  onSkip,
  onFinish,
}) => {
  const steps = getTutorialsForRole(role);
  const safeIndex = Math.max(0, Math.min(currentStepIndex, Math.max(0, steps.length - 1)));
  const currentStep = steps[safeIndex];
  const [targetRect, setTargetRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !currentStep) return;
    if (currentStep.targetTab) {
      onSelectTab(currentStep.targetTab);
    }
  }, [open, currentStep?.id]);

  useEffect(() => {
    if (!open || !currentStep) {
      setTargetRect(null);
      return;
    }

    const measure = () => {
      try {
        const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
        if (!el) {
          setTargetRect(null);
          return;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          setTargetRect(null);
          return;
        }
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        setTargetRect({
          top: Math.max(4, rect.top - 4),
          left: Math.max(4, rect.left - 4),
          width: rect.width + 8,
          height: rect.height + 8,
        });
      } catch {
        setTargetRect(null);
      }
    };

    const timer = window.setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
    };
  }, [open, currentStep]);

  if (!open || !currentStep) return null;

  const Icon = STEP_ICONS[currentStep.iconKey] ?? HelpCircle;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex >= steps.length - 1;
  const instructions = lang === 'en' ? currentStep.stepsEn : currentStep.stepsBn;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={b(currentStep.featureNameBn, currentStep.featureNameEn, lang)}
      data-testid="interactive-guided-tour-overlay"
      className="fixed inset-0 z-50 pointer-events-none"
    >
      <div className="fixed inset-0 bg-slate-950/45 pointer-events-auto" onClick={onSkip} />

      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed rounded-xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)] pointer-events-none transition-all duration-200"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
        />
      )}

      <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[440px] max-w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-5 pointer-events-auto z-50 max-h-[85vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {b(`ধাপ ${safeIndex + 1} / ${steps.length}`, `Step ${safeIndex + 1} of ${steps.length}`, lang)}
              </div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                {b(currentStep.featureNameBn, currentStep.featureNameEn, lang)}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={b('টিউটোরিয়াল স্কিপ করুন', 'Skip Tutorial', lang)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-200"
            style={{ width: `${Math.round(((safeIndex + 1) / steps.length) * 100)}%` }}
          />
        </div>

        <div className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
          <p className="font-medium leading-relaxed">
            {b(currentStep.descriptionBn, currentStep.descriptionEn, lang)}
          </p>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1">
            <div className="text-[11px] font-bold text-slate-900 dark:text-white">
              {b('এটি কী কাজ করে?', 'What does it do?', lang)}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {b(currentStep.whatItDoesBn, currentStep.whatItDoesEn, lang)}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1">
            <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              {b('কীভাবে ব্যবহার করবেন?', 'How to use it?', lang)}
            </div>
            <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
              {b(currentStep.howToUseBn, currentStep.howToUseEn, lang)}
            </p>
          </div>

          <div>
            <div className="text-[11px] font-bold text-slate-900 dark:text-white mb-1.5">
              {b('ধাপে ধাপে নির্দেশনা:', 'Step-by-step Instructions:', lang)}
            </div>
            <ol className="space-y-1">
              {instructions.map((line, i) => (
                <li key={i} className="flex items-start gap-2 text-[11px] leading-snug">
                  <span className="w-4 h-4 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-[10px] inline-flex items-center justify-center shrink-0 tabular-nums">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="tour-skip-btn"
            onClick={onSkip}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            {b('স্কিপ (Skip)', 'Skip', lang)}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="tour-prev-btn"
              disabled={isFirst}
              onClick={onPrev}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{b('পূর্ববর্তী', 'Previous', lang)}</span>
            </button>

            {isLast ? (
              <button
                type="button"
                data-testid="tour-finish-btn"
                onClick={onFinish}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{b('সম্পন্ন করুন (Finish)', 'Finish', lang)}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="tour-next-btn"
                onClick={onNext}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{b('পরবর্তী (Next)', 'Next', lang)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

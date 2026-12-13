import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Compass,
  HelpCircle,
  Play,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import type { Language, Role } from '../types';
import { b } from '../i18n/translations';
import {
  getHelpFaqsForRole,
  getManualChaptersForRole,
  getTutorialsForRole,
  getUnseenWhatsNew,
  WHATS_NEW_FEATURES,
  type OnboardingProgressRecord,
} from '../utils/onboardingEngine';

interface HelpCenterPanelProps {
  role: Role;
  lang: Language;
  onboardingProgress: OnboardingProgressRecord | null;
  onStartOrReplayTutorial: (fromStepIndex?: number) => void;
  onResumeTutorial: () => void;
  onToggleHideFutureIntro: (hide: boolean) => void;
  onMarkWhatsNewSeen: () => void;
  onOpenContactAdmin?: () => void;
  ticketType?: 'support' | 'bug' | 'feedback' | 'feature_request';
  setTicketType?: (v: 'support' | 'bug' | 'feedback' | 'feature_request') => void;
  ticketSubject?: string;
  setTicketSubject?: (v: string) => void;
  ticketMessage?: string;
  setTicketMessage?: (v: string) => void;
  onSubmitSupportTicket?: (e: React.FormEvent) => void;
  onCreateSupportTicket?: (ticket: {
    type: 'support' | 'bug' | 'feedback' | 'feature_request';
    subject: string;
    message: string;
  }) => void;
}

export const HelpCenterPanel: React.FC<HelpCenterPanelProps> = ({
  role,
  lang,
  onboardingProgress,
  onStartOrReplayTutorial,
  onResumeTutorial,
  onToggleHideFutureIntro,
  onMarkWhatsNewSeen,
  onOpenContactAdmin,
  ticketType: propTicketType,
  setTicketType: propSetTicketType,
  ticketSubject: propTicketSubject,
  setTicketSubject: propSetTicketSubject,
  ticketMessage: propTicketMessage,
  setTicketMessage: propSetTicketMessage,
  onSubmitSupportTicket,
  onCreateSupportTicket,
}) => {
  const [localTicketType, setLocalTicketType] = useState<'support' | 'bug' | 'feedback' | 'feature_request'>('feedback');
  const [localTicketSubject, setLocalTicketSubject] = useState('');
  const [localTicketMessage, setLocalTicketMessage] = useState('');
  const [localTicketSavedMsg, setLocalTicketSavedMsg] = useState('');

  const ticketType = propTicketType ?? localTicketType;
  const setTicketType = propSetTicketType ?? setLocalTicketType;
  const ticketSubject = propTicketSubject ?? localTicketSubject;
  const setTicketSubject = propSetTicketSubject ?? setLocalTicketSubject;
  const ticketMessage = propTicketMessage ?? localTicketMessage;
  const setTicketMessage = propSetTicketMessage ?? setLocalTicketMessage;

  const handleFormSubmit = (e: React.FormEvent) => {
    if (onSubmitSupportTicket) {
      onSubmitSupportTicket(e);
      return;
    }
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    onCreateSupportTicket?.({
      type: ticketType,
      subject: ticketSubject.trim(),
      message: ticketMessage.trim(),
    });
    setLocalTicketSubject('');
    setLocalTicketMessage('');
    setLocalTicketSavedMsg(
      b('আপনার সাপোর্ট টিকেট / মতামত জমা হয়েছে।', 'Your support ticket / feedback has been submitted.', lang)
    );
    setTimeout(() => setLocalTicketSavedMsg(''), 3500);
  };

  const roleTutorials = getTutorialsForRole(role);
  const roleFaqs = getHelpFaqsForRole(role);
  const roleChapters = getManualChaptersForRole(role);
  const unseenUpdates = getUnseenWhatsNew(onboardingProgress);
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(
    roleChapters[0]?.id ?? null
  );
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(
    roleFaqs[0]?.id ?? null
  );

  const canResume =
    Boolean(onboardingProgress) &&
    !onboardingProgress!.onboardingCompleted &&
    onboardingProgress!.currentTutorialStep > 0 &&
    onboardingProgress!.currentTutorialStep < roleTutorials.length;

  return (
    <div className="space-y-5" data-testid="help-center-panel">
      {/* 1. Interactive Tutorial Launcher & Controls */}
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <Compass className="w-4 h-4" />
              <span>{b('ইন্টারঅ্যাক্টিভ টিউটোরিয়াল ও গেটিং স্টার্টেড', 'Getting Started & Guided Tutorial', lang)}</span>
            </div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">
              {b(
                'যেকোনো সময় ড্যাশবোর্ড ও ফিচার গাইড আবার দেখুন',
                'Replay or Resume Your Role-Specific Dashboard Tutorial',
                lang
              )}
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
              {onboardingProgress?.onboardingCompleted
                ? b(
                    `আপনার ${roleTutorials.length} ধাপের গাইডটি সম্পন্ন হয়েছে। প্রয়োজনে আবার চালু করতে পারেন।`,
                    `All ${roleTutorials.length} steps completed. Replay anytime from step 1 or any module below.`,
                    lang
                  )
                : b(
                    `মোট ধাপ: ${roleTutorials.length} · বর্তমান অবস্থান: ধাপ ${(onboardingProgress?.currentTutorialStep ?? 0) + 1}`,
                    `Total steps: ${roleTutorials.length} · Current progress: Step ${(onboardingProgress?.currentTutorialStep ?? 0) + 1}`,
                    lang
                  )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canResume && (
              <button
                type="button"
                data-testid="help-resume-tutorial-btn"
                onClick={onResumeTutorial}
                className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{b('অসমাপ্ত টিউটোরিয়াল চালিয়ে যান', 'Resume Tutorial', lang)}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="help-replay-tutorial-btn"
              onClick={() => onStartOrReplayTutorial(0)}
              className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{b('টিউটোরিয়াল পুনরায় শুরু করুন', 'Replay Introduction', lang)}</span>
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
          <input
            type="checkbox"
            checked={Boolean(onboardingProgress?.hideFutureIntroduction)}
            onChange={(e) => onToggleHideFutureIntro(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-emerald-600"
          />
          <span>
            {b(
              'ভবিষ্যতে স্বয়ংক্রিয় স্বাগতম গাইড দেখাবেন না (Hide Future Introductions)',
              'Hide future automatic welcome introduction screens',
              lang
            )}
          </span>
        </label>
      </div>

      {/* 2. Role-Scoped Feature Tutorials Grid */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            {b('ফিচারভিত্তিক টিউটোরিয়াল (Feature Tutorials)', 'Feature Tutorials', lang)}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {roleTutorials.length} {b('টি গাইড', 'guides', lang)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {roleTutorials.map((step, idx) => (
            <div
              key={step.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-3 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {b(`ধাপ ${idx + 1}`, `Step ${idx + 1}`, lang)}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {b(step.featureNameBn, step.featureNameEn, lang)}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {b(step.descriptionBn, step.descriptionEn, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartOrReplayTutorial(idx)}
                className="shrink-0 h-8 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
              >
                {b('দেখুন', 'Launch', lang)}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. What's New (Non-intrusive Update Highlights) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {b("নতুন আপডেট ও ফিচার (What's New)", "What's New in PSMS", lang)}
            </h4>
          </div>
          {unseenUpdates.length > 0 && (
            <button
              type="button"
              onClick={onMarkWhatsNewSeen}
              className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              {b('সব দেখা হয়েছে চিহ্নিত করুন', 'Mark all as read', lang)}
            </button>
          )}
        </div>
        <div className="space-y-2">
          {WHATS_NEW_FEATURES.map((item) => {
            const isNew = unseenUpdates.some((u) => u.id === item.id);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-900/70"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {b(item.titleBn, item.titleEn, lang)}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    v{item.version} {isNew ? '· NEW' : ''}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {b(item.summaryBn, item.summaryEn, lang)}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Step-by-Step User Manual */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-600" />
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            {b('ধাপে ধাপে ব্যবহারবিধি ম্যানুয়াল (User Manual)', 'Step-by-Step User Manual', lang)}
          </h4>
        </div>
        <div className="space-y-2">
          {roleChapters.map((ch) => {
            const expanded = expandedChapterId === ch.id;
            const steps = lang === 'en' ? ch.stepsEn : ch.stepsBn;
            return (
              <div key={ch.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedChapterId(expanded ? null : ch.id)}
                  className="w-full px-3.5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {b(ch.titleBn, ch.titleEn, lang)}
                  </span>
                  {expanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>
                {expanded && (
                  <div className="p-3.5 space-y-2 bg-white dark:bg-slate-900 text-xs">
                    <p className="text-slate-600 dark:text-slate-300">
                      {b(ch.overviewBn, ch.overviewEn, lang)}
                    </p>
                    <ol className="space-y-1.5">
                      {steps.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                          <span className="w-4 h-4 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] inline-flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Role-Scoped FAQ + Direct Admin Support */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-blue-600" />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)', 'Frequently Asked Questions', lang)}
            </h4>
          </div>
          <div className="space-y-2">
            {roleFaqs.map((faq) => {
              const open = expandedFaqId === faq.id;
              return (
                <div key={faq.id} className="rounded-lg border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setExpandedFaqId(open ? null : faq.id)}
                    className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <span>{b(faq.questionBn, faq.questionEn, lang)}</span>
                    {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {open && (
                    <div className="px-3 pb-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {b(faq.answerBn, faq.answerEn, lang)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('কেন্দ্রীয় অ্যাডমিন / সাপোর্ট যোগাযোগ', 'Direct Support & Central Admin Contact', lang)}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {b(
                'জরুরি কারিগরি সহায়তা, অ্যাকাউন্ট পুনরুদ্ধার বা অনুমোদনের বিষয়ে সরাসরি সিস্টেম অ্যাডমিনের সাথে যোগাযোগ করুন।',
                'Send an encrypted support message directly to the System Administrator for urgent technical or account help.',
                lang
              )}
            </p>
          </div>
          {onOpenContactAdmin && (
            <button
              type="button"
              onClick={onOpenContactAdmin}
              className="h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{b('সাপোর্ট / Admin-কে বার্তা দিন', 'Contact Support / Admin', lang)}</span>
            </button>
          )}
        </div>
      </div>

      {/* 6. Support Ticket Form */}
      <form onSubmit={handleFormSubmit} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
          {b('সমস্যা রিপোর্ট, মতামত বা নতুন ফিচার অনুরোধ', 'Report a Problem, Feedback or Feature Request', lang)}
        </h4>
        {localTicketSavedMsg && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {localTicketSavedMsg}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            value={ticketType}
            onChange={(e) => setTicketType(e.target.value as 'support' | 'bug' | 'feedback' | 'feature_request')}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="feedback">{b('মতামত পাঠান (Feedback)', 'Send Feedback', lang)}</option>
            <option value="bug">{b('সমস্যা রিপোর্ট (Report a Problem)', 'Report a Problem', lang)}</option>
            <option value="feature_request">{b('ফিচার অনুরোধ (Request a Feature)', 'Request a Feature', lang)}</option>
            <option value="support">{b('সাপোর্ট টিকেট (Support)', 'Support Ticket', lang)}</option>
          </select>
          <input
            type="text"
            placeholder={b('বিষয় লিখুন...', 'Subject...', lang)}
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            className="md:col-span-2 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <textarea
          rows={3}
          placeholder={b('বিস্তারিত বর্ণনা লিখুন...', 'Describe in detail...', lang)}
          value={ticketMessage}
          onChange={(e) => setTicketMessage(e.target.value)}
          className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            {b('জমা দিন', 'Submit Ticket', lang)}
          </button>
        </div>
      </form>
    </div>
  );
};

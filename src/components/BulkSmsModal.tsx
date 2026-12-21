import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  FeeRecord,
  Language,
  Role,
  SchoolRecord,
  StudentRecord,
  TeacherRecord,
} from '../types';
import {
  buildAudienceSmsRecipients,
  buildBulkSmsTemplate,
  buildPendingFeeStudentsSmsRecipients,
  maskPhoneNumber,
  sanitizeSmsBody,
  type BulkSmsAudienceFilter,
  type BulkSmsCategory,
  type BulkSmsLogEntry,
  type SmsGatewayProvider,
} from '../utils/bulkSmsEngine';
import { isStaticHostedWithoutBackend, resolveApiUrl } from '../utils/deploymentConfig';
import { authorizedApiFetch, hasVerifiedFirebaseAuthSession } from '../utils/apiAuthClient';
import { b } from '../i18n/translations';

interface BulkSmsModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  role: Role;
  actorName: string;
  school: SchoolRecord;
  students: StudentRecord[];
  teachers: TeacherRecord[];
  fees: FeeRecord[];
  absentStudentIds?: string[];
  initialAudience?: BulkSmsAudienceFilter;
  initialClassFilter?: string;
  onSmsDispatched?: (log: BulkSmsLogEntry) => void;
}

export const BulkSmsModal: React.FC<BulkSmsModalProps> = ({
  open,
  onClose,
  lang,
  role,
  actorName,
  school,
  students,
  teachers,
  fees,
  absentStudentIds = [],
  initialAudience = 'pending_fees',
  initialClassFilter = 'all',
  onSmsDispatched,
}) => {
  const [audience, setAudience] = useState<BulkSmsAudienceFilter>(initialAudience);
  const [classFilter, setClassFilter] = useState<string>(initialClassFilter);
  const [message, setMessage] = useState<string>('');
  const [selectedPhones, setSelectedPhones] = useState<Set<string>>(new Set());
  const [gatewayProvider, setGatewayProvider] = useState<SmsGatewayProvider>('preview_sandbox');
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<BulkSmsLogEntry | null>(null);

  useEffect(() => {
    if (!open) return;
    setAudience(initialAudience);
    setClassFilter(initialClassFilter);
    setMessage(
      buildBulkSmsTemplate({
        audience: initialAudience,
        schoolName: lang === 'bn' ? school.nameBn : school.nameEn,
        lang,
        className: initialClassFilter,
      })
    );
    setSendError(null);
    setLastResult(null);
  }, [open, initialAudience, initialClassFilter, lang, school.nameBn, school.nameEn]);

  useEffect(() => {
    if (!open || isStaticHostedWithoutBackend()) return;
    let mounted = true;
    fetch(resolveApiUrl('/api/sms/config-status'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { provider?: SmsGatewayProvider; configured?: boolean } | null) => {
        if (!mounted || !data) return;
        if (data.provider) setGatewayProvider(data.provider);
        setGatewayConfigured(Boolean(data.configured));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, sending, onClose]);

  const classOptions = useMemo(() => {
    const classes = new Set<string>(school.approvedClasses ?? []);
    students
      .filter((s) => s.schoolId === school.id && s.status !== 'deactivated')
      .forEach((s) => {
        if (s.className) classes.add(s.className);
      });
    return Array.from(classes);
  }, [school.approvedClasses, school.id, students]);

  const pendingFeesMeta = useMemo(
    () =>
      buildPendingFeeStudentsSmsRecipients({
        schoolId: school.id,
        students,
        fees,
        classFilter,
      }),
    [school.id, students, fees, classFilter]
  );

  const computedRecipients = useMemo(
    () =>
      audience === 'pending_fees'
        ? pendingFeesMeta.recipients
        : buildAudienceSmsRecipients({
            schoolId: school.id,
            audience,
            classFilter,
            students,
            teachers,
            absentStudentIds,
            fees,
          }),
    [audience, pendingFeesMeta.recipients, school.id, classFilter, students, teachers, absentStudentIds, fees]
  );

  useEffect(() => {
    setSelectedPhones(new Set(computedRecipients.map((r) => r.phone)));
  }, [computedRecipients]);

  const selectedRecipients = useMemo(
    () => computedRecipients.filter((r) => selectedPhones.has(r.phone)),
    [computedRecipients, selectedPhones]
  );

  const smsStats = useMemo(() => sanitizeSmsBody(message), [message]);

  if (!open) return null;

  const handleAudienceChange = (nextAudience: BulkSmsAudienceFilter) => {
    setAudience(nextAudience);
    setSendError(null);
    setLastResult(null);
    setMessage(
      buildBulkSmsTemplate({
        audience: nextAudience,
        schoolName: lang === 'bn' ? school.nameBn : school.nameEn,
        lang,
        className: classFilter,
      })
    );
  };

  const toggleRecipient = (phone: string) => {
    setSelectedPhones((prev) => {
      const next = new Set(prev);
      if (next.has(phone)) next.delete(phone);
      else next.add(phone);
      return next;
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);
    if (selectedRecipients.length === 0) {
      setSendError(
        b(
          'অন্তত একজন বৈধ মোবাইল নম্বরধারী প্রাপক নির্বাচন করুন।',
          'Please select at least one recipient with a valid mobile number.',
          lang
        )
      );
      return;
    }
    if (!smsStats.ok) {
      setSendError(smsStats.error ?? b('SMS বার্তা সঠিক নয়।', 'Invalid SMS message.', lang));
      return;
    }

    const category: BulkSmsCategory =
      audience === 'absent_guardians'
        ? 'absence_alert'
        : audience === 'pending_fees'
          ? 'emergency_notice'
          : 'general_notice';

    setSending(true);
    try {
      const hasFirebaseSession = await hasVerifiedFirebaseAuthSession();
      if (!hasFirebaseSession) {
        const previewLog: BulkSmsLogEntry = {
          id: `SMS-${Date.now()}`,
          schoolId: school.id,
          category,
          createdAtIso: new Date().toISOString(),
          sentByRole: role,
          sentByName: actorName,
          message: smsStats.text,
          targetsSummary: `${audience}${classFilter !== 'all' ? `:${classFilter}` : ''} (${selectedRecipients.length})`,
          recipientCount: selectedRecipients.length,
          deliveredCount: selectedRecipients.length,
          failedCount: 0,
          provider: gatewayProvider,
          recipientsMasked: selectedRecipients.map((r, idx) => ({
            name: r.studentName || r.name,
            phoneMasked: maskPhoneNumber(r.phone),
            status: 'preview' as const,
            sidOrRef: `SBX-${Date.now().toString().slice(-6)}-${idx + 1}`,
          })),
        };
        setLastResult(previewLog);
        onSmsDispatched?.(previewLog);
        return;
      }

      const res = await authorizedApiFetch('/api/sms/send-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: school.id,
          category,
          sentByName: actorName,
          message: smsStats.text,
          targetsSummary: `${audience}${classFilter !== 'all' ? `:${classFilter}` : ''} (${selectedRecipients.length})`,
          recipients: selectedRecipients,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; log?: BulkSmsLogEntry; error?: string };
      if (!res.ok || !data.ok || !data.log) {
        setSendError(data.error ?? b('SMS পাঠানো ব্যর্থ হয়েছে।', 'Failed to dispatch SMS batch.', lang));
        return;
      }
      setLastResult(data.log);
      onSmsDispatched?.(data.log);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-sms-modal-title"
        data-testid="bulk-sms-modal"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="bulk-sms-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white truncate"
              >
                {b('বাল্ক অভিভাবক SMS প্রেরণ (Bulk SMS)', 'Send Batch Parent SMS Notifications', lang)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {school.nameBn} ·{' '}
                {gatewayConfigured
                  ? b(`সক্রিয় গেটওয়ে: ${gatewayProvider}`, `Gateway: ${gatewayProvider}`, lang)
                  : b('প্রিভিউ গেটওয়ে মোড (Preview Sandbox)', 'Preview Sandbox Gateway', lang)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            aria-label={b('বন্ধ করুন', 'Close modal', lang)}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSend} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Audience Filter Chips */}
          <div className="space-y-2">
            <label className="block font-semibold text-slate-700 dark:text-slate-200">
              {b('১. প্রাপক তালিকা নির্বাচন করুন (Audience Filter)', '1. Select Target Audience', lang)}
            </label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'pending_fees', bn: 'বকেয়া ফি', en: 'Pending Fees' },
                  { id: 'absent_guardians', bn: 'অনুপস্থিত শিক্ষার্থী', en: 'Absent Students' },
                  { id: 'class_guardians', bn: 'নির্দিষ্ট শ্রেণি', en: 'Specific Class' },
                  { id: 'all_guardians', bn: 'সকল অভিভাবক', en: 'All Guardians' },
                  { id: 'all_teachers', bn: 'সকল শিক্ষক', en: 'All Teachers' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`bulk-sms-audience-${opt.id}`}
                  onClick={() => handleAudienceChange(opt.id)}
                  className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors ${
                    audience === opt.id
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {b(opt.bn, opt.en, lang)}
                </button>
              ))}
            </div>

            {(audience === 'pending_fees' || audience === 'class_guardians') && (
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  {b('শ্রেণি ফিল্টার:', 'Class Filter:', lang)}
                </label>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="all">{b('সকল শ্রেণি', 'All Classes', lang)}</option>
                  {classOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
                {audience === 'pending_fees' && pendingFeesMeta.skippedMissingPhoneCount > 0 && (
                  <span className="text-amber-700 dark:text-amber-400">
                    {b(
                      `${pendingFeesMeta.skippedMissingPhoneCount} জন শিক্ষার্থীর বৈধ মোবাইল নম্বর নেই`,
                      `${pendingFeesMeta.skippedMissingPhoneCount} student(s) skipped (missing valid mobile)`,
                      lang
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Recipient Checklist */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  {b('প্রাপক তালিকা:', 'Recipients:', lang)}{' '}
                  <span data-testid="bulk-sms-recipient-count" className="tabular-nums font-bold">
                    {selectedRecipients.length} / {computedRecipients.length}
                  </span>
                </span>
              </div>
              {computedRecipients.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPhones(new Set(computedRecipients.map((r) => r.phone)))}
                    className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                  >
                    {b('সব নির্বাচন', 'Select All', lang)}
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedPhones(new Set())}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    {b('মুছুন', 'Clear', lang)}
                  </button>
                </div>
              )}
            </div>

            {computedRecipients.length === 0 ? (
              <div className="p-4 text-center text-slate-500 dark:text-slate-400">
                {audience === 'absent_guardians'
                  ? b(
                      'আজকের তারিখে কোনো অনুপস্থিত শিক্ষার্থী চিহ্নিত পাওয়া যায়নি।',
                      'No absent students detected for the current roster.',
                      lang
                    )
                  : audience === 'pending_fees'
                    ? b(
                        'এই ফিল্টারে কোনো বকেয়া ফি-যুক্ত অভিভাবকের মোবাইল পাওয়া যায়নি।',
                        'No guardians with pending fees and valid mobile numbers matched.',
                        lang
                      )
                    : b(
                        'এই ফিল্টারে কোনো বৈধ মোবাইল নম্বর পাওয়া যায়নি।',
                        'No recipients with valid mobile numbers found for this filter.',
                        lang
                      )}
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {computedRecipients.map((r) => (
                  <label
                    key={r.phone}
                    className="px-4 py-2 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedPhones.has(r.phone)}
                        onChange={() => toggleRecipient(r.phone)}
                        className="rounded border-slate-300 text-blue-700"
                      />
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {r.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {typeof r.pendingAmount === 'number' && r.pendingAmount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 font-semibold tabular-nums">
                          ৳ {r.pendingAmount.toLocaleString()}
                        </span>
                      )}
                      <span className="font-mono text-slate-500">{maskPhoneNumber(r.phone)}</span>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Message Composer */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="bulk-sms-message-input"
                className="font-semibold text-slate-700 dark:text-slate-200"
              >
                {b('২. SMS বার্তা লিখুন', '2. Compose SMS Message', lang)}
              </label>
              <button
                type="button"
                onClick={() =>
                  setMessage(
                    buildBulkSmsTemplate({
                      audience,
                      schoolName: lang === 'bn' ? school.nameBn : school.nameEn,
                      lang,
                      className: classFilter,
                    })
                  )
                }
                className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
              >
                {b('ডিফল্ট টেমপ্লেট বসান', 'Insert Default Template', lang)}
              </button>
            </div>
            <textarea
              id="bulk-sms-message-input"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={480}
              placeholder={b('SMS বার্তা লিখুন...', 'Enter SMS content...', lang)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-600"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                {smsStats.hasUnicode
                  ? b('বাংলা/ইউনিকোড SMS (৭০ অক্ষর/সেগমেন্ট)', 'Unicode SMS (70 chars/segment)', lang)
                  : b('ইংরেজি GSM SMS (১৬০ অক্ষর/সেগমেন্ট)', 'GSM SMS (160 chars/segment)', lang)}
              </span>
              <span className="tabular-nums font-mono">
                {message.length}/480 · {smsStats.segmentCount} {b('সেগমেন্ট', 'segment(s)', lang)}
              </span>
            </div>
          </div>

          {sendError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{sendError}</span>
            </div>
          )}

          {lastResult && (
            <div
              data-testid="bulk-sms-result-banner"
              className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">
                  {b(
                    `SMS ব্যাচ সম্পন্ন: ${lastResult.deliveredCount}/${lastResult.recipientCount} জনকে পাঠানো হয়েছে`,
                    `SMS Batch Sent: ${lastResult.deliveredCount}/${lastResult.recipientCount} delivered`,
                    lang
                  )}
                </div>
                <div className="text-[11px] opacity-90">
                  Provider: {lastResult.provider} · Ref: {lastResult.id}
                </div>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {b('বন্ধ করুন', 'Close', lang)}
            </button>
            <button
              type="submit"
              data-testid="bulk-sms-submit-btn"
              disabled={sending || selectedRecipients.length === 0 || !smsStats.ok}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold cursor-pointer"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {sending
                  ? b('পাঠানো হচ্ছে...', 'Sending...', lang)
                  : b(`SMS পাঠান (${selectedRecipients.length})`, `Send SMS (${selectedRecipients.length})`, lang)}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

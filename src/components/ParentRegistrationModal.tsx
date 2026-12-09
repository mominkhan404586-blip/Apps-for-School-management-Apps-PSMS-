import React, { useMemo, useState } from 'react';
import { CheckCircle2, MailCheck, RefreshCw, UserPlus, Users, X } from 'lucide-react';
import type {
  AddressSelection,
  AdminAccount,
  BdLocationDatabase,
  BdPostcodeRecord,
  Language,
  ParentAccountRecord,
  SchoolRecord,
  StudentRecord,
  TeacherRecord,
} from '../types';
import { b } from '../i18n/translations';
import { INITIAL_BD_LOCATIONS } from '../config/bdLocations';
import { createEmptyAddressSelection, formatFullBdAddress } from '../utils/bdLocationEngine';
import { registerParentAccount } from '../utils/parentLinkingEngine';
import { getSuggestedAvatarsByGender } from '../utils/userAccountProfileEngine';
import { resendVerificationWithCredentials } from '../firebase';
import type { PortalRegistrationOutcome } from './SchoolRegistrationModal';
import { CascadingLocationSelector } from './CascadingLocationSelector';

export interface ParentRegistrationModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  schools: SchoolRecord[];
  teachers: TeacherRecord[];
  admins: AdminAccount[];
  students: StudentRecord[];
  existingParents: ParentAccountRecord[];
  locationDb?: BdLocationDatabase;
  postcodes?: BdPostcodeRecord[];
  onRegistered: (
    parent: ParentAccountRecord,
    updatedStudents: StudentRecord[],
    autoLogin?: boolean,
    rawPassword?: string
  ) => Promise<PortalRegistrationOutcome | void> | PortalRegistrationOutcome | void;
}

export const ParentRegistrationModal: React.FC<ParentRegistrationModalProps> = ({
  open,
  onClose,
  lang,
  schools,
  teachers,
  admins,
  students,
  existingParents,
  locationDb = INITIAL_BD_LOCATIONS,
  postcodes = [],
  onRegistered,
}) => {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [uniqueIdCode, setUniqueIdCode] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [addressSel, setAddressSel] = useState<AddressSelection>(() =>
    createEmptyAddressSelection({ addressSource: 'AUTOMATIC', areaMode: 'rural' })
  );
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [password, setPassword] = useState('');
  const [initialSchoolQuery, setInitialSchoolQuery] = useState('');
  const [initialStudentQuery, setInitialStudentQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registeredParent, setRegisteredParent] = useState<ParentAccountRecord | null>(null);
  const [savedPasswordForResend, setSavedPasswordForResend] = useState('');
  const [verificationSent, setVerificationSent] = useState(true);
  const [verificationWarning, setVerificationWarning] = useState<string | undefined>(undefined);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  const avatarPreview = useMemo(() => getSuggestedAvatarsByGender(gender)[0]?.dataUrl, [gender]);

  if (!open) return null;

  const resetAndClose = () => {
    setRegisteredParent(null);
    setSavedPasswordForResend('');
    setVerificationSent(true);
    setVerificationWarning(undefined);
    setResendBusy(false);
    setResendNotice(null);
    setName('');
    setUsername('');
    setUniqueIdCode('');
    setMobile('');
    setEmail('');
    setAddress('');
    setAddressSel(createEmptyAddressSelection({ addressSource: 'AUTOMATIC', areaMode: 'rural' }));
    setPassword('');
    setInitialSchoolQuery('');
    setInitialStudentQuery('');
    setErrorMsg('');
    setSubmitting(false);
    onClose();
  };

  const handleResendVerification = async () => {
    if (!registeredParent?.email || !savedPasswordForResend) return;
    setResendBusy(true);
    setResendNotice(null);
    try {
      const res = await resendVerificationWithCredentials(
        registeredParent.email,
        savedPasswordForResend
      );
      if (res.alreadyVerified) {
        setVerificationSent(true);
        setVerificationWarning(undefined);
        setResendNotice(
          b(
            'এই ইমেইলটি ইতোমধ্যেই ভেরিফাইড! অ্যাডমিন অনুমোদনের পর লগইন করতে পারবেন।',
            'This Gmail is already verified! You can sign in once Admin approves your account.',
            lang
          )
        );
      } else if (res.sent) {
        setVerificationSent(true);
        setVerificationWarning(undefined);
        setResendNotice(
          b(
            `${registeredParent.email} ঠিকানায় পুনরায় ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইনবক্স ও স্প্যাম দেখুন।`,
            `Verification email resent to ${registeredParent.email}. Check Inbox & Spam.`,
            lang
          )
        );
      } else {
        setResendNotice(
          res.errorMessage ||
            b(
              'ভেরিফিকেশন ইমেইল পাঠানো যায়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
              'Failed to send verification email. Please wait a moment and try again.',
              lang
            )
        );
      }
    } finally {
      setResendBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg(
        b(
          'অ্যাকাউন্ট ভেরিফিকেশন ও লগইনের জন্য সঠিক ইমেইল ঠিকানা দেওয়া আবশ্যক।',
          'A valid email address is required for Firebase Auth verification and login.',
          lang
        )
      );
      return;
    }
    const res = registerParentAccount({
      name,
      username,
      uniqueIdCode,
      mobile,
      email: cleanEmail,
      address: address.trim() || undefined,
      gender,
      password,
      photoUrl: avatarPreview,
      initialSchoolQuery: initialSchoolQuery.trim() || undefined,
      initialStudentQuery: initialStudentQuery.trim() || undefined,
      existingParents,
      schools,
      teachers,
      admins,
      students,
    });

    if (!res.ok || !res.parent) {
      setErrorMsg((lang === 'bn' ? res.errorBn : res.errorEn) || 'Registration failed.');
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await onRegistered(res.parent, res.updatedStudents ?? students, false, password);
      if (outcome && outcome.ok === false) {
        setErrorMsg(
          outcome.error ||
            b(
              'নিবন্ধন ডাটাবেজে সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
              'Failed to save Parent registration to database.',
              lang
            )
        );
        return;
      }
      setSavedPasswordForResend(password);
      setVerificationSent(outcome ? outcome.verificationEmailSent !== false : true);
      setVerificationWarning(outcome?.verificationErrorMessage);
      setResendNotice(null);
      setRegisteredParent(res.parent);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        data-testid="parent-registration-modal"
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('নতুন অভিভাবক (Parent) নিবন্ধন', 'New Parent Account Registration', lang)}
              </h2>
              <p className="text-[11px] text-slate-500">
                {b(
                  'Parent অ্যাকাউন্ট তৈরি করুন এবং বিদ্যালয়ের ও সন্তানের আইডি দিয়ে একাধিক সন্তান যুক্ত করুন।',
                  'Create a Parent account and link one or more children using School ID & Student ID.',
                  lang
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label={b('বন্ধ করুন', 'Close', lang)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {registeredParent ? (
          <div className="p-5 space-y-4 text-xs" data-testid="parent-reg-receipt">
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                verificationSent
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
              }`}
            >
              <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                {b('Parent অ্যাকাউন্ট নিবন্ধন জমা ও ডাটাবেজে সংরক্ষিত হয়েছে!', 'Parent Account Submitted & Saved!', lang)}
              </div>
              <div className="font-mono font-bold text-slate-900 dark:text-white">
                {registeredParent.uniqueIdCode} · {registeredParent.email}
              </div>
              {verificationSent ? (
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2">
                  <MailCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    {b(
                      `${registeredParent.email} ঠিকানায় ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইমেইল যাচাই এবং অ্যাডমিনের অনুমোদনের পর আপনি লগইন করে সন্তানের ড্যাশবোর্ডে প্রবেশ করতে পারবেন।`,
                      `A verification email has been sent to ${registeredParent.email}. Once your email is verified and an Admin approves your account, you can sign in to the Parent portal.`,
                      lang
                    )}
                  </span>
                </p>
              ) : (
                <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
                  {verificationWarning ||
                    b(
                      'Parent অ্যাকাউন্ট সংরক্ষিত হয়েছে, তবে ভেরিফিকেশন ইমেইল তাৎক্ষণিক পাঠানো যায়নি। নিচের বাটন থেকে পুনরায় পাঠান।',
                      'Parent account saved, but the verification email could not be sent automatically. Click Resend below.',
                      lang
                    )}
                </p>
              )}
              {resendNotice && (
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 bg-white/70 dark:bg-slate-900/60 p-2 rounded-lg">
                  {resendNotice}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {registeredParent.email && savedPasswordForResend && (
                <button
                  type="button"
                  disabled={resendBusy}
                  data-testid="parent-reg-resend-btn"
                  onClick={() => void handleResendVerification()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resendBusy ? 'animate-spin' : ''}`} />
                  <span>{b('পুনরায় ভেরিফিকেশন ইমেইল পাঠান', 'Resend Verification Email', lang)}</span>
                </button>
              )}
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
              >
                {b('ঠিক আছে', 'Done', lang)}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-3.5 text-xs">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <img
              src={avatarPreview}
              alt="Parent avatar"
              className="w-12 h-12 rounded-full border border-slate-300 dark:border-slate-700"
            />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {b('লিঙ্গ অনুযায়ী প্রোফাইল অ্যাভাটার', 'Gender-matched Profile Avatar', lang)}
              </div>
              <div className="text-[11px] text-slate-500">
                {b('লগইনের পর প্রোফাইল সেটিংস থেকে নিজস্ব ছবি আপলোড করা যাবে।', 'You can upload a custom photo later in Profile Settings.', lang)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{b('পূর্ণ নাম *', 'Full Name *', lang)}</label>
              <input
                type="text"
                required
                data-testid="parent-reg-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('লিঙ্গ *', 'Gender *', lang)}</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Male">{b('পুরুষ (Male)', 'Male', lang)}</option>
                <option value="Female">{b('নারী (Female)', 'Female', lang)}</option>
                <option value="Other">{b('অন্যান্য (Other)', 'Other', lang)}</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('ইউনিক ইউজারনেম *', 'Unique Username *', lang)}</label>
              <input
                type="text"
                required
                data-testid="parent-reg-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={b('যেমন: parent_karim', 'e.g. parent_karim', lang)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('ইউনিক আইডি কোড *', 'Unique ID Code *', lang)}</label>
              <input
                type="text"
                required
                data-testid="parent-reg-uniqueid"
                value={uniqueIdCode}
                onChange={(e) => setUniqueIdCode(e.target.value)}
                placeholder={b('যেমন: PAR-2026-001', 'e.g. PAR-2026-001', lang)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('মোবাইল নম্বর *', 'Mobile Number *', lang)}</label>
              <input
                type="text"
                required
                data-testid="parent-reg-mobile"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *', 'Password (min 6 chars) *', lang)}</label>
              <input
                type="password"
                required
                minLength={6}
                data-testid="parent-reg-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">{b('ইমেইল (ভেরিফিকেশনের জন্য আবশ্যক) *', 'Email (Required for Verification) *', lang)}</label>
            <input
              type="email"
              required
              data-testid="parent-reg-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="parent@example.com"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="space-y-2">
            <CascadingLocationSelector
              value={addressSel}
              onChange={(next) => {
                setAddressSel(next);
                const formatted = formatFullBdAddress(next, lang);
                if (formatted) setAddress(formatted);
              }}
              locationDb={locationDb}
              postcodes={postcodes}
              lang={lang}
              compact={true}
              allowManualFallback={true}
              allowAreaModeSwitch={true}
            />
            <label className="block font-semibold mb-1">{b('বর্তমান ঠিকানা (সমন্বিত)', 'Residential Address (Formatted)', lang)}</label>
            <input
              type="text"
              data-testid="parent-reg-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={b('গ্রাম/মহল্লা, ইউনিয়ন/ওয়ার্ড, উপজেলা, জেলা', 'Village/Area, Union/Ward, Upazila, District', lang)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 space-y-2.5">
            <div className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              {b('ঐচ্ছিক: নিবন্ধনের সাথে সাথে সন্তান যুক্ত করুন', 'Optional: Link Child Immediately', lang)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={initialSchoolQuery}
                onChange={(e) => setInitialSchoolQuery(e.target.value)}
                placeholder={b('School ID / Code / Username', 'School ID / Code / Username', lang)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
              <input
                type="text"
                value={initialStudentQuery}
                onChange={(e) => setInitialStudentQuery(e.target.value)}
                placeholder={b('Student ID / Username', 'Student ID / Username', lang)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={submitting}
              onClick={resetAndClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-50"
            >
              {b('বাতিল', 'Cancel', lang)}
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="parent-reg-submit-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              {submitting
                ? b('সংরক্ষণ হচ্ছে...', 'Saving...', lang)
                : b('Parent অ্যাকাউন্ট তৈরি করুন', 'Create Parent Account', lang)}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};

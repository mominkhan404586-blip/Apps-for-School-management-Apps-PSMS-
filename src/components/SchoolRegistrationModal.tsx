import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  Info,
  MailCheck,
  PenLine,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { UniversalFileUrlManager } from './UniversalFileUrlManager';
import type {
  AddressSelection,
  BdLocationDatabase,
  BdPostcodeRecord,
  Language,
  SchoolRecord,
  SchoolTypeCode,
} from '../types';
import {
  getSchoolTypeConfig,
  SCHOOL_TYPE_OPTIONS,
  validateAddressHierarchy,
} from '../utils/schoolConfigAndAddress';
import {
  createEmptyAddressSelection,
  formatFullBdAddress,
} from '../utils/bdLocationEngine';
import { generateStandardSchoolId } from '../utils/adminAndTeacherIdentityEngine';
import { RECOMMENDED_SCHOOL_COVERS } from '../config/systemDefaults';
import { resendVerificationWithCredentials } from '../firebase';
import { b, tr } from '../i18n/translations';
import { CascadingLocationSelector } from './CascadingLocationSelector';

export interface PortalRegistrationOutcome {
  ok: boolean;
  error?: string;
  verificationEmailSent?: boolean;
  verificationErrorMessage?: string;
  verificationEmail?: string;
}

interface SchoolRegistrationModalProps {
  open: boolean;
  mode: 'ONLINE' | 'MANUAL';
  lang: Language;
  locationDb: BdLocationDatabase;
  postcodes?: BdPostcodeRecord[];
  existingSchools?: SchoolRecord[];
  onClose: () => void;
  onRegisterSchool: (
    school: SchoolRecord
  ) => Promise<PortalRegistrationOutcome | void> | PortalRegistrationOutcome | void;
}

export const SchoolRegistrationModal: React.FC<SchoolRegistrationModalProps> = ({
  open,
  mode,
  lang,
  locationDb,
  postcodes = [],
  existingSchools = [],
  onClose,
  onRegisterSchool,
}) => {
  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [code, setCode] = useState('');
  const [eiin, setEiin] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [cluster, setCluster] = useState('');
  const [headTeacher, setHeadTeacher] = useState('');
  const [headTeacherMobile, setHeadTeacherMobile] = useState('');
  const [schoolPassword, setSchoolPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // School Type Configuration
  const [schoolType, setSchoolType] = useState<SchoolTypeCode>('PRIMARY');
  const [manualSchoolTypeMode, setManualSchoolTypeMode] = useState(false);
  const [customSchoolType, setCustomSchoolType] = useState('');

  // Bangladesh Address Selection (Automatic Cascading vs Manual Entry Fallback)
  const [addressSel, setAddressSel] = useState<AddressSelection>(() =>
    createEmptyAddressSelection({ addressSource: 'AUTOMATIC', areaMode: 'rural' })
  );
  const [docName, setDocName] = useState('বিদ্যালয়_নিবন্ধন_ও_EIIN_সনদ.pdf');
  const [docExternalUrl, setDocExternalUrl] = useState('');
  const [error, setError] = useState('');
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    nameBn: string;
    code: string;
    email: string;
    password: string;
    verificationSent: boolean;
    verificationWarning?: string;
  } | null>(null);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setSubmittedReceipt(null);
    setResendBusy(false);
    setResendNotice(null);
    setNameBn('');
    setNameEn('');
    setCode('');
    setEiin('');
    setMobile('');
    setEmail('');
    setSchoolPassword('');
    setHeadTeacher('');
    setAddressSel(createEmptyAddressSelection({ addressSource: 'AUTOMATIC', areaMode: 'rural' }));
    setError('');
    onClose();
  };

  const handleResendVerification = async () => {
    if (!submittedReceipt) return;
    setResendBusy(true);
    setResendNotice(null);
    try {
      const res = await resendVerificationWithCredentials(
        submittedReceipt.email,
        submittedReceipt.password
      );
      if (res.alreadyVerified) {
        setSubmittedReceipt((prev) => (prev ? { ...prev, verificationSent: true, verificationWarning: undefined } : prev));
        setResendNotice(
          b(
            'এই ইমেইলটি ইতোমধ্যেই ভেরিফাইড! এখন অ্যাডমিন অনুমোদনের পর লগইন করতে পারবেন।',
            'This Gmail is already verified! You can sign in once Central Admin approves your school.',
            lang
          )
        );
      } else if (res.sent) {
        setSubmittedReceipt((prev) => (prev ? { ...prev, verificationSent: true, verificationWarning: undefined } : prev));
        setResendNotice(
          b(
            `${submittedReceipt.email} ঠিকানায় নতুন ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। অনুগ্রহ করে Inbox এবং Spam ফোল্ডার দেখুন।`,
            `Verification email resent to ${submittedReceipt.email}. Please check Inbox & Spam.`,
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

  const effectiveType: SchoolTypeCode = manualSchoolTypeMode ? 'OTHER' : schoolType;
  const typePreview = getSchoolTypeConfig(effectiveType);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameBn.trim() || !code.trim() || !headTeacher.trim() || !mobile.trim()) {
      setError(
        b(
          'বিদ্যালয়ের নাম, রেজিস্ট্রেশন কোড, মোবাইল এবং প্রধান শিক্ষকের নাম আবশ্যক।',
          'School name, registration code, mobile, and head teacher name are required.',
          lang
        )
      );
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(
        b(
          'বিদ্যালয় অ্যাডমিনের সঠিক ইমেইল ঠিকানা দেওয়া আবশ্যক।',
          'A valid official email address is required for verification and login.',
          lang
        )
      );
      return;
    }

    if (!schoolPassword.trim() || schoolPassword.trim().length < 6) {
      setError(
        b(
          'কমপক্ষে ৬ অক্ষরের লগইন পাসওয়ার্ড দিন।',
          'Please set a login password of at least 6 characters.',
          lang
        )
      );
      return;
    }

    if (manualSchoolTypeMode && !customSchoolType.trim()) {
      setError(b('ম্যানুয়াল বিদ্যালয়ের ধরন লিখুন।', 'Please enter the manual school type.', lang));
      return;
    }

    const addrValidation = validateAddressHierarchy(addressSel, locationDb);

    if (!addrValidation.valid) {
      setError(b(addrValidation.errorBn ?? 'সঠিক ঠিকানা দিন।', addrValidation.errorEn ?? 'Invalid address.', lang));
      return;
    }

    const cleanCode = code.trim().toUpperCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    const derivedCat =
      effectiveType === 'KINDERGARTEN'
        ? 'Kindergarten'
        : effectiveType === 'MADRASA'
          ? 'Madrasa'
          : effectiveType === 'PRIMARY'
            ? 'Government'
            : 'Private';
    const classRangeStr = `${typePreview.defaultClasses[0]} – ${typePreview.defaultClasses[typePreview.defaultClasses.length - 1]}`;
    const adminUser = `head_${cleanCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const isAuto = addressSel.addressSource === 'AUTOMATIC';
    const resolvedUpazila = (
      addressSel.upazilaName ||
      addressSel.metroThanaName ||
      addressSel.cityCorporationName ||
      ''
    ).trim();
    const resolvedUnion = (
      addressSel.unionName ||
      addressSel.paurashavaName ||
      addressSel.wardName ||
      '-'
    ).trim();
    const resolvedVillage = (addressSel.villageName || '-').trim();
    const formattedAddress =
      (addressSel.fullAddress || '').trim() || formatFullBdAddress(addressSel, lang);

    const standardPublicId = generateStandardSchoolId(existingSchools);
    const newSchool: SchoolRecord = {
      id: cleanCode,
      schoolPublicId: standardPublicId,
      registrationId: `REG-2026-${cleanCode}`,
      code: cleanCode,
      eiin: eiin.trim() || 'PENDING-EIIN',
      coverImageUrl: RECOMMENDED_SCHOOL_COVERS[0].url,
      loginPassword: schoolPassword.trim(),
      nameBn: nameBn.trim(),
      nameEn: nameEn.trim() || nameBn.trim(),
      schoolType: effectiveType,
      customSchoolType: manualSchoolTypeMode ? customSchoolType.trim() : undefined,
      category: derivedCat,
      educationLevel: classRangeStr,
      establishedYear: '2026',
      mobile: mobile.trim(),
      email: cleanEmail,
      cluster: cluster.trim() || 'সাধারণ ক্লাস্টার',
      division: addressSel.divisionName.trim(),
      district: addressSel.districtName.trim(),
      upazila: resolvedUpazila,
      union: resolvedUnion || '-',
      village: resolvedVillage || '-',
      divisionId: isAuto ? addressSel.divisionId || undefined : undefined,
      districtId: isAuto ? addressSel.districtId || undefined : undefined,
      upazilaId: isAuto
        ? addressSel.upazilaId || addressSel.metroThanaId || addressSel.cityCorporationId || undefined
        : undefined,
      unionId: isAuto
        ? addressSel.unionId || addressSel.wardId || addressSel.paurashavaId || undefined
        : undefined,
      villageId: isAuto ? addressSel.villageId || undefined : undefined,
      fullAddress: formattedAddress,
      addressSource: addressSel.addressSource,
      addressVerified: isAuto,
      headTeacher: headTeacher.trim(),
      headTeacherMobile: headTeacherMobile.trim() || mobile.trim(),
      adminUsername: adminUser,
      studentCount: 0,
      teacherCount: 1,
      classRange: classRangeStr,
      approvedClasses: typePreview.defaultClasses,
      academicYear: '২০২৬',
      status: 'pending',
      approvalStatus: 'pending',
      registrationDate: todayIso,
      registrationMethod: mode,
      documents: [docName.trim() || 'school_registration_doc.pdf'],
      verifiedDate: 'অপেক্ষমান',
      attendanceRate: 0,
      schoolAdmins: [
        {
          id: `adm-${cleanCode}`,
          name: headTeacher.trim(),
          username: adminUser,
          email: cleanEmail,
          mobile: headTeacherMobile.trim() || mobile.trim(),
          roleType: 'Primary Admin',
          invitationStatus: 'Invited',
          permissions: ['students', 'teachers', 'attendance', 'exams', 'results', 'notices'],
          status: 'active',
          assignedAt: todayIso,
        },
      ],
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: todayIso,
          actor: mode === 'MANUAL' ? 'Central Admin' : headTeacher.trim(),
          action: mode === 'MANUAL' ? 'Manual Registration Created' : 'Online Application Submitted',
          fromStatus: 'New',
          toStatus: 'pending',
          note: `Method: ${mode}, Address: ${addressSel.addressSource}`,
        },
      ],
    };

    setSubmitting(true);
    setError('');
    try {
      const outcome = await onRegisterSchool(newSchool);
      if (outcome && outcome.ok === false) {
        setError(
          outcome.error ||
            b(
              'বিদ্যালয় নিবন্ধন ডাটাবেজে সংরক্ষণ করা যায়নি।',
              'Failed to save school registration to database.',
              lang
            )
        );
        return;
      }
      setSubmittedReceipt({
        nameBn: newSchool.nameBn,
        code: newSchool.code,
        email: cleanEmail,
        password: schoolPassword.trim(),
        verificationSent: outcome ? outcome.verificationEmailSent !== false : true,
        verificationWarning: outcome?.verificationErrorMessage,
      });
      setResendNotice(null);
      setError('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="school-reg-title"
        className="w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        {/* Royal-Blue Gradient Top Header */}
        <div className="shrink-0 bg-gradient-to-r from-blue-800 via-blue-700 to-blue-600 px-6 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h3 id="school-reg-title" className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                {mode === 'ONLINE'
                  ? 'School Registration & Approval System'
                  : b('ম্যানুয়াল স্কুল রেজিস্ট্রেশন (Central Admin)', 'Manual School Registration (Central Admin)', lang)}
              </h3>
              <p className="text-xs text-blue-100 truncate">
                {b('শিক্ষা প্রতিষ্ঠান নিবন্ধন ও অনুমোদন ব্যবস্থা', 'Institutional Onboarding & Central Approval Workflow', lang)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-right">
              <div className="text-[11px] leading-tight text-blue-100">
                <div className="font-bold text-white">{b('স্মার্ট শিক্ষা,', 'Smart Education,', lang)}</div>
                <div>{b('স্মার্ট বাংলাদেশ', 'Smart Bangladesh', lang)}</div>
              </div>
              {/* Crisp BD Circular Emblem */}
              <div className="w-8 h-8 rounded-full bg-[#006a4e] border-2 border-white/40 flex items-center justify-center shrink-0" aria-hidden="true">
                <span className="w-3.5 h-3.5 rounded-full bg-[#f42a41]" />
              </div>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              aria-label={tr('close', lang)}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 5-Step Progress Pipeline */}
        <div className="shrink-0 bg-slate-50/90 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 px-6 py-3.5">
          <div className="grid grid-cols-5 gap-2 max-w-3xl mx-auto">
            {[
              { step: 1, labelBn: 'নিবন্ধন ফর্ম', labelEn: 'Form', icon: PenLine, active: true },
              { step: 2, labelBn: 'ডকুমেন্ট আপলোড', labelEn: 'Documents', icon: FileText, active: false },
              { step: 3, labelBn: 'পর্যালোচনা চলছে', labelEn: 'Review', icon: Search, active: false },
              { step: 4, labelBn: 'অনুমোদিত', labelEn: 'Approved', icon: CheckCircle2, active: false },
              { step: 5, labelBn: 'সক্রিয়', labelEn: 'Active', icon: CheckCircle2, active: false },
            ].map((s, idx) => {
              const StepIcon = s.icon;
              return (
                <div key={s.step} className="relative flex flex-col items-center text-center">
                  {idx < 4 && (
                    <div
                      className={`hidden sm:block absolute top-4 left-[58%] w-[84%] h-0.5 ${
                        idx === 0 ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    />
                  )}
                  <div
                    className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border ${
                      s.active
                        ? 'bg-blue-600 border-blue-600 text-white shadow-sm ring-4 ring-blue-100 dark:ring-blue-950/60'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <StepIcon className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-[11px] font-bold mt-1 text-slate-800 dark:text-slate-200 leading-tight">
                    <span className="text-blue-700 dark:text-blue-400 mr-1">{s.step}</span>
                    {b(s.labelBn, s.labelEn, lang)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {submittedReceipt ? (
          <div className="p-6 space-y-4 text-xs overflow-y-auto">
            <div
              data-testid="school-reg-receipt"
              className={`p-4 rounded-xl border space-y-2.5 ${
                submittedReceipt.verificationSent
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {b(
                    'বিদ্যালয় নিবন্ধন Firebase-এ সংরক্ষিত হয়েছে!',
                    'School Registration Saved to Firebase!',
                    lang
                  )}
                </span>
              </div>
              <div className="font-mono font-bold text-slate-900 dark:text-white">
                {submittedReceipt.nameBn} · Code: {submittedReceipt.code} · {submittedReceipt.email}
              </div>
              {submittedReceipt.verificationSent ? (
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed flex items-start gap-2">
                  <MailCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    {b(
                      `${submittedReceipt.email} ঠিকানায় Gmail ভেরিফিকেশন লিংক পাঠানো হয়েছে। ইনবক্স/স্প্যাম ফোল্ডার থেকে লিংক ভেরিফাই করুন; তারপর Central Admin অনুমোদন করলেই স্কুল অ্যাডমিন ড্যাশবোর্ডে লগইন করতে পারবেন।`,
                      `A Gmail verification link was sent to ${submittedReceipt.email}. Verify the link in Inbox/Spam, and once Central Admin approves the school, you can sign in to the School Admin dashboard.`,
                      lang
                    )}
                  </span>
                </p>
              ) : (
                <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
                  {submittedReceipt.verificationWarning ||
                    b(
                      'অ্যাকাউন্ট তৈরি হয়েছে কিন্তু ভেরিফিকেশন ইমেইল তাৎক্ষণিক পাঠানো যায়নি। নিচের "পুনরায় ভেরিফিকেশন ইমেইল পাঠান" বাটনে ক্লিক করুন।',
                      'Account saved, but the verification email could not be dispatched automatically. Click "Resend Verification Email" below.',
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
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={resendBusy}
                data-testid="school-reg-resend-btn"
                onClick={() => void handleResendVerification()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resendBusy ? 'animate-spin' : ''}`} />
                <span>{b('পুনরায় ভেরিফিকেশন ইমেইল পাঠান', 'Resend Verification Email', lang)}</span>
              </button>
              <button
                type="button"
                data-testid="school-reg-done-btn"
                onClick={resetAndClose}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                {b('ঠিক আছে', 'Done', lang)}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col flex-1 min-h-0 text-xs">
          <div className="overflow-y-auto flex-1 px-6 py-4 space-y-5">
            {/* Blue Strip Title + Info Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50 overflow-hidden">
              <div className="bg-gradient-to-r from-blue-700 to-blue-600 text-white px-4 py-2 font-bold text-sm flex items-center gap-2">
                <Building2 className="w-4 h-4" />
                {b('বিদ্যালয় নিবন্ধন ফর্ম', 'School Registration Form', lang)}
              </div>
              <div className="px-4 py-2 text-[11px] font-medium text-blue-800 dark:text-blue-200 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{b('সঠিক তথ্য প্রদান করুন, এটি পরবর্তীতে পরিবর্তন করা যাবে।', 'Provide accurate details; verified records can be updated later.', lang)}</span>
              </div>
            </div>
          {/* A. Basic School Information */}
          <div className="space-y-3">
            <div className="font-bold text-sm text-slate-900 dark:text-white">
              {b('১. বিদ্যালয়ের মৌলিক তথ্য', '1. School Basic Information', lang)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">{b('বিদ্যালয়ের নাম (বাংলা) *', 'School Name (BN) *', lang)}</label>
                <input
                  type="text"
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  placeholder={b('বিদ্যালয়ের পূর্ণ নাম (বাংলায়)', 'Official school name (Bangla)', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('বিদ্যালয়ের নাম (English)', 'School Name (EN)', lang)}</label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder={b('ইংরেজিতে বিদ্যালয়ের নাম', 'Official school name (English)', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('রেজিস্ট্রেশন কোড *', 'Registration Code *', lang)}</label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={b('স্কুল কোড', 'School code', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('EIIN নম্বর', 'School EIIN Number', lang)}</label>
                <input
                  type="text"
                  value={eiin}
                  onChange={(e) => setEiin(e.target.value)}
                  placeholder={b('৬ সংখ্যার EIIN (যদি থাকে)', '6-digit EIIN (optional)', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('অফিসিয়াল মোবাইল *', 'School Mobile *', lang)}</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder={b('১১ সংখ্যার মোবাইল নম্বর', '11-digit mobile number', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('অফিসিয়াল Gmail / Email *', 'Official Gmail / Email *', lang)}</label>
                <input
                  type="email"
                  required
                  data-testid="school-reg-email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={b('অফিসিয়াল ইমেইল ঠিকানা', 'Official email address', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('প্রাথমিক শিক্ষা ক্লাস্টার', 'Primary Education Cluster', lang)}</label>
                <input
                  type="text"
                  value={cluster}
                  onChange={(e) => setCluster(e.target.value)}
                  placeholder={b('শিক্ষা ক্লাস্টারের নাম', 'Education cluster name', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('প্রধান শিক্ষক / অধ্যক্ষ *', 'Head Teacher *', lang)}</label>
                <input
                  type="text"
                  value={headTeacher}
                  onChange={(e) => setHeadTeacher(e.target.value)}
                  placeholder={b('প্রধান শিক্ষকের পূর্ণ নাম', 'Head Teacher full name', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('প্রধান শিক্ষকের মোবাইল', 'Head Teacher Mobile', lang)}</label>
                <input
                  type="tel"
                  value={headTeacherMobile}
                  onChange={(e) => setHeadTeacherMobile(e.target.value)}
                  placeholder={b('১১ সংখ্যার মোবাইল নম্বর', '11-digit mobile number', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('বিদ্যালয় লগইন পাসওয়ার্ড *', 'School Login Password *', lang)}</label>
                <input
                  type="password"
                  value={schoolPassword}
                  onChange={(e) => setSchoolPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {/* B. School Type Configuration */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                {b('২. বিদ্যালয়ের ধরন (School Type Configuration)', '2. School Type Configuration', lang)}
              </div>
              <button
                type="button"
                onClick={() => setManualSchoolTypeMode((m) => !m)}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {manualSchoolTypeMode
                  ? b('প্রস্তাবিত তালিকা ব্যবহার করুন', 'Use Predefined School Types', lang)
                  : b('School Type খুঁজে পাচ্ছেন না? → Manual Entry / Other', "Can't find School Type? → Manual Entry", lang)}
              </button>
            </div>

            {!manualSchoolTypeMode ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                <div>
                  <label className="block font-semibold mb-1">{b('School Type নির্বাচন করুন *', 'Select School Type *', lang)}</label>
                  <select
                    value={schoolType}
                    onChange={(e) => setSchoolType(e.target.value as SchoolTypeCode)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 outline-none"
                  >
                    {SCHOOL_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.labelBn} / {opt.labelEn} ({opt.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {b('স্বয়ংক্রিয় কনফিগারেশন:', 'Auto-loaded Configuration:', lang)}{' '}
                    <span className="font-mono text-blue-700 dark:text-blue-400">school_type = {effectiveType}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    {b('অনুমোদিত শ্রেণি:', 'Classes:', lang)} {typePreview.defaultClasses.join(', ')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {b(typePreview.excludedDescriptionBn, typePreview.excludedDescriptionEn, lang)}
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className="block font-semibold mb-1">
                  {b('বিদ্যালয়ের ধরন নিজে লিখুন (Manual Entry) *', 'Enter School Type Manually *', lang)}
                </label>
                <input
                  type="text"
                  value={customSchoolType}
                  onChange={(e) => setCustomSchoolType(e.target.value)}
                  placeholder={b('বিদ্যালয়ের ধরন লিখুন', 'Enter institution type', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 outline-none"
                />
              </div>
            )}
          </div>

          {/* C. Bangladesh Administrative Address (Automatic Cascading + Manual Entry Fallback) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3" data-testid="school-reg-location-section">
            <CascadingLocationSelector
              value={addressSel}
              onChange={(next) => {
                setAddressSel(next);
                setError('');
              }}
              locationDb={locationDb}
              postcodes={postcodes}
              lang={lang}
              allowManualFallback={true}
              allowAreaModeSwitch={true}
              labelPrefix={b('৩. ', '3. ', lang)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block font-semibold mb-1">{b('বিস্তারিত ঠিকানা (বাড়ি/রোড/পোস্ট)', 'Full Street Address', lang)}</label>
                <input
                  type="text"
                  value={addressSel.fullAddress}
                  onChange={(e) => setAddressSel((prev) => ({ ...prev, fullAddress: e.target.value }))}
                  placeholder={b('রোড নং ০৪, বাজার সংলগ্ন', 'Road / House / Landmark', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  <FileText className="w-3.5 h-3.5 inline mr-1" />
                  {b('প্রয়োজনীয় ডকুমেন্ট সংযুক্তি (External URL প্রস্তাবিত)', 'Required Documents Attachment (External URL Recommended)', lang)}
                </label>
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono mb-2"
                />
                <UniversalFileUrlManager
                  lang={lang}
                  category="documents"
                  scopeId={code.trim() || 'school_reg'}
                  titleBn="নিবন্ধন ডকুমেন্ট (PDF / ছবির External URL)"
                  titleEn="Registration Document (PDF / Image External URL)"
                  currentUrl={docExternalUrl}
                  currentFileName={docName}
                  allowOptionalStorageUpload={false}
                  compact
                  testIdPrefix="school-reg-doc-url"
                  onAttached={(res) => {
                    if (res.ok && res.url) {
                      setDocExternalUrl(res.url);
                      if (!docName.trim()) setDocName(res.url);
                    }
                  }}
                  onRemove={() => setDocExternalUrl('')}
                />
              </div>
            </div>
          </div>

            {/* Important Guidelines Box + Submit CTA */}
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-800/50 p-4 space-y-1.5 text-xs">
              <div className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                {b('গুরুত্বপূর্ণ নির্দেশনা', 'Important Guidelines', lang)}
              </div>
              <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {b('School Type নির্বাচন করুন এবং সঠিক ঠিকানা নির্বাচন করুন।', 'Select the School Type and complete the address hierarchy.', lang)}
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {b('Automatic Selection আপনার জন্য উত্তম, তবে প্রয়োজন হলে Manual Entry ব্যবহার করুন।', 'Use Automatic BD Selection when available, or switch to Manual Entry.', lang)}
                </li>
              </ul>
            </div>

            {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          </div>

          <div className="shrink-0 flex items-center justify-between gap-2 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
            <button
              type="button"
              disabled={submitting}
              onClick={resetAndClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-50"
            >
              {tr('cancel', lang)}
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="school-reg-submit-btn"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <span>
                {submitting
                  ? b('সংরক্ষণ হচ্ছে...', 'Saving...', lang)
                  : b('নিবন্ধন করুন', 'Submit Registration', lang)}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  PauseCircle,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, Role, UserAccountLifecycleRecord } from '../types';
import { b } from '../i18n/translations';
import { authorizedApiFetch, getStoredPortalBearerToken } from '../utils/apiAuthClient';
import {
  auth,
  reauthenticateCurrentFirebaseUser,
  signOutFirebase,
  type FirebaseLifecycleGateInfo,
} from '../firebase';
import { saveAccountLifecycleToFirestore } from '../firebaseCollections';
import {
  calculateGraceDaysRemaining,
  evaluateSelfDeactivationOrDeletionGuard,
} from '../utils/accountLifecycleEngine';

interface AccountLifecycleSettingsPanelProps {
  uid: string;
  email: string;
  role: Role;
  schoolId?: string;
  lang: Language;
  activeSchoolAdminCount?: number;
  activeSuperAdminCount?: number;
  lifecycle: UserAccountLifecycleRecord | null;
  onLifecycleUpdated: (record: UserAccountLifecycleRecord) => void;
  onForceSignOutAfterLifecycleChange: (messageBn: string, messageEn: string) => void;
}

export const AccountLifecycleSettingsPanel: React.FC<AccountLifecycleSettingsPanelProps> = ({
  uid,
  email,
  role,
  schoolId,
  lang,
  activeSchoolAdminCount = 1,
  activeSuperAdminCount = 1,
  lifecycle,
  onLifecycleUpdated,
  onForceSignOutAfterLifecycleChange,
}) => {
  const [modalMode, setModalMode] = useState<'deactivate' | 'delete' | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [replacementAdminEmail, setReplacementAdminEmail] = useState('');
  const [reason, setReason] = useState('');
  const [confirmKeyword, setConfirmKeyword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isFirebasePasswordUser = Boolean(
    auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
  );
  const isPortalUser = Boolean(getStoredPortalBearerToken()) && !auth.currentUser;
  const needsPasswordInput = isFirebasePasswordUser || isPortalUser;

  const previewGuard = evaluateSelfDeactivationOrDeletionGuard({
    action: modalMode === 'deactivate' ? 'temporarily_deactivate' : 'request_permanent_deletion',
    role,
    email,
    otherActiveSuperAdminsCount: Math.max(0, activeSuperAdminCount - 1),
    otherActiveSchoolAdminsCount: Math.max(0, activeSchoolAdminCount - 1),
    replacementAdminEmail: replacementAdminEmail || undefined,
  });

  const requiresSuccessionHandover =
    previewGuard.reasonCode === 'LAST_SUPER_ADMIN_REQUIRES_SUCCESSION' ||
    previewGuard.reasonCode === 'LAST_SCHOOL_ADMIN_REQUIRES_HANDOVER';

  const openActionModal = (mode: 'deactivate' | 'delete') => {
    setModalMode(mode);
    setCurrentPassword('');
    setConfirmKeyword('');
    setErrorMsg('');
    setReason('');
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMode) return;
    setErrorMsg('');

    const expectedWord = modalMode === 'deactivate' ? 'DEACTIVATE' : 'DELETE';
    if (confirmKeyword.trim().toUpperCase() !== expectedWord) {
      setErrorMsg(
        b(
          `নিশ্চিত করতে "${expectedWord}" শব্দটি সঠিকভাবে লিখুন।`,
          `Type "${expectedWord}" exactly to confirm.`,
          lang
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      if (auth.currentUser) {
        const reauth = await reauthenticateCurrentFirebaseUser(
          isFirebasePasswordUser ? currentPassword : undefined
        );
        if (!reauth.ok) {
          setErrorMsg(b(reauth.errorBn || 'যাচাই ব্যর্থ', reauth.errorEn || 'Verification failed', lang));
          setSubmitting(false);
          return;
        }
      }

      const apiAction =
        modalMode === 'deactivate' ? 'temporarily_deactivate' : 'request_permanent_deletion';

      const resp = await authorizedApiFetch('/api/account/lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: apiAction,
          currentPassword: currentPassword || undefined,
          replacementAdminEmail: replacementAdminEmail || undefined,
          reason: reason || undefined,
        }),
      });
      const json = (await resp.json().catch(() => null)) as
        | {
            ok?: boolean;
            errorBn?: string;
            errorEn?: string;
            lifecycle?: UserAccountLifecycleRecord;
          }
        | null;

      if (!resp.ok || !json?.ok || !json.lifecycle) {
        setErrorMsg(
          b(
            json?.errorBn || 'অ্যাকাউন্ট স্ট্যাটাস পরিবর্তন করা যায়নি।',
            json?.errorEn || 'Could not update account status.',
            lang
          )
        );
        setSubmitting(false);
        return;
      }

      if (auth.currentUser) {
        await saveAccountLifecycleToFirestore(json.lifecycle);
        await signOutFirebase().catch(() => {});
      }

      onLifecycleUpdated(json.lifecycle);
      setModalMode(null);
      if (modalMode === 'deactivate') {
        onForceSignOutAfterLifecycleChange(
          'আপনার অ্যাকাউন্টটি সাময়িকভাবে ডিঅ্যাক্টিভেট করা হয়েছে ও নিশ্চিতকরণ বার্তা নথিভুক্ত হয়েছে। সকল প্রাতিষ্ঠানিক ও ব্যক্তিগত তথ্য সুরক্ষিত রয়েছে।',
          'Your account has been temporarily deactivated and a status alert has been logged. All school and personal data remain preserved.'
        );
      } else {
        onForceSignOutAfterLifecycleChange(
          '৩০ দিনের গ্রেস পিরিয়ডসহ অ্যাকাউন্ট স্থায়ীভাবে ডিলিটের অনুরোধ গৃহীত হয়েছে ও সতর্কবার্তা নথিভুক্ত হয়েছে। ৩০ দিনের মধ্যে লগইন করে বাতিল করতে পারবেন।',
          'Permanent deletion scheduled with a 30-day grace window and alert logged. Sign in within 30 days to cancel anytime.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4" data-testid="account-lifecycle-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>
              {b(
                'অ্যাকাউন্ট স্ট্যাটাস, সাময়িক ডিঅ্যাক্টিভেশন ও স্থায়ী ডিলিট নিয়ন্ত্রণ',
                'Account Status, Temporary Deactivation & Deletion',
                lang
              )}
            </span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {b(
              'আপনার ব্যক্তিগত অ্যাকাউন্ট সাময়িকভাবে বন্ধ বা স্থায়ীভাবে ডিলিট করলেও বিদ্যালয়, শিক্ষার্থী, শিক্ষক ও পরীক্ষার কোনো প্রাতিষ্ঠানিক ডেটা মুছে যাবে না।',
              'Deactivating or deleting your personal login never deletes shared institutional school, student, teacher, attendance, or result records.',
              lang
            )}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
          {b(
            `অবস্থা: ${lifecycle?.status === 'active' || !lifecycle ? 'সক্রিয় (Active)' : lifecycle.status}`,
            `Status: ${lifecycle?.status || 'active'}`,
            lang
          )}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 flex flex-col justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <PauseCircle className="w-4 h-4" />
              <span>{b('সাময়িকভাবে অ্যাকাউন্ট ডিঅ্যাক্টিভেট করুন', 'Temporarily Deactivate Account', lang)}</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {b(
                'আপনার প্রোফাইল ও ডেটা সংরক্ষিত থাকবে এবং ড্যাশবোর্ড অ্যাক্সেস সাময়িকভাবে বন্ধ থাকবে। পুনরায় লগইন করলেই আবার সক্রিয় করতে পারবেন।',
                'Keeps all profile and school data intact while pausing dashboard access until you reactivate by logging back in.',
                lang
              )}
            </p>
          </div>
          <button
            type="button"
            data-testid="open-deactivate-account-btn"
            onClick={() => openActionModal('deactivate')}
            className="h-9 px-3.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 hover:bg-amber-50 text-amber-800 dark:text-amber-300 text-xs font-bold cursor-pointer self-start"
          >
            {b('সাময়িকভাবে ডিঅ্যাক্টিভেট করুন', 'Temporarily Deactivate', lang)}
          </button>
        </div>

        <div className="rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50/50 dark:bg-red-950/20 p-3.5 flex flex-col justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-red-900 dark:text-red-300 flex items-center gap-1.5">
              <Trash2 className="w-4 h-4" />
              <span>{b('স্থায়ীভাবে অ্যাকাউন্ট ডিলিট (৩০ দিন সময়)', 'Permanently Delete Account (30-Day Grace)', lang)}</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {b(
                'ডিলিট অনুরোধের পর ৩০ দিনের গ্রেস পিরিয়ড থাকবে। এই সময়ের মধ্যে লগইন করে ডিলিট বাতিল করা যাবে। ৩০ দিন পর ব্যক্তিগত লগইন স্থায়ীভাবে অপসারণ হবে।',
                'Enters a 30-day pending deletion window. Sign back in anytime within 30 days to cancel deletion; permanent removal runs after 30 days.',
                lang
              )}
            </p>
          </div>
          <button
            type="button"
            data-testid="open-delete-account-btn"
            onClick={() => openActionModal('delete')}
            className="h-9 px-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer self-start"
          >
            {b('স্থায়ী ডিলিট অনুরোধ করুন', 'Request Permanent Deletion', lang)}
          </button>
        </div>
      </div>

      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid={`lifecycle-confirm-modal-${modalMode}`}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div
              className={`px-5 py-4 flex items-center justify-between text-white ${
                modalMode === 'delete' ? 'bg-red-600' : 'bg-amber-600'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <AlertTriangle className="w-4 h-4" />
                <span>
                  {modalMode === 'deactivate'
                    ? b('অ্যাকাউন্ট সাময়িক ডিঅ্যাক্টিভেশন নিশ্চিত করুন', 'Confirm Temporary Deactivation', lang)
                    : b('স্থায়ী অ্যাকাউন্ট ডিলিট সতর্কবার্তা (৩০ দিন)', 'Permanent Account Deletion (30-Day Grace)', lang)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAction} className="p-5 space-y-3.5 text-xs">
              <div
                className={`rounded-xl border p-3 leading-relaxed ${
                  modalMode === 'delete'
                    ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                    : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                }`}
              >
                {modalMode === 'delete'
                  ? b(
                      'সতর্কতা: ৩০ দিনের মধ্যে বাতিল না করলে আপনার ব্যক্তিগত অ্যাকাউন্ট স্থায়ীভাবে মুছে যাবে। তবে বিদ্যালয়ের ছাত্র, শিক্ষক, হাজিরা, পরীক্ষা ও রেজাল্ট ডেটা অক্ষুণ্ণ থাকবে।',
                      'Warning: Unless cancelled within 30 days, your personal login will be permanently deleted. Shared school, student, teacher, attendance, and exam records remain intact.',
                      lang
                    )
                  : b(
                      'আপনার অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় করা হবে এবং সকল ডিভাইস থেকে লগআউট হয়ে যাবে। পরে লগইন করে সহজেই পুনরায় সক্রিয় করা যাবে।',
                      'Your account will be paused and signed out across devices. You can reactivate immediately on your next sign-in.',
                      lang
                    )}
              </div>

              {!previewGuard.allowed && !requiresSuccessionHandover && (
                <div className="rounded-xl border border-red-300 dark:border-red-700 bg-red-100/70 dark:bg-red-950/50 p-3 font-semibold text-red-800 dark:text-red-200">
                  {b(previewGuard.reasonBn || '', previewGuard.reasonEn || '', lang)}
                </div>
              )}

              {requiresSuccessionHandover && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {b(
                      'বিকল্প সক্রিয় স্কুল অ্যাডমিনের ইমেইল (বাধ্যতামূলক)',
                      'Designated Replacement Active School Admin Email (Required)',
                      lang
                    )}
                  </label>
                  <input
                    type="email"
                    required
                    value={replacementAdminEmail}
                    onChange={(e) => setReplacementAdminEmail(e.target.value)}
                    placeholder="replacement-admin@school.edu.bd"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {b('কারণ (ঐচ্ছিক)', 'Reason (Optional)', lang)}
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={b('সংক্ষিপ্ত কারণ লিখুন...', 'Brief reason...', lang)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {needsPasswordInput ? (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {b('পরিচয় যাচাইয়ে বর্তমান পাসওয়ার্ড লিখুন', 'Current Password (Identity Verification)', lang)}
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {b(
                    'নিশ্চিত করার সময় Google পুনরায় যাচাই পপ-আপ প্রদর্শিত হবে।',
                    'A Google re-authentication prompt will verify your identity on submit.',
                    lang
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {b(
                    `নিশ্চিত করতে টাইপ করুন: ${modalMode === 'deactivate' ? 'DEACTIVATE' : 'DELETE'}`,
                    `Type ${modalMode === 'deactivate' ? 'DEACTIVATE' : 'DELETE'} to confirm`,
                    lang
                  )}
                </label>
                <input
                  type="text"
                  required
                  data-testid="lifecycle-confirm-keyword-input"
                  value={confirmKeyword}
                  onChange={(e) => setConfirmKeyword(e.target.value)}
                  placeholder={modalMode === 'deactivate' ? 'DEACTIVATE' : 'DELETE'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                />
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 p-2.5 text-red-700 dark:text-red-300 font-semibold">
                  {errorMsg}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  {b('বাতিল', 'Cancel', lang)}
                </button>
                <button
                  type="submit"
                  data-testid="lifecycle-confirm-submit-btn"
                  disabled={submitting || (!previewGuard.allowed && !requiresSuccessionHandover)}
                  className={`h-9 px-4 rounded-lg text-white font-bold disabled:opacity-50 cursor-pointer ${
                    modalMode === 'delete'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {submitting
                    ? b('প্রক্রিয়া চলছে...', 'Processing...', lang)
                    : modalMode === 'deactivate'
                      ? b('সাময়িক ডিঅ্যাক্টিভেট নিশ্চিত করুন', 'Confirm Deactivation', lang)
                      : b('৩০ দিনের ডিলিট অনুরোধ পাঠান', 'Schedule Deletion (30 Days)', lang)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface AccountRecoveryLifecycleModalProps {
  gate: FirebaseLifecycleGateInfo | null;
  portalCredentials?: { identifier: string; password: string } | null;
  lang: Language;
  onRecovered: (params: { portalToken?: string }) => Promise<void> | void;
  onCloseSignOut: () => void;
}

export const AccountRecoveryLifecycleModal: React.FC<AccountRecoveryLifecycleModalProps> = ({
  gate,
  portalCredentials,
  lang,
  onRecovered,
  onCloseSignOut,
}) => {
  const [passwordInput, setPasswordInput] = useState(portalCredentials?.password ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!gate || gate.status === 'permanently_deleted') return null;

  const isDeletionPending =
    gate.status === 'deletion_requested' || gate.status === 'pending_deletion';
  const daysRemaining = gate.deletionScheduledAt
    ? calculateGraceDaysRemaining(gate.deletionScheduledAt)
    : 30;
  const scheduledDateText = gate.deletionScheduledAt
    ? gate.deletionScheduledAt.slice(0, 10)
    : '';

  const isFirebasePasswordUser = Boolean(
    auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
  );

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      let idToken: string | undefined;
      if (auth.currentUser) {
        const reauth = await reauthenticateCurrentFirebaseUser(
          isFirebasePasswordUser ? passwordInput : undefined
        );
        if (!reauth.ok) {
          setErrorMsg(b(reauth.errorBn || 'যাচাই ব্যর্থ', reauth.errorEn || 'Verification failed', lang));
          setSubmitting(false);
          return;
        }
        idToken = await auth.currentUser.getIdToken(true);
      }

      const action = isDeletionPending ? 'cancel_deletion' : 'reactivate';
      const resp = await authorizedApiFetch('/api/account/lifecycle-recover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          action,
          idToken,
          identifier: portalCredentials?.identifier,
          password: portalCredentials?.password || passwordInput || undefined,
        }),
      });
      const json = (await resp.json().catch(() => null)) as
        | {
            ok?: boolean;
            errorBn?: string;
            errorEn?: string;
            lifecycle?: UserAccountLifecycleRecord;
            portalToken?: string;
          }
        | null;

      if (!resp.ok || !json?.ok) {
        setErrorMsg(
          b(
            json?.errorBn || 'অ্যাকাউন্ট পুনরুদ্ধার করা যায়নি।',
            json?.errorEn || 'Failed to recover account.',
            lang
          )
        );
        setSubmitting(false);
        return;
      }

      if (auth.currentUser && json.lifecycle) {
        await saveAccountLifecycleToFirestore(json.lifecycle);
      }

      await onRecovered({ portalToken: json.portalToken });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="account-recovery-lifecycle-modal"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div
          className={`px-5 py-4 text-white flex items-center justify-between ${
            isDeletionPending ? 'bg-red-600' : 'bg-amber-600'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-extrabold">
            {isDeletionPending ? <CalendarClock className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
            <span>
              {isDeletionPending
                ? b('অ্যাকাউন্ট ডিলিট বাতিল করুন', 'Cancel Account Deletion', lang)
                : b('অ্যাকাউন্ট পুনরায় সক্রিয় করুন', 'Reactivate Your Account', lang)}
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseSignOut}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleRecover} className="p-5 space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white">
              {gate.displayName} ({gate.email || gate.uid})
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {isDeletionPending
                ? b(
                    `আপনার অ্যাকাউন্টটি স্থায়ীভাবে ডিলিটের অপেক্ষায় রয়েছে (${scheduledDateText})। এখনো ${daysRemaining} দিন বাকি আছে। নিচের বাটনে ক্লিক করে ডিলিট বাতিল করুন।`,
                    `Your account is scheduled for permanent deletion on ${scheduledDateText} (${daysRemaining} days remaining). Click below to cancel deletion and restore access.`,
                    lang
                  )
                : b(
                    'আপনার অ্যাকাউন্টটি সাময়িকভাবে ডিঅ্যাক্টিভেট করা হয়েছিল। এখন পুনরায় সক্রিয় করলে আগের সব প্রোফাইল ও প্রাতিষ্ঠানিক ডেটা স্বাভাবিকভাবে চালু হবে।',
                    'Your account is currently temporarily deactivated. Reactivating immediately restores your dashboard with all prior data intact.',
                    lang
                  )}
            </p>
          </div>

          {(isFirebasePasswordUser || (!auth.currentUser && !portalCredentials?.password)) && (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {b('পাসওয়ার্ড দিয়ে পরিচয় নিশ্চিত করুন', 'Confirm Password to Continue', lang)}
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 p-2.5 text-red-700 dark:text-red-300 font-semibold">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={onCloseSignOut}
              className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
            >
              {b('লগআউট থাকুন', 'Stay Signed Out', lang)}
            </button>
            <button
              type="submit"
              data-testid="lifecycle-recover-submit-btn"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {submitting
                  ? b('পুনরুদ্ধার হচ্ছে...', 'Restoring...', lang)
                  : isDeletionPending
                    ? b('অ্যাকাউন্ট ডিলিট বাতিল করুন', 'Cancel Deletion & Restore', lang)
                    : b('অ্যাকাউন্ট পুনরায় সক্রিয় করুন', 'Reactivate Account', lang)}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

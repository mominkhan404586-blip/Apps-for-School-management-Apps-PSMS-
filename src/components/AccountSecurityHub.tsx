import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Phone,
  Save,
  Shield,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import type {
  Language,
  Role,
  SchoolRecord,
  UserAccountLifecycleRecord,
  UserLoginEventRecord,
  UserSecurityDeviceRecord,
} from '../types';
import { b } from '../i18n/translations';
import { authorizedApiFetch, clearStoredPortalBearerToken, getStoredPortalBearerToken } from '../utils/apiAuthClient';
import {
  auth,
  confirmFirebasePhoneOtpVerification,
  finishFirebasePhoneMfaEnrollment,
  getFirebaseEnrolledMfaFactors,
  refreshCurrentFirebaseEmailAndSync,
  requestFirebaseEmailChangeSafely,
  sendEmailVerificationSafely,
  sendFirebasePasswordReset,
  sendFirebasePhoneOtpVerification,
  signOutFirebase,
  startFirebasePhoneMfaEnrollment,
  syncOwnFirebaseProfile,
  unenrollFirebaseMfaFactor,
  updateFirebasePasswordSafely,
} from '../firebase';
import {
  loadAccountLifecycleFromFirestore,
  loadSecuritySessionsFromFirestore,
  recordSecurityDeviceAndLoginEvent,
  revokeAllSecuritySessionsInFirestore,
} from '../firebaseCollections';
import {
  evaluatePasswordStrength,
  parseDeviceLabelFromUserAgent,
  validatePersonalProfilePatch,
} from '../utils/accountLifecycleEngine';
import type { SystemSettingsState } from '../utils/settingsEngine';
import { AccountLifecycleSettingsPanel } from './AccountLifecycleModals';

export interface AccountSecurityHubProps {
  mode: 'account_profile' | 'security_privacy';
  role: Role;
  lang: Language;
  settings: SystemSettingsState;
  actorName: string;
  actorId: string;
  actorEmail?: string;
  actorPhone?: string;
  actorAvatarUrl?: string;
  activeSchool?: SchoolRecord;
  activeSchoolAdminCount?: number;
  activeSuperAdminCount?: number;
  onUpdateSettings: (next: SystemSettingsState) => void;
  onOpenPhotoEditor?: () => void;
  onUpdateActorProfile?: (
    patch: { displayName: string; email: string; phone: string },
    options?: { skipCloudUserSync?: boolean }
  ) => void;
  onToast: (bn: string, en: string) => void;
  onForceSignOutAfterLifecycleChange: (messageBn: string, messageEn: string) => void;
}

export const AccountSecurityHub: React.FC<AccountSecurityHubProps> = ({
  mode,
  role,
  lang,
  settings,
  actorName,
  actorId,
  actorEmail = '',
  actorPhone = '',
  actorAvatarUrl,
  activeSchool,
  activeSchoolAdminCount = 1,
  activeSuperAdminCount = 1,
  onUpdateSettings,
  onOpenPhotoEditor,
  onUpdateActorProfile,
  onToast,
  onForceSignOutAfterLifecycleChange,
}) => {
  const effectiveUid = auth.currentUser?.uid || actorId;

  // Personal Profile State
  const [displayName, setDisplayName] = useState(actorName);
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [phone, setPhone] = useState(actorPhone);
  const [presentAddress, setPresentAddress] = useState('');
  const [permanentAddress, setPermanentAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Email Verification & Update State
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailChangePassword, setEmailChangePassword] = useState('');
  const [emailUpdating, setEmailUpdating] = useState(false);
  const [emailStatusNote, setEmailStatusNote] = useState('');

  // Mobile OTP State
  const [otpPhoneInput, setOtpPhoneInput] = useState(actorPhone);
  const [otpConfirmation, setOtpConfirmation] = useState<ConfirmationResult | null>(null);
  const [otpTargetE164, setOtpTargetE164] = useState('');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpCountdownSec, setOtpCountdownSec] = useState(0);
  const [otpExpirySec, setOtpExpirySec] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpNotice, setOtpNotice] = useState('');
  const [mobileVerifiedState, setMobileVerifiedState] = useState(false);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState('');

  // Devices, Login History, 2FA & Lifecycle State
  const [devices, setDevices] = useState<UserSecurityDeviceRecord[]>([]);
  const [loginEvents, setLoginEvents] = useState<UserLoginEventRecord[]>([]);
  const [lifecycle, setLifecycle] = useState<UserAccountLifecycleRecord | null>(null);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [mfaFactors, setMfaFactors] = useState(() => getFirebaseEnrolledMfaFactors());
  const [mfaPhoneInput, setMfaPhoneInput] = useState(actorPhone);
  const [mfaVerificationId, setMfaVerificationId] = useState('');
  const [mfaOtpInput, setMfaOtpInput] = useState('');
  const [mfaNotice, setMfaNotice] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);

  useEffect(() => {
    setDisplayName(actorName);
    setPhone(actorPhone);
    setOtpPhoneInput((prev) => prev || actorPhone);
    setMfaPhoneInput((prev) => prev || actorPhone);
  }, [actorName, actorPhone]);

  useEffect(() => {
    if (otpCountdownSec <= 0) return;
    const t = window.setTimeout(() => setOtpCountdownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [otpCountdownSec]);

  useEffect(() => {
    if (otpExpirySec <= 0) return;
    const t = window.setTimeout(() => setOtpExpirySec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [otpExpirySec]);

  useEffect(() => {
    let active = true;
    const hydrateSecurityOverview = async () => {
      try {
        const resp = await authorizedApiFetch('/api/account/overview');
        if (resp.ok) {
          const json = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            profileExtras?: Record<string, unknown>;
            lifecycle?: UserAccountLifecycleRecord;
            devices?: UserSecurityDeviceRecord[];
            loginEvents?: UserLoginEventRecord[];
          } | null;
          if (active && json?.ok) {
            const p = json.profileExtras ?? {};
            if (typeof p.fatherName === 'string') setFatherName(p.fatherName);
            if (typeof p.motherName === 'string') setMotherName(p.motherName);
            if (typeof p.dob === 'string') setDob(p.dob);
            if (p.gender === 'Female' || p.gender === 'Other' || p.gender === 'Male') {
              setGender(p.gender);
            }
            if (typeof p.presentAddress === 'string') setPresentAddress(p.presentAddress);
            if (typeof p.permanentAddress === 'string') setPermanentAddress(p.permanentAddress);
            if (typeof p.emergencyContact === 'string') setEmergencyContact(p.emergencyContact);
            if (typeof p.phone === 'string' && p.phone) setPhone(p.phone);
            if (json.lifecycle) {
              setLifecycle(json.lifecycle);
              if (json.lifecycle.mobileVerified) setMobileVerifiedState(true);
            }
            if (Array.isArray(json.devices)) setDevices(json.devices);
            if (Array.isArray(json.loginEvents)) setLoginEvents(json.loginEvents);
          }
        }
      } catch {
        // Offline / client-only mode
      }

      if (auth.currentUser && auth.currentUser.emailVerified) {
        const [fsSec, fsLc] = await Promise.all([
          loadSecuritySessionsFromFirestore(auth.currentUser.uid),
          loadAccountLifecycleFromFirestore(auth.currentUser.uid),
        ]);
        if (active && fsSec) {
          if (fsSec.devices.length > 0) setDevices(fsSec.devices);
          if (fsSec.loginEvents.length > 0) setLoginEvents(fsSec.loginEvents);
        }
        if (active && fsLc) {
          setLifecycle(fsLc);
          if (fsLc.mobileVerified) setMobileVerifiedState(true);
        }
      }
    };
    void hydrateSecurityOverview();
    return () => {
      active = false;
    };
  }, [effectiveUid]);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const currentEmail = auth.currentUser?.email || actorEmail || '';
  const emailVerified = Boolean(auth.currentUser?.emailVerified || currentEmail);
  const currentDevice = useMemo(
    () =>
      parseDeviceLabelFromUserAgent(
        typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Browser'
      ),
    []
  );
  const currentDeviceId = `dev_${currentDevice.browser}_${currentDevice.os}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );

  const handleSavePersonalProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    const validation = validatePersonalProfilePatch(role, {
      displayName,
      fatherName,
      motherName,
      dob,
      gender,
      phone,
      email: currentEmail,
      presentAddress,
      permanentAddress,
      emergencyContact,
    });
    if (!validation.valid) {
      setProfileError(b(validation.errorBn || 'তথ্য সঠিক নয়', validation.errorEn || 'Invalid data', lang));
      return;
    }

    setProfileSaving(true);
    try {
      const resp = await authorizedApiFetch('/api/account/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validation.sanitized),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        errorBn?: string;
        errorEn?: string;
      } | null;
      if (!resp.ok || json?.ok === false) {
        setProfileError(
          b(
            json?.errorBn || json?.error || 'সার্ভারে প্রোফাইল সংরক্ষণ ব্যর্থ হয়েছে।',
            json?.errorEn || json?.error || `Profile save failed (${resp.status}).`,
            lang
          )
        );
        setProfileSaving(false);
        return;
      }

      const fbEmail = (auth.currentUser?.email ?? '').trim().toLowerCase();
      const targetEmail = currentEmail.trim().toLowerCase();
      const hasMatchingVerifiedFirebaseSession = Boolean(
        auth.currentUser?.emailVerified && (!targetEmail || !fbEmail || fbEmail === targetEmail)
      );

      if (hasMatchingVerifiedFirebaseSession) {
        const cloudRes = await syncOwnFirebaseProfile({
          displayName: validation.sanitized.displayName,
          phone: validation.sanitized.phone,
          fatherName: validation.sanitized.fatherName,
          motherName: validation.sanitized.motherName,
          dob: validation.sanitized.dob,
          gender: validation.sanitized.gender,
          presentAddress: validation.sanitized.presentAddress,
          permanentAddress: validation.sanitized.permanentAddress,
          emergencyContact: validation.sanitized.emergencyContact,
        });
        if (!cloudRes.ok) {
          setProfileError(
            b(
              `ক্লাউড ডাটাবেজে প্রোফাইল সিঙ্ক ব্যর্থ হয়েছে (${cloudRes.errorCode || 'ERROR'})${cloudRes.errorMessage ? `: ${cloudRes.errorMessage}` : ''}`,
              `Cloud profile sync failed (${cloudRes.errorCode || 'ERROR'})${cloudRes.errorMessage ? `: ${cloudRes.errorMessage}` : ''}`,
              lang
            )
          );
          setProfileSaving(false);
          return;
        }
      }

      onUpdateActorProfile?.(
        {
          displayName: validation.sanitized.displayName,
          email: currentEmail,
          phone: validation.sanitized.phone,
        },
        { skipCloudUserSync: true }
      );
      onToast(
        'ব্যক্তিগত প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।',
        'Personal profile information saved securely.'
      );
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : String(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice('');
    if (!currentPassword.trim()) {
      setPasswordNotice(
        b(
          'নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড লিখুন।',
          'Enter your current password to verify your identity.',
          lang
        )
      );
      return;
    }
    if (!strength.meetsMinimum) {
      setPasswordNotice(
        b(
          'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
          'New password must be at least 6 characters long.',
          lang
        )
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNotice(
        b(
          'নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।',
          'New password and confirmation do not match.',
          lang
        )
      );
      return;
    }

    setPasswordBusy(true);
    try {
      const hasFirebasePasswordProvider = Boolean(
        auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
      );
      if (hasFirebasePasswordProvider) {
        const fbRes = await updateFirebasePasswordSafely(currentPassword, newPassword);
        if (!fbRes.ok) {
          setPasswordNotice(
            b(fbRes.errorBn || 'পাসওয়ার্ড পরিবর্তন ব্যর্থ', fbRes.errorEn || 'Update failed', lang)
          );
          setPasswordBusy(false);
          return;
        }
      }

      const resp = await authorizedApiFetch('/api/account/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        errorBn?: string;
        errorEn?: string;
      } | null;

      if (!resp.ok && getStoredPortalBearerToken()) {
        setPasswordNotice(
          b(
            json?.errorBn || 'বর্তমান পাসওয়ার্ড সঠিক নয়।',
            json?.errorEn || 'Current password verification failed.',
            lang
          )
        );
        setPasswordBusy(false);
        return;
      }

      if (auth.currentUser && auth.currentUser.emailVerified) {
        await recordSecurityDeviceAndLoginEvent({
          uid: auth.currentUser.uid,
          deviceId: currentDeviceId,
          deviceName: currentDevice.deviceName,
          browser: currentDevice.browser,
          os: currentDevice.os,
          eventType: 'password_changed',
          status: 'success',
          note: 'Password updated from Account Security Hub',
        });
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice(
        b(
          '✓ পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে ও লগ সংরক্ষিত হয়েছে।',
          '✓ Password updated securely and logged.',
          lang
        )
      );
      onToast(
        'পাসওয়ার্ড পরিবর্তন সফল হয়েছে।',
        'Password updated successfully.'
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleForgotPasswordReset = async () => {
    if (!currentEmail) {
      setPasswordNotice(
        b(
          'রিসেট লিংক পাঠাতে বৈধ ইমেইল যুক্ত থাকতে হবে।',
          'A valid email address is required to send reset instructions.',
          lang
        )
      );
      return;
    }
    try {
      await sendFirebasePasswordReset(currentEmail);
      onToast(
        `${currentEmail} ঠিকানায় পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে।`,
        `Password reset email sent to ${currentEmail}.`
      );
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : '';
      setPasswordNotice(
        b(
          errMessage || 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।',
          errMessage || 'Could not send reset email.',
          lang
        )
      );
    }
  };

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailStatusNote('');
    if (!auth.currentUser) {
      setEmailStatusNote(
        b(
          'ইমেইল পরিবর্তন ও ভেরিফিকেশন লিংকের জন্য Firebase অ্যাকাউন্ট সক্রিয় থাকতে হবে।',
          'Email verification updates require an active Firebase-authenticated session.',
          lang
        )
      );
      return;
    }
    setEmailUpdating(true);
    try {
      const res = await requestFirebaseEmailChangeSafely(newEmailInput, emailChangePassword || undefined);
      if (!res.ok) {
        setEmailStatusNote(b(res.errorBn || 'ব্যর্থ', res.errorEn || 'Failed', lang));
        return;
      }
      await authorizedApiFetch('/api/account/record-security-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'email_change_requested',
          status: 'success',
          note: `Verification link sent to ${newEmailInput.trim()}`,
          deviceId: currentDeviceId,
        }),
      }).catch(() => {});
      setEmailStatusNote(
        b(
          `✓ ${newEmailInput.trim()} ঠিকানায় ভেরিফিকেশন লিংক পাঠানো হয়েছে। লিংকটি নিশ্চিত না করা পর্যন্ত বর্তমান ইমেইল সক্রিয় থাকবে।`,
          `✓ Verification link sent to ${newEmailInput.trim()}. Your current email stays active until you confirm the link.`,
          lang
        )
      );
      setNewEmailInput('');
      setEmailChangePassword('');
    } finally {
      setEmailUpdating(false);
    }
  };

  const handleResendEmailVerification = async () => {
    if (!auth.currentUser) return;
    const res = await sendEmailVerificationSafely(auth.currentUser);
    if (res.sent) {
      onToast('ভেরিফিকেশন ইমেইল পুনরায় পাঠানো হয়েছে।', 'Verification email resent.');
    } else {
      onToast(
        res.errorMessage || 'ইমেইল পাঠানো যায়নি।',
        res.errorMessage || 'Failed to send verification email.'
      );
    }
  };

  const handleRefreshEmailStatus = async () => {
    setEmailUpdating(true);
    try {
      const res = await refreshCurrentFirebaseEmailAndSync();
      if (!res.ok) {
        setEmailStatusNote(b(res.errorBn || 'রিফ্রেশ ব্যর্থ', res.errorEn || 'Refresh failed', lang));
        return;
      }
      if (res.email && res.emailVerified) {
        if (res.email.toLowerCase() !== actorEmail.trim().toLowerCase()) {
          await authorizedApiFetch('/api/account/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ displayName, email: res.email, phone }),
          }).catch(() => {});
          if (auth.currentUser) {
            await recordSecurityDeviceAndLoginEvent({
              uid: auth.currentUser.uid,
              deviceId: currentDeviceId,
              deviceName: currentDevice.deviceName,
              browser: currentDevice.browser,
              os: currentDevice.os,
              eventType: 'email_changed',
              status: 'success',
              note: `Verified email updated to ${res.email}`,
            }).catch(() => {});
          }
          onUpdateActorProfile?.(
            { displayName, email: res.email, phone },
            { skipCloudUserSync: true }
          );
          setEmailStatusNote(
            b(
              `✓ নতুন যাচাইকৃত ইমেইল (${res.email}) সফলভাবে যুক্ত ও সিঙ্ক হয়েছে।`,
              `✓ Verified email updated and synced to ${res.email}.`,
              lang
            )
          );
        } else {
          setEmailStatusNote(
            b(
              `✓ ইমেইল (${res.email}) যাচাইকৃত অবস্থায় সিঙ্ক আছে।`,
              `✓ Email (${res.email}) verification status is active and synced.`,
              lang
            )
          );
        }
      }
    } finally {
      setEmailUpdating(false);
    }
  };

  const handleSendMobileOtp = async () => {
    setOtpNotice('');
    setOtpBusy(true);
    try {
      const res = await sendFirebasePhoneOtpVerification('psms-phone-recaptcha', otpPhoneInput);
      if (!res.ok || !res.confirmationResult) {
        setOtpNotice(b(res.errorBn || 'OTP পাঠানো যায়নি', res.errorEn || 'Could not send OTP', lang));
        return;
      }
      setOtpConfirmation(res.confirmationResult);
      setOtpTargetE164(res.e164Phone || otpPhoneInput);
      setOtpCountdownSec(60);
      setOtpExpirySec(300);
      setOtpNotice(
        b(
          `✓ ${res.e164Phone} নম্বরে SMS OTP পাঠানো হয়েছে।`,
          `✓ Live SMS OTP dispatched to ${res.e164Phone}.`,
          lang
        )
      );
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyMobileOtp = async () => {
    if (!otpConfirmation || !otpCodeInput.trim()) return;
    if (otpExpirySec <= 0) {
      setOtpNotice(
        b(
          'OTP-এর মেয়াদ (৫ মিনিট) শেষ হয়ে গেছে। অনুগ্রহ করে পুনরায় OTP পাঠান।',
          'OTP expired after 5 minutes. Please request a new SMS OTP.',
          lang
        )
      );
      return;
    }
    setOtpBusy(true);
    setOtpNotice('');
    try {
      const res = await confirmFirebasePhoneOtpVerification(
        otpConfirmation,
        otpCodeInput,
        otpTargetE164
      );
      if (!res.ok) {
        setOtpNotice(b(res.errorBn || 'যাচাই ব্যর্থ', res.errorEn || 'Verification failed', lang));
        return;
      }
      setMobileVerifiedState(true);
      setPhone(otpTargetE164);
      setOtpConfirmation(null);
      setOtpCodeInput('');
      await authorizedApiFetch('/api/account/record-security-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'mobile_verified',
          status: 'success',
          mobileVerified: true,
          deviceId: currentDeviceId,
          note: `Verified phone ${otpTargetE164}`,
        }),
      }).catch(() => {});
      onToast('মোবাইল নম্বর সফলভাবে ভেরিফাই সম্পন্ন হয়েছে।', 'Mobile number verified successfully.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    setRevokingSessions(true);
    try {
      const resp = await authorizedApiFetch('/api/account/revoke-all-sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentDeviceId }),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        devices?: UserSecurityDeviceRecord[];
        loginEvents?: UserLoginEventRecord[];
      } | null;

      if (auth.currentUser && auth.currentUser.emailVerified) {
        await revokeAllSecuritySessionsInFirestore(auth.currentUser.uid, currentDeviceId);
        await signOutFirebase().catch(() => {});
      }
      clearStoredPortalBearerToken();

      if (json?.devices) setDevices(json.devices);
      if (json?.loginEvents) setLoginEvents(json.loginEvents);
      onForceSignOutAfterLifecycleChange(
        'সকল ডিভাইস থেকে সেশন বাতিল করা হয়েছে। নিরাপত্তার স্বার্থে অনুগ্রহ করে পুনরায় লগইন করুন।',
        'All active device sessions have been revoked. Please sign in again.'
      );
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleStartMfaEnrollment = async () => {
    setMfaNotice('');
    setMfaBusy(true);
    try {
      const res = await startFirebasePhoneMfaEnrollment(mfaPhoneInput, 'psms-mfa-recaptcha');
      if (!res.ok || !res.verificationId) {
        setMfaNotice(b(res.errorBn || '2FA চালু করা যায়নি', res.errorEn || 'Could not start 2FA', lang));
        return;
      }
      setMfaVerificationId(res.verificationId);
      setMfaNotice(
        b('SMS কোড পাঠানো হয়েছে। কোডটি লিখে নিশ্চিত করুন।', 'SMS code sent. Enter code to enable 2FA.', lang)
      );
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfaEnrollment = async () => {
    if (!mfaVerificationId || !mfaOtpInput.trim()) return;
    setMfaBusy(true);
    try {
      const res = await finishFirebasePhoneMfaEnrollment(mfaVerificationId, mfaOtpInput);
      if (!res.ok) {
        setMfaNotice(b(res.errorBn || '2FA যাচাই ব্যর্থ', res.errorEn || '2FA confirmation failed', lang));
        return;
      }
      setMfaFactors(getFirebaseEnrolledMfaFactors());
      setMfaVerificationId('');
      setMfaOtpInput('');
      onUpdateSettings({
        ...settings,
        security: { ...settings.security, twoFactorEnabled: true },
      });
      await authorizedApiFetch('/api/account/record-security-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'two_factor_updated',
          status: 'success',
          twoFactorEnabled: true,
          deviceId: currentDeviceId,
        }),
      }).catch(() => {});
      onToast('টু-ফ্যাক্টর প্রমাণীকরণ (2FA) সক্রিয় হয়েছে!', 'Two-Factor Authentication enabled!');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleUnenrollMfa = async (factorUid: string) => {
    setMfaBusy(true);
    try {
      const res = await unenrollFirebaseMfaFactor(factorUid);
      if (!res.ok) {
        setMfaNotice(b(res.errorBn || 'বাতিল ব্যর্থ', res.errorEn || 'Unenroll failed', lang));
        return;
      }
      const nextFactors = getFirebaseEnrolledMfaFactors();
      setMfaFactors(nextFactors);
      onUpdateSettings({
        ...settings,
        security: { ...settings.security, twoFactorEnabled: nextFactors.length > 0 },
      });
    } finally {
      setMfaBusy(false);
    }
  };

  const strengthColor =
    strength.score >= 4
      ? 'bg-emerald-600'
      : strength.score === 3
        ? 'bg-teal-600'
        : strength.score === 2
          ? 'bg-amber-500'
          : 'bg-red-500';

  if (mode === 'account_profile') {
    return (
      <div className="space-y-5" data-testid="account-profile-hub">
        <div id="psms-phone-recaptcha" className="hidden" />

        {/* Profile Hero */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative">
              {actorAvatarUrl ? (
                <img
                  src={actorAvatarUrl}
                  alt={displayName}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xl">
                  {(displayName || actorName).slice(0, 2)}
                </div>
              )}
              {onOpenPhotoEditor && (
                <button
                  type="button"
                  onClick={onOpenPhotoEditor}
                  aria-label={b('প্রোফাইল ছবি পরিবর্তন', 'Change Profile Photo', lang)}
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center border-2 border-white dark:border-slate-900 shadow cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{displayName || actorName}</h3>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                {b('ইউজার / অ্যাকাউন্ট আইডি:', 'User / Account ID:', lang)} {actorId}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold">
                  {b('অ্যাকাউন্ট স্ট্যাটাস: সক্রিয় (Active)', 'Account Status: Active', lang)}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium uppercase">
                  {role.replace('_', ' ')}
                </span>
              </div>
            </div>
          </div>

          {onOpenPhotoEditor && (
            <button
              type="button"
              onClick={onOpenPhotoEditor}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>{b('প্রোফাইল ছবি পরিবর্তন ও ক্রপ', 'Change Profile Photo', lang)}</span>
            </button>
          )}
        </div>

        {/* System-Locked Identity Read-Only Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/40 dark:bg-slate-900/40">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>{b('সিস্টেম সুরক্ষিত পরিচয় (অপরিবর্তনীয়)', 'System-Locked Identity (Read-Only)', lang)}</span>
            </h4>
            <span className="text-[11px] font-semibold text-slate-500">
              {b('নিরাপত্তার স্বার্থে রোল/আইডি লক করা', 'Role & IDs protected against escalation', lang)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <div className="text-[11px] text-slate-500">{b('রোল (Role)', 'Role', lang)}</div>
              <div className="font-bold text-slate-900 dark:text-white uppercase mt-0.5">{role}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <div className="text-[11px] text-slate-500">{b('অ্যাকাউন্ট / UID', 'Account / UID', lang)}</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-white truncate mt-0.5 tabular-nums">{effectiveUid}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <div className="text-[11px] text-slate-500">{b('বিদ্যালয় কোড / ID', 'School ID', lang)}</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {activeSchool?.code || activeSchool?.id || 'CENTRAL'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
              <div className="text-[11px] text-slate-500">{b('ভেরিফিকেশন', 'Verification', lang)}</div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {emailVerified ? b('ইমেইল যাচাইকৃত ✓', 'Verified ✓', lang) : b('অপেক্ষমাণ', 'Pending', lang)}
              </div>
            </div>
          </div>
        </div>

        {/* Complete Personal Profile Edit Form */}
        <form
          onSubmit={handleSavePersonalProfile}
          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5"
        >
          <div className="md:col-span-2 flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>{b('ব্যক্তিগত প্রোফাইল তথ্য সম্পাদনা', 'Edit Personal Profile Information', lang)}</span>
            </h4>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('পূর্ণ নাম (Full Name)', 'Full Name', lang)}
            </label>
            <input
              type="text"
              required
              data-testid="profile-displayname-input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('মোবাইল নম্বর (Mobile Number)', 'Mobile Number', lang)}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('পিতার নাম (Father Name)', "Father's Name", lang)}
            </label>
            <input
              type="text"
              value={fatherName}
              onChange={(e) => setFatherName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('মাতার নাম (Mother Name)', "Mother's Name", lang)}
            </label>
            <input
              type="text"
              value={motherName}
              onChange={(e) => setMotherName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('জন্ম তারিখ (Date of Birth)', 'Date of Birth', lang)}
            </label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('লিঙ্গ (Gender)', 'Gender', lang)}
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            >
              <option value="Male">{b('পুরুষ (Male)', 'Male', lang)}</option>
              <option value="Female">{b('নারী (Female)', 'Female', lang)}</option>
              <option value="Other">{b('অন্যান্য (Other)', 'Other', lang)}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('বর্তমান ঠিকানা (Present Address)', 'Present Address', lang)}
            </label>
            <input
              type="text"
              value={presentAddress}
              onChange={(e) => setPresentAddress(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('স্থায়ী ঠিকানা (Permanent Address)', 'Permanent Address', lang)}
            </label>
            <input
              type="text"
              value={permanentAddress}
              onChange={(e) => setPermanentAddress(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {b('জরুরি যোগাযোগ নম্বর (Emergency Contact)', 'Emergency Contact', lang)}
            </label>
            <input
              type="text"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder={b('নাম ও মোবাইল নম্বর', 'Contact name & phone', lang)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {profileError && (
            <div
              data-testid="profile-validation-error"
              className="md:col-span-2 rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300"
            >
              {profileError}
            </div>
          )}

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={profileSaving}
              data-testid="save-profile-btn"
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {profileSaving
                  ? b('সংরক্ষণ হচ্ছে...', 'Saving...', lang)
                  : b('প্রোফাইল সংরক্ষণ করুন', 'Save Profile Changes', lang)}
              </span>
            </button>
          </div>
        </form>

        {/* Gmail / Email Change & Verification */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-600" />
                <span>{b('ইমেইল / Gmail পরিবর্তন ও ভেরিফিকেশন', 'Email & Gmail Verification', lang)}</span>
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {b('বর্তমান ইমেইল:', 'Current Email:', lang)}{' '}
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {currentEmail || b('যুক্ত নেই', 'Not linked', lang)}
                </span>{' '}
                ·{' '}
                <span className={emailVerified ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                  {emailVerified ? b('যাচাইকৃত ✓', 'Verified ✓', lang) : b('যাচাই বাকি', 'Unverified', lang)}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {auth.currentUser && (
                <button
                  type="button"
                  data-testid="refresh-email-verification-btn"
                  disabled={emailUpdating}
                  onClick={() => void handleRefreshEmailStatus()}
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {b('যাচাই স্থিতি রিফ্রেশ করুন', 'Refresh Email Status', lang)}
                </button>
              )}
              {auth.currentUser && !auth.currentUser.emailVerified && (
                <button
                  type="button"
                  onClick={() => void handleResendEmailVerification()}
                  className="h-9 px-3 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
                >
                  {b('ভেরিফিকেশন লিংক পুনরায় পাঠান', 'Resend Verification Email', lang)}
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleRequestEmailChange} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="email"
              value={newEmailInput}
              onChange={(e) => setNewEmailInput(e.target.value)}
              placeholder={b('নতুন Gmail / Email লিখুন', 'New Gmail / Email address', lang)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="password"
              value={emailChangePassword}
              onChange={(e) => setEmailChangePassword(e.target.value)}
              placeholder={b('বর্তমান পাসওয়ার্ড (প্রয়োজনে)', 'Current password (if email login)', lang)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={emailUpdating || !newEmailInput.trim()}
              className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {emailUpdating
                ? b('লিংক পাঠানো হচ্ছে...', 'Sending link...', lang)
                : b('নতুন ইমেইল যাচাই লিংক পাঠান', 'Send Email Change Link', lang)}
            </button>
          </form>
          {emailStatusNote && (
            <div className="text-xs font-medium text-blue-700 dark:text-blue-300">{emailStatusNote}</div>
          )}
        </div>

        {/* Mobile Number & Live SMS OTP Verification */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Phone className="w-4 h-4 text-emerald-600" />
                <span>{b('মোবাইল নম্বর ও লাইভ SMS OTP যাচাইকরণ', 'Mobile Number & SMS OTP Verification', lang)}</span>
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {b('অবস্থা:', 'Status:', lang)}{' '}
                <span className={mobileVerifiedState ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                  {mobileVerifiedState ? b('মোবাইল OTP যাচাইকৃত ✓', 'Verified via SMS OTP ✓', lang) : b('OTP যাচাই বাকি', 'Pending OTP verification', lang)}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
            <input
              type="text"
              value={otpPhoneInput}
              onChange={(e) => setOtpPhoneInput(e.target.value)}
              placeholder="017XXXXXXXX / +88017XXXXXXXX"
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
            {otpConfirmation ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={otpCodeInput}
                  onChange={(e) => setOtpCodeInput(e.target.value)}
                  placeholder={b('৬ সংখ্যার OTP', '6-digit OTP', lang)}
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={otpBusy || otpExpirySec <= 0}
                  onClick={() => void handleVerifyMobileOtp()}
                  className="h-10 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {b('যাচাই করুন', 'Confirm OTP', lang)}
                </button>
              </div>
            ) : null}
            <button
              type="button"
              disabled={otpBusy || otpCountdownSec > 0}
              onClick={() => void handleSendMobileOtp()}
              className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer tabular-nums"
            >
              {otpCountdownSec > 0
                ? b(`পুনরায় পাঠান (${otpCountdownSec}s)`, `Resend (${otpCountdownSec}s)`, lang)
                : b('লাইভ SMS OTP পাঠান', 'Send SMS OTP', lang)}
            </button>
          </div>
          {otpConfirmation && (
            <div data-testid="otp-expiry-countdown" className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {otpExpirySec > 0
                ? b(
                    `OTP মেয়াদ বাকি: ${String(Math.floor(otpExpirySec / 60)).padStart(2, '0')}:${String(otpExpirySec % 60).padStart(2, '0')}`,
                    `OTP expires in: ${String(Math.floor(otpExpirySec / 60)).padStart(2, '0')}:${String(otpExpirySec % 60).padStart(2, '0')}`,
                    lang
                  )
                : b('OTP-এর মেয়াদ শেষ হয়েছে। নতুন OTP পাঠান।', 'OTP expired. Send a new SMS OTP.', lang)}
            </div>
          )}
          {otpNotice && (
            <div className="text-xs font-medium text-amber-700 dark:text-amber-300">{otpNotice}</div>
          )}
        </div>

        {/* Password Management & Real-time Strength Indicator */}
        <form
          onSubmit={handlePasswordSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              <span>{b('পাসওয়ার্ড পরিবর্তন ও রিসেট', 'Password Management & Reset', lang)}</span>
            </h4>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPasswords ? b('লুকান', 'Hide', lang) : b('দেখুন', 'Show', lang)}</span>
              </button>
              <button
                type="button"
                data-testid="settings-forgot-password-btn"
                onClick={() => void handleForgotPasswordReset()}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {b('Forgot Password ইমেইল রিসেট →', 'Forgot Password Email Reset →', lang)}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type={showPasswords ? 'text' : 'password'}
              placeholder={b('বর্তমান পাসওয়ার্ড', 'Current Password', lang)}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
            <input
              type={showPasswords ? 'text' : 'password'}
              data-testid="password-new-input"
              placeholder={b('নতুন পাসওয়ার্ড (৬+ অক্ষর)', 'New Password (6+ chars)', lang)}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
            <input
              type={showPasswords ? 'text' : 'password'}
              placeholder={b('নতুন পাসওয়ার্ড নিশ্চিত করুন', 'Confirm New Password', lang)}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {newPassword && (
            <div className="space-y-1.5" data-testid="password-strength-meter">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-slate-600 dark:text-slate-400">
                  {b('পাসওয়ার্ড শক্তি (Password Strength):', 'Password Strength:', lang)}
                </span>
                <span className="text-slate-900 dark:text-white">
                  {b(strength.labelBn, strength.labelEn, lang)}
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${strengthColor}`}
                  style={{ width: `${(strength.score / 4) * 100}%` }}
                />
              </div>
              {strength.suggestionsBn.length > 0 && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {b(strength.suggestionsBn[0], strength.suggestionsEn[0], lang)}
                </div>
              )}
            </div>
          )}

          {passwordNotice && (
            <div className="text-xs font-medium text-amber-700 dark:text-amber-300">{passwordNotice}</div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={passwordBusy}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {passwordBusy
                  ? b('আপডেট হচ্ছে...', 'Updating...', lang)
                  : b('পাসওয়ার্ড আপডেট করুন', 'Update Password', lang)}
              </span>
            </button>
          </div>
        </form>

        {/* Account Deactivation & 30-Day Deletion Controls */}
        <AccountLifecycleSettingsPanel
          uid={effectiveUid}
          email={currentEmail}
          role={role}
          schoolId={activeSchool?.id}
          lang={lang}
          activeSchoolAdminCount={activeSchoolAdminCount}
          activeSuperAdminCount={activeSuperAdminCount}
          lifecycle={lifecycle}
          onLifecycleUpdated={(lc) => setLifecycle(lc)}
          onForceSignOutAfterLifecycleChange={onForceSignOutAfterLifecycleChange}
        />
      </div>
    );
  }

  // mode === 'security_privacy'
  return (
    <div className="space-y-5" data-testid="security-privacy-hub">
      <div id="psms-mfa-recaptcha" className="hidden" />

      {/* Security Toggles + Timeout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[
          {
            key: 'loginAlerts' as const,
            labelBn: 'অপরিচিত ডিভাইস লগইন সতর্কতা (Unknown Device Alerts)',
            labelEn: 'Unknown Device Login Alerts',
            descBn: 'নতুন বা অচেনা ব্রাউজার/ডিভাইস থেকে প্রবেশের সাথে সাথে সতর্কবার্তা',
            descEn: 'Alert when signing in from an unrecognized device or browser',
          },
          {
            key: 'otpVerificationRequired' as const,
            labelBn: 'গুরুত্বপূর্ণ পরিবর্তনে পরিচয় যাচাই',
            labelEn: 'Require Re-Authentication on Sensitive Actions',
            descBn: 'পাসওয়ার্ড, ইমেইল পরিবর্তন ও অ্যাকাউন্ট বন্ধের আগে পরিচয় যাচাই বাধ্যতামূলক',
            descEn: 'Enforce credential verification before sensitive security changes',
          },
        ].map((item) => {
          const enabled = settings.security[item.key];
          return (
            <div
              key={item.key}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {b(item.labelBn, item.labelEn, lang)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {b(item.descBn, item.descEn, lang)}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    security: { ...settings.security, [item.key]: !enabled },
                  })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 cursor-pointer ${
                  enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          );
        })}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3 md:col-span-2">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {b('অটো-লগআউট সময়সীমা (Auto Logout Timeout)', 'Auto Logout Timeout', lang)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {b('নিষ্ক্রিয় অবস্থায় কত মিনিট পর স্বয়ংক্রিয় লগআউট হবে', 'Automatic sign-out after inactivity', lang)}
            </div>
          </div>
          <select
            value={settings.security.autoLogoutMinutes}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                security: {
                  ...settings.security,
                  autoLogoutMinutes: Number(e.target.value) as 15 | 30 | 60 | 120,
                },
              })
            }
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value={15}>15 {b('মিনিট', 'mins', lang)}</option>
            <option value={30}>30 {b('মিনিট', 'mins', lang)}</option>
            <option value={60}>60 {b('মিনিট', 'mins', lang)}</option>
            <option value={120}>120 {b('মিনিট', 'mins', lang)}</option>
          </select>
        </div>
      </div>

      {/* Real Two-Factor Authentication (2FA / Firebase MFA) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>{b('টু-ফ্যাক্টর প্রমাণীকরণ (2FA / Multi-Factor)', 'Two-Factor Authentication (2FA / MFA)', lang)}</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {mfaFactors.length > 0
                ? b(
                    `✓ ${mfaFactors.length}টি 2FA পদ্ধতি সক্রিয় রয়েছে।`,
                    `✓ ${mfaFactors.length} enrolled MFA factor active.`,
                    lang
                  )
                : b(
                    'Firebase Multi-Factor Authentication-এর মাধ্যমে অতিরিক্ত SMS OTP স্তর যুক্ত করুন।',
                    'Add an extra SMS MFA verification factor powered by Firebase Auth.',
                    lang
                  )}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
              mfaFactors.length > 0
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {mfaFactors.length > 0 ? b('2FA সক্রিয়', '2FA Enabled', lang) : b('নিষ্ক্রিয়', 'Not Enrolled', lang)}
          </span>
        </div>

        {mfaFactors.length > 0 ? (
          <div className="space-y-2">
            {mfaFactors.map((factor) => (
              <div
                key={factor.uid}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs"
              >
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {factor.displayName || 'SMS MFA'} ({factor.factorId})
                </span>
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleUnenrollMfa(factor.uid)}
                  className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                >
                  {b('বন্ধ করুন', 'Disable', lang)}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-center">
            <input
              type="text"
              value={mfaPhoneInput}
              onChange={(e) => setMfaPhoneInput(e.target.value)}
              placeholder="017XXXXXXXX / +88017XXXXXXXX"
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
            {mfaVerificationId ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={mfaOtpInput}
                  onChange={(e) => setMfaOtpInput(e.target.value)}
                  placeholder="SMS OTP"
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleConfirmMfaEnrollment()}
                  className="h-10 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  {b('চালু করুন', 'Enable', lang)}
                </button>
              </div>
            ) : null}
            <button
              type="button"
              disabled={mfaBusy}
              onClick={() => void handleStartMfaEnrollment()}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {b('2FA SMS যাচাই শুরু করুন', 'Enroll SMS 2FA', lang)}
            </button>
          </div>
        )}
        {mfaNotice && (
          <div className="text-xs font-medium text-amber-700 dark:text-amber-300">{mfaNotice}</div>
        )}
      </div>

      {/* Connected Devices & Global Session Revocation */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-600" />
              <span>{b('সক্রিয় ডিভাইস ও সেশন নিয়ন্ত্রণ', 'Active Devices & Session Security', lang)}</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {b(
                'সন্দেহজনক লগইন দেখলে সাথে সাথে সকল ডিভাইস থেকে লগআউট করে পাসওয়ার্ড পরিবর্তন করুন।',
                'Sign out all active devices immediately if you observe unrecognized activity.',
                lang
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={revokingSessions}
            data-testid="logout-all-devices-btn"
            onClick={() => void handleLogoutAllDevices()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>
              {revokingSessions
                ? b('সেশন বাতিল হচ্ছে...', 'Revoking...', lang)
                : b('সকল ডিভাইস থেকে লগআউট', 'Logout From All Devices', lang)}
            </span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {devices.length === 0 ? (
            <div className="py-3 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <Monitor className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {currentDevice.deviceName}{' '}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      ({b('বর্তমান ডিভাইস', 'Current', lang)})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {currentDevice.browser} · {currentDevice.os}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                Active ✓
              </span>
            </div>
          ) : (
            devices.map((dev) => {
              const isCurrent = dev.deviceId === currentDeviceId;
              return (
                <div key={dev.deviceId} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      {dev.os === 'Android' || dev.os === 'iOS' ? (
                        <Smartphone className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Monitor className="w-4 h-4 text-blue-600" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {dev.deviceName}{' '}
                        {isCurrent && (
                          <span className="ml-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            ({b('বর্তমান সেশন', 'Current', lang)})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {dev.browser} · {dev.os} · {dev.ipAddress} · {dev.lastActiveAt.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      dev.status === 'active'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {dev.status === 'active' ? b('সক্রিয়', 'Active', lang) : b('বাতিলকৃত', 'Revoked', lang)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Login History & Security Audit Events */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <History className="w-4 h-4 text-blue-600" />
          <span>{b('লগইন ও নিরাপত্তা ইতিহাস (Login & Security History)', 'Login & Security History', lang)}</span>
        </h4>
        <div className="space-y-1.5">
          {loginEvents.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
              {b(
                'নতুন লগইন ও নিরাপত্তা কার্যক্রম স্বয়ংক্রিয়ভাবে এখানে সংরক্ষিত হবে।',
                'Sign-in and security events are recorded here automatically.',
                lang
              )}
            </div>
          ) : (
            loginEvents.slice(0, 12).map((evt) => (
              <div
                key={evt.eventId}
                className="flex flex-wrap items-center justify-between gap-2 text-xs py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-2">
                  {evt.isUnknownDevice ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {evt.eventType.replace(/_/g, ' ')} · {evt.deviceName}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {evt.ipAddress} · {evt.timestamp.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Privacy Guarantee Box */}
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
        <strong className="text-emerald-900 dark:text-emerald-300">
          {b('গোপনীয়তা সুরক্ষা:', 'Strict Privacy Protection:', lang)}
        </strong>{' '}
        {b(
          'কোনো অ্যাডমিন বা তৃতীয় পক্ষ কখনোই আপনার পাসওয়ার্ড দেখতে পারবেন না। প্রতিটি পরিবর্তন আপনার ব্যক্তিগত অ্যাকাউন্ট পরিচয় যাচাই সাপেক্ষে সংরক্ষিত হয়।',
          'No administrator or third party can view your password. Every sensitive account update requires direct owner re-authentication.',
          lang
        )}
      </div>
    </div>
  );
};

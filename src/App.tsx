import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { useAppUpdate } from './hooks/useAppUpdate';
import { GraduationCap } from 'lucide-react';
import type {
  AcademicCalendarEvent,
  AcademicCancelClassReason,
  AcademicModuleId,
  AcademicSubjectConfig,
  AcademicYearRecord,
  AdminAccount,
  AdminReviewerRole,
  ApprovalRequest,
  AssignmentItem,
  AttendanceNotificationDedupRecord,
  AuditLogEntry,
  BdLocationDatabase,
  BdLocationDatasetBundle,
  BdPostcodeRecord,
  BeneficiaryRecord,
  BenefitDistributionRecord,
  BenefitProgramRecord,
  ClassSectionRoomConfig,
  ClassTestQuizItem,
  ClassworkItem,
  ContactAdminMessage,
  CurriculumUnit,
  DailyLessonHomeworkItem,
  DailyLessonStatus,
  ExamMarkEntry,
  ExamRecord,
  ExamRoutineRecord,
  ExamScheduleItem,
  ExtraAcademicItem,
  FeeRecord,
  GlobalAcademicSearchResult,
  GradingRuleItem,
  HolidayPlanRecord,
  KioskScanEvent,
  Language,
  LeaveRequestItem,
  LessonPlanItem,
  LocationNode,
  LocationValidationAuditReport,
  MasterRoutineRecord,
  MasterSubjectFrameworkItem,
  NoticeImageAttachment,
  NoticeItem,
  NoticeLifecycleStatus,
  NotificationItem,
  NotificationPreferences,
  OfficialDocumentRecord,
  OfficialDocumentTemplate,
  ParentAccountRecord,
  PermissionKey,
  PromotionReleaseHistoryEntry,
  QuestionBankItem,
  ResultAuditEntry,
  Role,
  RolePermissionMatrix,
  RoutineSlot,
  SchoolAdminHandoverRecord,
  SchoolDailyOperationsState,
  SchoolDeactivationRecord,
  SchoolInspectionRecord,
  SchoolRecord,
  SchoolSetupConfig,
  SchoolSubjectRecord,
  SchoolSuspensionDetails,
  SchoolTypeCode,
  StudentAttendanceHistoryEntry,
  StudentChangeRequest,
  StudentEnrollmentRecord,
  StudentRecord,
  StudentStatus,
  StudyMaterialItem,
  SubjectResultSubmission,
  SubjectYearLockConfig,
  SubstitutePermissionRecord,
  SubstituteReason,
  TeacherAssignmentHistoryEntry,
  TeacherAttendanceLog,
  TeacherChangeRequest,
  TeacherLeaveRecord,
  TeacherMessageItem,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSchoolPermissions,
  TeacherStatus,
  TeacherSubjectAssignment,
  TeacherSubjectPermissionConfig,
  Theme,
  UserProfileRecord,
} from './types';
import {
  AVATARS,
  CENTRAL_ADMIN_CREDENTIALS,
  DEFAULT_PROFILE_AVATARS,
  INITIAL_ADMIN_ACCOUNTS,
  INITIAL_DOCUMENT_TEMPLATES,
  RECOMMENDED_SCHOOL_COVERS,
} from './config/systemDefaults';
import {
  DEFAULT_NCTB_GRADING_RULES,
  assignSubstituteWithReason,
  buildGlobalAcademicSearchResults,
  cancelClassSlotWithReason,
  canSchoolPublishResult,
  canTeacherEnterSubjectMarks,
  finalizeExamResult,
  grantSubstitutePermission,
  publishAllEligibleSchoolsResults,
  publishExamAfterFinalize,
  restoreCancelledClassSlot,
  reviewSubstitutePermission,
  startClassSessionOnSlot,
  submitSubjectResultMarks,
} from './utils/academicEngine';
import {
  INITIAL_GOVERNMENT_SUBJECT_FRAMEWORK,
  createEmptySchoolSetupConfig,
  nextUniqueStructureId,
  syncSchoolRecordFromSetup,
} from './utils/centralSubjectAndStructureEngine';
import {
  linkChildToParentAccount,
} from './utils/parentLinkingEngine';
import {
  evaluateAttendanceParentNotification,
} from './utils/schoolOperationsAndScheduleEngine';
import {
  assertAccountProfileUniqueIdAccess,
  canAccessAccountProfileUniqueIdManager,
  getSuggestedAvatarsByGender,
  resolveGenderAwareAvatar,
} from './utils/userAccountProfileEngine';
import {
  parseAndValidateStudentQrPayload,
} from './utils/studentQrGenerator';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  createNoticeRecord,
  editNoticeRecord,
  markNoticeReadByUser,
  transitionNoticeStatus,
  updateNoticeImagesWithHistory,
  type CreateNoticePayload,
} from './utils/notificationAndNoticeEngine';
import {
  buildStudentEnrollmentRecord,
  checkDuplicateStudent,
  createSubordinateAdmin,
  createTeacherJoinApplication,
  deleteSubordinateAdmin,
  filterTeacherWorkspaceBySchoolAssignment,
  isCentralAdminActionBlocked,
  leaveOrSuspendSchoolAssignment,
  resolveSchoolActiveAdmissionStructure,
  reviewTeacherJoinApplication,
  sanitizeActorDisplayForRole,
  toggleSubordinateAdminStatus,
  updateSubordinateAdminPermissions,
  updateTeacherPartBProfessional,
  type TeacherPartBUpdatePayload,
} from './utils/adminAndTeacherIdentityEngine';
import { processAutoIdCardScan } from './utils/attendanceScannerEngine';
import {
  buildLocalAlertPayload,
  dispatchLocalBrowserNotification,
  getLocalNotificationPermission,
  loadLocalAlertsEnabled,
  shouldDispatchLocalAlert,
} from './utils/localNotificationEngine';
import {
  mapFirestoreLeaveToItem,
  mapFirestoreMessageToItem,
  mergeGuardianMessagesById,
  mergeLeaveRequestsById,
} from './utils/guardianCommEngine';
import {
  createExamWithGovernance,
  getVisibleExamsForRole,
  setCentralTermExamPublished,
  type CreateLocalExamPayload,
} from './utils/examGovernanceEngine';
import {
  promoteStudentsToNextClass,
  validateBenefitDistribution,
} from './utils/classManagementEngine';
import { INITIAL_BD_LOCATIONS } from './config/bdLocations';
import {
  loadCompleteBangladeshLocations,
  saveLocationOverride,
} from './utils/bdLocationEngine';
import { canAccessSchoolData, canAccessStudentData } from './utils/rbacAndGrading';
import { getSchoolTypeConfig } from './utils/schoolConfigAndAddress';
import {
  applySchoolInfoEdit,
  executeSchoolAdminAction,
  reconcileSchoolEntityCounts,
  type AdminManagementPayload,
  type SchoolEditPatch,
} from './utils/schoolLifecycle';
import {
  applyTeacherEdit,
  applyTeacherWorkflowAction,
  executeTeacherStatusChange,
  getTeacherCategoryMeta,
  removeTeacherFromCollections,
  transitionTeacherStatusSafely,
  type TeacherEditPatch,
  type TeacherWorkflowActionPayload,
} from './utils/teacherLifecycle';
import {
  applyStudentEdit,
  applyStudentTransfer,
  executeStudentStatusChange,
  processStudentChangeRequest,
  removeStudentFromCollections,
  transitionStudentStatusSafely,
  verifyStudentDocument,
  type StudentEditPatch,
} from './utils/studentLifecycle';
import {
  applyParentStatusTransition,
  editParentAccountProfile,
  type ParentProfileEditPatch,
} from './utils/parentLifecycle';
import {
  createDefaultRolePermissionMatrix,
  issueStudentTransferLetter,
  reissueStudentDigitalId,
  reissueTeacherId,
  toggleRolePermission,
  type VerificationQueueItem,
} from './utils/governanceAndVerification';
import { b } from './i18n/translations';
import { TopHeader } from './components/TopHeader';
import { Sidebar } from './components/Sidebar';
import { GlobalQuickSearchModal } from './components/GlobalQuickSearchModal';

const CentralAdminViews = lazy(() =>
  import('./components/CentralAdminViews').then((m) => ({ default: m.CentralAdminViews }))
);
const SchoolAdminViews = lazy(() =>
  import('./components/SchoolAdminViews').then((m) => ({ default: m.SchoolAdminViews }))
);
const GuardianViews = lazy(() =>
  import('./components/GuardianViews').then((m) => ({ default: m.GuardianViews }))
);
const TeacherAcademicWorkspace = lazy(() =>
  import('./components/TeacherAcademicWorkspace').then((m) => ({
    default: m.TeacherAcademicWorkspace,
  }))
);
import {
  SchoolRegistrationModal,
  type PortalRegistrationOutcome,
} from './components/SchoolRegistrationModal';
import { PortalLandingHub } from './components/PortalLandingHub';
import { ApplicationStatusTrackerModal } from './components/PortalIllustrations';
import { NewTeacherRegistrationModal } from './components/TeacherGovernanceModals';
import { ParentRegistrationModal } from './components/ParentRegistrationModal';
import { UserProfileManagerModal } from './components/UserProfileManagerModal';
import { ContactAdminModal } from './components/ContactAdminModal';
import { ResultPublicationControlCenter, type ControlSubTab } from './components/ResultPublicationControlCenter';
import { ParentResultPortalPanel } from './components/ParentResultPortalPanel';
import { PublicResultVerificationPortal } from './components/PublicResultVerificationPortal';
import { PublicDocumentVerificationModal } from './components/PublicDocumentVerificationModal';
import { syncPublicDocumentVerificationSummary } from './utils/documentSyncClient';
import { syncIssuedDocumentToFirestore } from './firebaseCollections';
import {
  buildResultAnnouncementPayloads,
  buildResultPublicationId,
  buildStudentDigitalMarksheet,
  createDefaultResultPublicationSettings,
  createPublishedResultVersion,
  type ResultMarkSnapshotEntry,
  type ResultPublicationRecord,
  type ResultPublicationSettings,
  type ResultVersionSnapshot,
  type SpecialMarkStatus,
} from './utils/resultPublicationEngine';
import { TeacherStudentAdmissionModal } from './components/TeacherStudentAdmissionModal';
import { ImageCropModal } from './components/ImageCropModal';
import { CoverGalleryModal } from './components/CoverGalleryModal';
const SettingsCenterView = lazy(() =>
  import('./components/SettingsCenterView').then((m) => ({ default: m.SettingsCenterView }))
);
import { HelpCenterPanel } from './components/HelpCenterPanel';
import {
  FirstLoginWelcomeModal,
  InteractiveGuidedTourOverlay,
} from './components/OnboardingTourOverlay';
import { AccountRecoveryLifecycleModal } from './components/AccountLifecycleModals';
import { OfflineIndicator, PWAInstallBanner } from './components/PWAInstallBanner';
import { resetInstallBannerOnLogout } from './utils/installBannerState';
import { BottomNavBar } from './components/BottomNavBar';
import { AppDownloadAndShareModal } from './components/AppDownloadAndShareModal';
import { AuthLoadingScreen } from './components/AuthScreens';
import { WelcomeSplash } from './components/WelcomeSplash';
import {
  FirebaseEmailAuthModal,
  type FirebaseEmailAuthTab,
} from './components/FirebaseEmailAuthModal';
import {
  activateLegacyPortalAccount,
  applyRealtimeUserToSession,
  auth,
  changeFirebaseUserPassword,
  checkFirebaseRedirectResult,
  loadRtdbAccountSnapshot,
  provisionFirebaseAuthAccount,
  provisionSubAdminInFirebaseAndFirestore,
  recordFirebaseAuditEvent,
  registerPortalAccountAtomic,
  reloadCurrentFirebaseUser,
  resendFirebaseVerificationEmail,
  resolveAndSyncFirebaseUser,
  saveCloudAppBackup,
  saveRtdbAccountSnapshot,
  sendFirebasePasswordReset,
  signInWithFirebaseEmail,
  signInWithFirebaseGoogle,
  signOutFirebase,
  startRtdbPresenceTracking,
  subscribeRealtimeUserAccount,
  subscribeRtdbConnectionStatus,
  subscribeRtdbSchoolScope,
  syncOwnFirebaseProfile,
  reconnectRtdbClient,
  type FirebaseLifecycleGateInfo,
} from './firebase';
import { type RtdbSyncVisualState } from './hooks/useSyncEffect';
import type { RealtimeUserAccountRecord } from './utils/realtimeDatabaseSync';
import {
  deleteApplicationFromFirestore,
  deleteFirestoreDocStrict,
  deleteInstitutionClassFromFirestore,
  deleteSchoolSubjectFromFirestore,
  executeClientCascadeDelete,
  fetchFreshApplicationsFromFirestore,
  fetchResultVersionsFromFirestore,
  hydrateFirestoreCollections,
  loadFirestoreUserPreferences,
  recordActivityLogInFirestore,
  removeRtdbEntityNode,
  saveFirestoreUserPreferences,
  submitApplicationToFirestore,
  subscribeFirestoreAcademicYears,
  subscribeFirestoreApplications,
  subscribeFirestoreAttendance,
  subscribeFirestoreClasses,
  subscribeFirestoreExamRoutines,
  subscribeFirestoreExams,
  subscribeFirestoreFees,
  subscribeFirestoreGuardianMessages,
  subscribeFirestoreLessons,
  subscribeFirestoreMediaAssets,
  subscribeFirestoreNotices,
  subscribeFirestoreParents,
  subscribeFirestoreResultPublications,
  subscribeFirestoreResultSubmissions,
  subscribeFirestoreResults,
  subscribeFirestoreRoutines,
  subscribeFirestoreSchoolConfigs,
  subscribeFirestoreSchools,
  subscribeFirestoreStudentLeaveRequests,
  subscribeFirestoreStudents,
  subscribeFirestoreSubjects,
  subscribeFirestoreTeacherAssignments,
  subscribeFirestoreTeachers,
  syncAcademicYearRecordToFirestore,
  syncAppSettingsToFirestore,
  syncAttendanceToFirestore,
  syncBeneficiaryToFirestore,
  syncBenefitDistributionToFirestore,
  syncBenefitProgramToFirestore,
  syncClassToFirestore,
  syncEntityUserStatusInFirestore,
  syncExamRoutineToFirestore,
  syncExamToFirestore,
  syncFeeToFirestore,
  syncGuardianMessageToFirestore,
  syncHomeworkStatusToFirestore,
  syncLessonToFirestore,
  syncNoticeToFirestore,
  syncParentToFirestore,
  syncResultPublicationToFirestore,
  syncResultSubmissionToFirestore,
  syncResultToFirestore,
  syncResultVersionToFirestore,
  syncRoutineToFirestore,
  syncSchoolConfigToFirestore,
  syncSchoolHierarchyToFirestore,
  syncSchoolSubjectHierarchyToFirestore,
  syncSchoolToFirestore,
  syncStudentLeaveRequestToFirestore,
  syncStudentLeaveStatusToFirestore,
  syncStudentToFirestore,
  syncStudentWithEnrollmentAtomicToFirestore,
  syncSubjectToFirestore,
  syncTeacherAssignmentHistoryToFirestore,
  syncTeacherAssignmentToFirestore,
  syncTeacherToFirestore,
  loadUserOnboardingFromFirestore,
  saveExamResultWithTransaction,
  saveFeeWithTransaction,
  saveUserOnboardingToFirestore,
  type CloudSyncOutcome,
  type FirestoreQueryScope,
} from './firebaseCollections';
import { saveExternalUrlAsset, uploadDataUrlToStorage } from './firebaseStorage';
import {
  createDefaultGuardianProfile,
  loadPersistedDomainState,
  mergeDomainRecordsById,
  savePersistedDomainState,
  type GuardianProfileState,
  type PersistedDomainState,
} from './utils/localDomainPersistence';
import {
  isApprovalRequestFirestoreBacked,
  isTeacherRequestFirestoreBacked,
  reconcileFirestoreBackedItems,
  selectClearableRequestIds,
} from './utils/requestSyncUtils';
import {
  LOCAL_LANG_STORAGE_KEY,
  LOCAL_PREFS_UPDATED_AT_KEY,
  LOCAL_THEME_STORAGE_KEY,
  buildFirestoreParentPayload,
  buildFirestoreSchoolPayload,
  buildFirestoreTeacherPayload,
  findRecoveryTargetByIdentifier,
  mapFirestoreParentToRecord,
  mapFirestoreSchoolToRecord,
  mapFirestoreStudentToRecord,
  mapFirestoreTeacherToRecord,
  mergeDomainArraysById,
  resolveInitialLanguagePreference,
  resolveInitialThemePreference,
  shouldAdoptRemotePreference,
  shouldBypassLocalBlockForEmailLogin,
} from './utils/firebaseDataSync';
import {
  buildPasswordOverrideKey,
  checkLoginThrottle,
  clearLoginThrottle,
  hashPortalSecret,
  isDefaultFactoryPortalPassword,
  isSaltedPortalSecretHash,
  recordFailedLoginAttempt,
  resolveUnifiedPortalLogin,
} from './utils/unifiedLoginEngine';
import {
  authorizedApiFetch,
  clearMirrorUnavailableCooldown,
  clearPortalApiToken,
  hasVerifiedFirebaseAuthSession,
  isMirrorUnavailableResponse,
  loadPortalApiToken,
  savePortalApiToken,
} from './utils/apiAuthClient';
import {
  BOOT_ADMIN_EMAIL,
  canAccessRoleDashboard,
  clearStoredPortalSession,
  isAuthorizedSuperAdminSession,
  mapFirebaseAuthErrorMessage,
  persistPortalSession,
  readStoredPortalSession,
  reconcileAuthSessionWithFirebase,
  resolveProtectedRouteAccess,
  sanitizeBootstrapNavigation,
  shouldBlockProtectedContent,
  type AuthStatus,
  type AuthenticatedSession,
} from './utils/authGuard';
import {
  canPerformActionUnderSettings,
  createDefaultSettingsState,
  mapExtendedNotificationsToPreferences,
  type SystemSettingsState,
} from './utils/settingsEngine';
import {
  WHATS_NEW_FEATURES,
  advanceTutorialStep,
  completeTutorial,
  createDefaultOnboardingProgress,
  getOnboardingStorageKey,
  getUnseenWhatsNew,
  markWhatsNewSeen,
  previousTutorialStep,
  restartTutorial,
  resumeTutorial,
  sanitizeOnboardingProgress,
  setHideFutureIntroduction,
  shouldShowFirstLoginWelcome,
  skipTutorial,
  type OnboardingProgressRecord,
} from './utils/onboardingEngine';
import {
  isTransientNetworkSyncError,
  loadOfflineSyncQueue,
  resolvePersistMutationOutcome,
  saveOfflineSyncQueue,
  type SerializedQueuedMutation,
} from './utils/offlineSyncQueue';
import {
  appendSyncHistoryEntry,
  buildOfflineBackupEnvelope,
  classifyQueueRetryOutcome,
  computeRetryDelayMs,
  extractRecordTimestamp,
  filterQueueByScope,
  generateOperationId,
  idbListAutoBackups,
  idbLoadQueueMirror,
  idbReplaceQueueMirror,
  idbSaveAutoBackup,
  idbSaveSchoolSnapshot,
  isOperationEligibleForRetry,
  loadOfflineSyncMeta,
  loadSyncHistory,
  requestBackgroundSyncRegistration,
  resolveSchoolScopeKey,
  saveOfflineSyncMeta,
  validateOfflineBackupEnvelope,
  type AutoBackupReason,
  type OfflineAutoBackupRecord,
  type OfflineSyncMetaState,
  type SyncHistoryEntry,
  type SyncHistoryOutcome,
} from './utils/offlineFirstEngine';
import { OfflineSyncCenterPanel } from './components/OfflineSyncCenterPanel';
import { SuperAdminCloudMonitorPanel } from './components/SuperAdminCloudMonitorPanel';
import {
  PREVIEW_ORIENTATION_STORAGE_KEY,
  PREVIEW_VIEW_MODE_STORAGE_KEY,
  detectAutomaticDeviceCategory,
  detectRuntimePlatform,
  type DetectedDeviceCategory,
  type DeviceOrientation,
  type DeviceViewMode,
  type PlatformTarget,
} from './utils/devicePreviewEngine';
import {
  detectDeploymentEnvironment,
  isStaticHostedWithoutBackend,
  resolveAndroidApkDownloadUrl,
  resolveApiUrl,
  resolveLiveWebAppUrl,
} from './utils/deploymentConfig';
import {
  ActionConfirmModal,
  AddAdminModal,
  AddStudentModal,
  LoginModal,
  StudentProfileModal,
  type ConfirmDialogState,
  type LoginModalPresetMode,
} from './components/Modals';

interface InitialPreviewBootstrap {
  isEmbeddedPreview: boolean;
  isProductionEnvironment: boolean;
  showDevPreviewControls: boolean;
  role: Role;
  tab: string;
  lang: Language;
  theme: Theme;
  platform: PlatformTarget;
  viewMode: DeviceViewMode;
  orientation: DeviceOrientation;
}

const SCHOOL_COVER_STORAGE_KEY = 'psms_school_cover_overrides_v1';

function readStoredCoverOverrides(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SCHOOL_COVER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function persistSchoolCoverOverride(schoolId: string, coverUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readStoredCoverOverrides();
    if (coverUrl) current[schoolId] = coverUrl;
    else delete current[schoolId];
    window.localStorage.setItem(SCHOOL_COVER_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

const SCHOOL_LOGO_STORAGE_KEY = 'psms_school_logo_overrides_v1';
const PROFILE_COVER_STORAGE_KEY = 'psms_profile_cover_overrides_v1';

function readStoredLogoOverrides(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SCHOOL_LOGO_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function persistSchoolLogoOverride(schoolId: string, logoUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readStoredLogoOverrides();
    if (logoUrl) current[schoolId] = logoUrl;
    else delete current[schoolId];
    window.localStorage.setItem(SCHOOL_LOGO_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

function readStoredProfileCoverOverrides(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PROFILE_COVER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function persistProfileCoverOverride(actorId: string, coverUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readStoredProfileCoverOverrides();
    if (coverUrl) current[actorId] = coverUrl;
    else delete current[actorId];
    window.localStorage.setItem(PROFILE_COVER_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

function readInitialPreviewBootstrap(): InitialPreviewBootstrap {
  if (typeof window === 'undefined') {
    return {
      isEmbeddedPreview: false,
      isProductionEnvironment: true,
      showDevPreviewControls: false,
      role: 'central_admin',
      tab: 'dashboard',
      lang: 'bn',
      theme: 'light',
      platform: 'web',
      viewMode: 'auto',
      orientation: 'portrait',
    };
  }
  const params = new URLSearchParams(window.location.search);
  const isEmbedded = params.get('previewEmbed') === '1';
  // Never honor ?role=... or ?tab=... before authentication resolves
  const initialRole: Role = 'central_admin';
  const initialTab = 'dashboard';
  let storedLang: string | null = null;
  let storedTheme: string | null = null;
  let parsedSettings: Partial<SystemSettingsState> | null = null;
  try {
    storedLang = window.localStorage.getItem(LOCAL_LANG_STORAGE_KEY);
    storedTheme = window.localStorage.getItem(LOCAL_THEME_STORAGE_KEY);
    const savedSettingsRaw = window.localStorage.getItem('psms_unified_settings_v1');
    if (savedSettingsRaw) {
      parsedSettings = JSON.parse(savedSettingsRaw) as Partial<SystemSettingsState>;
    }
  } catch {
    // ignore storage access issues
  }
  const initialLang: Language = resolveInitialLanguagePreference({
    urlLang: params.get('lang'),
    storedLang,
    settingsLang: parsedSettings?.regional?.language,
  });
  const initialTheme: Theme = resolveInitialThemePreference({
    urlTheme: params.get('theme'),
    storedTheme,
    settingsTheme: parsedSettings?.appearance?.themePreference,
  });
  const isCapNative = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );
  const paramPlatform = params.get('platform');
  const initialPlatform: PlatformTarget =
    paramPlatform === 'android' || paramPlatform === 'web'
      ? paramPlatform
      : detectRuntimePlatform(navigator.userAgent, isCapNative);

  const envMeta = (
    import.meta as unknown as { env?: { DEV?: boolean; PROD?: boolean; MODE?: string } }
  ).env;
  const isDevBuild = Boolean(envMeta?.DEV);
  const isProdBuild = Boolean(envMeta?.PROD);
  const envProfile = detectDeploymentEnvironment({
    isDevBuild,
    isProdBuild,
    buildMode: envMeta?.MODE,
    hostname: window.location.hostname,
    isCapacitorNative: isCapNative,
  });

  const showDevControls = false;

  return {
    isEmbeddedPreview: isEmbedded,
    isProductionEnvironment: envProfile.isProduction,
    showDevPreviewControls: showDevControls,
    role: initialRole,
    tab: initialTab,
    lang: initialLang,
    theme: initialTheme,
    platform: initialPlatform,
    viewMode: 'auto',
    orientation: 'portrait',
  };
}

export default function App() {
  const initialBootstrap = useMemo(() => readInitialPreviewBootstrap(), []);
  const isEmbeddedPreview = initialBootstrap.isEmbeddedPreview;
  const isProductionEnvironment = initialBootstrap.isProductionEnvironment;
  const showDevPreviewControls = false;

  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [authenticatedSession, setAuthenticatedSession] = useState<AuthenticatedSession | null>(null);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [emailAuthModalOpen, setEmailAuthModalOpen] = useState(false);
  const [emailAuthInitialTab, setEmailAuthInitialTab] = useState<FirebaseEmailAuthTab>('signin');
  const [emailAuthPrefill, setEmailAuthPrefill] = useState<string>('');
  const [lifecycleGate, setLifecycleGate] = useState<FirebaseLifecycleGateInfo | null>(null);
  const [pendingPortalRecoveryCreds, setPendingPortalRecoveryCreds] = useState<{
    identifier: string;
    password: string;
  } | null>(null);
  const [onboardingProgress, setOnboardingProgress] = useState<OnboardingProgressRecord | null>(null);
  const [welcomeGuideOpen, setWelcomeGuideOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const isAutostartUrl =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';
  const [welcomeSplashDone, setWelcomeSplashDone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return true;
      return window.sessionStorage.getItem('psms_welcome_seen') === '1';
    } catch {
      return false;
    }
  });

  const [role, setRole] = useState<Role>(initialBootstrap.role);
  const [activeTab, setActiveTab] = useState<string>(initialBootstrap.tab);
  const [lang, setLang] = useState<Language>(initialBootstrap.lang);
  const [theme, setTheme] = useState<Theme>(initialBootstrap.theme);
  const [deviceViewMode, setDeviceViewMode] = useState<DeviceViewMode>(initialBootstrap.viewMode);
  const [deviceOrientation] = useState<DeviceOrientation>(initialBootstrap.orientation);
  const [previewPlatform, setPreviewPlatform] = useState<PlatformTarget>(initialBootstrap.platform);
  const [detectedDeviceCategory, setDetectedDeviceCategory] = useState<DetectedDeviceCategory>(() =>
    typeof window !== 'undefined' ? detectAutomaticDeviceCategory(window.innerWidth) : 'auto'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const appUpdate = useAppUpdate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setQuickSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Active School & Teacher Contexts (Zero-demo clean boot)
  const [activeSchoolAdminSchoolId, setActiveSchoolAdminSchoolId] = useState<string>('');
  const [activeTeacherPortalId, setActiveTeacherPortalId] = useState<string>('');
  const [centralNavVersion, setCentralNavVersion] = useState(0);

  // Offline Queue & Sync State
  const initialOfflineQueue = useMemo(() => loadOfflineSyncQueue(), []);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(() => initialOfflineQueue.length);

  // Domain Data State (Auto-hydrated & persisted locally + synced to Firebase)
  const initialPersistedDomain = useMemo(() => loadPersistedDomainState(), []);
  const [deletedStudentIds, setDeletedStudentIds] = useState<string[]>(() =>
    initialPersistedDomain?.deletedStudentIds ?? []
  );
  const [deletedTeacherIds, setDeletedTeacherIds] = useState<string[]>(() =>
    initialPersistedDomain?.deletedTeacherIds ?? []
  );
  const deletedStudentIdsRef = useRef<Set<string>>(new Set(deletedStudentIds));
  const deletedTeacherIdsRef = useRef<Set<string>>(new Set(deletedTeacherIds));
  const deletedRequestIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    deletedStudentIdsRef.current = new Set(deletedStudentIds);
  }, [deletedStudentIds]);
  useEffect(() => {
    deletedTeacherIdsRef.current = new Set(deletedTeacherIds);
  }, [deletedTeacherIds]);

  const [profileCovers, setProfileCovers] = useState<Record<string, string>>(() =>
    readStoredProfileCoverOverrides()
  );
  const [resultPublications, setResultPublications] = useState<ResultPublicationRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('psms_result_publications_v1');
      return raw ? (JSON.parse(raw) as ResultPublicationRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [resultSettingsBySchool, setResultSettingsBySchool] = useState<
    Record<string, ResultPublicationSettings>
  >(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('psms_result_settings_v1');
      return raw ? (JSON.parse(raw) as Record<string, ResultPublicationSettings>) : {};
    } catch {
      return {};
    }
  });
  const [publicResultPortalOpen, setPublicResultPortalOpen] = useState(false);
  const [verifyResultQueryId, setVerifyResultQueryId] = useState('');
  const [publicDocPortalOpen, setPublicDocPortalOpen] = useState(false);
  const [verifyDocSerial, setVerifyDocSerial] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('psms_result_publications_v1', JSON.stringify(resultPublications));
    } catch {
      // ignore quota
    }
  }, [resultPublications]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('psms_result_settings_v1', JSON.stringify(resultSettingsBySchool));
    } catch {
      // ignore quota
    }
  }, [resultSettingsBySchool]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const verId = params.get('verifyResult');
    if (verId && verId.trim()) {
      setVerifyResultQueryId(verId.trim());
      setPublicResultPortalOpen(true);
    }
    const docSerial = params.get('verifyDoc');
    if (docSerial && docSerial.trim()) {
      setVerifyDocSerial(docSerial.trim());
      setPublicDocPortalOpen(true);
    }
  }, []);
  const [schools, setSchools] = useState<SchoolRecord[]>(() => {
    const overrides = readStoredCoverOverrides();
    const logoOverrides = readStoredLogoOverrides();
    const baseSchools = initialPersistedDomain?.schools ?? [];
    return baseSchools.map((s) => ({
      ...s,
      ...(Object.prototype.hasOwnProperty.call(overrides, s.id)
        ? { coverImageUrl: overrides[s.id] }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(logoOverrides, s.id)
        ? { logoUrl: logoOverrides[s.id] }
        : {}),
    }));
  });
  const [locationDb, setLocationDb] = useState<BdLocationDatabase>(INITIAL_BD_LOCATIONS);
  const [locationPostcodes, setLocationPostcodes] = useState<BdPostcodeRecord[]>([]);
  const [locationAuditReport, setLocationAuditReport] =
    useState<LocationValidationAuditReport | null>(null);
  const [locationLoadedSource, setLocationLoadedSource] =
    useState<BdLocationDatasetBundle['loadedSource']>('static_seed');

  useEffect(() => {
    let active = true;
    loadCompleteBangladeshLocations()
      .then((bundle) => {
        if (!active) return;
        setLocationDb(bundle.db);
        setLocationPostcodes(bundle.postcodes);
        setLocationAuditReport(bundle.auditReport);
        setLocationLoadedSource(bundle.loadedSource);
      })
      .catch(() => {
        // Initial static seed stays active on network failure
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRefreshLocationBundle = useCallback(async () => {
    const bundle = await loadCompleteBangladeshLocations({ forceNetworkRefresh: true });
    setLocationDb(bundle.db);
    setLocationPostcodes(bundle.postcodes);
    setLocationAuditReport(bundle.auditReport);
    setLocationLoadedSource(bundle.loadedSource);
  }, []);
  const [requests, setRequests] = useState<ApprovalRequest[]>(
    () => initialPersistedDomain?.requests ?? []
  );
  const [teacherRequests, setTeacherRequests] = useState<TeacherChangeRequest[]>(
    () => initialPersistedDomain?.teacherRequests ?? []
  );
  const [studentRequests, setStudentRequests] = useState<StudentChangeRequest[]>(
    () => initialPersistedDomain?.studentRequests ?? []
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [currentAdminId] = useState<string>('adm-1');
  const [students, setStudents] = useState<StudentRecord[]>(() => {
    const tombstoneSet = new Set(initialPersistedDomain?.deletedStudentIds ?? []);
    return (initialPersistedDomain?.students ?? []).filter((s) => !tombstoneSet.has(s.id));
  });
  const [studentEnrollments, setStudentEnrollments] = useState<StudentEnrollmentRecord[]>(() => {
    const tombstoneSet = new Set(initialPersistedDomain?.deletedStudentIds ?? []);
    return (initialPersistedDomain?.studentEnrollments ?? []).filter(
      (e) => !tombstoneSet.has(e.studentId)
    );
  });
  const [teachers, setTeachers] = useState<TeacherRecord[]>(() => {
    const tombstoneSet = new Set(initialPersistedDomain?.deletedTeacherIds ?? []);
    return (initialPersistedDomain?.teachers ?? []).filter((t) => !tombstoneSet.has(t.id));
  });
  const [registeredParents, setRegisteredParents] = useState<ParentAccountRecord[]>(
    () => initialPersistedDomain?.parents ?? []
  );
  const [activeParentId, setActiveParentId] = useState<string>('');
  const [extraUserProfiles, setExtraUserProfiles] = useState<UserProfileRecord[]>([]);
  const [teacherSchoolAssignments, setTeacherSchoolAssignments] = useState<TeacherSchoolAssignment[]>(
    () => initialPersistedDomain?.teacherSchoolAssignments ?? []
  );
  const [activeTeacherSchoolId, setActiveTeacherSchoolId] = useState<string>('');
  const [officialDocuments, setOfficialDocuments] = useState<OfficialDocumentRecord[]>(
    () => initialPersistedDomain?.officialDocuments ?? []
  );
  const [documentTemplates] = useState<OfficialDocumentTemplate[]>(INITIAL_DOCUMENT_TEMPLATES);
  const [examRoutines, setExamRoutines] = useState<ExamRoutineRecord[]>(
    () => initialPersistedDomain?.examRoutines ?? []
  );
  const [maxNoticeImages, setMaxNoticeImages] = useState<number>(5);
  const [contactAdminMessages, setContactAdminMessages] = useState<ContactAdminMessage[]>(
    () => initialPersistedDomain?.contactAdminMessages ?? []
  );
  const [routineSlots, setRoutineSlots] = useState<RoutineSlot[]>(
    () => initialPersistedDomain?.routineSlots ?? []
  );
  const [masterRoutines, setMasterRoutines] = useState<MasterRoutineRecord[]>(
    () => initialPersistedDomain?.masterRoutines ?? []
  );
  const [kioskScans, setKioskScans] = useState<KioskScanEvent[]>(
    () => initialPersistedDomain?.kioskScans ?? []
  );
  const [attendanceHistory, setAttendanceHistory] = useState<StudentAttendanceHistoryEntry[]>(
    () => initialPersistedDomain?.attendanceHistory ?? []
  );
  const [exams, setExams] = useState<ExamRecord[]>(
    () => initialPersistedDomain?.exams ?? []
  );
  const [fees, setFees] = useState<FeeRecord[]>(
    () => initialPersistedDomain?.fees ?? []
  );
  const [notices, setNotices] = useState<NoticeItem[]>(
    () => initialPersistedDomain?.notices ?? []
  );
  const [guardianProfile, setGuardianProfile] = useState<GuardianProfileState>(
    () => initialPersistedDomain?.guardianProfile ?? createDefaultGuardianProfile('', '')
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const seenLocalAlertIdsRef = useRef<Set<string> | null>(null);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  useEffect(() => {
    if (seenLocalAlertIdsRef.current === null) {
      // Seed existing notifications on initial load so startup never spams old popups.
      seenLocalAlertIdsRef.current = new Set(notifications.map((n) => n.id));
      return;
    }
    const seen = seenLocalAlertIdsRef.current;
    const permission = getLocalNotificationPermission();
    const enabled = loadLocalAlertsEnabled();
    for (const item of notifications) {
      if (shouldDispatchLocalAlert({ notification: item, seenIds: seen, permission, enabled })) {
        dispatchLocalBrowserNotification(buildLocalAlertPayload(item, lang));
      }
      if (item.id) {
        seen.add(item.id);
      }
    }
  }, [notifications, lang]);
  const [lastLoginIso, setLastLoginIso] = useState<string>('');
  const [assignments, setAssignments] = useState<AssignmentItem[]>(
    () => initialPersistedDomain?.assignments ?? []
  );
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestItem[]>(
    () => initialPersistedDomain?.leaveRequests ?? []
  );
  const [messages, setMessages] = useState<TeacherMessageItem[]>(
    () => initialPersistedDomain?.messages ?? []
  );

  // Extended Academic Management, Operations, Structure & Promotion State
  const [dailyOpsList, setDailyOpsList] = useState<SchoolDailyOperationsState[]>(
    () => initialPersistedDomain?.dailyOpsList ?? []
  );
  const [holidayPlans, setHolidayPlans] = useState<HolidayPlanRecord[]>(
    () => initialPersistedDomain?.holidayPlans ?? []
  );
  const [teacherLeaves, setTeacherLeaves] = useState<TeacherLeaveRecord[]>(
    () => initialPersistedDomain?.teacherLeaves ?? []
  );
  const [attendanceDedupRecords, setAttendanceDedupRecords] = useState<AttendanceNotificationDedupRecord[]>([]);
  const [schoolSetupConfigs, setSchoolSetupConfigs] = useState<Record<string, SchoolSetupConfig>>(
    () => initialPersistedDomain?.schoolSetupConfigs ?? {}
  );
  const [masterSubjectFramework, setMasterSubjectFramework] = useState<MasterSubjectFrameworkItem[]>(
    INITIAL_GOVERNMENT_SUBJECT_FRAMEWORK
  );
  const [schoolSubjects, setSchoolSubjects] = useState<SchoolSubjectRecord[]>(
    () => initialPersistedDomain?.schoolSubjects ?? []
  );
  const [subjectLockConfigs, setSubjectLockConfigs] = useState<SubjectYearLockConfig[]>(
    () => initialPersistedDomain?.subjectLockConfigs ?? []
  );
  const [teacherSubjectPermissions, setTeacherSubjectPermissions] = useState<
    Record<string, TeacherSubjectPermissionConfig>
  >(() => initialPersistedDomain?.teacherSubjectPermissions ?? {});
  const [promotionHistory, setPromotionHistory] = useState<PromotionReleaseHistoryEntry[]>(
    () => initialPersistedDomain?.promotionHistory ?? []
  );
  const [benefitPrograms, setBenefitPrograms] = useState<BenefitProgramRecord[]>(
    () => initialPersistedDomain?.benefitPrograms ?? []
  );
  const [beneficiaryRecords, setBeneficiaryRecords] = useState<BeneficiaryRecord[]>(
    () => initialPersistedDomain?.beneficiaryRecords ?? []
  );
  const [benefitDistributions, setBenefitDistributions] = useState<BenefitDistributionRecord[]>(
    () => initialPersistedDomain?.benefitDistributions ?? []
  );
  const [teacherAssignmentHistory, setTeacherAssignmentHistory] = useState<TeacherAssignmentHistoryEntry[]>(
    () => initialPersistedDomain?.teacherAssignmentHistory ?? []
  );
  const [admissionModalPrefill, setAdmissionModalPrefill] = useState<{
    className: string;
    section: string;
    academicYear: string;
  } | null>(null);

  const [academicYears, setAcademicYears] = useState<AcademicYearRecord[]>(
    () => initialPersistedDomain?.academicYears ?? []
  );
  const [calendarEvents, setCalendarEvents] = useState<AcademicCalendarEvent[]>(
    () => initialPersistedDomain?.calendarEvents ?? []
  );
  const [classSections, setClassSections] = useState<ClassSectionRoomConfig[]>(
    () => initialPersistedDomain?.classSections ?? []
  );
  const [academicSubjects, setAcademicSubjects] = useState<AcademicSubjectConfig[]>(
    () => initialPersistedDomain?.academicSubjects ?? []
  );
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherSubjectAssignment[]>(
    () => initialPersistedDomain?.teacherAssignments ?? []
  );
  const [teacherAttendance, setTeacherAttendance] = useState<TeacherAttendanceLog[]>(
    () => initialPersistedDomain?.teacherAttendance ?? []
  );
  const [classworks, setClassworks] = useState<ClassworkItem[]>(
    () => initialPersistedDomain?.classworks ?? []
  );
  const [curriculumUnits] = useState<CurriculumUnit[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlanItem[]>(
    () => initialPersistedDomain?.lessonPlans ?? []
  );
  const [studyMaterials] = useState<StudyMaterialItem[]>([]);
  const [classTests] = useState<ClassTestQuizItem[]>([]);
  const [questionBank] = useState<QuestionBankItem[]>([]);
  const [examSchedules] = useState<ExamScheduleItem[]>([]);
  const [gradingRules, setGradingRules] = useState<GradingRuleItem[]>(() =>
    mergeDomainRecordsById(DEFAULT_NCTB_GRADING_RULES, initialPersistedDomain?.gradingRules)
  );
  const [extraAcademicItems] = useState<ExtraAcademicItem[]>([]);
  const [dailyLessons, setDailyLessons] = useState<DailyLessonHomeworkItem[]>(
    () => initialPersistedDomain?.dailyLessons ?? []
  );
  const [substitutePermissions, setSubstitutePermissions] = useState<SubstitutePermissionRecord[]>(
    () => initialPersistedDomain?.substitutePermissions ?? []
  );
  const [subjectSubmissions, setSubjectSubmissions] = useState<SubjectResultSubmission[]>(
    () => initialPersistedDomain?.subjectSubmissions ?? []
  );
  const [resultAuditLogs, setResultAuditLogs] = useState<ResultAuditEntry[]>(
    () => initialPersistedDomain?.resultAuditLogs ?? []
  );
  const [favoriteModules, setFavoriteModules] = useState<AcademicModuleId[]>([
    'class_routine',
    'todays_lessons',
    'result',
  ]);
  const [recentModules, setRecentModules] = useState<AcademicModuleId[]>([
    'academic_dashboard',
    'live_class_monitor',
    'teacher_assignment',
  ]);
  const [externalAcademicModule, setExternalAcademicModule] = useState<AcademicModuleId | undefined>(
    undefined
  );

  // Parent Linked Children
  const [linkedChildIds, setLinkedChildIds] = useState<string[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>('');

  // Modals
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [inspectedStudent, setInspectedStudent] = useState<StudentRecord | null>(null);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [teacherStudentAdmissionOpen, setTeacherStudentAdmissionOpen] = useState(false);
  const [admissionActorRole, setAdmissionActorRole] = useState<'teacher' | 'school_admin' | 'central_admin'>('teacher');
  const [schoolRegModal, setSchoolRegModal] = useState<{ open: boolean; mode: 'ONLINE' | 'MANUAL' }>({
    open: false,
    mode: 'ONLINE',
  });
  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [contactAdminModalOpen, setContactAdminModalOpen] = useState(false);
  const [appDownloadShareModalOpen, setAppDownloadShareModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginPresetMode, setLoginPresetMode] = useState<LoginModalPresetMode>('teacher');
  const landingHubOpen = authStatus !== 'authenticated';
  const [statusTrackerOpen, setStatusTrackerOpen] = useState(false);
  const [publicTeacherRegOpen, setPublicTeacherRegOpen] = useState(false);
  const [parentRegModalOpen, setParentRegModalOpen] = useState(false);
  const [userProfileModalOpen, setUserProfileModalOpen] = useState(false);
  const [portalPasswordOverrides, setPortalPasswordOverrides] = useState<Record<string, string>>(() => {
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('psms_portal_password_overrides_v1')
          : null;
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (!parsed || typeof parsed !== 'object') return {};
      let migrated = false;
      const hashedEntries: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v !== 'string' || !v.trim()) continue;
        if (isSaltedPortalSecretHash(v)) {
          hashedEntries[k] = v;
        } else {
          hashedEntries[k] = hashPortalSecret(v);
          migrated = true;
        }
      }
      if (migrated && typeof window !== 'undefined') {
        window.localStorage.setItem('psms_portal_password_overrides_v1', JSON.stringify(hashedEntries));
      }
      return hashedEntries;
    } catch {
      return {};
    }
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [rtdbSyncStatus, setRtdbSyncStatus] = useState<RtdbSyncVisualState>('synced');
  const [rtdbSyncTick, setRtdbSyncTick] = useState<number>(0);
  const rtdbSyncPulseTimerRef = useRef<number | null>(null);

  const triggerRtdbSyncPulse = useCallback((settledState: 'synced' | 'error' = 'synced') => {
    if (typeof window !== 'undefined' && rtdbSyncPulseTimerRef.current) {
      window.clearTimeout(rtdbSyncPulseTimerRef.current);
      rtdbSyncPulseTimerRef.current = null;
    }
    setRtdbSyncStatus('syncing');
    setRtdbSyncTick((v) => v + 1);
    if (typeof window !== 'undefined') {
      rtdbSyncPulseTimerRef.current = window.setTimeout(() => {
        setRtdbSyncStatus(settledState);
        rtdbSyncPulseTimerRef.current = null;
      }, 650);
    } else {
      setRtdbSyncStatus(settledState);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && rtdbSyncPulseTimerRef.current) {
        window.clearTimeout(rtdbSyncPulseTimerRef.current);
      }
    };
  }, []);

  const [authenticatedSchoolLockId, setAuthenticatedSchoolLockId] = useState<string | null>(null);
  const guardianPhotoUrl = guardianProfile.photoUrl;
  const setGuardianPhotoUrl = useCallback((nextPhotoUrl: string | undefined) => {
    setGuardianProfile((prev) => ({ ...prev, photoUrl: nextPhotoUrl }));
  }, []);
  const [coverGalleryOpen, setCoverGalleryOpen] = useState(false);
  const [cropModalState, setCropModalState] = useState<{
    open: boolean;
    mode: 'profile' | 'banner';
    entityType: 'central_admin' | 'school_admin' | 'teacher' | 'student' | 'guardian' | 'school_cover';
    entityId: string;
    titleBn: string;
    currentUrl?: string;
  } | null>(null);

  // Governance Permission Matrix & Reviewer Role Simulation
  const [permissionMatrix, setPermissionMatrix] = useState<RolePermissionMatrix>(() =>
    createDefaultRolePermissionMatrix()
  );
  const [activeReviewerRole, setActiveReviewerRole] = useState<AdminReviewerRole>(
    'Super Central Admin'
  );

  const activeCentralAdmin = useMemo(
    () => adminAccounts.find((a) => a.id === currentAdminId) ?? adminAccounts[0],
    [adminAccounts, currentAdminId]
  );

  const activeInspectedStudent = useMemo(
    () =>
      inspectedStudent
        ? students.find((s) => s.id === inspectedStudent.id) ?? inspectedStudent
        : null,
    [inspectedStudent, students]
  );

  const [systemSettings, setSystemSettings] = useState<SystemSettingsState>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('psms_unified_settings_v1') : null;
      if (saved) return JSON.parse(saved) as SystemSettingsState;
    } catch {
      // ignore storage errors
    }
    return createDefaultSettingsState('bn', 'light');
  });

  useEffect(() => {
    setSchools((prev) => reconcileSchoolEntityCounts(prev, students, teachers));
  }, [students, teachers]);

  const latestDomainStateRef = useRef<PersistedDomainState | null>(null);
  const idbSnapshotTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const domainSnapshot: PersistedDomainState = {
      version: 3,
      schools,
      teachers,
      students,
      studentEnrollments,
      ...(authStatus === 'authenticated' && authenticatedSession?.role === 'central_admin'
        ? { adminAccounts }
        : {}),
      parents: registeredParents,
      notices,
      fees,
      academicYears,
      calendarEvents,
      classSections,
      academicSubjects,
      teacherAssignments,
      teacherAttendance,
      teacherSchoolAssignments,
      routineSlots,
      masterRoutines,
      substitutePermissions,
      dailyLessons,
      lessonPlans,
      classworks,
      assignments,
      examRoutines,
      exams,
      subjectSubmissions,
      resultAuditLogs,
      gradingRules,
      kioskScans,
      attendanceHistory,
      dailyOpsList,
      holidayPlans,
      teacherLeaves,
      schoolSetupConfigs,
      schoolSubjects,
      subjectLockConfigs,
      teacherSubjectPermissions,
      promotionHistory,
      officialDocuments,
      benefitPrograms,
      beneficiaryRecords,
      benefitDistributions,
      teacherAssignmentHistory,
      requests,
      teacherRequests,
      studentRequests,
      leaveRequests,
      messages,
      contactAdminMessages,
      deletedStudentIds,
      deletedTeacherIds,
      guardianProfile,
    };
    latestDomainStateRef.current = domainSnapshot;
    savePersistedDomainState(domainSnapshot);

    if (authStatus === 'authenticated' && typeof window !== 'undefined') {
      const scopeKey = resolveSchoolScopeKey(
        authenticatedSession?.role,
        authenticatedSession?.schoolId,
        authenticatedSession?.teacherId ||
          authenticatedSession?.parentId ||
          authenticatedSession?.studentId ||
          authenticatedSession?.uid
      );
      if (idbSnapshotTimerRef.current) {
        window.clearTimeout(idbSnapshotTimerRef.current);
      }
      idbSnapshotTimerRef.current = window.setTimeout(() => {
        void idbSaveSchoolSnapshot(scopeKey, domainSnapshot, authenticatedSession?.schoolId);
      }, 1500);
    }
    return () => {
      if (idbSnapshotTimerRef.current && typeof window !== 'undefined') {
        window.clearTimeout(idbSnapshotTimerRef.current);
      }
    };
  }, [
    schools,
    teachers,
    students,
    studentEnrollments,
    adminAccounts,
    registeredParents,
    notices,
    fees,
    academicYears,
    calendarEvents,
    classSections,
    academicSubjects,
    teacherAssignments,
    teacherAttendance,
    teacherSchoolAssignments,
    routineSlots,
    masterRoutines,
    substitutePermissions,
    dailyLessons,
    lessonPlans,
    classworks,
    assignments,
    examRoutines,
    exams,
    subjectSubmissions,
    resultAuditLogs,
    gradingRules,
    kioskScans,
    attendanceHistory,
    dailyOpsList,
    holidayPlans,
    teacherLeaves,
    schoolSetupConfigs,
    schoolSubjects,
    subjectLockConfigs,
    teacherSubjectPermissions,
    promotionHistory,
    officialDocuments,
    benefitPrograms,
    beneficiaryRecords,
    benefitDistributions,
    teacherAssignmentHistory,
    requests,
    teacherRequests,
    studentRequests,
    leaveRequests,
    messages,
    contactAdminMessages,
    deletedStudentIds,
    deletedTeacherIds,
    guardianProfile,
    authStatus,
    authenticatedSession?.role,
  ]);

  useEffect(() => {
    if (isStaticHostedWithoutBackend()) return;
    let mounted = true;
    fetch(resolveApiUrl('/api/settings'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: SystemSettingsState } | null) => {
        if (!mounted || !data?.settings?.features) return;
        setSystemSettings((prev) => {
          const prevTs = Date.parse(prev.updatedAt || '');
          const remoteTs = Date.parse(data.settings?.updatedAt || '');
          if (!Number.isNaN(prevTs) && !Number.isNaN(remoteTs) && prevTs > remoteTs) {
            return prev;
          }
          if (!Number.isNaN(prevTs) && prev.updatedBy && prev.updatedBy !== 'System Default' && Number.isNaN(remoteTs)) {
            return prev;
          }
          return data.settings as SystemSettingsState;
        });
      })
      .catch(() => {
        // Offline / client-only fallback already active
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SCHOOL_COVER_STORAGE_KEY) return;
      const overrides = readStoredCoverOverrides();
      setSchools((prev) =>
        prev.map((s) =>
          Object.prototype.hasOwnProperty.call(overrides, s.id)
            ? { ...s, coverImageUrl: overrides[s.id] }
            : s
        )
      );
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const lastSyncedFromParentRef = React.useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setDetectedDeviceCategory(detectAutomaticDeviceCategory(window.innerWidth));
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (isEmbeddedPreview || !showDevPreviewControls || typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(PREVIEW_VIEW_MODE_STORAGE_KEY, deviceViewMode);
      window.sessionStorage.setItem(PREVIEW_ORIENTATION_STORAGE_KEY, deviceOrientation);
    } catch {
      // ignore storage errors
    }
  }, [isEmbeddedPreview, showDevPreviewControls, deviceViewMode, deviceOrientation]);

  useEffect(() => {
    if (!isEmbeddedPreview) return;
    const onMessage = (event: MessageEvent) => {
      if (typeof window !== 'undefined' && event.origin !== window.location.origin) return;
      const data = event.data as {
        type?: string;
        platform?: PlatformTarget;
        lang?: Language;
        theme?: Theme;
        role?: Role;
        tab?: string;
        viewMode?: DeviceViewMode;
      } | null;
      if (!data || data.type !== 'PSMS_PREVIEW_SYNC') return;
      lastSyncedFromParentRef.current = JSON.stringify({
        platform: data.platform,
        lang: data.lang,
        theme: data.theme,
        role: data.role,
        tab: data.tab,
      });
      if (data.platform === 'web' || data.platform === 'android') {
        setPreviewPlatform(data.platform);
      }
      if (data.lang === 'bn' || data.lang === 'en') {
        setLang(data.lang);
      }
      if (data.theme === 'light' || data.theme === 'dark') {
        setTheme(data.theme);
      }
      if (data.role && canAccessRoleDashboard(authenticatedSession, data.role)) {
        setRole(data.role);
      }
      if (typeof data.tab === 'string' && data.tab.length > 0) {
        setActiveTab(data.tab);
      }
      if (
        data.viewMode === 'auto' ||
        data.viewMode === 'mobile' ||
        data.viewMode === 'tablet' ||
        data.viewMode === 'desktop'
      ) {
        setDeviceViewMode(data.viewMode);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isEmbeddedPreview]);

  useEffect(() => {
    if (!isEmbeddedPreview || typeof window === 'undefined' || window.parent === window) return;
    const sig = JSON.stringify({
      platform: previewPlatform,
      lang,
      theme,
      role,
      tab: activeTab,
    });
    if (lastSyncedFromParentRef.current === sig) {
      lastSyncedFromParentRef.current = '';
      return;
    }
    window.parent.postMessage(
      {
        type: 'PSMS_EMBED_STATE_CHANGE',
        role,
        tab: activeTab,
        lang,
        theme,
        platform: previewPlatform,
      },
      window.location.origin
    );
  }, [isEmbeddedPreview, role, activeTab, lang, theme, previewPlatform]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const fontPx =
      systemSettings.appearance.fontSize === 'small'
        ? '14px'
        : systemSettings.appearance.fontSize === 'large'
          ? '18px'
          : '16px';
    root.style.fontSize = fontPx;
  }, [theme, systemSettings.appearance.fontSize]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const handleAccountDirectoryChanged = useCallback(
    (payload: {
      action: 'suspend' | 'reactivate' | 'soft_delete' | 'restore' | 'permanent_delete';
      role: 'admin' | 'teacher' | 'parent';
      accountId: string;
      restored?: { snapshot?: Record<string, unknown>; previousStatus?: string };
    }) => {
      if (payload.action === 'suspend' || payload.action === 'reactivate') {
        const nextStatus = payload.action === 'suspend' ? 'suspended' : 'active';
        if (payload.role === 'admin') {
          setAdminAccounts((prev) =>
            prev.map((a) => (a.id === payload.accountId ? { ...a, status: nextStatus } : a))
          );
        } else if (payload.role === 'teacher') {
          setTeachers((prev) =>
            prev.map((t) => (t.id === payload.accountId ? { ...t, status: nextStatus } : t))
          );
        } else {
          setRegisteredParents((prev) =>
            prev.map((p) =>
              p.id === payload.accountId
                ? {
                    ...p,
                    verificationStatus: payload.action === 'suspend' ? 'suspended' : 'approved',
                  }
                : p
            )
          );
        }
      } else if (payload.action === 'soft_delete') {
        if (payload.role === 'admin') {
          setAdminAccounts((prev) => prev.filter((a) => a.id !== payload.accountId));
        } else if (payload.role === 'teacher') {
          setTeachers((prev) => prev.filter((t) => t.id !== payload.accountId));
        } else {
          setRegisteredParents((prev) => prev.filter((p) => p.id !== payload.accountId));
        }
      } else if (payload.action === 'restore' && payload.restored?.snapshot) {
        const snap = payload.restored.snapshot;
        if (payload.role === 'admin') {
          setAdminAccounts((prev) => {
            if (prev.some((a) => a.id === payload.accountId)) return prev;
            return [
              ...prev,
              {
                ...(snap as unknown as AdminAccount),
                status: payload.restored?.previousStatus === 'suspended' ? 'suspended' : 'active',
              },
            ];
          });
        } else if (payload.role === 'teacher') {
          setTeachers((prev) => {
            if (prev.some((t) => t.id === payload.accountId)) return prev;
            return [...prev, snap as unknown as TeacherRecord];
          });
        } else {
          setRegisteredParents((prev) => {
            if (prev.some((p) => p.id === payload.accountId)) return prev;
            return [...prev, snap as unknown as ParentAccountRecord];
          });
        }
      }
    },
    []
  );

  interface QueuedCloudMutation extends SerializedQueuedMutation {
    firestoreSync?: () => Promise<CloudSyncOutcome>;
  }

  interface ServerMutationOutcome extends CloudSyncOutcome {
    duplicate?: boolean;
    isConflict?: boolean;
    conflictServerItem?: Record<string, unknown>;
  }

  const activeSchoolScopeKey = useMemo(
    () =>
      resolveSchoolScopeKey(
        authenticatedSession?.role,
        authenticatedSession?.schoolId,
        authenticatedSession?.teacherId ||
          authenticatedSession?.parentId ||
          authenticatedSession?.studentId ||
          authenticatedSession?.uid
      ),
    [
      authenticatedSession?.role,
      authenticatedSession?.schoolId,
      authenticatedSession?.teacherId,
      authenticatedSession?.parentId,
      authenticatedSession?.studentId,
      authenticatedSession?.uid,
    ]
  );

  const offlineSyncQueueRef = useRef<QueuedCloudMutation[]>(initialOfflineQueue);
  const flushingQueueRef = useRef(false);
  const idbQueueHydratedRef = useRef(false);
  const lastListenerToastAtRef = useRef<number>(0);

  const [syncHistory, setSyncHistory] = useState<SyncHistoryEntry[]>(() => loadSyncHistory());
  const [offlineSyncMeta, setOfflineSyncMeta] = useState<OfflineSyncMetaState>(() =>
    loadOfflineSyncMeta()
  );
  const [isFlushingQueue, setIsFlushingQueue] = useState(false);
  const [queueMirrorVersion, setQueueMirrorVersion] = useState(0);
  const [autoBackups, setAutoBackups] = useState<OfflineAutoBackupRecord[]>([]);
  const lastAutoBackupAtRef = useRef<Record<string, number>>({});

  const refreshAutoBackups = useCallback(async (scopeKey: string) => {
    const list = await idbListAutoBackups(scopeKey);
    setAutoBackups(list);
  }, []);

  const createAutoBackupSnapshot = useCallback(
    async (reason: AutoBackupReason, force = false) => {
      const snap = latestDomainStateRef.current;
      if (!snap) return null;
      const scopeKey = activeSchoolScopeKey;
      const nowMs = Date.now();
      const lastMs = lastAutoBackupAtRef.current[scopeKey] ?? 0;
      if (!force && nowMs - lastMs < 10 * 60 * 1000) {
        return null;
      }
      lastAutoBackupAtRef.current[scopeKey] = nowMs;
      const scopedPending = offlineSyncQueueRef.current
        .map(({ firestoreSync: _fn, ...serializable }) => serializable)
        .filter((item) => !item.schoolScopeKey || item.schoolScopeKey === scopeKey);
      const saved = await idbSaveAutoBackup({
        schoolScopeKey: scopeKey,
        schoolId: authenticatedSession?.schoolId,
        state: snap,
        pendingQueue: scopedPending,
        lastSuccessfulSyncAt: offlineSyncMeta.lastSuccessfulSyncAt,
        reason,
      });
      if (saved) {
        await refreshAutoBackups(scopeKey);
      }
      return saved;
    },
    [
      activeSchoolScopeKey,
      authenticatedSession?.schoolId,
      offlineSyncMeta.lastSuccessfulSyncAt,
      refreshAutoBackups,
    ]
  );

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    void refreshAutoBackups(activeSchoolScopeKey);
    const initialTimer = window.setTimeout(() => {
      void createAutoBackupSnapshot('periodic', false);
    }, 8000);
    const interval = window.setInterval(() => {
      void createAutoBackupSnapshot('periodic', false);
    }, 10 * 60 * 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [authStatus, activeSchoolScopeKey, refreshAutoBackups, createAutoBackupSnapshot]);

  const recordSyncHistory = useCallback(
    (entry: {
      operationId?: string;
      schoolScopeKey?: string;
      collection: string;
      action: string;
      outcome: SyncHistoryOutcome;
      detail?: string;
    }) => {
      const updated = appendSyncHistoryEntry({
        ...entry,
        schoolScopeKey: entry.schoolScopeKey || activeSchoolScopeKey,
      });
      setSyncHistory(updated);
    },
    [activeSchoolScopeKey]
  );

  const markSuccessfulSyncNow = useCallback(() => {
    const nowIso = new Date().toISOString();
    setOfflineSyncMeta((prev) => {
      const next: OfflineSyncMetaState = {
        ...prev,
        lastSuccessfulSyncAt: nowIso,
        lastSyncAttemptAt: nowIso,
      };
      saveOfflineSyncMeta(next);
      return next;
    });
  }, []);

  const persistQueueSnapshot = useCallback(() => {
    const serializableList = offlineSyncQueueRef.current.map(
      ({ firestoreSync: _fn, ...serializable }) => serializable
    );
    saveOfflineSyncQueue(serializableList);
    void idbReplaceQueueMirror(serializableList);
    setPendingSyncCount(offlineSyncQueueRef.current.length);
    setQueueMirrorVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (idbQueueHydratedRef.current) return;
    idbQueueHydratedRef.current = true;
    void idbLoadQueueMirror().then((mirrored) => {
      if (!mirrored.length) return;
      const existingKeys = new Set(
        offlineSyncQueueRef.current.map((item) => item.operationId || item.id)
      );
      const missing = mirrored.filter(
        (item) => !existingKeys.has(item.operationId || item.id)
      );
      if (missing.length > 0) {
        offlineSyncQueueRef.current = [...offlineSyncQueueRef.current, ...missing];
        persistQueueSnapshot();
      }
    });
  }, [persistQueueSnapshot]);

  const scopedOfflineQueue = useMemo(() => {
    const allSerialized = offlineSyncQueueRef.current.map(
      ({ firestoreSync: _fn, ...serializable }) => serializable
    );
    return filterQueueByScope(allSerialized, activeSchoolScopeKey, authenticatedSession?.role);
  }, [queueMirrorVersion, activeSchoolScopeKey, authenticatedSession?.role]);

  const replayFirestoreSyncForQueuedMutation = useCallback(
    async (q: QueuedCloudMutation): Promise<CloudSyncOutcome> => {
      if (!auth.currentUser?.emailVerified) {
        return { ok: true };
      }
      if (q.firestoreSync) {
        return q.firestoreSync();
      }
      if (q.needsFirestoreSync === false) {
        return { ok: true };
      }
      if (q.action === 'delete' && q.targetId) {
        const deleteMap: Record<string, string> = {
          schools: 'schools',
          teachers: 'teachers',
          students: 'students',
          parents: 'parents',
          notices: 'notices',
          fees: 'fees',
          exams: 'exams',
          results: 'results',
          examRoutines: 'exam_routines',
          attendanceHistory: 'attendance',
          classSections: 'classes',
          academicSubjects: 'subjects',
          academicYears: 'academic_years',
          calendarEvents: 'academic_years',
          routineSlots: 'routines',
          masterRoutines: 'routines',
          substitutePermissions: 'routines',
          dailyLessons: 'lessons',
          lessonPlans: 'lessons',
          classworks: 'lessons',
          assignments: 'lessons',
          teacherAssignments: 'teacher_assignments',
          teacherSchoolAssignments: 'teacher_assignments',
          teacherAttendance: 'teacher_assignments',
          teacherLeaves: 'teacher_assignments',
          gradingRules: 'result_submissions',
          subjectSubmissions: 'result_submissions',
          resultAuditLogs: 'result_submissions',
          schoolSubjects: 'school_configs',
          masterSubjectFramework: 'school_configs',
          subjectLockConfigs: 'school_configs',
          dailyOpsList: 'school_configs',
          holidayPlans: 'school_configs',
          promotionHistory: 'school_configs',
          officialDocuments: 'school_configs',
          benefitPrograms: 'benefit_programs',
          beneficiaryRecords: 'beneficiaries',
          benefitDistributions: 'benefit_distributions',
          teacherAssignmentHistory: 'teacher_assignment_history',
        };
        const fsCol = deleteMap[q.collection];
        return fsCol ? deleteFirestoreDocStrict(fsCol, q.targetId) : { ok: true };
      }

      const syncSingleItem = async (item: Record<string, unknown>): Promise<CloudSyncOutcome> => {
        const sid = q.schoolId || (typeof item.schoolId === 'string' ? item.schoolId : 'global');
        switch (q.collection) {
          case 'schools':
            return syncSchoolToFirestore(item as unknown as SchoolRecord);
          case 'teachers':
            return syncTeacherToFirestore(item as unknown as TeacherRecord);
          case 'students':
            return syncStudentToFirestore(item as unknown as StudentRecord);
          case 'parents':
            return syncParentToFirestore(item as unknown as ParentAccountRecord, sid);
          case 'notices':
            return syncNoticeToFirestore(item as unknown as NoticeItem);
          case 'fees':
            return saveFeeWithTransaction({
              fee: item as unknown as FeeRecord,
              operationId: q.operationId,
              expectedVersion:
                !q.forceOverwrite && typeof item.version === 'number' ? item.version : undefined,
            });
          case 'exams':
            return syncExamToFirestore(item as unknown as ExamRecord);
          case 'results': {
            const examId = String(item.examId || '');
            const entry = (item.entry ?? item) as unknown as ExamMarkEntry;
            return saveExamResultWithTransaction({
              examId,
              schoolId: sid,
              entry,
              statusLabel: typeof item.statusLabel === 'string' ? item.statusLabel : 'published',
              operationId: q.operationId,
              expectedVersion:
                !q.forceOverwrite && typeof item.version === 'number' ? item.version : undefined,
            });
          }
          case 'examRoutines':
            return syncExamRoutineToFirestore(item as unknown as ExamRoutineRecord);
          case 'attendanceHistory':
            return syncAttendanceToFirestore(item as unknown as StudentAttendanceHistoryEntry);
          case 'classSections':
            return syncClassToFirestore(item as unknown as ClassSectionRoomConfig, sid);
          case 'academicSubjects':
            return syncSubjectToFirestore(item as unknown as AcademicSubjectConfig, sid);
          case 'academicYears':
            return syncAcademicYearRecordToFirestore('year', item as unknown as AcademicYearRecord, sid);
          case 'calendarEvents':
            return syncAcademicYearRecordToFirestore('calendar_event', item as unknown as AcademicCalendarEvent, sid);
          case 'masterRoutines':
            return syncRoutineToFirestore('master', item as unknown as MasterRoutineRecord, sid);
          case 'routineSlots':
            return syncRoutineToFirestore('slot', item as unknown as RoutineSlot, sid);
          case 'substitutePermissions':
            return syncRoutineToFirestore('substitute_permission', item as unknown as SubstitutePermissionRecord, sid);
          case 'dailyLessons':
            return syncLessonToFirestore('daily_lesson', item as unknown as DailyLessonHomeworkItem, sid);
          case 'lessonPlans':
            return syncLessonToFirestore('lesson_plan', item as unknown as LessonPlanItem, sid);
          case 'classworks':
            return syncLessonToFirestore('classwork', item as unknown as ClassworkItem, sid);
          case 'assignments':
            if (
              item.homeworkStatusOnly === true &&
              typeof item.id === 'string' &&
              (item.status === 'pending' || item.status === 'submitted')
            ) {
              return syncHomeworkStatusToFirestore(item.id, item.status);
            }
            return syncLessonToFirestore('homework', item as unknown as AssignmentItem, sid);
          case 'leaveRequests':
            if (
              item.leaveStatusOnly === true &&
              typeof item.id === 'string' &&
              (item.status === 'pending' || item.status === 'approved' || item.status === 'rejected')
            ) {
              return syncStudentLeaveStatusToFirestore(item.id, item.status);
            }
            return syncStudentLeaveRequestToFirestore(item as unknown as LeaveRequestItem, sid);
          case 'messages':
            return syncGuardianMessageToFirestore(item as unknown as TeacherMessageItem, sid);
          case 'teacherAssignments':
            return syncTeacherAssignmentToFirestore('subject_assignment', item as unknown as TeacherSubjectAssignment, sid);
          case 'teacherSchoolAssignments':
            return syncTeacherAssignmentToFirestore('school_assignment', item as unknown as TeacherSchoolAssignment, sid);
          case 'teacherAttendance':
            return syncTeacherAssignmentToFirestore('teacher_attendance', item as unknown as TeacherAttendanceLog, sid);
          case 'teacherLeaves':
            return syncTeacherAssignmentToFirestore('teacher_leave', item as unknown as TeacherLeaveRecord, sid);
          case 'subjectSubmissions':
            return syncResultSubmissionToFirestore('submission', item as unknown as SubjectResultSubmission, sid);
          case 'gradingRules':
            return syncResultSubmissionToFirestore('grading_rule', item as unknown as GradingRuleItem, sid);
          case 'resultAuditLogs':
            return syncResultSubmissionToFirestore('result_audit', item as unknown as ResultAuditEntry, sid);
          case 'schoolSetupConfigs':
            return syncSchoolConfigToFirestore('school_setup', q.mapKey || sid, sid, item);
          case 'teacherSubjectPermissions':
            return syncSchoolConfigToFirestore('teacher_permission', q.mapKey || sid, sid, item);
          case 'schoolSubjects':
            return syncSchoolSubjectHierarchyToFirestore(item as unknown as SchoolSubjectRecord);
          case 'masterSubjectFramework':
            return syncSchoolConfigToFirestore(
              'master_framework',
              String(item.id || ''),
              'global',
              item
            );
          case 'subjectLockConfigs':
            return syncSchoolConfigToFirestore(
              'subject_lock',
              String(item.id || `${sid}__${String(item.academicYear || '2026')}`),
              sid,
              item
            );
          case 'dailyOpsList':
            return syncSchoolConfigToFirestore(
              'daily_ops',
              String(item.id || `${sid}__${String(item.dateIso || '')}`),
              sid,
              item
            );
          case 'holidayPlans':
            return syncSchoolConfigToFirestore('holiday', String(item.id || ''), sid, item);
          case 'promotionHistory':
            return syncSchoolConfigToFirestore('promotion', String(item.id || ''), sid, item);
          case 'officialDocuments':
            return syncSchoolConfigToFirestore('official_doc', String(item.id || ''), sid, item);
          case 'benefitPrograms':
            return syncBenefitProgramToFirestore(item as unknown as BenefitProgramRecord);
          case 'beneficiaryRecords':
            return syncBeneficiaryToFirestore(item as unknown as BeneficiaryRecord);
          case 'benefitDistributions':
            return syncBenefitDistributionToFirestore(item as unknown as BenefitDistributionRecord);
          case 'teacherAssignmentHistory':
            return syncTeacherAssignmentHistoryToFirestore(
              item as unknown as TeacherAssignmentHistoryEntry
            );
          default:
            return { ok: true };
        }
      };

      if (q.action === 'upsert_many' && Array.isArray(q.items) && q.items.length > 0) {
        const outcomes = await Promise.all(q.items.map((it) => syncSingleItem(it)));
        return outcomes.find((r) => !r.ok) ?? { ok: true };
      }
      if (q.item) {
        return syncSingleItem(q.item);
      }
      return { ok: true };
    },
    []
  );

  const executeServerMutation = useCallback(
    async (payload: {
      collection: string;
      action: 'upsert' | 'upsert_many' | 'delete' | 'set_map_entry' | 'replace_school_scope';
      item?: Record<string, unknown>;
      items?: Array<Record<string, unknown>>;
      id?: string;
      schoolId?: string;
      mapKey?: string;
      operationId?: string;
      baseUpdatedAt?: string;
      forceOverwrite?: boolean;
    }): Promise<ServerMutationOutcome> => {
      const hasSession = Boolean(auth.currentUser?.emailVerified || loadPortalApiToken());
      if (!hasSession) {
        return {
          ok: false,
          errorCode: 'NOT_AUTHENTICATED',
          errorMessage: 'Authentication session required for cloud persistence.',
        };
      }
      try {
        const resp = await authorizedApiFetch('/api/data/mutate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        const isJsonResp = contentType.includes('application/json');
        const data = isJsonResp
          ? ((await resp.json().catch(() => ({}))) as {
              ok?: boolean;
              duplicate?: boolean;
              errorCode?: string;
              error?: string;
              mirrorUnavailable?: boolean;
              serverItem?: Record<string, unknown>;
            })
          : ({} as {
              ok?: boolean;
              duplicate?: boolean;
              errorCode?: string;
              error?: string;
              mirrorUnavailable?: boolean;
              serverItem?: Record<string, unknown>;
            });
        const isMirrorUnavailable =
          isMirrorUnavailableResponse(resp) ||
          data.mirrorUnavailable === true ||
          (!isJsonResp && (resp.status === 200 || resp.status === 302)) ||
          (resp.status === 503 &&
            (data.error === 'STATIC_HOST_NO_BACKEND' || data.error === 'PREVIEW_AUTH_GATE'));
        if (isMirrorUnavailable) {
          return {
            ok: false,
            errorCode: 'MIRROR_UNAVAILABLE',
            errorMessage:
              data.error ||
              'Backend mirror unavailable or auth-gated; Cloud Firestore is authoritative.',
          };
        }
        if (resp.status === 409 && data.errorCode === 'SYNC_CONFLICT') {
          return {
            ok: false,
            errorCode: 'WRITE_FAILED',
            errorMessage: data.error || 'Sync conflict detected with server version.',
            isConflict: true,
            conflictServerItem: data.serverItem,
          };
        }
        if (!resp.ok || !data.ok) {
          const endpointUnavailable =
            (!isJsonResp && (resp.status === 404 || resp.status === 405)) ||
            resp.status >= 500 ||
            resp.status === 0;
          return {
            ok: false,
            errorCode: endpointUnavailable
              ? 'NETWORK_ERROR'
              : resp.status === 401
                ? 'NOT_AUTHENTICATED'
                : resp.status === 403
                  ? 'PERMISSION_DENIED'
                  : 'WRITE_FAILED',
            errorMessage: data.error || `HTTP ${resp.status}`,
          };
        }
        return { ok: true, duplicate: Boolean(data.duplicate) };
      } catch (err) {
        return {
          ok: false,
          errorCode: 'NETWORK_ERROR',
          errorMessage: err instanceof Error ? err.message : String(err),
        };
      }
    },
    []
  );

  const persistMutation = useCallback(
    async (options: {
      collection: string;
      action?: 'upsert' | 'upsert_many' | 'delete' | 'set_map_entry' | 'replace_school_scope';
      item?: Record<string, unknown>;
      items?: Array<Record<string, unknown>>;
      id?: string;
      schoolId?: string;
      mapKey?: string;
      firestoreSync?: () => Promise<CloudSyncOutcome>;
      successToast?: string;
      errorToastPrefix?: string;
      onRollback?: () => void;
    }): Promise<CloudSyncOutcome> => {
      const action = options.action ?? 'upsert';
      const operationId = generateOperationId();
      const baseUpdatedAt =
        action === 'upsert' ? extractRecordTimestamp(options.item) : undefined;
      const currentlyOffline =
        isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);

      if (currentlyOffline) {
        offlineSyncQueueRef.current.push({
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          operationId,
          collection: options.collection,
          action,
          item: options.item,
          items: options.items,
          targetId: options.id,
          schoolId: options.schoolId ?? authenticatedSession?.schoolId,
          schoolScopeKey: activeSchoolScopeKey,
          mapKey: options.mapKey,
          needsFirestoreSync: Boolean(options.firestoreSync),
          queuedAt: new Date().toISOString(),
          status: 'pending',
          attempts: 0,
          baseUpdatedAt,
          firestoreSync: options.firestoreSync,
        });
        persistQueueSnapshot();
        requestBackgroundSyncRegistration('psms-offline-sync');
        recordSyncHistory({
          operationId,
          schoolScopeKey: activeSchoolScopeKey,
          collection: options.collection,
          action,
          outcome: 'queued',
          detail: 'Saved offline locally',
        });
        setRtdbSyncStatus('syncing');
        showToast(
          b(
            'অফলাইন মোড: পরিবর্তন লোকাল কিউতে সংরক্ষিত হয়েছে — অনলাইনে এলে ক্লাউডে সিঙ্ক হবে।',
            'Offline mode: Change queued locally and will sync when back online.',
            lang
          )
        );
        return { ok: false, errorCode: 'NETWORK_ERROR', errorMessage: 'Offline queued' };
      }

      setRtdbSyncStatus('syncing');
      setRtdbSyncTick((v) => v + 1);

      const hasVerifiedFirebaseUser = Boolean(auth.currentUser?.emailVerified);
      const hasFirestoreSync = Boolean(options.firestoreSync);

      const fsPromise: Promise<CloudSyncOutcome> =
        hasVerifiedFirebaseUser && options.firestoreSync
          ? options.firestoreSync()
          : Promise.resolve({ ok: true });

      const srvPromise = executeServerMutation({
        collection: options.collection,
        action,
        item: options.item,
        items: options.items,
        id: options.id,
        schoolId: options.schoolId,
        mapKey: options.mapKey,
        operationId,
        baseUpdatedAt,
      });

      const [fsOutcome, srvOutcome] = await Promise.all([fsPromise, srvPromise]);

      if (srvOutcome.isConflict || fsOutcome.errorCode === 'CONFLICT') {
        const isFsConflict = fsOutcome.errorCode === 'CONFLICT';
        const conflictDetail = isFsConflict
          ? fsOutcome.errorMessage || 'Firestore version conflict detected.'
          : srvOutcome.errorMessage;
        offlineSyncQueueRef.current.push({
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          operationId,
          collection: options.collection,
          action,
          item: options.item,
          items: options.items,
          targetId: options.id,
          schoolId: options.schoolId ?? authenticatedSession?.schoolId,
          schoolScopeKey: activeSchoolScopeKey,
          mapKey: options.mapKey,
          needsFirestoreSync: isFsConflict,
          queuedAt: new Date().toISOString(),
          status: 'conflict',
          attempts: 1,
          baseUpdatedAt,
          lastError: conflictDetail,
          conflictServerItem: srvOutcome.conflictServerItem,
          firestoreSync: isFsConflict ? options.firestoreSync : undefined,
        });
        persistQueueSnapshot();
        recordSyncHistory({
          operationId,
          schoolScopeKey: activeSchoolScopeKey,
          collection: options.collection,
          action,
          outcome: 'conflict',
          detail: conflictDetail,
        });
        setRtdbSyncStatus('error');
        setRtdbSyncTick((v) => v + 1);
        showToast(
          b(
            'সিঙ্ক দ্বন্দ্ব পাওয়া গেছে — সেটিংস → ডেটা ও ব্যাকআপ থেকে সমাধান করুন।',
            'Sync conflict detected — resolve it in Settings → Data & Backup.',
            lang
          )
        );
        return isFsConflict ? fsOutcome : srvOutcome;
      }

      const decision = resolvePersistMutationOutcome({
        hasVerifiedFirebaseUser,
        hasFirestoreSync,
        fsOutcome,
        srvOutcome,
      });

      if (decision.shouldQueueOffline) {
        offlineSyncQueueRef.current.push({
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          operationId,
          collection: options.collection,
          action,
          item: options.item,
          items: options.items,
          targetId: options.id,
          schoolId: options.schoolId ?? authenticatedSession?.schoolId,
          schoolScopeKey: activeSchoolScopeKey,
          mapKey: options.mapKey,
          needsFirestoreSync: decision.queueNeedsFirestoreSync,
          queuedAt: new Date().toISOString(),
          status: 'pending',
          attempts: 1,
          nextRetryAtMs: Date.now() + computeRetryDelayMs(0),
          baseUpdatedAt,
          lastError: srvOutcome.errorMessage || fsOutcome.errorMessage,
          firestoreSync: decision.queueNeedsFirestoreSync ? options.firestoreSync : undefined,
        });
        persistQueueSnapshot();
        requestBackgroundSyncRegistration('psms-offline-sync');
        recordSyncHistory({
          operationId,
          schoolScopeKey: activeSchoolScopeKey,
          collection: options.collection,
          action,
          outcome: 'queued',
          detail: srvOutcome.errorMessage || fsOutcome.errorMessage || 'Network interrupted',
        });
      }

      if (decision.returnOk) {
        if (
          decision.status === 'synced_firestore_authoritative' &&
          srvOutcome.errorMessage &&
          srvOutcome.errorCode !== 'MIRROR_UNAVAILABLE'
        ) {
          console.warn(
            `[PSMS] Firestore saved "${options.collection}"; backend mirror warning: ${srvOutcome.errorMessage}`
          );
        }
        markSuccessfulSyncNow();
        recordSyncHistory({
          operationId,
          schoolScopeKey: activeSchoolScopeKey,
          collection: options.collection,
          action,
          outcome: srvOutcome.duplicate ? 'duplicate_ignored' : 'synced',
        });
        setRtdbSyncStatus('synced');
        setRtdbSyncTick((v) => v + 1);
        if (options.successToast) {
          showToast(options.successToast);
        }
        return { ok: true };
      }

      if (decision.status === 'queue_offline') {
        setRtdbSyncStatus('syncing');
        setRtdbSyncTick((v) => v + 1);
        showToast(
          b(
            'নেটওয়ার্ক সংযোগ বিচ্ছিন্ন: পরিবর্তন লোকাল কিউতে রাখা হয়েছে, সংযোগ ফিরলে সিঙ্ক হবে।',
            'Network interrupted: Change queued locally and will sync automatically when back online.',
            lang
          )
        );
        return { ok: false, errorCode: 'NETWORK_ERROR', errorMessage: 'Offline queued' };
      }

      options.onRollback?.();
      recordSyncHistory({
        operationId,
        schoolScopeKey: activeSchoolScopeKey,
        collection: options.collection,
        action,
        outcome: 'failed',
        detail: srvOutcome.errorMessage || fsOutcome.errorMessage || 'Database sync failed',
      });
      setRtdbSyncStatus('error');
      setRtdbSyncTick((v) => v + 1);
      const rawErrMsg =
        decision.primaryError?.errorMessage ||
        (!fsOutcome.ok ? fsOutcome.errorMessage : undefined) ||
        srvOutcome.errorMessage ||
        'Database sync failed';
      const friendlyErrMsg =
        rawErrMsg.trim().startsWith('{') || rawErrMsg.toLowerCase().includes('permission-denied')
          ? mapFirebaseAuthErrorMessage(rawErrMsg, lang)
          : rawErrMsg;
      showToast(
        `${options.errorToastPrefix || b('ক্লাউডে সংরক্ষণ ব্যর্থ হয়েছে', 'Cloud save failed', lang)}: ${friendlyErrMsg}`
      );
      return !fsOutcome.ok ? fsOutcome : srvOutcome;
    },
    [
      isOffline,
      lang,
      showToast,
      executeServerMutation,
      persistQueueSnapshot,
      activeSchoolScopeKey,
      authenticatedSession?.schoolId,
      recordSyncHistory,
      markSuccessfulSyncNow,
    ]
  );

  const flushOfflineSyncQueue = useCallback(
    async (force = false) => {
      if (flushingQueueRef.current) return;
      if (offlineSyncQueueRef.current.length === 0) return;
      if (authStatus !== 'authenticated') return;
      if (isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;

      if (force) {
        clearMirrorUnavailableCooldown();
      }
      const isCentral = authenticatedSession?.role === 'central_admin';
      const hasVerifiedAuthAtStart = Boolean(auth.currentUser?.emailVerified);
      const isStaleMirrorTrap = (q: QueuedCloudMutation): boolean => {
        if (!hasVerifiedAuthAtStart || q.needsFirestoreSync !== false) return false;
        const err = (q.lastError || '').toLowerCase();
        return (
          err.includes('failed to fetch') ||
          err.includes('http 200') ||
          err.includes('http 302') ||
          err.includes('http 503') ||
          err.includes('preview_auth_gate') ||
          err.includes('static_host_no_backend') ||
          err.includes('mirror unavailable')
        );
      };
      const currentQueue = [...offlineSyncQueueRef.current];
      const otherScopeItems = currentQueue.filter(
        (q) => !isCentral && q.schoolScopeKey && q.schoolScopeKey !== activeSchoolScopeKey
      );
      const scopedPending = currentQueue.filter(
        (q) => isCentral || !q.schoolScopeKey || q.schoolScopeKey === activeSchoolScopeKey
      );
      if (scopedPending.length === 0) return;

      const eligibleExists = scopedPending.some(
        (q) => isOperationEligibleForRetry(q, Date.now(), force) || isStaleMirrorTrap(q)
      );
      if (!eligibleExists) return;

      flushingQueueRef.current = true;
      setIsFlushingQueue(true);
      const remainingScoped: QueuedCloudMutation[] = [];
      let syncedCount = 0;
      let conflictCount = 0;
      let firstFatalError: string | undefined;
      setRtdbSyncStatus('syncing');

      try {
        for (const q of scopedPending) {
          if (!isOperationEligibleForRetry(q, Date.now(), force) && !isStaleMirrorTrap(q)) {
            remainingScoped.push(q);
            continue;
          }
          const opId = q.operationId || generateOperationId();
          const hasVerifiedFirebaseUser = Boolean(auth.currentUser?.emailVerified);
          const needsFs = q.needsFirestoreSync !== false;
          const hasFsReplay = hasVerifiedFirebaseUser && needsFs;
          const fsRes = hasFsReplay
            ? await replayFirestoreSyncForQueuedMutation({ ...q, operationId: opId })
            : { ok: true as const };
          const srvRes = await executeServerMutation({
            collection: q.collection,
            action: q.action,
            item: q.item,
            items: q.items,
            id: q.targetId,
            schoolId: q.schoolId,
            mapKey: q.mapKey,
            operationId: opId,
            baseUpdatedAt: q.baseUpdatedAt,
            forceOverwrite: q.forceOverwrite,
          });

          const retryDecision = classifyQueueRetryOutcome({
            hasVerifiedFirebaseUser,
            needsFirestoreSync: needsFs,
            fsRes,
            srvRes,
            attempts: q.attempts ?? 0,
            isTransientError: isTransientNetworkSyncError,
          });

          if (retryDecision.kind === 'conflict') {
            conflictCount += 1;
            remainingScoped.push({
              ...q,
              operationId: opId,
              status: 'conflict',
              attempts: retryDecision.nextAttempts ?? (q.attempts ?? 0) + 1,
              needsFirestoreSync: retryDecision.needsFirestoreSync ?? needsFs,
              lastError: retryDecision.errorText,
              conflictServerItem: retryDecision.conflictServerItem,
            });
            recordSyncHistory({
              operationId: opId,
              schoolScopeKey: q.schoolScopeKey || activeSchoolScopeKey,
              collection: q.collection,
              action: q.action,
              outcome: 'conflict',
              detail: retryDecision.errorText,
            });
            continue;
          }

          if (retryDecision.kind === 'awaiting_auth') {
            // Preserve item for verified Firebase Firestore commit instead of falsely marking synced!
            remainingScoped.push({
              ...q,
              operationId: opId,
              status: 'pending',
              attempts: retryDecision.nextAttempts ?? q.attempts ?? 0,
              nextRetryAtMs: retryDecision.nextRetryAtMs,
              needsFirestoreSync: true,
              lastError: retryDecision.errorText,
            });
            recordSyncHistory({
              operationId: opId,
              schoolScopeKey: q.schoolScopeKey || activeSchoolScopeKey,
              collection: q.collection,
              action: q.action,
              outcome: 'queued',
              detail: retryDecision.errorText,
            });
            continue;
          }

          if (retryDecision.dropFromQueue && retryDecision.kind === 'synced') {
            if (!srvRes.ok && srvRes.errorMessage) {
              console.warn(
                `[PSMS] Offline queue synced "${q.collection}" to Firestore; mirror warning: ${srvRes.errorMessage}`
              );
            }
            syncedCount += 1;
            markSuccessfulSyncNow();
            recordSyncHistory({
              operationId: opId,
              schoolScopeKey: q.schoolScopeKey || activeSchoolScopeKey,
              collection: q.collection,
              action: q.action,
              outcome: retryDecision.duplicate ? 'duplicate_ignored' : 'synced',
            });
            continue;
          }

          const errText = retryDecision.errorText || 'Sync rejected by server rules';
          if (retryDecision.kind === 'dead_letter_manual' && !firstFatalError) {
            firstFatalError = errText;
          }
          remainingScoped.push({
            ...q,
            operationId: opId,
            status: 'failed',
            attempts: retryDecision.nextAttempts ?? (q.attempts ?? 0) + 1,
            nextRetryAtMs: retryDecision.nextRetryAtMs,
            lastError: errText,
            needsFirestoreSync: retryDecision.needsFirestoreSync ?? !fsRes.ok,
            firestoreSync: !fsRes.ok ? q.firestoreSync : undefined,
          });
          recordSyncHistory({
            operationId: opId,
            schoolScopeKey: q.schoolScopeKey || activeSchoolScopeKey,
            collection: q.collection,
            action: q.action,
            outcome: 'failed',
            detail: errText,
          });
        }
      } finally {
        flushingQueueRef.current = false;
        setIsFlushingQueue(false);
      }

      // Preserve untouched items belonging to other school scopes
      offlineSyncQueueRef.current = [...otherScopeItems, ...remainingScoped];
      persistQueueSnapshot();

      if (conflictCount > 0) {
        setRtdbSyncStatus('error');
        showToast(
          b(
            `${conflictCount}টি সিঙ্ক দ্বন্দ্ব পাওয়া গেছে — সেটিংস → ডেটা ও ব্যাকআপ থেকে সমাধান করুন।`,
            `${conflictCount} sync conflict(s) detected — resolve in Settings → Data & Backup.`,
            lang
          )
        );
      } else if (remainingScoped.length === 0 && !firstFatalError) {
        setRtdbSyncStatus('synced');
        if (syncedCount > 0) {
          showToast(
            b(
              `${syncedCount}টি অফলাইন পরিবর্তন সফলভাবে ডাটাবেজে সিঙ্ক হয়েছে।`,
              `${syncedCount} offline change(s) synced to cloud database.`,
              lang
            )
          );
        }
      } else if (!firstFatalError) {
        setRtdbSyncStatus('syncing');
      } else {
        setRtdbSyncStatus('error');
        showToast(
          `${b('অফলাইন সিঙ্ক আংশিক ব্যর্থ', 'Offline sync partial error', lang)}: ${firstFatalError}`
        );
      }
    },
    [
      authStatus,
      isOffline,
      lang,
      showToast,
      executeServerMutation,
      persistQueueSnapshot,
      replayFirestoreSyncForQueuedMutation,
      authenticatedSession?.role,
      activeSchoolScopeKey,
      recordSyncHistory,
      markSuccessfulSyncNow,
    ]
  );

  const examMarkDebounceRef = useRef<Record<string, number>>({});
  const pendingExamMarkRecordsRef = useRef<Record<string, ExamRecord>>({});

  useEffect(() => {
    const timersRef = examMarkDebounceRef;
    return () => {
      Object.values(timersRef.current).forEach((tId) => window.clearTimeout(tId));
    };
  }, []);

  const persistArrayDelta = useCallback(
    <T extends { id: string; schoolId?: string }>(options: {
      collection: string;
      prevList: T[];
      nextList: T[];
      firestoreSyncItem?: (item: T) => Promise<CloudSyncOutcome>;
      firestoreDeleteItem?: (item: T) => Promise<CloudSyncOutcome>;
      successToast?: string;
      onRollback?: () => void;
    }) => {
      const prevById = new Map<string, T>();
      options.prevList.forEach((item) => {
        if (item?.id) prevById.set(item.id, item);
      });
      const nextById = new Map<string, T>();
      options.nextList.forEach((item) => {
        if (item?.id) nextById.set(item.id, item);
      });

      const deletedItems = options.prevList.filter((item) => item?.id && !nextById.has(item.id));
      const changedItems = options.nextList.filter((item) => {
        if (!item?.id) return false;
        const old = prevById.get(item.id);
        return !old || old !== item;
      });

      deletedItems.forEach((del, idx) => {
        void persistMutation({
          collection: options.collection,
          action: 'delete',
          id: del.id,
          schoolId: del.schoolId,
          firestoreSync: options.firestoreDeleteItem ? () => options.firestoreDeleteItem!(del) : undefined,
          successToast:
            changedItems.length === 0 && idx === deletedItems.length - 1 ? options.successToast : undefined,
          onRollback: options.onRollback,
        });
      });

      if (changedItems.length === 1) {
        const one = changedItems[0];
        void persistMutation({
          collection: options.collection,
          action: 'upsert',
          item: one as unknown as Record<string, unknown>,
          schoolId: one.schoolId,
          firestoreSync: options.firestoreSyncItem ? () => options.firestoreSyncItem!(one) : undefined,
          successToast: options.successToast,
          onRollback: options.onRollback,
        });
      } else if (changedItems.length > 1) {
        const scopedSchoolId =
          changedItems.every((it) => it.schoolId && it.schoolId === changedItems[0].schoolId)
            ? changedItems[0].schoolId
            : undefined;
        void persistMutation({
          collection: options.collection,
          action: 'upsert_many',
          items: changedItems as unknown as Array<Record<string, unknown>>,
          schoolId: scopedSchoolId,
          firestoreSync: options.firestoreSyncItem
            ? async () => {
                const results = await Promise.all(changedItems.map((it) => options.firestoreSyncItem!(it)));
                return results.find((r) => !r.ok) ?? { ok: true };
              }
            : undefined,
          successToast: options.successToast,
          onRollback: options.onRollback,
        });
      }
    },
    [persistMutation]
  );

  useEffect(() => {
    if (!isOffline && authStatus === 'authenticated') {
      void flushOfflineSyncQueue();
    }
  }, [isOffline, authStatus, flushOfflineSyncQueue]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOffline(false);
      reconnectRtdbClient();
      void flushOfflineSyncQueue();
    };
    const handleOffline = () => {
      setIsOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushOfflineSyncQueue]);

  useEffect(() => {
    if (authStatus !== 'authenticated' || !auth.currentUser?.emailVerified) return;
    let wasConnected = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const stopPresence = startRtdbPresenceTracking(auth.currentUser.uid);
    const unsubConn = subscribeRtdbConnectionStatus((connected) => {
      if (connected && !wasConnected) {
        setIsOffline(false);
        void flushOfflineSyncQueue();
      }
      wasConnected = connected;
    });
    return () => {
      stopPresence();
      unsubConn();
    };
  }, [authStatus, flushOfflineSyncQueue]);

  // Android WebView / browser fallback retry timer & foreground visibility sync
  useEffect(() => {
    if (typeof window === 'undefined' || authStatus !== 'authenticated') return;
    const intervalId = window.setInterval(() => {
      if (isOffline || navigator.onLine === false) return;
      const hasVerifiedAuth = Boolean(auth.currentUser?.emailVerified);
      const hasRetryable = offlineSyncQueueRef.current.some((q) => {
        if (q.status === 'conflict') return false;
        const inScope =
          authenticatedSession?.role === 'central_admin' ||
          !q.schoolScopeKey ||
          q.schoolScopeKey === activeSchoolScopeKey;
        if (!inScope) return false;
        const err = (q.lastError || '').toLowerCase();
        const staleMirrorTrap =
          hasVerifiedAuth &&
          q.needsFirestoreSync === false &&
          (err.includes('failed to fetch') ||
            err.includes('http 200') ||
            err.includes('http 302') ||
            err.includes('http 503') ||
            err.includes('preview_auth_gate') ||
            err.includes('static_host_no_backend') ||
            err.includes('mirror unavailable'));
        return staleMirrorTrap || ((q.attempts ?? 0) < 6 && isOperationEligibleForRetry(q, Date.now(), false));
      });
      if (hasRetryable) {
        void flushOfflineSyncQueue(false);
      }
    }, 15_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !isOffline && navigator.onLine !== false) {
        void flushOfflineSyncQueue(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authStatus, isOffline, authenticatedSession?.role, activeSchoolScopeKey, flushOfflineSyncQueue]);

  const persistPreferenceChoice = useCallback(
    (patch: { nextLang?: Language; nextTheme?: Theme }) => {
      const targetLang = patch.nextLang ?? lang;
      const targetTheme = patch.nextTheme ?? theme;
      const nowMs = Date.now();
      try {
        if (patch.nextLang) {
          window.localStorage.setItem(LOCAL_LANG_STORAGE_KEY, targetLang);
        }
        if (patch.nextTheme) {
          window.localStorage.setItem(LOCAL_THEME_STORAGE_KEY, targetTheme);
        }
        window.localStorage.setItem(LOCAL_PREFS_UPDATED_AT_KEY, String(nowMs));
      } catch {
        // ignore storage quota errors
      }
      setSystemSettings((prev) => {
        const updated: SystemSettingsState = {
          ...prev,
          regional: {
            ...prev.regional,
            language: targetLang,
          },
          appearance: {
            ...prev.appearance,
            themePreference: targetTheme,
          },
        };
        try {
          window.localStorage.setItem('psms_unified_settings_v1', JSON.stringify(updated));
        } catch {
          // ignore storage quota errors
        }
        return updated;
      });
      if (auth.currentUser?.emailVerified) {
        void saveFirestoreUserPreferences({
          lang: targetLang,
          theme: targetTheme,
          fontSize: systemSettings.appearance.fontSize,
          pushNotifications: systemSettings.notifications.push,
          emailNotifications: systemSettings.notifications.email,
        });
        if (authenticatedSession) {
          void saveRtdbAccountSnapshot({
            role: authenticatedSession.role,
            displayName: authenticatedSession.displayName,
            language: targetLang,
            themePreference: targetTheme,
          }).catch(() => {});
        }
      }
    },
    [
      authenticatedSession,
      lang,
      systemSettings.appearance.fontSize,
      systemSettings.notifications.email,
      systemSettings.notifications.push,
      theme,
    ]
  );

  const handleToggleThemePersistent = useCallback(() => {
    const nextTheme: Theme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    persistPreferenceChoice({ nextTheme });
  }, [persistPreferenceChoice, theme]);

  const handleToggleLangPersistent = useCallback(() => {
    const nextLang: Language = lang === 'bn' ? 'en' : 'bn';
    setLang(nextLang);
    persistPreferenceChoice({ nextLang });
  }, [lang, persistPreferenceChoice]);

  const handleChangeThemePersistent = useCallback(
    (nextTheme: Theme) => {
      setTheme(nextTheme);
      persistPreferenceChoice({ nextTheme });
    },
    [persistPreferenceChoice]
  );

  const handleChangeLangPersistent = useCallback(
    (nextLang: Language) => {
      setLang(nextLang);
      persistPreferenceChoice({ nextLang });
    },
    [persistPreferenceChoice]
  );

  const handleUpdateSystemSettings = (next: SystemSettingsState, auditEntry?: AuditLogEntry) => {
    setSystemSettings(next);
    setNotificationPreferences(mapExtendedNotificationsToPreferences(next.notifications));
    const nextLangPref: Language = next.regional?.language === 'en' ? 'en' : 'bn';
    const nextThemePref: Theme | null =
      next.appearance?.themePreference === 'dark' || next.appearance?.themePreference === 'light'
        ? next.appearance.themePreference
        : null;
    if (nextThemePref && nextThemePref !== theme) {
      setTheme(nextThemePref);
    }
    if (nextLangPref !== lang) {
      setLang(nextLangPref);
    }
    try {
      window.localStorage.setItem('psms_unified_settings_v1', JSON.stringify(next));
      window.localStorage.setItem(LOCAL_LANG_STORAGE_KEY, nextLangPref);
      if (nextThemePref) {
        window.localStorage.setItem(LOCAL_THEME_STORAGE_KEY, nextThemePref);
      }
      window.localStorage.setItem(LOCAL_PREFS_UPDATED_AT_KEY, String(Date.now()));
    } catch {
      // ignore storage quota errors
    }
    if (auditEntry) {
      setAuditLogs((prev) => [auditEntry, ...prev]);
    }
    setRtdbSyncStatus('syncing');
    setRtdbSyncTick((v) => v + 1);
    const isCentralRole = authenticatedSession?.role === 'central_admin';
    const canPatchServerSettings =
      isCentralRole || authenticatedSession?.role === 'school_admin';
    void Promise.all([
      hasVerifiedFirebaseAuthSession().then(async (hasVerifiedAuth) => {
        let fsOk = true;
        if (hasVerifiedAuth) {
          const prefOk = await saveFirestoreUserPreferences({
            lang: nextLangPref,
            theme: next.appearance.themePreference,
            fontSize: next.appearance.fontSize,
            pushNotifications: next.notifications.push,
            emailNotifications: next.notifications.email,
          });
          if (authenticatedSession) {
            void saveRtdbAccountSnapshot({
              role: authenticatedSession.role,
              displayName: authenticatedSession.displayName,
              language: nextLangPref,
              themePreference: next.appearance.themePreference,
              settingsJson: JSON.stringify(next),
            }).catch(() => {});
          }
          if (isCentralRole) {
            const fsRes = await syncAppSettingsToFirestore({
              webAppUrl: resolveLiveWebAppUrl(),
              androidApkUrl: resolveAndroidApkDownloadUrl(),
              systemSettings: next as unknown as Record<string, unknown>,
            });
            fsOk = fsRes.ok;
          } else {
            fsOk = prefOk;
          }
        }
        if (!canPatchServerSettings || (!hasVerifiedAuth && !loadPortalApiToken())) {
          return { fsOk, srvOk: true };
        }
        try {
          const resp = await authorizedApiFetch('/api/settings', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ settings: next, auditEntry }),
          });
          return { fsOk, srvOk: resp.ok };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const transient = isTransientNetworkSyncError('NETWORK_ERROR', msg);
          return { fsOk, srvOk: transient ? fsOk : false };
        }
      }),
    ])
      .then(([res]) => {
        setRtdbSyncStatus(res && (!res.fsOk || !res.srvOk) ? 'error' : 'synced');
        setRtdbSyncTick((v) => v + 1);
      })
      .catch(() => {
        setRtdbSyncStatus('error');
        setRtdbSyncTick((v) => v + 1);
      });
  };

  const appendAuditLog = (entry: Omit<AuditLogEntry, 'id' | 'when'>) => {
    const nowDateIso = new Date().toISOString().slice(0, 10);
    const nowStr = `${nowDateIso}, ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
    setAuditLogs((prev) => [
      {
        ...entry,
        id: `AUD-${Date.now().toString().slice(-4)}`,
        when: nowStr,
      },
      ...prev,
    ]);
    if (auth.currentUser?.emailVerified) {
      void recordActivityLogInFirestore({
        actorRole: entry.role,
        actionType: entry.what.slice(0, 60),
        targetType: entry.studentId
          ? 'student'
          : entry.teacherId
            ? 'teacher'
            : entry.schoolId
              ? 'school'
              : 'system',
        targetId: entry.studentId || entry.teacherId || entry.schoolId || entry.requestId || 'system',
        summary: `${entry.what}: ${entry.targetName} (${entry.oldValue} -> ${entry.newValue})`,
        schoolId: entry.schoolId,
      });
    }
  };

  const applyVerifiedSession = React.useCallback((session: AuthenticatedSession) => {
    setAuthenticatedSession(session);
    setRole(session.role);
    if (session.role === 'central_admin') {
      const persistedAdmins = loadPersistedDomainState()?.adminAccounts;
      setAdminAccounts((prev) =>
        prev.length > 0
          ? prev
          : mergeDomainRecordsById(INITIAL_ADMIN_ACCOUNTS, persistedAdmins)
      );
    } else {
      setAdminAccounts([]);
    }
    if (session.role === 'school_admin' && session.schoolId) {
      setActiveSchoolAdminSchoolId(session.schoolId);
      setAuthenticatedSchoolLockId(session.schoolId);
    } else {
      setAuthenticatedSchoolLockId(null);
    }
    if (session.role === 'teacher') {
      if (session.teacherId) setActiveTeacherPortalId(session.teacherId);
      if (session.schoolId) setActiveTeacherSchoolId(session.schoolId);
    }
    if (session.role === 'guardian') {
      const matchedParent = registeredParents.find(
        (p) =>
          p.id === session.uid ||
          (session.email && p.email?.toLowerCase() === session.email.toLowerCase()) ||
          (session.guardianMobile && p.mobile === session.guardianMobile)
      );
      if (matchedParent) {
        setActiveParentId(matchedParent.id);
        setLinkedChildIds(matchedParent.linkedChildIds ?? []);
        setSelectedChildId(matchedParent.linkedChildIds?.[0] ?? session.studentId ?? '');
      } else if (session.studentId) {
        setSelectedChildId(session.studentId);
      }
    }
    const nav = sanitizeBootstrapNavigation(
      typeof window !== 'undefined' ? window.location.search : '',
      session
    );
    setActiveTab(nav.tab);
    setAuthError(null);
    setAuthNotice(null);
    setAuthStatus('authenticated');
  }, [registeredParents]);

  useEffect(() => {
    let active = true;
    void checkFirebaseRedirectResult().catch(() => null);
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      const stored = readStoredPortalSession();
      if (firebaseUser) {
        try {
          const {
            session,
            pendingRoleSelection,
            unverifiedEmail,
            blockedReasonBn,
            blockedReasonEn,
            lifecycleGate: resolvedGate,
          } = await resolveAndSyncFirebaseUser(firebaseUser);
          if (!active) return;
          if (resolvedGate && resolvedGate.status !== 'permanently_deleted') {
            clearStoredPortalSession();
            setAuthenticatedSession(null);
            setLifecycleGate(resolvedGate);
            setAuthStatus('unauthenticated');
            return;
          }
          if (blockedReasonBn || blockedReasonEn) {
            void signOutFirebase();
            clearStoredPortalSession();
            setAuthenticatedSession(null);
            setAuthStatus('unauthenticated');
            setAuthError(
              b(
                blockedReasonBn || 'আপনার অ্যাকাউন্টটি স্থগিত বা নিষ্ক্রিয় রয়েছে।',
                blockedReasonEn || 'Your account is suspended, rejected, or deactivated.',
                lang
              )
            );
            return;
          }
          if (session) {
            setLifecycleGate(null);
            persistPortalSession(session);
            applyVerifiedSession(session);
            return;
          }
          if (unverifiedEmail || pendingRoleSelection) {
            const reconciled = reconcileAuthSessionWithFirebase(
              {
                uid: firebaseUser.uid,
                email: firebaseUser.email,
                emailVerified: firebaseUser.emailVerified,
              },
              stored
            );
            if (reconciled.clearStored) {
              clearStoredPortalSession();
            }
            if (reconciled.status === 'authenticated' && reconciled.session) {
              applyVerifiedSession(reconciled.session);
              return;
            }
            setAuthenticatedSession(null);
            setAuthStatus('unauthenticated');
            if (pendingRoleSelection) {
              setAuthNotice(
                b(
                  'Google অ্যাকাউন্ট যাচাই সম্পন্ন হয়েছে। অনুমোদিত ড্যাশবোর্ডে প্রবেশ করতে আপনার নির্ধারিত School / Teacher / Parent পোর্টাল আইডি-পাসওয়ার্ড ব্যবহার করুন অথবা অ্যাডমিনের অনুমোদনের জন্য অপেক্ষা করুন।',
                  'Google account verified, but no portal role is assigned yet. Please sign in with your School, Teacher, or Parent portal credentials or contact Central Admin.',
                  lang
                )
              );
            }
            return;
          }
        } catch (err) {
          if (!active) return;
          const reconciled = reconcileAuthSessionWithFirebase(
            {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              emailVerified: firebaseUser.emailVerified,
            },
            stored
          );
          if (reconciled.clearStored) {
            clearStoredPortalSession();
          }
          if (reconciled.status === 'authenticated' && reconciled.session) {
            applyVerifiedSession(reconciled.session);
            return;
          }
          setAuthenticatedSession(null);
          setAuthStatus('unauthenticated');
          setAuthError(
            err instanceof Error
              ? err.message
              : b('সেশন যাচাইয়ে ত্রুটি হয়েছে। আবার লগইন করুন।', 'Session verification failed. Please sign in.', lang)
          );
          return;
        }
      }

      const safeStored =
        stored?.provider === 'institutional_portal' && !loadPortalApiToken() ? null : stored;
      if (stored && !safeStored) {
        clearStoredPortalSession();
      }
      const reconciled = reconcileAuthSessionWithFirebase(null, safeStored);
      if (reconciled.clearStored) {
        clearStoredPortalSession();
      }
      if (reconciled.status === 'authenticated' && reconciled.session) {
        applyVerifiedSession(reconciled.session);
      } else {
        setAuthenticatedSession(null);
        setAuthStatus('unauthenticated');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [applyVerifiedSession]);

  useEffect(() => {
    if (
      authStatus !== 'authenticated' ||
      !authenticatedSession ||
      authenticatedSession.provider === 'institutional_portal'
    ) {
      return;
    }
    const uid = authenticatedSession.uid;
    if (!uid || !auth.currentUser?.emailVerified) return;

    let cancelled = false;
    void Promise.all([
      loadRtdbAccountSnapshot(uid),
      loadFirestoreUserPreferences(uid),
    ]).then(([snapshot, fsPrefs]) => {
      if (cancelled) return;
      let localPrefsTs = 0;
      let hasLocalThemeChoice = false;
      let hasLocalLangChoice = false;
      try {
        localPrefsTs = Number(window.localStorage.getItem(LOCAL_PREFS_UPDATED_AT_KEY) || '0') || 0;
        hasLocalThemeChoice = Boolean(window.localStorage.getItem(LOCAL_THEME_STORAGE_KEY));
        hasLocalLangChoice = Boolean(window.localStorage.getItem(LOCAL_LANG_STORAGE_KEY));
      } catch {
        // ignore storage error
      }

      const allowRemoteAdopt = shouldAdoptRemotePreference(localPrefsTs, snapshot?.updatedAt);
      const remoteLang = snapshot?.language ?? fsPrefs?.lang;
      const remoteTheme =
        snapshot?.themePreference && snapshot.themePreference !== 'system'
          ? snapshot.themePreference
          : fsPrefs?.theme && fsPrefs.theme !== 'system'
            ? fsPrefs.theme
            : undefined;

      if (remoteLang && remoteLang !== lang && (!hasLocalLangChoice || allowRemoteAdopt)) {
        setLang(remoteLang);
        try {
          window.localStorage.setItem(LOCAL_LANG_STORAGE_KEY, remoteLang);
        } catch {
          // ignore
        }
      }
      if (remoteTheme && remoteTheme !== theme && (!hasLocalThemeChoice || allowRemoteAdopt)) {
        setTheme(remoteTheme);
        try {
          window.localStorage.setItem(LOCAL_THEME_STORAGE_KEY, remoteTheme);
        } catch {
          // ignore
        }
      }
      if (snapshot?.settingsJson && (!hasLocalThemeChoice || allowRemoteAdopt)) {
        try {
          const parsed = JSON.parse(snapshot.settingsJson) as Partial<SystemSettingsState>;
          if (parsed && parsed.features) {
            setSystemSettings((prev) => ({
              ...prev,
              ...parsed,
              features: { ...prev.features, ...parsed.features },
              appearance: { ...prev.appearance, ...(parsed.appearance ?? {}) },
              security: { ...prev.security, ...(parsed.security ?? {}) },
              regional: { ...prev.regional, ...(parsed.regional ?? {}) },
              notifications: { ...prev.notifications, ...(parsed.notifications ?? {}) },
            }));
          }
        } catch {
          // ignore malformed remote settings JSON
        }
      }
    });

    const applyRtdbDomainUpdates = (rtdbUser: RealtimeUserAccountRecord) => {
      if (
        rtdbUser.status === 'suspended' ||
        rtdbUser.status === 'rejected' ||
        rtdbUser.status === 'deactivated' ||
        rtdbUser.isActive === false
      ) {
        return;
      }

      if (rtdbUser.role === 'central_admin' && authenticatedSession?.role === 'central_admin') {
        setAdminAccounts((prevAdmins) =>
          prevAdmins.map((adm) =>
            adm.email === rtdbUser.email || adm.id === activeCentralAdmin?.id
              ? {
                  ...adm,
                  name: rtdbUser.displayName || adm.name,
                  email: rtdbUser.email || adm.email,
                  mobile: rtdbUser.phone || adm.mobile,
                }
              : adm
          )
        );
      } else if (rtdbUser.role === 'school_admin') {
        setSchools((prevSchools) =>
          prevSchools.map((sc) =>
            (rtdbUser.schoolId && sc.id === rtdbUser.schoolId) ||
            (rtdbUser.email && sc.email.toLowerCase() === rtdbUser.email.toLowerCase())
              ? {
                  ...sc,
                  headTeacher: rtdbUser.displayName || sc.headTeacher,
                  email: rtdbUser.email || sc.email,
                  mobile: rtdbUser.phone || sc.mobile,
                }
              : sc
          )
        );
      } else if (rtdbUser.role === 'teacher') {
        setTeachers((prevTeachers) =>
          prevTeachers.map((t) =>
            (rtdbUser.teacherId && t.id === rtdbUser.teacherId) ||
            (rtdbUser.email && (t.email ?? '').toLowerCase() === rtdbUser.email.toLowerCase())
              ? {
                  ...t,
                  nameBn: rtdbUser.displayName || t.nameBn,
                  nameEn: rtdbUser.displayName || t.nameEn,
                  email: rtdbUser.email || t.email,
                  mobile: rtdbUser.phone || t.mobile,
                }
              : t
          )
        );
      } else if (rtdbUser.role === 'guardian') {
        setGuardianProfile((prevGuard) => ({
          ...prevGuard,
          displayName: rtdbUser.displayName || prevGuard.displayName,
          email: rtdbUser.email || prevGuard.email,
          phone: rtdbUser.phone || rtdbUser.recoveryPhone || prevGuard.phone,
        }));
      }

      if (rtdbUser.phone || rtdbUser.recoveryEmail || rtdbUser.recoveryPhone || rtdbUser.email) {
        setSystemSettings((prevSettings) => ({
          ...prevSettings,
          accountRecoveryEmail:
            rtdbUser.recoveryEmail || rtdbUser.email || prevSettings.accountRecoveryEmail,
          accountRecoveryPhone:
            rtdbUser.recoveryPhone || rtdbUser.phone || prevSettings.accountRecoveryPhone,
        }));
      }
    };

    const unsubRtdb = subscribeRealtimeUserAccount(
      uid,
      (rtdbUser) => {
        if (!rtdbUser || cancelled) return;

        const outcome = applyRealtimeUserToSession(authenticatedSession, rtdbUser);
        if (outcome.suspended) {
          void signOutFirebase();
          clearStoredPortalSession();
          setAuthenticatedSession(null);
          setAuthStatus('unauthenticated');
          setAuthError(
            b(
              'আপনার অ্যাকাউন্টটি অ্যাডমিন দ্বারা স্থগিত (Suspended) করা হয়েছে।',
              'Your account has been suspended by an administrator.',
              lang
            )
          );
          return;
        }

        if (outcome.changed && outcome.nextSession) {
          const updated = outcome.nextSession;
          persistPortalSession(updated);
          setAuthenticatedSession(updated);

          if (updated.role !== role) {
            setRole(updated.role);
          }
          if (updated.role === 'school_admin' && updated.schoolId) {
            setActiveSchoolAdminSchoolId(updated.schoolId);
            setAuthenticatedSchoolLockId(updated.schoolId);
          }
          if (updated.role === 'teacher' && updated.teacherId) {
            setActiveTeacherPortalId(updated.teacherId);
            if (updated.schoolId) setActiveTeacherSchoolId(updated.schoolId);
          }
          if (updated.role === 'guardian' && updated.studentId) {
            setSelectedChildId(updated.studentId);
          }
        }

        applyRtdbDomainUpdates(rtdbUser);
        triggerRtdbSyncPulse('synced');
      },
      (rtdbErr) => {
        if (cancelled) return;
        const lower = rtdbErr.toLowerCase();
        if (!lower.includes('offline') && !lower.includes('disconnected')) {
          setRtdbSyncStatus('error');
        }
      }
    );

    const targetSchoolId = authenticatedSession.schoolId;
    const unsubSchoolScope = targetSchoolId
      ? subscribeRtdbSchoolScope(
          targetSchoolId,
          {
            onProfile: (patch) => {
              if (cancelled) return;
              setSchools((prevSchools) =>
                prevSchools.map((sc) =>
                  sc.id === patch.schoolId
                    ? {
                        ...sc,
                        nameBn: patch.nameBn || sc.nameBn,
                        nameEn: patch.nameEn || sc.nameEn,
                        headTeacher: patch.headTeacher || sc.headTeacher,
                        email: patch.email || sc.email,
                        mobile: patch.mobile || sc.mobile,
                        eiin: patch.eiin || sc.eiin,
                        fullAddress: patch.fullAddress || sc.fullAddress,
                      }
                    : sc
                )
              );
              triggerRtdbSyncPulse('synced');
            },
            onTeachers: (list) => {
              if (cancelled || list.length === 0) return;
              const byId = new Map(list.map((item) => [item.teacherId, item]));
              setTeachers((prevTeachers) =>
                prevTeachers.map((t) => {
                  const match = byId.get(t.id);
                  if (!match) return t;
                  return {
                    ...t,
                    nameBn: match.nameBn || t.nameBn,
                    nameEn: match.nameEn || t.nameEn,
                    email: match.email || t.email,
                    mobile: match.mobile || t.mobile,
                    designation: match.designation || t.designation,
                  };
                })
              );
              triggerRtdbSyncPulse('synced');
            },
            onStudents: (list) => {
              if (cancelled || list.length === 0) return;
              const byId = new Map(list.map((item) => [item.studentId, item]));
              setStudents((prevStudents) =>
                prevStudents.map((st) => {
                  const match = byId.get(st.id);
                  if (!match) return st;
                  return {
                    ...st,
                    nameBn: match.nameBn || st.nameBn,
                    nameEn: match.nameEn || st.nameEn,
                    guardianMobile: match.guardianMobile || st.guardianMobile,
                  };
                })
              );
              triggerRtdbSyncPulse('synced');
            },
            onError: (errMsg) => {
              if (cancelled) return;
              const lower = errMsg.toLowerCase();
              if (!lower.includes('offline') && !lower.includes('disconnected')) {
                setRtdbSyncStatus('error');
              }
            },
          },
          {
            role: authenticatedSession.role,
            studentId: authenticatedSession.studentId || selectedChildId,
            linkedStudentIds: authenticatedSession.linkedStudentIds,
          }
        )
      : () => {};

    return () => {
      cancelled = true;
      unsubRtdb();
      unsubSchoolScope();
    };
  }, [authStatus, authenticatedSession?.uid, authenticatedSession?.role, authenticatedSession?.provider, authenticatedSession?.schoolId, authenticatedSession?.studentId, selectedChildId, lang, role, activeCentralAdmin?.id, triggerRtdbSyncPulse]);

  // Shared Backend + Firestore Startup / Sign-In Hydration (All 4 Authenticated Roles)
  useEffect(() => {
    if (authStatus !== 'authenticated' || !authenticatedSession) return;
    const hasPortalToken = Boolean(loadPortalApiToken());
    const hasFirebaseAuth = Boolean(auth.currentUser?.emailVerified);
    if (!hasPortalToken && !hasFirebaseAuth) return;

    let cancelled = false;
    setRtdbSyncStatus('syncing');

    const fsScope: FirestoreQueryScope = {
      role: authenticatedSession.role,
      schoolId: authenticatedSession.schoolId,
      uid: authenticatedSession.uid,
      studentId: authenticatedSession.studentId || selectedChildId,
      linkedStudentIds: authenticatedSession.linkedStudentIds,
    };

    const hydrateAll = async () => {
      let apiFailed = false;
      let fsFailed = false;
      try {
        const resp = await authorizedApiFetch('/api/data/bootstrap');
        if (!cancelled && resp.ok && !isMirrorUnavailableResponse(resp)) {
          const payload = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            data?: Record<string, unknown>;
          } | null;
          const remote = payload?.data;
          if (remote) {
            const srvDeletedStu = Array.isArray(remote.deletedStudentIds)
              ? (remote.deletedStudentIds as string[])
              : [];
            const srvDeletedTch = Array.isArray(remote.deletedTeacherIds)
              ? (remote.deletedTeacherIds as string[])
              : [];
            if (srvDeletedStu.length > 0) {
              setDeletedStudentIds((prev) => Array.from(new Set([...prev, ...srvDeletedStu])));
              srvDeletedStu.forEach((id) => deletedStudentIdsRef.current.add(id));
            }
            if (srvDeletedTch.length > 0) {
              setDeletedTeacherIds((prev) => Array.from(new Set([...prev, ...srvDeletedTch])));
              srvDeletedTch.forEach((id) => deletedTeacherIdsRef.current.add(id));
            }

            const mergeArr = <T extends { id: string }>(
              setter: React.Dispatch<React.SetStateAction<T[]>>,
              key: string
            ) => {
              const rows = remote[key];
              if (Array.isArray(rows) && rows.length > 0) {
                setter((prev) => mergeDomainArraysById(prev, rows as T[]));
              }
            };

            if (Array.isArray(remote.schools) && remote.schools.length > 0) {
              const overrides = readStoredCoverOverrides();
              const logoOverrides = readStoredLogoOverrides();
              setSchools((prev) => {
                const merged = mergeDomainArraysById(prev, remote.schools as SchoolRecord[]);
                return merged.map((s) => ({
                  ...s,
                  ...(Object.prototype.hasOwnProperty.call(overrides, s.id) && !s.coverImageUrl
                    ? { coverImageUrl: overrides[s.id] }
                    : {}),
                  ...(Object.prototype.hasOwnProperty.call(logoOverrides, s.id) && !s.logoUrl
                    ? { logoUrl: logoOverrides[s.id] }
                    : {}),
                }));
              });
            }
            if (Array.isArray(remote.teachers) && remote.teachers.length > 0) {
              setTeachers((prev) =>
                mergeDomainArraysById(prev, remote.teachers as TeacherRecord[]).filter(
                  (t) => !deletedTeacherIdsRef.current.has(t.id)
                )
              );
            }
            if (Array.isArray(remote.students) && remote.students.length > 0) {
              setStudents((prev) =>
                mergeDomainArraysById(prev, remote.students as StudentRecord[]).filter(
                  (s) => !deletedStudentIdsRef.current.has(s.id)
                )
              );
            }
            if (Array.isArray(remote.studentEnrollments) && remote.studentEnrollments.length > 0) {
              setStudentEnrollments((prev) =>
                mergeDomainArraysById(prev, remote.studentEnrollments as StudentEnrollmentRecord[]).filter(
                  (e) => !deletedStudentIdsRef.current.has(e.studentId)
                )
              );
            }

            mergeArr(setRegisteredParents, 'parents');
            if (authenticatedSession?.role === 'central_admin') {
              mergeArr(setAdminAccounts, 'adminAccounts');
            }
            if (Array.isArray(remote.requests)) {
              setRequests((prev) =>
                mergeDomainArraysById(prev, remote.requests as ApprovalRequest[]).filter(
                  (r) => !deletedRequestIdsRef.current.has(r.id)
                )
              );
            }
            if (Array.isArray(remote.teacherRequests)) {
              setTeacherRequests((prev) =>
                mergeDomainArraysById(prev, remote.teacherRequests as TeacherChangeRequest[]).filter(
                  (r) => !deletedRequestIdsRef.current.has(r.id)
                )
              );
            }
            if (Array.isArray(remote.studentRequests)) {
              setStudentRequests((prev) =>
                mergeDomainArraysById(prev, remote.studentRequests as StudentChangeRequest[]).filter(
                  (r) => !deletedRequestIdsRef.current.has(r.id)
                )
              );
            }
            mergeArr(setAcademicYears, 'academicYears');
            mergeArr(setCalendarEvents, 'calendarEvents');
            mergeArr(setClassSections, 'classSections');
            mergeArr(setAcademicSubjects, 'academicSubjects');
            mergeArr(setTeacherAssignments, 'teacherAssignments');
            mergeArr(setTeacherAttendance, 'teacherAttendance');
            mergeArr(setTeacherSchoolAssignments, 'teacherSchoolAssignments');
            mergeArr(setRoutineSlots, 'routineSlots');
            mergeArr(setMasterRoutines, 'masterRoutines');
            mergeArr(setSubstitutePermissions, 'substitutePermissions');
            mergeArr(setDailyLessons, 'dailyLessons');
            mergeArr(setLessonPlans, 'lessonPlans');
            mergeArr(setClassworks, 'classworks');
            mergeArr(setAssignments, 'assignments');
            mergeArr(setExamRoutines, 'examRoutines');
            mergeArr(setExams, 'exams');
            mergeArr(setSubjectSubmissions, 'subjectSubmissions');
            mergeArr(setResultAuditLogs, 'resultAuditLogs');
            mergeArr(setGradingRules, 'gradingRules');
            mergeArr(setFees, 'fees');
            mergeArr(setNotices, 'notices');
            mergeArr(setKioskScans, 'kioskScans');
            mergeArr(setAttendanceHistory, 'attendanceHistory');
            if (Array.isArray(remote.dailyOpsList) && remote.dailyOpsList.length > 0) {
              const normOps = (remote.dailyOpsList as SchoolDailyOperationsState[]).map((d) => ({
                ...d,
                id: d.id || `${d.schoolId}__${d.dateIso}`,
              }));
              setDailyOpsList((prev) =>
                mergeDomainArraysById(
                  prev.map((d) => ({ ...d, id: d.id || `${d.schoolId}__${d.dateIso}` })),
                  normOps
                )
              );
            }
            mergeArr(setHolidayPlans, 'holidayPlans');
            mergeArr(setTeacherLeaves, 'teacherLeaves');
            mergeArr(setSchoolSubjects, 'schoolSubjects');
            if (Array.isArray(remote.masterSubjectFramework) && remote.masterSubjectFramework.length > 0) {
              setMasterSubjectFramework((prev) =>
                mergeDomainArraysById(prev, remote.masterSubjectFramework as MasterSubjectFrameworkItem[])
              );
            }
            if (Array.isArray(remote.subjectLockConfigs) && remote.subjectLockConfigs.length > 0) {
              const normLocks = (remote.subjectLockConfigs as SubjectYearLockConfig[]).map((c) => ({
                ...c,
                id: c.id || `${c.schoolId}__${c.academicYear}`,
              }));
              setSubjectLockConfigs((prev) =>
                mergeDomainArraysById(
                  prev.map((c) => ({ ...c, id: c.id || `${c.schoolId}__${c.academicYear}` })),
                  normLocks
                )
              );
            }
            mergeArr(setPromotionHistory, 'promotionHistory');
            mergeArr(setOfficialDocuments, 'officialDocuments');
            mergeArr(setBenefitPrograms, 'benefitPrograms');
            mergeArr(setBeneficiaryRecords, 'beneficiaryRecords');
            mergeArr(setBenefitDistributions, 'benefitDistributions');
            mergeArr(setTeacherAssignmentHistory, 'teacherAssignmentHistory');
            mergeArr(setLeaveRequests, 'leaveRequests');
            mergeArr(setMessages, 'messages');
            mergeArr(setContactAdminMessages, 'contactAdminMessages');

            if (remote.schoolSetupConfigs && typeof remote.schoolSetupConfigs === 'object') {
              const cfgMap = remote.schoolSetupConfigs as Record<string, SchoolSetupConfig>;
              if (Object.keys(cfgMap).length > 0) {
                setSchoolSetupConfigs((prev) => ({ ...prev, ...cfgMap }));
              }
            }
            if (remote.teacherSubjectPermissions && typeof remote.teacherSubjectPermissions === 'object') {
              const permMap = remote.teacherSubjectPermissions as Record<
                string,
                TeacherSubjectPermissionConfig
              >;
              if (Object.keys(permMap).length > 0) {
                setTeacherSubjectPermissions((prev) => ({ ...prev, ...permMap }));
              }
            }
          }
        } else if (!resp.ok && (resp.status === 401 || resp.status === 403)) {
          if (authenticatedSession.provider === 'institutional_portal') {
            clearPortalApiToken();
            clearStoredPortalSession();
            setAuthenticatedSession(null);
            setAuthStatus('unauthenticated');
            setAuthError(
              b(
                'আপনার পোর্টাল সেশনটির মেয়াদ শেষ হয়েছে অথবা স্থগিত করা হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।',
                'Your portal session has expired or been revoked. Please sign in again.',
                lang
              )
            );
            return;
          }
          apiFailed = true;
        } else if (!resp.ok && isMirrorUnavailableResponse(resp)) {
          if (!auth.currentUser?.emailVerified) {
            apiFailed = true;
          }
        } else if (!resp.ok && resp.status >= 500) {
          apiFailed = true;
        }
      } catch {
        if (!auth.currentUser?.emailVerified) {
          apiFailed = true;
        }
      }

      if (!cancelled && auth.currentUser?.emailVerified) {
        try {
          const fsRes = await hydrateFirestoreCollections(fsScope);
          if (!fsRes.ok && Object.keys(fsRes.errors).length > 0) {
            console.warn('Firestore hydration partial errors:', fsRes.errors);
            fsFailed = true;
          }
          if (!cancelled) {
            const col = fsRes.collections;
            if (Array.isArray(col.schools) && col.schools.length > 0) {
              setSchools((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.schools
                    .map((r) => mapFirestoreSchoolToRecord(r as Record<string, unknown>))
                    .filter((s): s is SchoolRecord => Boolean(s))
                )
              );
            }
            if (Array.isArray(col.teachers) && col.teachers.length > 0) {
              setTeachers((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.teachers
                    .map((r) => mapFirestoreTeacherToRecord(r as Record<string, unknown>))
                    .filter((t): t is TeacherRecord => Boolean(t)),
                  deletedTeacherIdsRef.current
                )
              );
            }
            if (Array.isArray(col.students) && col.students.length > 0) {
              setStudents((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.students
                    .map((r) => mapFirestoreStudentToRecord(r as Record<string, unknown>))
                    .filter((st): st is StudentRecord => Boolean(st)),
                  deletedStudentIdsRef.current
                )
              );
            }
            if (Array.isArray(col.enrollments) && col.enrollments.length > 0) {
              setStudentEnrollments((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.enrollments
                    .map(
                      (r) =>
                        ({
                          ...r,
                          id: String(r.enrollmentId || r.id || r._docId || ''),
                        }) as unknown as StudentEnrollmentRecord
                    )
                    .filter((enr) => Boolean(enr.id) && !deletedStudentIdsRef.current.has(enr.studentId))
                )
              );
            }
            if (Array.isArray(col.exams) && col.exams.length > 0) {
              setExams((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.exams.map((r) => ({ ...r, id: String(r.id || r.examId || r._docId) }) as unknown as ExamRecord)
                )
              );
            }
            if (Array.isArray(col.notices) && col.notices.length > 0) {
              setNotices((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.notices.map((r) => ({ ...r, id: String(r.id || r.noticeId || r._docId) }) as unknown as NoticeItem)
                )
              );
            }
            if (Array.isArray(col.classes) && col.classes.length > 0) {
              setClassSections((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.classes.map((r) => ({ ...r, id: String(r.id || r.classId || r._docId) }) as unknown as ClassSectionRoomConfig)
                )
              );
            }
            if (Array.isArray(col.subjects) && col.subjects.length > 0) {
              setAcademicSubjects((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.subjects.map((r) => ({ ...r, id: String(r.id || r.subjectId || r._docId) }) as unknown as AcademicSubjectConfig)
                )
              );
            }
            if (Array.isArray(col.academic_years) && col.academic_years.length > 0) {
              const years = col.academic_years
                .filter((r) => r.recordKind === 'year')
                .map((r) => ({ ...r, id: String(r.id || r.yearId || r._docId) }) as unknown as AcademicYearRecord);
              const events = col.academic_years
                .filter((r) => r.recordKind === 'calendar_event')
                .map((r) => ({ ...r, id: String(r.id || r.yearId || r._docId) }) as unknown as AcademicCalendarEvent);
              if (years.length > 0) {
                setAcademicYears((prev) => mergeDomainArraysById(prev, years));
              }
              if (events.length > 0) {
                setCalendarEvents((prev) => mergeDomainArraysById(prev, events));
              }
            }
            if (Array.isArray(col.teacher_assignments) && col.teacher_assignments.length > 0) {
              const subj = col.teacher_assignments
                .filter((r) => r.recordKind === 'subject_assignment')
                .map((r) => ({ ...r, id: String(r.id || r.assignmentId || r._docId) }) as unknown as TeacherSubjectAssignment);
              const sch = col.teacher_assignments
                .filter((r) => r.recordKind === 'school_assignment')
                .map((r) => ({ ...r, id: String(r.id || r.assignmentId || r._docId) }) as unknown as TeacherSchoolAssignment);
              const att = col.teacher_assignments
                .filter((r) => r.recordKind === 'teacher_attendance')
                .map((r) => ({ ...r, id: String(r.id || r.assignmentId || r._docId) }) as unknown as TeacherAttendanceLog);
              const lvs = col.teacher_assignments
                .filter((r) => r.recordKind === 'teacher_leave')
                .map((r) => ({ ...r, id: String(r.id || r.assignmentId || r._docId) }) as unknown as TeacherLeaveRecord);
              if (subj.length > 0) setTeacherAssignments((prev) => mergeDomainArraysById(prev, subj));
              if (sch.length > 0) setTeacherSchoolAssignments((prev) => mergeDomainArraysById(prev, sch));
              if (att.length > 0) setTeacherAttendance((prev) => mergeDomainArraysById(prev, att));
              if (lvs.length > 0) setTeacherLeaves((prev) => mergeDomainArraysById(prev, lvs));
            }
            if (Array.isArray(col.routines) && col.routines.length > 0) {
              const masters = col.routines
                .filter((r) => r.recordKind === 'master')
                .map((r) => ({ ...r, id: String(r.id || r.routineId || r._docId) }) as unknown as MasterRoutineRecord);
              const slots = col.routines
                .filter((r) => r.recordKind === 'slot')
                .map((r) => ({ ...r, id: String(r.id || r.routineId || r._docId) }) as unknown as RoutineSlot);
              const subs = col.routines
                .filter((r) => r.recordKind === 'substitute_permission')
                .map((r) => ({ ...r, id: String(r.id || r.routineId || r._docId) }) as unknown as SubstitutePermissionRecord);
              if (masters.length > 0) setMasterRoutines((prev) => mergeDomainArraysById(prev, masters));
              if (slots.length > 0) setRoutineSlots((prev) => mergeDomainArraysById(prev, slots));
              if (subs.length > 0) setSubstitutePermissions((prev) => mergeDomainArraysById(prev, subs));
            }
            if (Array.isArray(col.lessons) && col.lessons.length > 0) {
              const dailies = col.lessons
                .filter((r) => r.recordKind === 'daily_lesson')
                .map((r) => ({ ...r, id: String(r.id || r.lessonId || r._docId) }) as unknown as DailyLessonHomeworkItem);
              const plans = col.lessons
                .filter((r) => r.recordKind === 'lesson_plan')
                .map((r) => ({ ...r, id: String(r.id || r.lessonId || r._docId) }) as unknown as LessonPlanItem);
              const cws = col.lessons
                .filter((r) => r.recordKind === 'classwork')
                .map((r) => ({ ...r, id: String(r.id || r.lessonId || r._docId) }) as unknown as ClassworkItem);
              const hws = col.lessons
                .filter((r) => r.recordKind === 'homework')
                .map((r) => ({ ...r, id: String(r.id || r.lessonId || r._docId) }) as unknown as AssignmentItem);
              if (dailies.length > 0) setDailyLessons((prev) => mergeDomainArraysById(prev, dailies));
              if (plans.length > 0) setLessonPlans((prev) => mergeDomainArraysById(prev, plans));
              if (cws.length > 0) setClassworks((prev) => mergeDomainArraysById(prev, cws));
              if (hws.length > 0) setAssignments((prev) => mergeDomainArraysById(prev, hws));
            }
            if (Array.isArray(col.exam_routines) && col.exam_routines.length > 0) {
              setExamRoutines((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.exam_routines.map((r) => ({ ...r, id: String(r.id || r.routineId || r._docId) }) as unknown as ExamRoutineRecord)
                )
              );
            }
            if (Array.isArray(col.attendance) && col.attendance.length > 0) {
              setAttendanceHistory((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.attendance.map((r) => ({ ...r, id: String(r.id || r.attendanceId || r._docId) }) as unknown as StudentAttendanceHistoryEntry)
                )
              );
            }
            if (Array.isArray(col.result_submissions) && col.result_submissions.length > 0) {
              const subs = col.result_submissions
                .filter((r) => r.recordKind === 'submission')
                .map((r) => ({ ...r, id: String(r.id || r.submissionId || r._docId) }) as unknown as SubjectResultSubmission);
              const rules = col.result_submissions
                .filter((r) => r.recordKind === 'grading_rule')
                .map((r) => ({ ...r, id: String(r.id || r.submissionId || r._docId) }) as unknown as GradingRuleItem);
              const audits = col.result_submissions
                .filter((r) => r.recordKind === 'result_audit')
                .map((r) => ({ ...r, id: String(r.id || r.submissionId || r._docId) }) as unknown as ResultAuditEntry);
              if (subs.length > 0) setSubjectSubmissions((prev) => mergeDomainArraysById(prev, subs));
              if (rules.length > 0) setGradingRules((prev) => mergeDomainArraysById(prev, rules));
              if (audits.length > 0) setResultAuditLogs((prev) => mergeDomainArraysById(prev, audits));
            }
            if (Array.isArray(col.fees) && col.fees.length > 0) {
              setFees((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.fees.map((r) => ({ ...r, id: String(r.id || r.feeId || r._docId) }) as unknown as FeeRecord)
                )
              );
            }
            if (Array.isArray(col.parents) && col.parents.length > 0) {
              setRegisteredParents((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.parents
                    .map((r) => mapFirestoreParentToRecord(r as Record<string, unknown>))
                    .filter((p): p is ParentAccountRecord => Boolean(p))
                )
              );
            }
            if (Array.isArray(col.applications) && !fsRes.errors.applications) {
              const mappedApprovalReqs: ApprovalRequest[] = [];
              const mappedTeacherReqs: TeacherChangeRequest[] = [];
              col.applications.forEach((raw) => {
                const appId = String(raw.applicationId || raw._docId || '');
                if (!appId || deletedRequestIdsRef.current.has(appId)) return;
                const appType = String(raw.applicationType || 'school');
                const appStatus = (raw.status as ApprovalRequest['status']) || 'pending';
                if (appType === 'teacher') {
                  mappedTeacherReqs.push({
                    id: appId,
                    teacherId: String(raw.targetEntityId || ''),
                    teacherCode: String(raw.targetEntityId || ''),
                    teacherNameBn: String(raw.applicantName || 'Teacher'),
                    schoolId: String(raw.schoolId || 'GLOBAL'),
                    schoolNameBn: String(raw.schoolId || 'School'),
                    category: 'new_registration',
                    titleBn: 'নতুন শিক্ষক নিবন্ধন / অনুমোদন',
                    titleEn: 'New Teacher Registration / Approval',
                    requestedBy: String(raw.applicantName || 'Teacher Applicant'),
                    currentValue: 'New Applicant',
                    proposedValue: String(raw.details || 'Teacher'),
                    reason: String(raw.reviewNote || raw.details || 'Teacher approval request'),
                    submittedAt: 'Firestore Sync',
                    status:
                      appStatus === 'approved' || appStatus === 'rejected' || appStatus === 'under_review'
                        ? appStatus
                        : 'pending',
                  });
                } else if (appType === 'school' || appType === 'guardian') {
                  mappedApprovalReqs.push({
                    id: appId,
                    type: appType === 'guardian' ? 'guardian' : 'school',
                    typeLabelBn:
                      appType === 'guardian'
                        ? 'নতুন অভিভাবক (Parent) অনুমোদন'
                        : 'নতুন বিদ্যালয় নিবন্ধন',
                    typeLabelEn:
                      appType === 'guardian'
                        ? 'New Parent Registration'
                        : 'New School Registration',
                    applicantName: String(raw.applicantName || 'Applicant'),
                    schoolName: String(raw.schoolId || ''),
                    schoolId: String(raw.schoolId || 'global'),
                    targetEntityId: String(raw.targetEntityId || appId),
                    submittedAt: 'Firestore Sync',
                    status: appStatus,
                    priority: 'normal',
                    details: String(raw.details || ''),
                  });
                }
              });
              setRequests((prev) =>
                reconcileFirestoreBackedItems(
                  prev,
                  mappedApprovalReqs,
                  isApprovalRequestFirestoreBacked,
                  deletedRequestIdsRef.current
                )
              );
              setTeacherRequests((prev) =>
                reconcileFirestoreBackedItems(
                  prev,
                  mappedTeacherReqs,
                  isTeacherRequestFirestoreBacked,
                  deletedRequestIdsRef.current
                )
              );
            }
            if (Array.isArray(col.school_configs) && col.school_configs.length > 0) {
              const setupPatch: Record<string, SchoolSetupConfig> = {};
              const setupCanonicalSeen = new Set<string>();
              const permPatch: Record<string, TeacherSubjectPermissionConfig> = {};
              const permCanonicalSeen = new Set<string>();
              const schoolSubs: SchoolSubjectRecord[] = [];
              const masterFw: MasterSubjectFrameworkItem[] = [];
              const locks: Array<SubjectYearLockConfig & { id: string }> = [];
              const ops: Array<SchoolDailyOperationsState & { id: string }> = [];
              const hols: HolidayPlanRecord[] = [];
              const proms: PromotionReleaseHistoryEntry[] = [];
              const docs: OfficialDocumentRecord[] = [];
              col.school_configs.forEach((rec) => {
                const kind = rec.recordKind;
                const sid = String(rec.schoolId || '');
                const docIdStr = String(rec._docId || '');
                const dataRec = (
                  rec.payload && typeof rec.payload === 'object' ? rec.payload : rec
                ) as Record<string, unknown>;
                if (kind === 'school_setup' && sid) {
                  const isCanonical = docIdStr.startsWith('setup__');
                  if (isCanonical || !setupCanonicalSeen.has(sid)) {
                    setupPatch[sid] = dataRec as unknown as SchoolSetupConfig;
                    if (isCanonical) setupCanonicalSeen.add(sid);
                  }
                } else if (kind === 'teacher_permission' && sid) {
                  const isCanonical = docIdStr.startsWith('perm__');
                  if (isCanonical || !permCanonicalSeen.has(sid)) {
                    permPatch[sid] = dataRec as unknown as TeacherSubjectPermissionConfig;
                    if (isCanonical) permCanonicalSeen.add(sid);
                  }
                } else if (kind === 'school_subject') {
                  schoolSubs.push(dataRec as unknown as SchoolSubjectRecord);
                } else if (kind === 'master_framework') {
                  masterFw.push(dataRec as unknown as MasterSubjectFrameworkItem);
                } else if (kind === 'subject_lock') {
                  const lockItem = dataRec as unknown as SubjectYearLockConfig;
                  locks.push({
                    ...lockItem,
                    id: lockItem.id || `${lockItem.schoolId || sid}__${lockItem.academicYear}`,
                  });
                } else if (kind === 'daily_ops') {
                  const opsItem = dataRec as unknown as SchoolDailyOperationsState;
                  ops.push({
                    ...opsItem,
                    id: opsItem.id || `${opsItem.schoolId || sid}__${opsItem.dateIso}`,
                  });
                } else if (kind === 'holiday') {
                  hols.push(dataRec as unknown as HolidayPlanRecord);
                } else if (kind === 'promotion') {
                  proms.push(dataRec as unknown as PromotionReleaseHistoryEntry);
                } else if (kind === 'official_doc') {
                  docs.push(dataRec as unknown as OfficialDocumentRecord);
                }
              });
              if (Object.keys(setupPatch).length > 0) {
                setSchoolSetupConfigs((prev) => ({ ...prev, ...setupPatch }));
              }
              if (Object.keys(permPatch).length > 0) {
                setTeacherSubjectPermissions((prev) => ({ ...prev, ...permPatch }));
              }
              if (schoolSubs.length > 0) setSchoolSubjects((prev) => mergeDomainArraysById(prev, schoolSubs));
              if (masterFw.length > 0) setMasterSubjectFramework((prev) => mergeDomainArraysById(prev, masterFw));
              if (locks.length > 0) {
                setSubjectLockConfigs((prev) =>
                  mergeDomainArraysById(
                    prev.map((c) => ({ ...c, id: c.id || `${c.schoolId}__${c.academicYear}` })),
                    locks
                  )
                );
              }
              if (ops.length > 0) {
                setDailyOpsList((prev) =>
                  mergeDomainArraysById(
                    prev.map((d) => ({ ...d, id: d.id || `${d.schoolId}__${d.dateIso}` })),
                    ops
                  )
                );
              }
              if (hols.length > 0) setHolidayPlans((prev) => mergeDomainArraysById(prev, hols));
              if (proms.length > 0) setPromotionHistory((prev) => mergeDomainArraysById(prev, proms));
              if (docs.length > 0) setOfficialDocuments((prev) => mergeDomainArraysById(prev, docs));
            }
            if (Array.isArray(col.benefit_programs) && col.benefit_programs.length > 0) {
              setBenefitPrograms((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.benefit_programs.map((r) => ({ ...r, id: String(r.id || r.programId || r._docId) }) as unknown as BenefitProgramRecord)
                )
              );
            }
            if (Array.isArray(col.beneficiaries) && col.beneficiaries.length > 0) {
              setBeneficiaryRecords((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.beneficiaries.map((r) => ({ ...r, id: String(r.id || r.beneficiaryId || r._docId) }) as unknown as BeneficiaryRecord)
                )
              );
            }
            if (Array.isArray(col.benefit_distributions) && col.benefit_distributions.length > 0) {
              setBenefitDistributions((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.benefit_distributions.map((r) => ({ ...r, id: String(r.id || r.distributionId || r._docId) }) as unknown as BenefitDistributionRecord)
                )
              );
            }
            if (Array.isArray(col.teacher_assignment_history) && col.teacher_assignment_history.length > 0) {
              setTeacherAssignmentHistory((prev) =>
                mergeDomainArraysById(
                  prev,
                  col.teacher_assignment_history.map((r) => ({ ...r, id: String(r.id || r.entryId || r._docId) }) as unknown as TeacherAssignmentHistoryEntry)
                )
              );
            }
            if (Array.isArray(col.users) && col.users.length > 0) {
              const ownUserDoc = col.users.find(
                (u) => String(u.uid || u._docId || '') === authenticatedSession.uid
              );
              if (ownUserDoc) {
                const uPhone = typeof ownUserDoc.phone === 'string' ? ownUserDoc.phone.trim() : '';
                const uName = typeof ownUserDoc.displayName === 'string' ? ownUserDoc.displayName.trim() : '';
                const uPhoto = typeof ownUserDoc.photoUrl === 'string' ? ownUserDoc.photoUrl.trim() : '';
                if (uPhone || uName) {
                  setAuthenticatedSession((prev) => {
                    if (!prev || prev.uid !== authenticatedSession.uid) return prev;
                    if (
                      (uName || prev.displayName) === prev.displayName &&
                      (uPhone || prev.phone) === prev.phone
                    ) {
                      return prev;
                    }
                    const nextSess: AuthenticatedSession = {
                      ...prev,
                      ...(uName ? { displayName: uName } : {}),
                      ...(uPhone ? { phone: uPhone } : {}),
                    };
                    persistPortalSession(nextSess);
                    return nextSess;
                  });
                }
                if (authenticatedSession.role === 'central_admin' && (uName || uPhone || uPhoto)) {
                  setAdminAccounts((prev) =>
                    prev.map((adm) =>
                      adm.email?.toLowerCase() === (authenticatedSession.email ?? '').toLowerCase()
                        ? {
                            ...adm,
                            ...(uName ? { name: uName } : {}),
                            ...(uPhone ? { mobile: uPhone } : {}),
                            ...(uPhoto ? { photoUrl: uPhoto } : {}),
                          }
                        : adm
                    )
                  );
                } else if (authenticatedSession.role === 'guardian' && (uName || uPhone || uPhoto)) {
                  setGuardianProfile((prev) => ({
                    ...prev,
                    ...(uName ? { displayName: uName } : {}),
                    ...(uPhone ? { phone: uPhone } : {}),
                    ...(uPhoto ? { photoUrl: uPhoto } : {}),
                  }));
                  if (uPhoto) setGuardianPhotoUrl(uPhoto);
                }
              }
            }
            if (Array.isArray(col.media_assets) && col.media_assets.length > 0) {
              col.media_assets.forEach((rawAsset) => {
                const category = String(rawAsset.category || '');
                const scopeId = String(rawAsset.scopeId || '');
                const ownerUid = String(rawAsset.ownerUid || '');
                const dataUrl = String(rawAsset.externalUrl || rawAsset.dataUrl || '');
                if (!dataUrl) return;
                if (category === 'school_covers' && scopeId) {
                  persistSchoolCoverOverride(scopeId, dataUrl);
                  setSchools((prev) =>
                    prev.map((s) => (s.id === scopeId ? { ...s, coverImageUrl: dataUrl } : s))
                  );
                } else if (category === 'school_logos' && scopeId) {
                  persistSchoolLogoOverride(scopeId, dataUrl);
                  setSchools((prev) =>
                    prev.map((s) => (s.id === scopeId ? { ...s, logoUrl: dataUrl } : s))
                  );
                } else if (category === 'profile_covers' && scopeId) {
                  persistProfileCoverOverride(scopeId, dataUrl);
                  setProfileCovers((prev) => ({ ...prev, [scopeId]: dataUrl }));
                  if (authenticatedSession.role === 'central_admin' && ownerUid === authenticatedSession.uid) {
                    setAdminAccounts((prev) =>
                      prev.map((adm) =>
                        adm.id === scopeId || ownerUid === authenticatedSession.uid
                          ? { ...adm, coverImageUrl: dataUrl }
                          : adm
                      )
                    );
                  }
                  setTeachers((prev) =>
                    prev.map((t) => (t.id === scopeId ? { ...t, coverImageUrl: dataUrl } : t))
                  );
                  setRegisteredParents((prev) =>
                    prev.map((p) => (p.id === scopeId ? { ...p, coverImageUrl: dataUrl } : p))
                  );
                } else if (category === 'profile_photos') {
                  if (scopeId) {
                    setSchools((prev) =>
                      prev.map((s) => (s.id === scopeId ? { ...s, headTeacherPhotoUrl: dataUrl } : s))
                    );
                    setTeachers((prev) =>
                      prev.map((t) => (t.id === scopeId ? { ...t, photoUrl: dataUrl } : t))
                    );
                    setStudents((prev) =>
                      prev.map((st) => (st.id === scopeId ? { ...st, photoUrl: dataUrl } : st))
                    );
                    setRegisteredParents((prev) =>
                      prev.map((p) => (p.id === scopeId ? { ...p, photoUrl: dataUrl } : p))
                    );
                  }
                  if (authenticatedSession.role === 'central_admin') {
                    setAdminAccounts((prev) =>
                      prev.map((adm) =>
                        adm.id === scopeId || ownerUid === authenticatedSession.uid
                          ? { ...adm, photoUrl: dataUrl }
                          : adm
                      )
                    );
                  }
                  if (
                    ownerUid === authenticatedSession.uid ||
                    scopeId === 'guardian-1' ||
                    (authenticatedSession.parentId && scopeId === authenticatedSession.parentId)
                  ) {
                    setGuardianPhotoUrl(dataUrl);
                    setGuardianProfile((prev) => ({ ...prev, photoUrl: dataUrl }));
                  }
                }
              });
            }
          }
        } catch {
          fsFailed = true;
        }
      }

      if (!cancelled) {
        const hadError = auth.currentUser?.emailVerified ? fsFailed : apiFailed;
        setRtdbSyncStatus(hadError ? 'error' : 'synced');
        setRtdbSyncTick((v) => v + 1);
      }
    };

    void hydrateAll();
    return () => {
      cancelled = true;
    };
  }, [authStatus, authenticatedSession?.uid, authenticatedSession?.role, authenticatedSession?.schoolId, authenticatedSession?.studentId]);

  // Scoped Real-Time Firestore Listeners (Active for verified Firebase users)
  useEffect(() => {
    if (
      authStatus !== 'authenticated' ||
      !authenticatedSession ||
      authenticatedSession.provider === 'institutional_portal' ||
      !auth.currentUser?.emailVerified
    ) {
      return;
    }

    const fsScope: FirestoreQueryScope = {
      role: authenticatedSession.role,
      schoolId: authenticatedSession.schoolId,
      uid: authenticatedSession.uid,
      studentId: authenticatedSession.studentId || selectedChildId,
      linkedStudentIds: authenticatedSession.linkedStudentIds,
    };

    const markFirestoreListenerSynced = () => {
      setRtdbSyncStatus((prev) => (prev === 'error' ? 'synced' : prev));
    };

    const handleFirestoreListenerError = (errMessage: string) => {
      setRtdbSyncStatus('error');
      setRtdbSyncTick((v) => v + 1);
      const now = Date.now();
      if (now - lastListenerToastAtRef.current > 15_000) {
        lastListenerToastAtRef.current = now;
        showToast(
          `${b('রিয়েল-টাইম সিঙ্ক ত্রুটি', 'Real-time sync error', lang)}: ${errMessage}`
        );
      }
    };

    const unsubSchools = subscribeFirestoreSchools(
      (remoteSchools) => {
        markFirestoreListenerSynced();
        if (!remoteSchools || remoteSchools.length === 0) return;
        setSchools((prev) => {
          const next = [...prev];
          remoteSchools.forEach((rs) => {
            const idx = next.findIndex((s) => s.id === rs.schoolId);
            const mapped = mapFirestoreSchoolToRecord(
              rs as unknown as Record<string, unknown>,
              idx >= 0 ? next[idx] : undefined
            );
            if (!mapped) return;
            if (idx >= 0) {
              next[idx] = mapped;
            } else {
              next.unshift(mapped);
            }
          });
          return next;
        });
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubNotices = subscribeFirestoreNotices(
      (remoteNotices) => {
        markFirestoreListenerSynced();
        if (!remoteNotices || remoteNotices.length === 0) return;
        setNotices((prev) => {
          const next = [...prev];
          remoteNotices.forEach((rn) => {
            const idx = next.findIndex((n) => n.id === rn.noticeId);
            if (idx >= 0) {
              next[idx] = {
                ...next[idx],
                titleBn: String(rn.title || next[idx].titleBn),
                bodyBn: String(rn.body || next[idx].bodyBn),
                isEmergency: rn.priority === 'urgent',
              };
            } else {
              next.unshift({
                id: String(rn.noticeId),
                titleBn: String(rn.title || ''),
                titleEn: String(rn.title || ''),
                bodyBn: String(rn.body || ''),
                bodyEn: String(rn.body || ''),
                category: 'central',
                audience:
                  rn.audience === 'teachers' || rn.audience === 'students' || rn.audience === 'guardians'
                    ? rn.audience
                    : 'all',
                date: new Date().toISOString().slice(0, 10),
                schoolId: typeof rn.schoolId === 'string' ? rn.schoolId : undefined,
                author: 'ক্লাউড নোটিশ সিঙ্ক',
                isEmergency: rn.priority === 'urgent',
                status: rn.status === 'archived' ? 'Expired' : 'Published',
              });
            }
          });
          return next;
        });
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubTeachers = subscribeFirestoreTeachers(
      (remoteTeachers) => {
        markFirestoreListenerSynced();
        if (!remoteTeachers || remoteTeachers.length === 0) return;
        setTeachers((prev) => {
          const next = [...prev];
          remoteTeachers.forEach((rt) => {
            const tId = String(rt.teacherId || '');
            if (!tId || deletedTeacherIdsRef.current.has(tId)) return;
            const idx = next.findIndex((t) => t.id === tId);
            const mapped = mapFirestoreTeacherToRecord(
              rt as unknown as Record<string, unknown>,
              idx >= 0 ? next[idx] : undefined
            );
            if (!mapped) return;
            if (idx >= 0) {
              next[idx] = mapped;
            } else {
              next.unshift(mapped);
            }
          });
          return next;
        });
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubStudents = subscribeFirestoreStudents(
      (remoteStudents) => {
        markFirestoreListenerSynced();
        if (!remoteStudents || remoteStudents.length === 0) return;
        setStudents((prev) => {
          const next = [...prev];
          remoteStudents.forEach((rs) => {
            const stId = String(rs.studentId || '');
            if (!stId || deletedStudentIdsRef.current.has(stId)) return;
            const idx = next.findIndex((st) => st.id === stId);
            const mapped = mapFirestoreStudentToRecord(
              rs as unknown as Record<string, unknown>,
              idx >= 0 ? next[idx] : undefined
            );
            if (!mapped) return;
            if (idx >= 0) {
              next[idx] = mapped;
            } else {
              next.unshift(mapped);
            }
          });
          return next;
        });
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubMediaAssets = subscribeFirestoreMediaAssets(
      (assets) => {
        if (!assets || assets.length === 0) return;
        assets.forEach((asset) => {
          if (!asset.dataUrl) return;
          if (asset.category === 'school_covers') {
            persistSchoolCoverOverride(asset.scopeId, asset.dataUrl);
            setSchools((prev) =>
              prev.map((s) => (s.id === asset.scopeId ? { ...s, coverImageUrl: asset.dataUrl } : s))
            );
          } else if (asset.category === 'school_logos') {
            persistSchoolLogoOverride(asset.scopeId, asset.dataUrl);
            setSchools((prev) =>
              prev.map((s) => (s.id === asset.scopeId ? { ...s, logoUrl: asset.dataUrl } : s))
            );
          } else if (asset.category === 'profile_covers') {
            persistProfileCoverOverride(asset.scopeId, asset.dataUrl);
            setProfileCovers((prev) => ({ ...prev, [asset.scopeId]: asset.dataUrl }));
            if (authenticatedSession?.role === 'central_admin' && asset.ownerUid === authenticatedSession.uid) {
              setAdminAccounts((prev) =>
                prev.map((adm) =>
                  adm.id === asset.scopeId || asset.ownerUid === authenticatedSession.uid
                    ? { ...adm, coverImageUrl: asset.dataUrl }
                    : adm
                )
              );
            }
            setTeachers((prev) =>
              prev.map((t) => (t.id === asset.scopeId ? { ...t, coverImageUrl: asset.dataUrl } : t))
            );
            setRegisteredParents((prev) =>
              prev.map((p) => (p.id === asset.scopeId ? { ...p, coverImageUrl: asset.dataUrl } : p))
            );
          } else if (asset.category === 'profile_photos') {
            setSchools((prev) =>
              prev.map((s) =>
                s.id === asset.scopeId ? { ...s, headTeacherPhotoUrl: asset.dataUrl } : s
              )
            );
            setTeachers((prev) =>
              prev.map((t) => (t.id === asset.scopeId ? { ...t, photoUrl: asset.dataUrl } : t))
            );
            setStudents((prev) =>
              prev.map((st) => (st.id === asset.scopeId ? { ...st, photoUrl: asset.dataUrl } : st))
            );
            setRegisteredParents((prev) =>
              prev.map((p) => (p.id === asset.scopeId ? { ...p, photoUrl: asset.dataUrl } : p))
            );
            if (authenticatedSession?.role === 'central_admin') {
              setAdminAccounts((prev) =>
                prev.map((adm) =>
                  adm.id === asset.scopeId || asset.ownerUid === authenticatedSession.uid
                    ? { ...adm, photoUrl: asset.dataUrl }
                    : adm
                )
              );
            }
            if (
              asset.ownerUid === authenticatedSession?.uid ||
              asset.scopeId === activeParentId ||
              asset.scopeId === 'guardian-1'
            ) {
              setGuardianPhotoUrl(asset.dataUrl);
              setGuardianProfile((prev) => ({ ...prev, photoUrl: asset.dataUrl }));
            }
          }
        });
      },
      handleFirestoreListenerError,
      fsScope,
      (removedAssets) => {
        if (!removedAssets || removedAssets.length === 0) return;
        removedAssets.forEach((asset) => {
          if (asset.category === 'school_covers') {
            persistSchoolCoverOverride(asset.scopeId, '');
            setSchools((prev) =>
              prev.map((s) => (s.id === asset.scopeId ? { ...s, coverImageUrl: '' } : s))
            );
          } else if (asset.category === 'school_logos') {
            persistSchoolLogoOverride(asset.scopeId, '');
            setSchools((prev) =>
              prev.map((s) => (s.id === asset.scopeId ? { ...s, logoUrl: undefined } : s))
            );
          } else if (asset.category === 'profile_covers') {
            persistProfileCoverOverride(asset.scopeId, '');
            setProfileCovers((prev) => {
              const next = { ...prev };
              delete next[asset.scopeId];
              return next;
            });
            setAdminAccounts((prev) =>
              prev.map((adm) =>
                adm.id === asset.scopeId ? { ...adm, coverImageUrl: undefined } : adm
              )
            );
            setTeachers((prev) =>
              prev.map((t) => (t.id === asset.scopeId ? { ...t, coverImageUrl: undefined } : t))
            );
            setRegisteredParents((prev) =>
              prev.map((p) => (p.id === asset.scopeId ? { ...p, coverImageUrl: undefined } : p))
            );
          } else if (asset.category === 'profile_photos') {
            setSchools((prev) =>
              prev.map((s) =>
                s.id === asset.scopeId ? { ...s, headTeacherPhotoUrl: undefined } : s
              )
            );
            setTeachers((prev) =>
              prev.map((t) => (t.id === asset.scopeId ? { ...t, photoUrl: undefined } : t))
            );
            setStudents((prev) =>
              prev.map((st) => (st.id === asset.scopeId ? { ...st, photoUrl: undefined } : st))
            );
            setRegisteredParents((prev) =>
              prev.map((p) => (p.id === asset.scopeId ? { ...p, photoUrl: undefined } : p))
            );
            setAdminAccounts((prev) =>
              prev.map((adm) =>
                adm.id === asset.scopeId ? { ...adm, photoUrl: undefined } : adm
              )
            );
            if (
              asset.ownerUid === authenticatedSession?.uid ||
              asset.scopeId === activeParentId ||
              asset.scopeId === 'guardian-1'
            ) {
              setGuardianPhotoUrl(undefined);
              setGuardianProfile((prev) => ({ ...prev, photoUrl: undefined }));
            }
          }
        });
      }
    );

    const unsubParents = subscribeFirestoreParents(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setRegisteredParents((prev) =>
          mergeDomainArraysById(
            prev,
            rows
              .map((r) => mapFirestoreParentToRecord(r as Record<string, unknown>))
              .filter((p): p is ParentAccountRecord => Boolean(p))
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubClasses = subscribeFirestoreClasses(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setClassSections((prev) =>
          mergeDomainArraysById(
            prev,
            rows.map((r) => ({ ...r, id: String(r.id || r.classId) }) as unknown as ClassSectionRoomConfig)
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubSubjects = subscribeFirestoreSubjects(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setAcademicSubjects((prev) =>
          mergeDomainArraysById(
            prev,
            rows.map((r) => ({ ...r, id: String(r.id || r.subjectId) }) as unknown as AcademicSubjectConfig)
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubAcademicYears = subscribeFirestoreAcademicYears(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const years = rows
          .filter((r) => r.recordKind === 'year')
          .map((r) => ({ ...r, id: String(r.id || r.yearId) }) as unknown as AcademicYearRecord);
        const events = rows
          .filter((r) => r.recordKind === 'calendar_event')
          .map((r) => ({ ...r, id: String(r.id || r.yearId) }) as unknown as AcademicCalendarEvent);
        if (years.length > 0) setAcademicYears((prev) => mergeDomainArraysById(prev, years));
        if (events.length > 0) setCalendarEvents((prev) => mergeDomainArraysById(prev, events));
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubTeacherAssign = subscribeFirestoreTeacherAssignments(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const subj = rows
          .filter((r) => r.recordKind === 'subject_assignment')
          .map((r) => ({ ...r, id: String(r.id || r.assignmentId) }) as unknown as TeacherSubjectAssignment);
        const sch = rows
          .filter((r) => r.recordKind === 'school_assignment')
          .map((r) => ({ ...r, id: String(r.id || r.assignmentId) }) as unknown as TeacherSchoolAssignment);
        const att = rows
          .filter((r) => r.recordKind === 'teacher_attendance')
          .map((r) => ({ ...r, id: String(r.id || r.assignmentId) }) as unknown as TeacherAttendanceLog);
        const lvs = rows
          .filter((r) => r.recordKind === 'teacher_leave')
          .map((r) => ({ ...r, id: String(r.id || r.assignmentId) }) as unknown as TeacherLeaveRecord);
        if (subj.length > 0) setTeacherAssignments((prev) => mergeDomainArraysById(prev, subj));
        if (sch.length > 0) setTeacherSchoolAssignments((prev) => mergeDomainArraysById(prev, sch));
        if (att.length > 0) setTeacherAttendance((prev) => mergeDomainArraysById(prev, att));
        if (lvs.length > 0) setTeacherLeaves((prev) => mergeDomainArraysById(prev, lvs));
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubRoutines = subscribeFirestoreRoutines(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const masters = rows
          .filter((r) => r.recordKind === 'master')
          .map((r) => ({ ...r, id: String(r.id || r.routineId) }) as unknown as MasterRoutineRecord);
        const slots = rows
          .filter((r) => r.recordKind === 'slot')
          .map((r) => ({ ...r, id: String(r.id || r.routineId) }) as unknown as RoutineSlot);
        const subs = rows
          .filter((r) => r.recordKind === 'substitute_permission')
          .map((r) => ({ ...r, id: String(r.id || r.routineId) }) as unknown as SubstitutePermissionRecord);
        if (masters.length > 0) setMasterRoutines((prev) => mergeDomainArraysById(prev, masters));
        if (slots.length > 0) setRoutineSlots((prev) => mergeDomainArraysById(prev, slots));
        if (subs.length > 0) setSubstitutePermissions((prev) => mergeDomainArraysById(prev, subs));
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubLessons = subscribeFirestoreLessons(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const dailies = rows
          .filter((r) => r.recordKind === 'daily_lesson')
          .map((r) => ({ ...r, id: String(r.id || r.lessonId) }) as unknown as DailyLessonHomeworkItem);
        const plans = rows
          .filter((r) => r.recordKind === 'lesson_plan')
          .map((r) => ({ ...r, id: String(r.id || r.lessonId) }) as unknown as LessonPlanItem);
        const cws = rows
          .filter((r) => r.recordKind === 'classwork')
          .map((r) => ({ ...r, id: String(r.id || r.lessonId) }) as unknown as ClassworkItem);
        const hws = rows
          .filter((r) => r.recordKind === 'homework')
          .map((r) => ({ ...r, id: String(r.id || r.lessonId) }) as unknown as AssignmentItem);
        if (dailies.length > 0) setDailyLessons((prev) => mergeDomainArraysById(prev, dailies));
        if (plans.length > 0) setLessonPlans((prev) => mergeDomainArraysById(prev, plans));
        if (cws.length > 0) setClassworks((prev) => mergeDomainArraysById(prev, cws));
        if (hws.length > 0) setAssignments((prev) => mergeDomainArraysById(prev, hws));
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubExamRoutines = subscribeFirestoreExamRoutines(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setExamRoutines((prev) =>
          mergeDomainArraysById(
            prev,
            rows.map((r) => ({ ...r, id: String(r.id || r.routineId) }) as unknown as ExamRoutineRecord)
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubAttendance = subscribeFirestoreAttendance(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setAttendanceHistory((prev) =>
          mergeDomainArraysById(
            prev,
            rows.map((r) => ({ ...r, id: String(r.id || r.attendanceId) }) as unknown as StudentAttendanceHistoryEntry)
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubExams = subscribeFirestoreExams(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setExams((prev) =>
          mergeDomainArraysById(
            prev,
            rows
              .filter((r) => typeof r.id === 'string' || typeof r.examId === 'string')
              .map((r) => ({ ...r, id: String(r.id || r.examId) }) as unknown as ExamRecord)
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubResults = subscribeFirestoreResults(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setExams((prev) =>
          prev.map((ex) => {
            const matching = rows.filter((r) => r.examId === ex.id);
            if (matching.length === 0) return ex;
            const nextEntries = [...ex.entries];
            matching.forEach((mr) => {
              const sid = String(mr.studentId || '');
              const subjEn = String(mr.subjectEn || '');
              if (!sid || !subjEn) return;
              const idx = nextEntries.findIndex(
                (en) => en.studentId === sid && en.subjectEn.toLowerCase() === subjEn.toLowerCase()
              );
              const mergedEntry = {
                studentId: sid,
                studentName: String(mr.studentName || ''),
                roll: typeof mr.roll === 'number' ? mr.roll : 1,
                className: String(mr.className || ex.className),
                subjectBn: String(mr.subjectBn || subjEn),
                subjectEn: subjEn,
                written: typeof mr.written === 'number' ? mr.written : 0,
                mcq: typeof mr.mcq === 'number' ? mr.mcq : 0,
                oral: typeof mr.oral === 'number' ? mr.oral : 0,
                continuous: typeof mr.continuous === 'number' ? mr.continuous : 0,
                fullMarks: typeof mr.fullMarks === 'number' ? mr.fullMarks : ex.fullMarks ?? 100,
                passMarks: typeof mr.passMarks === 'number' ? mr.passMarks : 33,
              };
              if (idx >= 0) nextEntries[idx] = { ...nextEntries[idx], ...mergedEntry };
              else nextEntries.push(mergedEntry);
            });
            return { ...ex, entries: nextEntries };
          })
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubResultSubmissions = subscribeFirestoreResultSubmissions(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const subs = rows
          .filter((r) => r.recordKind === 'submission')
          .map((r) => ({ ...r, id: String(r.id || r.submissionId) }) as unknown as SubjectResultSubmission);
        const rules = rows
          .filter((r) => r.recordKind === 'grading_rule')
          .map((r) => ({ ...r, id: String(r.id || r.submissionId) }) as unknown as GradingRuleItem);
        const audits = rows
          .filter((r) => r.recordKind === 'result_audit')
          .map((r) => ({ ...r, id: String(r.id || r.submissionId) }) as unknown as ResultAuditEntry);
        if (subs.length > 0) setSubjectSubmissions((prev) => mergeDomainArraysById(prev, subs));
        if (rules.length > 0) setGradingRules((prev) => mergeDomainArraysById(prev, rules));
        if (audits.length > 0) setResultAuditLogs((prev) => mergeDomainArraysById(prev, audits));
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubResultPublications = subscribeFirestoreResultPublications(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setResultPublications((prev) => {
          const byId = new Map<string, ResultPublicationRecord>();
          prev.forEach((p) => byId.set(p.id, p));
          rows.forEach((r) => {
            const existing = byId.get(r.publicationId);
            byId.set(r.publicationId, {
              id: r.publicationId,
              schoolId: r.schoolId,
              examId: r.examId,
              examTitleBn: r.examTitleBn || existing?.examTitleBn || '',
              examTitleEn: r.examTitleEn || existing?.examTitleEn || '',
              className: r.className || existing?.className || '',
              academicYear: r.academicYear || existing?.academicYear || String(new Date().getFullYear()),
              status: r.status,
              approvedAt: existing?.approvedAt,
              approvedBy: existing?.approvedBy,
              scheduledPublishAt: r.scheduledPublishAt ?? existing?.scheduledPublishAt,
              publishedAt: r.publishedAt ?? existing?.publishedAt,
              publishedBy: r.publishedBy ?? existing?.publishedBy,
              unpublishedAt: existing?.unpublishedAt,
              unpublishedBy: existing?.unpublishedBy,
              currentVersion: r.currentVersion,
              currentVerificationId: r.currentVerificationId ?? existing?.currentVerificationId,
              versions: existing?.versions ?? [],
              updatedAt: r.publishedAt ?? existing?.updatedAt ?? new Date().toISOString(),
            });
          });
          return Array.from(byId.values());
        });
      },
      (err, path) =>
        handleFirestoreListenerError(
          err instanceof Error ? `${path}: ${err.message}` : `${path}: ${String(err)}`
        ),
      fsScope
    );

    const unsubFees = subscribeFirestoreFees(
      (rows) => {
        if (!rows || rows.length === 0) return;
        setFees((prev) =>
          mergeDomainArraysById(
            prev,
            rows.map((r) => ({ ...r, id: String(r.id || r.feeId) }) as unknown as FeeRecord)
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubLeaveRequests = subscribeFirestoreStudentLeaveRequests(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const mapped = rows
          .map((r) => mapFirestoreLeaveToItem(r))
          .filter((x): x is LeaveRequestItem => Boolean(x));
        if (mapped.length > 0) {
          setLeaveRequests((prev) => mergeLeaveRequestsById(prev, mapped));
        }
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubGuardianMessages = subscribeFirestoreGuardianMessages(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const mapped = rows
          .map((r) => mapFirestoreMessageToItem(r))
          .filter((x): x is TeacherMessageItem => Boolean(x));
        if (mapped.length > 0) {
          setMessages((prev) => mergeGuardianMessagesById(prev, mapped));
        }
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubSchoolConfigs = subscribeFirestoreSchoolConfigs(
      (rows) => {
        if (!rows || rows.length === 0) return;
        const setupPatch: Record<string, SchoolSetupConfig> = {};
        const permPatch: Record<string, TeacherSubjectPermissionConfig> = {};
        const schoolSubs: SchoolSubjectRecord[] = [];
        const masterFw: MasterSubjectFrameworkItem[] = [];
        const locks: Array<SubjectYearLockConfig & { id: string }> = [];
        const ops: Array<SchoolDailyOperationsState & { id: string }> = [];
        const hols: HolidayPlanRecord[] = [];
        const proms: PromotionReleaseHistoryEntry[] = [];
        const docs: OfficialDocumentRecord[] = [];
        rows.forEach((rec) => {
          const kind = rec.recordKind;
          const sid = String(rec.schoolId || '');
          const dataRec = (
            rec.payload && typeof rec.payload === 'object' ? rec.payload : rec
          ) as Record<string, unknown>;
          if (kind === 'school_setup' && sid) setupPatch[sid] = dataRec as unknown as SchoolSetupConfig;
          else if (kind === 'teacher_permission' && sid) {
            permPatch[sid] = dataRec as unknown as TeacherSubjectPermissionConfig;
          } else if (kind === 'school_subject') schoolSubs.push(dataRec as unknown as SchoolSubjectRecord);
          else if (kind === 'master_framework') masterFw.push(dataRec as unknown as MasterSubjectFrameworkItem);
          else if (kind === 'subject_lock') {
            const lockItem = dataRec as unknown as SubjectYearLockConfig;
            locks.push({
              ...lockItem,
              id: lockItem.id || `${lockItem.schoolId || sid}__${lockItem.academicYear}`,
            });
          } else if (kind === 'daily_ops') {
            const opsItem = dataRec as unknown as SchoolDailyOperationsState;
            ops.push({
              ...opsItem,
              id: opsItem.id || `${opsItem.schoolId || sid}__${opsItem.dateIso}`,
            });
          } else if (kind === 'holiday') hols.push(dataRec as unknown as HolidayPlanRecord);
          else if (kind === 'promotion') proms.push(dataRec as unknown as PromotionReleaseHistoryEntry);
          else if (kind === 'official_doc') docs.push(dataRec as unknown as OfficialDocumentRecord);
        });
        if (Object.keys(setupPatch).length > 0) {
          setSchoolSetupConfigs((prev) => ({ ...prev, ...setupPatch }));
        }
        if (Object.keys(permPatch).length > 0) {
          setTeacherSubjectPermissions((prev) => ({ ...prev, ...permPatch }));
        }
        if (schoolSubs.length > 0) setSchoolSubjects((prev) => mergeDomainArraysById(prev, schoolSubs));
        if (masterFw.length > 0) setMasterSubjectFramework((prev) => mergeDomainArraysById(prev, masterFw));
        if (locks.length > 0) {
          setSubjectLockConfigs((prev) =>
            mergeDomainArraysById(
              prev.map((c) => ({ ...c, id: c.id || `${c.schoolId}__${c.academicYear}` })),
              locks
            )
          );
        }
        if (ops.length > 0) {
          setDailyOpsList((prev) =>
            mergeDomainArraysById(
              prev.map((d) => ({ ...d, id: d.id || `${d.schoolId}__${d.dateIso}` })),
              ops
            )
          );
        }
        if (hols.length > 0) setHolidayPlans((prev) => mergeDomainArraysById(prev, hols));
        if (proms.length > 0) setPromotionHistory((prev) => mergeDomainArraysById(prev, proms));
        if (docs.length > 0) setOfficialDocuments((prev) => mergeDomainArraysById(prev, docs));
      },
      handleFirestoreListenerError,
      fsScope
    );

    const unsubApplications = subscribeFirestoreApplications(
      (remoteApps) => {
        const mappedApprovalReqs: ApprovalRequest[] = [];
        const mappedTeacherReqs: TeacherChangeRequest[] = [];
        (remoteApps ?? []).forEach((raw) => {
          if (!raw.applicationId || deletedRequestIdsRef.current.has(raw.applicationId)) return;
          if (raw.applicationType === 'teacher') {
            mappedTeacherReqs.push({
              id: raw.applicationId,
              teacherId: raw.targetEntityId,
              teacherCode: raw.targetEntityId,
              teacherNameBn: raw.applicantName,
              schoolId: raw.schoolId || 'GLOBAL',
              schoolNameBn: raw.schoolId || 'School',
              category: 'new_registration',
              titleBn: 'নতুন শিক্ষক নিবন্ধন / অনুমোদন',
              titleEn: 'New Teacher Registration / Approval',
              requestedBy: raw.applicantName,
              currentValue: 'New Applicant',
              proposedValue: raw.details,
              reason: raw.reviewNote || raw.details,
              submittedAt: raw.updatedAtLabel || 'Live Sync',
              status:
                raw.status === 'approved' || raw.status === 'rejected' || raw.status === 'under_review'
                  ? raw.status
                  : 'pending',
            });
          } else if (raw.applicationType === 'school' || raw.applicationType === 'guardian') {
            mappedApprovalReqs.push({
              id: raw.applicationId,
              type: raw.applicationType === 'guardian' ? 'guardian' : 'school',
              typeLabelBn:
                raw.applicationType === 'guardian'
                  ? 'নতুন অভিভাবক (Parent) অনুমোদন'
                  : 'নতুন বিদ্যালয় নিবন্ধন',
              typeLabelEn:
                raw.applicationType === 'guardian'
                  ? 'New Parent Registration'
                  : 'New School Registration',
              applicantName: raw.applicantName,
              schoolName: raw.schoolId,
              schoolId: raw.schoolId || 'global',
              targetEntityId: raw.targetEntityId,
              submittedAt: raw.updatedAtLabel || 'Live Sync',
              status: raw.status,
              priority: 'normal',
              details: raw.details,
            });
          }
        });
        setRequests((prev) =>
          reconcileFirestoreBackedItems(
            prev,
            mappedApprovalReqs,
            isApprovalRequestFirestoreBacked,
            deletedRequestIdsRef.current
          )
        );
        setTeacherRequests((prev) =>
          reconcileFirestoreBackedItems(
            prev,
            mappedTeacherReqs,
            isTeacherRequestFirestoreBacked,
            deletedRequestIdsRef.current
          )
        );
      },
      handleFirestoreListenerError,
      fsScope
    );

    return () => {
      unsubSchools();
      unsubNotices();
      unsubTeachers();
      unsubStudents();
      unsubMediaAssets();
      unsubParents();
      unsubClasses();
      unsubSubjects();
      unsubAcademicYears();
      unsubTeacherAssign();
      unsubRoutines();
      unsubLessons();
      unsubExamRoutines();
      unsubAttendance();
      unsubExams();
      unsubResults();
      unsubResultSubmissions();
      unsubResultPublications();
      unsubFees();
      unsubLeaveRequests();
      unsubGuardianMessages();
      unsubSchoolConfigs();
      unsubApplications();
    };
  }, [
    authStatus,
    authenticatedSession?.uid,
    authenticatedSession?.provider,
    authenticatedSession?.role,
    authenticatedSession?.schoolId,
    setGuardianPhotoUrl,
  ]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setGoogleSigningIn(true);
    try {
      const user = await signInWithFirebaseGoogle();
      if (!user) return;
      const {
        session,
        pendingRoleSelection,
        blockedReasonBn,
        blockedReasonEn,
        lifecycleGate: resolvedGate,
      } = await resolveAndSyncFirebaseUser(user);
      if (resolvedGate && resolvedGate.status !== 'permanently_deleted') {
        clearStoredPortalSession();
        setAuthenticatedSession(null);
        setLifecycleGate(resolvedGate);
        setAuthStatus('unauthenticated');
        setLoginModalOpen(false);
        return;
      }
      if (blockedReasonBn || blockedReasonEn) {
        await signOutFirebase();
        clearStoredPortalSession();
        setAuthenticatedSession(null);
        setAuthStatus('unauthenticated');
        setAuthError(
          b(
            blockedReasonBn || 'আপনার অ্যাকাউন্টটি স্থগিত বা নিষ্ক্রিয় রয়েছে।',
            blockedReasonEn || 'Your account is suspended, rejected, or deactivated.',
            lang
          )
        );
        return;
      }
      if (session) {
        setLifecycleGate(null);
        persistPortalSession(session);
        applyVerifiedSession(session);
        setLoginModalOpen(false);
        void recordFirebaseAuditEvent({
          role: session.role,
          what: 'Firebase Google Sign-In Verified',
          targetName: session.email || session.displayName,
          schoolId: session.schoolId,
        });
        showToast(b('Google অ্যাকাউন্ট দিয়ে নিরাপদে প্রবেশ সম্পন্ন হয়েছে।', 'Signed in securely via Google.', lang));
      } else if (pendingRoleSelection) {
        setLoginModalOpen(false);
        setAuthStatus('unauthenticated');
        setAuthNotice(
          b(
            'Google অ্যাকাউন্ট যাচাই হয়েছে। রোল নির্ধারণের জন্য নিচের পোর্টাল লগইন কার্ড ব্যবহার করুন অথবা সুপার অ্যাডমিনের অনুমোদন নিন।',
            'Google account verified. Use your portal ID below or contact Central Admin to assign your role.',
            lang
          )
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isPopupIssue =
        message.includes('popup-blocked') ||
        message.includes('popup-closed-by-user') ||
        message.includes('cancelled-popup-request');
      setAuthError(
        isPopupIssue
          ? b(
              'Google পপ-আপ বন্ধ বা ব্লক হয়েছে। মোবাইল অ্যাপ বা ব্রাউজারে পপ-আপ অনুমতি দিন অথবা নিচের পোর্টাল আইডি-পাসওয়ার্ড দিয়ে লগইন করুন।',
              'Google sign-in popup was closed or blocked. Allow popups or sign in using your institutional portal ID below.',
              lang
            )
          : b(
              `Google লগইন সম্পন্ন করা যায়নি (${message})। নিচের পোর্টাল আইডি দিয়ে লগইন করতে পারেন।`,
              `Google sign-in could not complete (${message}). You can sign in using your portal credentials below.`,
              lang
            )
      );
    } finally {
      setGoogleSigningIn(false);
    }
  };

  const handleSuperAdminFirebaseSignIn = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; unverifiedEmail?: boolean; message?: string }> => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const user = await signInWithFirebaseEmail(email, password);
      if (!user.emailVerified) {
        try {
          await resendFirebaseVerificationEmail();
        } catch {
          // May already have a recent verification email in flight
        }
        return {
          ok: false,
          unverifiedEmail: true,
          message: b(
            `${user.email ?? email} ঠিকানায় ভেরিফিকেশন লিংক পাঠানো হয়েছে। Gmail ইনবক্স থেকে লিংকে ক্লিক করে "ভেরিফিকেশন যাচাই করুন" বাটনে চাপুন অথবা নিচের Google Sign-In ব্যবহার করুন।`,
            `Verification link sent to ${user.email ?? email}. Click the link in your inbox, then press "Verify & Enter" (or use Google Sign-In below).`,
            lang
          ),
        };
      }

      const resolved = await resolveAndSyncFirebaseUser(user);
      if (resolved.lifecycleGate && resolved.lifecycleGate.status !== 'permanently_deleted') {
        setLifecycleGate(resolved.lifecycleGate);
        return {
          ok: false,
          message: b(
            'অ্যাকাউন্টটি পুনরায় সক্রিয় বা ডিলিট বাতিল করতে পপ-আপ নির্দেশনা অনুসরণ করুন।',
            'Follow the recovery prompt to reactivate or cancel deletion.',
            lang
          ),
        };
      }
      if (resolved.blockedReasonBn || resolved.blockedReasonEn) {
        await signOutFirebase();
        clearStoredPortalSession();
        return {
          ok: false,
          message: b(
            resolved.blockedReasonBn || 'অ্যাকাউন্টটি স্থগিত বা নিষ্ক্রিয় রয়েছে।',
            resolved.blockedReasonEn || 'Account is suspended, rejected, or deactivated.',
            lang
          ),
        };
      }
      if (!resolved.session || !isAuthorizedSuperAdminSession(resolved.session)) {
        await signOutFirebase();
        return {
          ok: false,
          message: b(
            `এই অ্যাকাউন্টটি (${user.email ?? email}) Super Central Admin হিসেবে অনুমোদিত নয়। অনুগ্রহ করে ${BOOT_ADMIN_EMAIL} দিয়ে লগইন করুন।`,
            `This account (${user.email ?? email}) is not authorized as Super Central Admin. Use ${BOOT_ADMIN_EMAIL}.`,
            lang
          ),
        };
      }

      persistPortalSession(resolved.session);
      applyVerifiedSession(resolved.session);
      void recordFirebaseAuditEvent({
        role: 'central_admin',
        what: 'Super Central Admin Sign-In Verified',
        targetName: resolved.session.email || resolved.session.displayName,
      });
      showToast(
        b(
          'Super Central Admin হিসেবে নিরাপদ যাচাই সফল হয়েছে।',
          'Signed in securely as Super Central Admin.',
          lang
        )
      );
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: mapFirebaseAuthErrorMessage(error, lang),
      };
    }
  };

  const handleSuperAdminRecheckVerification = async (): Promise<{ ok: boolean; message?: string }> => {
    try {
      const refreshed = await reloadCurrentFirebaseUser();
      if (!refreshed) {
        return {
          ok: false,
          message: b('পুনরায় Gmail ও পাসওয়ার্ড দিয়ে লগইন করুন।', 'Please sign in again to recheck verification.', lang),
        };
      }
      if (!refreshed.emailVerified) {
        return {
          ok: false,
          message: b(
            'ইমেইল এখনো ভেরিফাইড দেখাচ্ছে না। Gmail-এর লিংকে ক্লিক করার পর আবার চেষ্টা করুন।',
            'Email is still unverified. Click the link in your Gmail inbox first.',
            lang
          ),
        };
      }
      const resolved = await resolveAndSyncFirebaseUser(refreshed);
      if (resolved.lifecycleGate && resolved.lifecycleGate.status !== 'permanently_deleted') {
        setLifecycleGate(resolved.lifecycleGate);
        return { ok: false };
      }
      if (resolved.blockedReasonBn || resolved.blockedReasonEn) {
        await signOutFirebase();
        clearStoredPortalSession();
        return {
          ok: false,
          message: b(
            resolved.blockedReasonBn || 'অ্যাকাউন্টটি স্থগিত বা নিষ্ক্রিয় রয়েছে।',
            resolved.blockedReasonEn || 'Account is suspended, rejected, or deactivated.',
            lang
          ),
        };
      }
      if (!resolved.session || !isAuthorizedSuperAdminSession(resolved.session)) {
        await signOutFirebase();
        return {
          ok: false,
          message: b(
            `এই অ্যাকাউন্টটি Super Central Admin (${BOOT_ADMIN_EMAIL}) নয়।`,
            `This account is not an authorized Super Central Admin (${BOOT_ADMIN_EMAIL}).`,
            lang
          ),
        };
      }
      persistPortalSession(resolved.session);
      applyVerifiedSession(resolved.session);
      void recordFirebaseAuditEvent({
        role: 'central_admin',
        what: 'Super Central Admin Email Verified & Signed In',
        targetName: resolved.session.email || resolved.session.displayName,
      });
      showToast(b('সুপার সেন্ট্রাল অ্যাডমিন যাচাই সফল হয়েছে।', 'Super Central Admin verified and signed in.', lang));
      return { ok: true };
    } catch (error) {
      return { ok: false, message: mapFirebaseAuthErrorMessage(error, lang) };
    }
  };

  const handleSuperAdminResendVerification = async (): Promise<{ ok: boolean; message?: string }> => {
    try {
      await resendFirebaseVerificationEmail();
      return {
        ok: true,
        message: b(
          'নতুন ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।',
          'Verification email resent. Check your inbox and spam folder.',
          lang
        ),
      };
    } catch (error) {
      return { ok: false, message: mapFirebaseAuthErrorMessage(error, lang) };
    }
  };

  const completePortalLoginSession = useCallback(
    (payload: {
      role: Role;
      displayName: string;
      email?: string;
      schoolId?: string;
      teacherId?: string;
      studentId?: string;
      parentId?: string;
      guardianMobile?: string;
      linkedStudentIds?: string[];
    }) => {
      if (payload.linkedStudentIds && payload.linkedStudentIds.length > 0) {
        setLinkedChildIds(payload.linkedStudentIds);
      }
      if (payload.parentId) {
        setActiveParentId(payload.parentId);
      }
      if (payload.studentId && payload.role === 'guardian') {
        setSelectedChildId(payload.studentId);
      }
      if (payload.role === 'teacher' && payload.teacherId) {
        setActiveTeacherPortalId(payload.teacherId);
        if (payload.schoolId) setActiveTeacherSchoolId(payload.schoolId);
      }
      if (payload.role === 'school_admin' && payload.schoolId) {
        setActiveSchoolAdminSchoolId(payload.schoolId);
        setAuthenticatedSchoolLockId(payload.schoolId);
      } else if (payload.role === 'central_admin') {
        setAuthenticatedSchoolLockId(null);
      }

      const nextSession: AuthenticatedSession = {
        uid:
          payload.parentId ||
          payload.teacherId ||
          payload.studentId ||
          payload.schoolId ||
          payload.guardianMobile ||
          `portal-${payload.role}`,
        role: payload.role,
        displayName: payload.displayName,
        email: payload.email,
        provider: 'institutional_portal',
        schoolId: payload.schoolId,
        teacherId: payload.teacherId,
        parentId: payload.parentId,
        studentId: payload.studentId,
        guardianMobile: payload.guardianMobile,
        signedInAtIso: new Date().toISOString(),
      };
      persistPortalSession(nextSession);
      applyVerifiedSession(nextSession);
      const currentFirebaseEmail = (auth.currentUser?.email ?? '').trim().toLowerCase();
      const targetPortalEmail = (payload.email ?? '').trim().toLowerCase();
      if (
        auth.currentUser &&
        (!auth.currentUser.emailVerified || !targetPortalEmail || currentFirebaseEmail !== targetPortalEmail)
      ) {
        void signOutFirebase();
      }
      showToast(b('পোর্টালে সফলভাবে প্রবেশ করেছেন।', 'Signed in to portal.', lang));
    },
    [applyVerifiedSession, lang]
  );

  const handleUnifiedLoginSubmit = async (
    identifier: string,
    passwordInput: string
  ): Promise<{ ok: boolean; message?: string; needsLegacyActivation?: boolean }> => {
    setAuthError(null);
    setAuthNotice(null);

    const throttle = checkLoginThrottle(identifier);
    if (!throttle.allowed) {
      return {
        ok: false,
        message: b(
          throttle.errorBn ?? 'অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।',
          throttle.errorEn ?? 'Please wait before trying again.',
          lang
        ),
      };
    }

    const completeFirebaseEmailSignIn = async (
      email: string
    ): Promise<{ ok: boolean; message?: string; needsLegacyActivation?: boolean }> => {
      try {
        const user = await signInWithFirebaseEmail(email, passwordInput);
        await user.reload().catch(() => {});
        if (!user.emailVerified) {
          let resent = false;
          try {
            await resendFirebaseVerificationEmail();
            resent = true;
          } catch {
            // ignore rate-limit / duplicate recent send
          }
          setEmailAuthPrefill(user.email ?? email);
          setEmailAuthInitialTab('signin');
          setEmailAuthModalOpen(true);
          return {
            ok: false,
            message: b(
              resent
                ? 'আপনার Gmail এখনো যাচাইকৃত নয়। ইনবক্স/Spam-এ ভেরিফিকেশন লিংক পাঠানো হয়েছে — লিংকে ক্লিক করে পপ-আপ থেকে "যাচাই পরীক্ষা করুন" চাপুন।'
                : 'আপনার Gmail এখনো যাচাইকৃত নয়। ইনবক্স/Spam থেকে ভেরিফিকেশন লিংকে ক্লিক করুন অথবা অ্যাকাউন্ট পপ-আপ থেকে পুনরায় পাঠান।',
              resent
                ? 'Your Gmail is not verified yet. A fresh verification link was sent — click it in your Inbox/Spam, then verify in the prompt.'
                : 'Your Gmail is not verified yet. Click the verification link in your Inbox/Spam or resend from the prompt.',
              lang
            ),
          };
        }

        const resolved = await resolveAndSyncFirebaseUser(user);
        if (resolved.lifecycleGate && resolved.lifecycleGate.status !== 'permanently_deleted') {
          setLifecycleGate(resolved.lifecycleGate);
          return {
            ok: false,
            message: b(
              'আপনার অ্যাকাউন্ট পুনরুদ্ধার করতে পপ-আপ থেকে সক্রিয় বা ডিলিট বাতিল করুন।',
              'Use the recovery dialog to reactivate or cancel account deletion.',
              lang
            ),
          };
        }
        if (resolved.blockedReasonBn || resolved.blockedReasonEn) {
          await signOutFirebase();
          clearStoredPortalSession();
          return {
            ok: false,
            message: b(
              resolved.blockedReasonBn || 'আপনার অ্যাকাউন্টটি স্থগিত বা নিষ্ক্রিয় রয়েছে।',
              resolved.blockedReasonEn || 'Your account is suspended, rejected, or deactivated.',
              lang
            ),
          };
        }
        if (!resolved.session) {
          await signOutFirebase();
          clearStoredPortalSession();
          return {
            ok: false,
            message: b(
              'এই অ্যাকাউন্টের জন্য এখনো পোর্টাল রোল বা অ্যাডমিন অনুমোদন সক্রিয় হয়নি।',
              'No portal role or Admin approval is active yet for this account.',
              lang
            ),
          };
        }
        clearLoginThrottle(identifier);
        persistPortalSession(resolved.session);
        applyVerifiedSession(resolved.session);
        void recordFirebaseAuditEvent({
          role: resolved.session.role,
          what: 'Unified Firebase Email Sign-In Verified',
          targetName: resolved.session.email || resolved.session.displayName,
          schoolId: resolved.session.schoolId,
        });
        showToast(b('সফলভাবে লগইন সম্পন্ন হয়েছে।', 'Signed in successfully.', lang));
        return { ok: true };
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: string }).code ?? '')
            : '';
        const cleanEmail = email.trim().toLowerCase();
        const hasUnlinkedLegacyEntity =
          (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
          (schools.some(
            (s) => (s.email || '').trim().toLowerCase() === cleanEmail && !s.ownerUid
          ) ||
            teachers.some(
              (t) => (t.email || '').trim().toLowerCase() === cleanEmail && !t.ownerUid
            ) ||
            registeredParents.some(
              (p) => (p.email || '').trim().toLowerCase() === cleanEmail && !p.ownerUid
            ));
        if (hasUnlinkedLegacyEntity) {
          return {
            ok: false,
            needsLegacyActivation: true,
            message: b(
              'এই অনুমোদিত অ্যাকাউন্টটির Firebase Auth প্রোফাইল এখনো অ্যাক্টিভেট হয়নি অথবা পাসওয়ার্ড সিঙ্ক প্রয়োজন। নিচের "Activate Account" থেকে অ্যাক্টিভেট করুন।',
              'This record does not have an activated Firebase Auth account yet. Use "Activate Account" below to link your Gmail & password.',
              lang
            ),
          };
        }
        recordFailedLoginAttempt(identifier);
        return { ok: false, message: mapFirebaseAuthErrorMessage(err, lang) };
      }
    };

    try {
      const resp = await fetch(resolveApiUrl('/api/portal/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password: passwordInput }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        kind?: 'firebase_email' | 'portal_authenticated';
        email?: string;
        portalToken?: string;
        warningDefaultPassword?: boolean;
        errorCode?: string;
        errorBn?: string;
        errorEn?: string;
        lifecycleGate?: FirebaseLifecycleGateInfo;
        session?: {
          role: Role;
          displayName: string;
          email?: string;
          schoolId?: string;
          teacherId?: string;
          studentId?: string;
          parentId?: string;
          guardianMobile?: string;
          linkedStudentIds?: string[];
        };
      };

      if (!resp.ok || !data.ok) {
        if (
          data.errorCode === 'LIFECYCLE_RECOVERY_REQUIRED' &&
          data.lifecycleGate &&
          data.lifecycleGate.status !== 'permanently_deleted'
        ) {
          setPendingPortalRecoveryCreds({ identifier, password: passwordInput });
          setLifecycleGate(data.lifecycleGate);
          return {
            ok: false,
            message: b(
              data.errorBn ?? 'আপনার অ্যাকাউন্টটি পুনরায় সক্রিয় বা ডিলিট বাতিল করতে হবে।',
              data.errorEn ?? 'Your account requires reactivation or deletion cancellation.',
              lang
            ),
          };
        }
        if (shouldBypassLocalBlockForEmailLogin(identifier, data.errorCode, data.errorEn ?? data.errorBn)) {
          return completeFirebaseEmailSignIn(identifier.trim().toLowerCase());
        }
        if (
          data.errorCode === 'ACCOUNT_BLOCKED' &&
          /pending|approval|অপেক্ষায়/i.test(`${data.errorEn ?? ''} ${data.errorBn ?? ''}`) &&
          !/suspended|deactivated|rejected|archived/i.test(`${data.errorEn ?? ''} ${data.errorBn ?? ''}`)
        ) {
          const localPendingMatch = findRecoveryTargetByIdentifier({
            identifier,
            schools,
            teachers,
            parents: registeredParents,
            admins: authenticatedSession?.role === 'central_admin' ? adminAccounts : [],
          });
          if (localPendingMatch.hasEmail && localPendingMatch.email) {
            return completeFirebaseEmailSignIn(localPendingMatch.email);
          }
        }
        if (resp.status === 403 || data.errorCode === 'STUDENT_LOGIN_DISABLED' || data.errorCode === 'ACCOUNT_BLOCKED') {
          return {
            ok: false,
            message: b(
              data.errorBn ?? 'শিক্ষার্থীর জন্য আলাদা লগইন ব্যবস্থা নেই।',
              data.errorEn ?? 'Separate Student login is disabled.',
              lang
            ),
          };
        }
        const shouldFallbackToClientOrFirebase =
          resp.status === 404 ||
          data.errorCode === 'NOT_FOUND_LOCALLY';
        if (!shouldFallbackToClientOrFirebase) {
          const nextThrottle = recordFailedLoginAttempt(identifier);
          return {
            ok: false,
            message: !nextThrottle.allowed
              ? b(nextThrottle.errorBn ?? data.errorBn ?? '', nextThrottle.errorEn ?? data.errorEn ?? '', lang)
              : b(
                  data.errorBn ?? 'লগইন তথ্য বা পাসওয়ার্ড সঠিক নয়।',
                  data.errorEn ?? 'Invalid credentials or password.',
                  lang
                ),
          };
        }
      }

      if (resp.ok && data.ok && data.kind === 'firebase_email' && data.email) {
        return completeFirebaseEmailSignIn(data.email);
      }

      if (resp.ok && data.ok && data.kind === 'portal_authenticated' && data.session && data.portalToken) {
        clearLoginThrottle(identifier);
        savePortalApiToken(data.portalToken);
        completePortalLoginSession({
          role: data.session.role,
          displayName: data.session.displayName,
          email: data.session.email || data.email,
          schoolId: data.session.schoolId,
          teacherId: data.session.teacherId,
          studentId: data.session.studentId,
          parentId: data.session.parentId,
          guardianMobile: data.session.guardianMobile,
          linkedStudentIds: data.session.linkedStudentIds,
        });
        if (data.warningDefaultPassword || isDefaultFactoryPortalPassword(passwordInput)) {
          window.setTimeout(() => {
            showToast(
              b(
                'নিরাপত্তা পরামর্শ: আপনি ডিফল্ট পাসওয়ার্ড ব্যবহার করছেন — অনুগ্রহ করে দ্রুত নতুন পাসওয়ার্ড সেট করুন।',
                'Security tip: You signed in with a default password — please update it for safety.',
                lang
              )
            );
          }, 900);
        }
        return { ok: true };
      }
    } catch {
      // Network unreachable / offline: fall back gracefully to local / Firebase Auth check below
    }

    const outcome = resolveUnifiedPortalLogin({
      identifier,
      password: passwordInput,
      schools,
      teachers,
      students,
      parents: registeredParents,
      passwordOverrides: portalPasswordOverrides,
    });

    if (outcome.kind === 'portal_authenticated') {
      clearLoginThrottle(identifier);
      completePortalLoginSession({
        role: outcome.role,
        displayName: outcome.displayName,
        schoolId: outcome.schoolId,
        teacherId: outcome.teacherId,
        studentId: outcome.studentId,
        parentId: outcome.parentId,
        guardianMobile: outcome.guardianMobile,
        linkedStudentIds: outcome.linkedStudentIds,
      });
      if (isDefaultFactoryPortalPassword(passwordInput)) {
        window.setTimeout(() => {
          showToast(
            b(
              'নিরাপত্তা পরামর্শ: আপনি ডিফল্ট পাসওয়ার্ড ব্যবহার করছেন — অনুগ্রহ করে দ্রুত নতুন পাসওয়ার্ড সেট করুন।',
              'Security tip: You signed in with a default password — please update it for safety.',
              lang
            )
          );
        }, 900);
      }
      return { ok: true };
    }

    if (outcome.kind === 'firebase_email') {
      return completeFirebaseEmailSignIn(outcome.email);
    }

    if (shouldBypassLocalBlockForEmailLogin(identifier, undefined, outcome.errorEn)) {
      return completeFirebaseEmailSignIn(identifier.trim().toLowerCase());
    }

    if (
      /pending|approval/i.test(outcome.errorEn) &&
      !/suspended|deactivated|rejected|archived|student/i.test(outcome.errorEn)
    ) {
      const localPendingMatch = findRecoveryTargetByIdentifier({
        identifier,
        schools,
        teachers,
        parents: registeredParents,
        admins: authenticatedSession?.role === 'central_admin' ? adminAccounts : [],
      });
      if (localPendingMatch.hasEmail && localPendingMatch.email) {
        return completeFirebaseEmailSignIn(localPendingMatch.email);
      }
    }

    const isUnmatchedNonEmail =
      !identifier.includes('@') && /not found|পাওয়া যায়নি|matched/i.test(`${outcome.errorEn} ${outcome.errorBn}`);
    const nextThrottle = recordFailedLoginAttempt(identifier);
    const baseMsg = !nextThrottle.allowed
      ? b(nextThrottle.errorBn ?? outcome.errorBn, nextThrottle.errorEn ?? outcome.errorEn, lang)
      : b(outcome.errorBn, outcome.errorEn, lang);
    return {
      ok: false,
      message:
        isUnmatchedNonEmail && nextThrottle.allowed
          ? `${baseMsg} ${b(
              'নতুন ব্রাউজার বা মোবাইল APK থেকে সরাসরি আপনার নিবন্ধিত Gmail (@) ও পাসওয়ার্ড দিয়ে লগইন করুন।',
              'On a new browser or mobile APK, sign in directly with your registered Gmail (@) and password.',
              lang
            )}`
          : baseMsg,
    };
  };

  const handleChangePasswordSubmit = async (
    identifier: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; message: string }> => {
    const cleanId = identifier.trim();
    const outcome = resolveUnifiedPortalLogin({
      identifier: cleanId,
      password: currentPassword,
      schools,
      teachers,
      students,
      parents: registeredParents,
      passwordOverrides: portalPasswordOverrides,
    });

    if (outcome.kind === 'firebase_email' || (outcome.kind !== 'portal_authenticated' && cleanId.includes('@'))) {
      try {
        await changeFirebaseUserPassword(cleanId, currentPassword, newPassword);
        return {
          ok: true,
          message: b(
            'অ্যাকাউন্টের পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
            'Account password updated! Sign in with your new password.',
            lang
          ),
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthErrorMessage(err, lang) };
      }
    }

    const localTargetId =
      outcome.kind === 'portal_authenticated'
        ? outcome.role === 'school_admin'
          ? outcome.schoolId || cleanId
          : outcome.role === 'teacher'
            ? outcome.teacherId || cleanId
            : outcome.parentId || outcome.guardianMobile || cleanId
        : undefined;

    try {
      const resp = await fetch(resolveApiUrl('/api/portal/change-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: cleanId,
          currentPassword,
          newPassword,
          ...(outcome.kind === 'portal_authenticated'
            ? {
                role: outcome.role,
                accountId: localTargetId,
              }
            : {}),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        role?: 'school_admin' | 'teacher' | 'guardian';
        accountId?: string;
        errorBn?: string;
        errorEn?: string;
      };
      if (!resp.ok || !data.ok) {
        return {
          ok: false,
          message: b(
            data.errorBn ?? 'বর্তমান পাসওয়ার্ড বা ইউজার আইডি সঠিক নয়।',
            data.errorEn ?? 'Current password or account ID is incorrect.',
            lang
          ),
        };
      }

      const resolvedRole = data.role ?? (outcome.kind === 'portal_authenticated' ? outcome.role : 'guardian');
      const resolvedId = data.accountId ?? localTargetId ?? cleanId;
      const hashedSecret = hashPortalSecret(newPassword);
      if (resolvedRole === 'school_admin' || resolvedRole === 'teacher' || resolvedRole === 'guardian') {
        const key = buildPasswordOverrideKey(resolvedRole, resolvedId);
        const nextOverrides = { ...portalPasswordOverrides, [key]: hashedSecret };
        setPortalPasswordOverrides(nextOverrides);
        try {
          window.localStorage.setItem('psms_portal_password_overrides_v1', JSON.stringify(nextOverrides));
        } catch {
          // ignore storage error
        }
        if (resolvedRole === 'school_admin') {
          setSchools((prev) =>
            prev.map((sc) => (sc.id === resolvedId ? { ...sc, loginPassword: hashedSecret } : sc))
          );
        } else if (resolvedRole === 'guardian') {
          setRegisteredParents((prev) =>
            prev.map((p) => (p.id === resolvedId ? { ...p, password: hashedSecret } : p))
          );
        }
      }
      return {
        ok: true,
        message: b(
          'পাসওয়ার্ড সফলভাবে পরিবর্তন ও ডাটাবেজে সংরক্ষিত হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
          'Password changed & saved! You can now sign in with your new password.',
          lang
        ),
      };
    } catch {
      // Offline fallback only when server unreachable
      if (outcome.kind === 'portal_authenticated' && localTargetId) {
        const key = buildPasswordOverrideKey(
          outcome.role as 'school_admin' | 'teacher' | 'guardian',
          localTargetId
        );
        const hashedSecret = hashPortalSecret(newPassword);
        const nextOverrides = { ...portalPasswordOverrides, [key]: hashedSecret };
        setPortalPasswordOverrides(nextOverrides);
        try {
          window.localStorage.setItem('psms_portal_password_overrides_v1', JSON.stringify(nextOverrides));
        } catch {
          // ignore storage error
        }
        if (outcome.role === 'school_admin' && outcome.schoolId) {
          setSchools((prev) =>
            prev.map((sc) => (sc.id === outcome.schoolId ? { ...sc, loginPassword: hashedSecret } : sc))
          );
        } else if (outcome.role === 'guardian' && outcome.parentId) {
          setRegisteredParents((prev) =>
            prev.map((p) => (p.id === outcome.parentId ? { ...p, password: hashedSecret } : p))
          );
        }
        return {
          ok: true,
          message: b(
            'পাসওয়ার্ড লোকালি আপডেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
            'Password updated locally! Sign in with your new password.',
            lang
          ),
        };
      }
      return {
        ok: false,
        message: b(
          outcome.kind === 'error' && outcome.errorBn ? outcome.errorBn : 'সার্ভারে সংযোগ করা যায়নি।',
          outcome.kind === 'error' && outcome.errorEn ? outcome.errorEn : 'Unable to reach server.',
          lang
        ),
      };
    }
  };

  const handleForgotPasswordSubmit = async (
    identifier: string
  ): Promise<{ ok: boolean; message: string }> => {
    const cleanId = identifier.trim();
    if (!cleanId) {
      return {
        ok: false,
        message: b(
          'পাসওয়ার্ড পুনরুদ্ধারের জন্য ইমেইল, স্কুল কোড, শিক্ষক আইডি বা মোবাইল নম্বর লিখুন।',
          'Enter your email, School Code, Teacher ID, or mobile number.',
          lang
        ),
      };
    }

    const localMatch = findRecoveryTargetByIdentifier({
      identifier: cleanId,
      schools,
      teachers,
      parents: registeredParents,
      admins: authenticatedSession?.role === 'central_admin' ? adminAccounts : [],
    });

    try {
      const resp = await fetch(resolveApiUrl('/api/portal/recovery-lookup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId }),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        emailSent?: boolean;
        found?: boolean;
        hasEmail?: boolean;
        maskedEmail?: string;
        needsLegacyActivation?: boolean;
        errorBn?: string;
        errorEn?: string;
      } | null;

      if (json && resp.ok && json.ok && json.emailSent) {
        const hint = json.maskedEmail || cleanId;
        return {
          ok: true,
          message: b(
            `${hint} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স ও Spam ফোল্ডার পরীক্ষা করুন।`,
            `Password reset link sent to ${hint}. Please check your Inbox and Spam folder.`,
            lang
          ),
        };
      }

      if (json && json.ok === false && resp.status !== 503 && resp.status !== 502) {
        // If server didn't have local match yet (or wasn't synced), try client-known email if available
        if (!json.found && localMatch.hasEmail && localMatch.email && !cleanId.includes('@')) {
          try {
            await sendFirebasePasswordReset(localMatch.email);
            const hint = localMatch.maskedEmail || localMatch.email;
            return {
              ok: true,
              message: b(
                `${hint} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স ও Spam ফোল্ডার পরীক্ষা করুন।`,
                `Password reset link sent to ${hint}. Please check your Inbox and Spam folder.`,
                lang
              ),
            };
          } catch (err) {
            return { ok: false, message: mapFirebaseAuthErrorMessage(err, lang) };
          }
        }
        return {
          ok: false,
          message: b(
            json.errorBn ?? 'পাসওয়ার্ড রিসেট লিংক পাঠানো যায়নি।',
            json.errorEn ?? 'Could not send password reset link.',
            lang
          ),
        };
      }
    } catch {
      // Server unreachable / native APK offline mode: fall through to client Firebase Auth lookup
    }

    const fallbackEmail = (localMatch.email || (cleanId.includes('@') && cleanId.includes('.') ? cleanId : '')).trim();
    if (fallbackEmail) {
      try {
        await sendFirebasePasswordReset(fallbackEmail);
        const hint = localMatch.maskedEmail || fallbackEmail;
        return {
          ok: true,
          message: b(
            `${hint} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স ও Spam ফোল্ডার দেখুন।`,
            `Password reset link sent to ${hint}. Please check your Inbox and Spam folder.`,
            lang
          ),
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthErrorMessage(err, lang) };
      }
    }

    if (localMatch.found && !localMatch.hasEmail) {
      return {
        ok: false,
        message: b(
          `আইডি (${cleanId}) এর সাথে কোনো Gmail যুক্ত নেই। নিচের "Activate Account" থেকে Gmail ও পাসওয়ার্ড যুক্ত করুন অথবা আপনার বিদ্যালয়/কেন্দ্রীয় অ্যাডমিনের সাথে যোগাযোগ করুন।`,
          `No Gmail is linked to ${cleanId}. Use "Activate Account" below to link a Gmail & password, or contact your School/Central Admin.`,
          lang
        ),
      };
    }

    return {
      ok: false,
      message: b(
        `প্রদত্ত আইডি বা ইমেইল (${cleanId}) দিয়ে কোনো নিবন্ধিত অ্যাকাউন্ট পাওয়া যায়নি।`,
        `No registered account found for ${cleanId}.`,
        lang
      ),
    };
  };

  const handleLogout = async () => {
    if (auth.currentUser?.emailVerified && authenticatedSession) {
      try {
        await Promise.allSettled([
          saveRtdbAccountSnapshot({
            role: authenticatedSession.role,
            displayName: authenticatedSession.displayName,
            email: authenticatedSession.email,
            schoolId: authenticatedSession.schoolId,
            language: lang,
            themePreference: systemSettings.appearance.themePreference,
            settingsJson: JSON.stringify(systemSettings),
          }),
          saveCloudAppBackup({
            role: authenticatedSession.role,
            language: lang,
            themePreference: systemSettings.appearance.themePreference,
            schoolCount: schools.length,
            teacherCount: teachers.length,
            studentCount: students.length,
            settingsVersion: systemSettings.version,
            note: `Auto-saved on sign-out (${authenticatedSession.role})`,
            backupSettings: {
              appearance: {
                themePreference: systemSettings.appearance.themePreference,
                fontSize: systemSettings.appearance.fontSize,
                layoutDensity: systemSettings.appearance.density,
              },
              regional: systemSettings.regional,
              security: {
                twoFactorEnabled: systemSettings.security.twoFactorEnabled,
                otpVerificationRequired: systemSettings.security.otpVerificationRequired,
                loginAlerts: systemSettings.security.loginAlerts,
                autoLogoutMinutes: systemSettings.security.autoLogoutMinutes,
              },
              notifications: systemSettings.notifications as unknown as Record<string, boolean>,
            },
          }),
        ]);
      } catch {
        // Non-blocking snapshot save before sign-out
      }
    }
    clearPortalApiToken();
    clearStoredPortalSession();
    resetInstallBannerOnLogout();
    try {
      await signOutFirebase();
    } catch {
      // ensure local session always terminates
    }
    setAuthenticatedSession(null);
    setAuthenticatedSchoolLockId(null);
    setAdminAccounts([]);
    setOnboardingProgress(null);
    setWelcomeGuideOpen(false);
    setTourActive(false);
    setAuthStatus('unauthenticated');
    setActiveTab('dashboard');
    setSearchQuery('');
    setMobileSidebarOpen(false);
    setLoginModalOpen(false);
    setAuthError(null);
    setAuthNotice(null);
    const preservedPendingCount = filterQueueByScope(
      offlineSyncQueueRef.current,
      activeSchoolScopeKey,
      authenticatedSession?.role
    ).length;
    showToast(
      preservedPendingCount > 0
        ? b(
            `লগআউট সম্পন্ন। ${preservedPendingCount}টি অসিঙ্কড অফলাইন পরিবর্তন এই ডিভাইসে নিরাপদে সংরক্ষিত আছে।`,
            `Signed out. ${preservedPendingCount} unsynced offline change(s) are safely preserved on this device.`,
            lang
          )
        : b('সফলভাবে লগআউট সম্পন্ন হয়েছে।', 'Signed out successfully.', lang)
    );
  };

  const persistOnboardingState = useCallback(
    (next: OnboardingProgressRecord) => {
      setOnboardingProgress(next);
      try {
        window.localStorage.setItem(getOnboardingStorageKey(next.userId), JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (auth.currentUser?.uid === next.userId) {
        void saveUserOnboardingToFirestore(next);
      }
      void authorizedApiFetch('/api/account/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {});
    },
    []
  );

  useEffect(() => {
    if (authStatus !== 'authenticated' || !authenticatedSession) {
      setOnboardingProgress(null);
      setWelcomeGuideOpen(false);
      setTourActive(false);
      return;
    }
    const uid = authenticatedSession.uid;
    const userRole = authenticatedSession.role;
    let active = true;

    let initialLocal: OnboardingProgressRecord | null = null;
    try {
      const raw = window.localStorage.getItem(getOnboardingStorageKey(uid));
      if (raw) {
        initialLocal = sanitizeOnboardingProgress(JSON.parse(raw), uid, userRole);
      }
    } catch {
      initialLocal = null;
    }

    const baseProgress = initialLocal ?? createDefaultOnboardingProgress(uid, userRole);
    setOnboardingProgress(baseProgress);

    const hydrateRemote = async () => {
      let merged = baseProgress;
      const [fsProgress, apiProgress] = await Promise.all([
        auth.currentUser?.uid === uid
          ? loadUserOnboardingFromFirestore(uid, userRole).catch(() => null)
          : Promise.resolve(null),
        authorizedApiFetch('/api/account/onboarding')
          .then(async (r) => {
            if (!r.ok) return null;
            const json = (await r.json().catch(() => null)) as {
              ok?: boolean;
              progress?: OnboardingProgressRecord;
            } | null;
            return json?.ok && json.progress
              ? sanitizeOnboardingProgress(json.progress, uid, userRole)
              : null;
          })
          .catch(() => null),
      ]);

      for (const candidate of [fsProgress, apiProgress]) {
        if (!candidate) continue;
        const candidateScore =
          (candidate.onboardingCompleted ? 1000 : 0) +
          (candidate.hideFutureIntroduction ? 500 : 0) +
          (candidate.tutorialSkipped ? 100 : 0) +
          candidate.completedTutorials.length;
        const mergedScore =
          (merged.onboardingCompleted ? 1000 : 0) +
          (merged.hideFutureIntroduction ? 500 : 0) +
          (merged.tutorialSkipped ? 100 : 0) +
          merged.completedTutorials.length;
        if (candidateScore >= mergedScore) {
          merged = {
            ...candidate,
            seenUpdateIds: Array.from(
              new Set([...merged.seenUpdateIds, ...candidate.seenUpdateIds])
            ),
          };
        }
      }

      if (!active) return;
      setOnboardingProgress(merged);
      try {
        window.localStorage.setItem(getOnboardingStorageKey(uid), JSON.stringify(merged));
      } catch {
        // ignore storage error
      }
      if (shouldShowFirstLoginWelcome(merged, isAutostartUrl)) {
        setWelcomeGuideOpen(true);
      }
    };

    void hydrateRemote();
    return () => {
      active = false;
    };
  }, [authStatus, authenticatedSession?.uid, authenticatedSession?.role, isAutostartUrl]);

  const handleLogoutRef = useRef(handleLogout);
  handleLogoutRef.current = handleLogout;

  useEffect(() => {
    if (authStatus !== 'authenticated' || typeof window === 'undefined') return;
    const rawMinutes = Number(systemSettings.security.autoLogoutMinutes);
    const timeoutMinutes = Number.isFinite(rawMinutes) && rawMinutes >= 5 ? Math.min(240, rawMinutes) : 30;
    const timeoutMs = timeoutMinutes * 60 * 1000;
    const warningLeadMs = 60 * 1000;

    let idleTimerId: number | null = null;
    let warnTimerId: number | null = null;
    let lastActivityAt = Date.now();

    const clearTimers = () => {
      if (idleTimerId !== null) window.clearTimeout(idleTimerId);
      if (warnTimerId !== null) window.clearTimeout(warnTimerId);
    };

    const scheduleTimers = () => {
      clearTimers();
      if (timeoutMs > warningLeadMs) {
        warnTimerId = window.setTimeout(() => {
          setToastMsg(
            b(
              'নিরাপত্তার কারণে নিষ্ক্রিয় থাকায় ১ মিনিটের মধ্যে স্বয়ংক্রিয় লগআউট হবে।',
              'Inactivity timeout: signing out automatically in 1 minute.',
              lang
            )
          );
        }, timeoutMs - warningLeadMs);
      }
      idleTimerId = window.setTimeout(() => {
        void handleLogoutRef.current().then(() => {
          setAuthNotice(
            b(
              `নিরাপত্তার জন্য ${timeoutMinutes} মিনিট নিষ্ক্রিয় থাকায় আপনার সেশন স্বয়ংক্রিয়ভাবে লগআউট করা হয়েছে।`,
              `Your session timed out automatically after ${timeoutMinutes} minutes of inactivity.`,
              lang
            )
          );
        });
      }, timeoutMs);
    };

    const onActivity = () => {
      const now = Date.now();
      if (now - lastActivityAt < 5000) return;
      lastActivityAt = now;
      scheduleTimers();
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'mousemove',
      'scroll',
      'touchstart',
    ];
    events.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    scheduleTimers();

    return () => {
      clearTimers();
      events.forEach((evt) => window.removeEventListener(evt, onActivity));
    };
  }, [authStatus, systemSettings.security.autoLogoutMinutes, lang]);

  const handleRoleChange = (newRole: Role) => {
    if (!canAccessRoleDashboard(authenticatedSession, newRole)) {
      showToast(
        b(
          'অননুমোদিত রোল পরিবর্তন ব্লক করা হয়েছে — শুধুমাত্র আপনার লগইনকৃত রোলের ড্যাশবোর্ড অনুমোদিত।',
          'Unauthorized role switch blocked — you can only view your authenticated role dashboard.',
          lang
        )
      );
      return;
    }
    setRole(newRole);
    setActiveTab('dashboard');
    setSearchQuery('');
  };

  const openProfilePhotoEditorForRole = (targetRole: Role = role) => {
    if (targetRole === 'central_admin') {
      setCropModalState({
        open: true,
        mode: 'profile',
        entityType: 'central_admin',
        entityId: activeCentralAdmin?.id ?? 'adm-1',
        titleBn: b('কেন্দ্রীয় অ্যাডমিন প্রোফাইল ছবি', 'Central Admin Profile Photo', lang),
        currentUrl: resolveGenderAwareAvatar({
          photoUrl: activeCentralAdmin?.photoUrl,
          gender: activeCentralAdmin?.gender,
          role: 'central_admin',
        }),
      });
      return;
    }
    if (targetRole === 'school_admin') {
      if (!schoolAdminOwnSchool) return;
      setCropModalState({
        open: true,
        mode: 'profile',
        entityType: 'school_admin',
        entityId: schoolAdminOwnSchool.id,
        titleBn: `${schoolAdminOwnSchool.headTeacher} — প্রোফাইল ছবি`,
        currentUrl: resolveGenderAwareAvatar({
          photoUrl: schoolAdminOwnSchool.headTeacherPhotoUrl,
          gender: schoolAdminOwnSchool.headTeacherGender,
          role: 'school_admin',
        }),
      });
      return;
    }
    if (targetRole === 'teacher') {
      if (!activeTeacherRecord) return;
      setCropModalState({
        open: true,
        mode: 'profile',
        entityType: 'teacher',
        entityId: activeTeacherRecord.id,
        titleBn: `${activeTeacherRecord.nameBn} — শিক্ষক প্রোফাইল ছবি`,
        currentUrl: resolveGenderAwareAvatar({
          photoUrl: activeTeacherRecord.photoUrl,
          gender: activeTeacherRecord.gender,
          role: 'teacher',
        }),
      });
      return;
    }
    setCropModalState({
      open: true,
      mode: 'profile',
      entityType: 'guardian',
      entityId: activeParentRecord?.id ?? 'guardian-1',
      titleBn: b('অভিভাবক (Parent) প্রোফাইল ছবি', 'Parent Profile Photo', lang),
      currentUrl: resolveGenderAwareAvatar({
        photoUrl: activeParentRecord?.photoUrl ?? guardianPhotoUrl,
        gender: activeParentRecord?.gender,
        role: 'guardian',
      }),
    });
  };

  const openStudentPhotoEditor = (stu: StudentRecord) => {
    setCropModalState({
      open: true,
      mode: 'profile',
      entityType: 'student',
      entityId: stu.id,
      titleBn: `${stu.nameBn} — শিক্ষার্থী ছবি ক্রপ ও আপলোড`,
      currentUrl:
        stu.photoUrl ??
        getSuggestedAvatarsByGender(stu.gender === 'Female' ? 'Female' : stu.gender === 'Male' ? 'Male' : 'Other')[0]?.dataUrl,
    });
  };

  const openTeacherPhotoEditor = (teacher: TeacherRecord) => {
    setCropModalState({
      open: true,
      mode: 'profile',
      entityType: 'teacher',
      entityId: teacher.id,
      titleBn: `${teacher.nameBn} — শিক্ষক ছবি ক্রপ ও আপলোড`,
      currentUrl: resolveGenderAwareAvatar({
        photoUrl: teacher.photoUrl,
        gender: teacher.gender,
        role: 'teacher',
      }),
    });
  };

  const openBannerCropEditor = (school: SchoolRecord) => {
    setCropModalState({
      open: true,
      mode: 'banner',
      entityType: 'school_cover',
      entityId: school.id,
      titleBn: `${school.nameBn} — ড্যাশবোর্ড কভার / ব্যানার`,
      currentUrl: school.coverImageUrl ?? RECOMMENDED_SCHOOL_COVERS[0]?.url,
    });
  };

  const handleUpdateSchoolCover = (schoolId: string, coverUrl: string) => {
    const prevSchool = schools.find((s) => s.id === schoolId);
    persistSchoolCoverOverride(schoolId, coverUrl);
    const updatedSchool = prevSchool ? { ...prevSchool, coverImageUrl: coverUrl } : null;
    setSchools((prev) =>
      prev.map((s) => (s.id === schoolId ? { ...s, coverImageUrl: coverUrl } : s))
    );
    if (updatedSchool) {
      void persistMutation({
        collection: 'schools',
        action: 'upsert',
        item: updatedSchool as unknown as Record<string, unknown>,
        schoolId: updatedSchool.id,
        firestoreSync: () => syncSchoolToFirestore(updatedSchool),
        successToast: b(
          'বিদ্যালয়ের কভার ছবি সংরক্ষিত হয়েছে — অ্যাডমিন, শিক্ষক ও অভিভাবক ড্যাশবোর্ডে প্রদর্শিত হচ্ছে।',
          'School cover saved & updated across Admin, Teacher & Parent dashboards.',
          lang
        ),
        onRollback: () => {
          if (prevSchool) {
            if (prevSchool.coverImageUrl) persistSchoolCoverOverride(schoolId, prevSchool.coverImageUrl);
            setSchools((prev) => prev.map((s) => (s.id === schoolId ? prevSchool : s)));
          }
        },
      });
    }
  };

  const handleSaveCroppedImage = (dataUrl: string) => {
    if (!cropModalState) return;
    const { entityType, entityId } = cropModalState;
    const persistResolvedEntity = (resolvedUrl: string, showSuccessToast = false) => {
      if (entityType === 'central_admin') {
        const target = adminAccounts.find((a) => a.id === entityId);
        if (target) {
          const updated = { ...target, photoUrl: resolvedUrl };
          void persistMutation({
            collection: 'adminAccounts',
            action: 'upsert',
            item: updated as unknown as Record<string, unknown>,
            ...(showSuccessToast
              ? { successToast: b('প্রোফাইল ছবি ডাটাবেজে সংরক্ষিত হয়েছে।', 'Profile photo saved to database.', lang) }
              : {}),
          });
        }
      } else if (entityType === 'school_admin') {
        const target = schools.find((s) => s.id === entityId);
        if (target) {
          const updated = { ...target, headTeacherPhotoUrl: resolvedUrl };
          void persistMutation({
            collection: 'schools',
            action: 'upsert',
            item: updated as unknown as Record<string, unknown>,
            schoolId: updated.id,
            firestoreSync: () => syncSchoolToFirestore(updated),
            ...(showSuccessToast
              ? { successToast: b('প্রোফাইল ছবি ডাটাবেজে সংরক্ষিত হয়েছে।', 'Profile photo saved to database.', lang) }
              : {}),
          });
        }
      } else if (entityType === 'school_cover') {
        const target = schools.find((s) => s.id === entityId);
        if (target) {
          const updated = { ...target, coverImageUrl: resolvedUrl };
          void persistMutation({
            collection: 'schools',
            action: 'upsert',
            item: updated as unknown as Record<string, unknown>,
            schoolId: updated.id,
            firestoreSync: () => syncSchoolToFirestore(updated),
          });
        }
      } else if (entityType === 'teacher') {
        const target = teachers.find((t) => t.id === entityId);
        if (target) {
          const updated = { ...target, photoUrl: resolvedUrl };
          void persistMutation({
            collection: 'teachers',
            action: 'upsert',
            item: updated as unknown as Record<string, unknown>,
            schoolId: updated.schoolId,
            firestoreSync: () => syncTeacherToFirestore(updated),
            ...(showSuccessToast
              ? { successToast: b('শিক্ষকের প্রোফাইল ছবি সংরক্ষিত হয়েছে।', 'Teacher photo saved.', lang) }
              : {}),
          });
        }
      } else if (entityType === 'student') {
        const target = students.find((s) => s.id === entityId);
        if (target) {
          const updated = { ...target, photoUrl: resolvedUrl };
          void persistMutation({
            collection: 'students',
            action: 'upsert',
            item: updated as unknown as Record<string, unknown>,
            schoolId: updated.schoolId,
            firestoreSync: () => syncStudentToFirestore(updated),
            ...(showSuccessToast
              ? { successToast: b('শিক্ষার্থীর ছবি সংরক্ষিত হয়েছে।', 'Student photo saved.', lang) }
              : {}),
          });
        }
      } else if (entityType === 'guardian') {
        const target = registeredParents.find((p) => p.id === entityId || p.id === activeParentId);
        if (target) {
          const updated = { ...target, photoUrl: resolvedUrl };
          void persistMutation({
            collection: 'parents',
            action: 'upsert',
            item: updated as unknown as Record<string, unknown>,
            firestoreSync: () => syncParentToFirestore(updated),
            ...(showSuccessToast
              ? { successToast: b('অভিভাবকের ছবি সংরক্ষিত হয়েছে।', 'Parent photo saved.', lang) }
              : {}),
          });
        }
      }
    };

    const applyMediaUrl = (resolvedUrl: string) => {
      if (entityType === 'central_admin') {
        setAdminAccounts((prev) =>
          prev.map((a) => (a.id === entityId ? { ...a, photoUrl: resolvedUrl } : a))
        );
      } else if (entityType === 'school_admin') {
        setSchools((prev) =>
          prev.map((s) => (s.id === entityId ? { ...s, headTeacherPhotoUrl: resolvedUrl } : s))
        );
      } else if (entityType === 'school_cover') {
        persistSchoolCoverOverride(entityId, resolvedUrl);
        setSchools((prev) =>
          prev.map((s) => (s.id === entityId ? { ...s, coverImageUrl: resolvedUrl } : s))
        );
      } else if (entityType === 'teacher') {
        setTeachers((prev) =>
          prev.map((t) => (t.id === entityId ? { ...t, photoUrl: resolvedUrl } : t))
        );
      } else if (entityType === 'student') {
        setStudents((prev) =>
          prev.map((s) => (s.id === entityId ? { ...s, photoUrl: resolvedUrl } : s))
        );
      } else if (entityType === 'guardian') {
        setGuardianPhotoUrl(resolvedUrl);
        setRegisteredParents((prev) =>
          prev.map((p) => (p.id === entityId || p.id === activeParentId ? { ...p, photoUrl: resolvedUrl } : p))
        );
      }
    };

    if (entityType === 'school_cover') {
      handleUpdateSchoolCover(entityId, dataUrl);
    } else {
      applyMediaUrl(dataUrl);
      if (!auth.currentUser?.emailVerified) {
        persistResolvedEntity(dataUrl, true);
      }
    }
    setCropModalState(null);

    if (auth.currentUser?.emailVerified) {
      const storageScopeId = entityId || auth.currentUser.uid;
      const entitySchoolId =
        entityType === 'school_cover' || entityType === 'school_admin'
          ? entityId
          : entityType === 'teacher'
            ? teachers.find((t) => t.id === entityId)?.schoolId ?? authenticatedSession?.schoolId
            : entityType === 'student'
              ? students.find((s) => s.id === entityId)?.schoolId ?? authenticatedSession?.schoolId
              : authenticatedSession?.schoolId;

      if (/^https:\/\//i.test(dataUrl.trim())) {
        void saveExternalUrlAsset({
          url: dataUrl.trim(),
          category: entityType === 'school_cover' ? 'school_covers' : 'profile_photos',
          scopeId: storageScopeId,
          schoolId: entitySchoolId,
          requireImage: true,
        }).then((linkRes) => {
          const finalUrl = linkRes.ok && linkRes.url ? linkRes.url : dataUrl.trim();
          applyMediaUrl(finalUrl);
          persistResolvedEntity(finalUrl, entityType !== 'school_cover');
        });
        return;
      }

      void uploadDataUrlToStorage({
        dataUrl,
        category: entityType === 'school_cover' ? 'school_covers' : 'profile_photos',
        scopeId: storageScopeId,
        schoolId: entitySchoolId,
      }).then((uploadRes) => {
        if (uploadRes.ok && uploadRes.url) {
          applyMediaUrl(uploadRes.url);
          if (uploadRes.storedIn === 'local_spark_cache' && !isOffline) {
            setRtdbSyncStatus('error');
            showToast(
              b(
                uploadRes.errorBn || 'ছবি ক্লাউডে সিঙ্ক হয়নি — অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
                uploadRes.errorEn || 'Image saved locally only; cloud sync failed.',
                lang
              )
            );
          } else {
            persistResolvedEntity(uploadRes.url, entityType !== 'school_cover');
            void recordActivityLogInFirestore({
              actorRole: role,
              actionType: 'SPARK_MEDIA_VAULT_UPLOAD',
              targetType: 'storage',
              targetId: storageScopeId,
              schoolId: entitySchoolId,
              summary: `Saved ${entityType} media (${uploadRes.storedIn}, ${uploadRes.path ?? ''})`,
            });
          }
        } else if (!uploadRes.ok) {
          setRtdbSyncStatus('error');
          showToast(
            b(
              uploadRes.errorBn || 'প্রোফাইল ছবি আপলোড ব্যর্থ হয়েছে।',
              uploadRes.errorEn || 'Profile image upload failed.',
              lang
            )
          );
        }
      });
    }
  };

  const handleRemovePhoto = () => {
    if (!cropModalState) return;
    const { entityType, entityId } = cropModalState;
    if (entityType === 'central_admin') {
      const target = adminAccounts.find((a) => a.id === entityId);
      setAdminAccounts((prev) =>
        prev.map((a) => (a.id === entityId ? { ...a, photoUrl: undefined } : a))
      );
      if (target) {
        void persistMutation({
          collection: 'adminAccounts',
          action: 'upsert',
          item: { ...target, photoUrl: undefined } as unknown as Record<string, unknown>,
          successToast: b('ডিফল্ট ছবিতে রিসেট ও সংরক্ষিত হয়েছে।', 'Reset to default photo.', lang),
        });
      }
    } else if (entityType === 'school_admin') {
      const target = schools.find((s) => s.id === entityId);
      setSchools((prev) =>
        prev.map((s) => (s.id === entityId ? { ...s, headTeacherPhotoUrl: undefined } : s))
      );
      if (target) {
        const updated = { ...target, headTeacherPhotoUrl: undefined };
        void persistMutation({
          collection: 'schools',
          action: 'upsert',
          item: updated as unknown as Record<string, unknown>,
          schoolId: updated.id,
          firestoreSync: () => syncSchoolToFirestore(updated),
          successToast: b('ডিফল্ট ছবিতে রিসেট ও সংরক্ষিত হয়েছে।', 'Reset to default photo.', lang),
        });
      }
    } else if (entityType === 'school_cover') {
      handleUpdateSchoolCover(entityId, RECOMMENDED_SCHOOL_COVERS[0].url);
      setCropModalState(null);
      return;
    } else if (entityType === 'teacher') {
      const target = teachers.find((t) => t.id === entityId);
      setTeachers((prev) =>
        prev.map((t) => (t.id === entityId ? { ...t, photoUrl: undefined } : t))
      );
      if (target) {
        const updated = { ...target, photoUrl: undefined };
        void persistMutation({
          collection: 'teachers',
          action: 'upsert',
          item: updated as unknown as Record<string, unknown>,
          schoolId: updated.schoolId,
          firestoreSync: () => syncTeacherToFirestore(updated),
          successToast: b('ডিফল্ট ছবিতে রিসেট ও সংরক্ষিত হয়েছে।', 'Reset to default photo.', lang),
        });
      }
    } else if (entityType === 'student') {
      const target = students.find((s) => s.id === entityId);
      setStudents((prev) =>
        prev.map((s) => (s.id === entityId ? { ...s, photoUrl: undefined } : s))
      );
      if (target) {
        const updated = { ...target, photoUrl: undefined };
        void persistMutation({
          collection: 'students',
          action: 'upsert',
          item: updated as unknown as Record<string, unknown>,
          schoolId: updated.schoolId,
          firestoreSync: () => syncStudentToFirestore(updated),
          successToast: b('ডিফল্ট ছবিতে রিসেট ও সংরক্ষিত হয়েছে।', 'Reset to default photo.', lang),
        });
      }
    } else if (entityType === 'guardian') {
      const target = registeredParents.find((p) => p.id === entityId || p.id === activeParentId);
      setGuardianPhotoUrl(undefined);
      setRegisteredParents((prev) =>
        prev.map((p) => (p.id === entityId || p.id === activeParentId ? { ...p, photoUrl: undefined } : p))
      );
      if (target) {
        const updated = { ...target, photoUrl: undefined };
        void persistMutation({
          collection: 'parents',
          action: 'upsert',
          item: updated as unknown as Record<string, unknown>,
          firestoreSync: () => syncParentToFirestore(updated),
          successToast: b('ডিফল্ট ছবিতে রিসেট ও সংরক্ষিত হয়েছে।', 'Reset to default photo.', lang),
        });
      }
    }
    setCropModalState(null);
  };

  const handleToggleOffline = () => {
    if (isOffline) {
      setIsOffline(false);
      if (offlineSyncQueueRef.current.length === 0) {
        showToast(b('অনলাইন সিঙ্ক পুনরায় সক্রিয় হয়েছে।', 'Online mode restored.', lang));
      }
    } else {
      setIsOffline(true);
      showToast(b('অফলাইন কিউ সক্রিয় হয়েছে। পরিবর্তনগুলো সংরক্ষিত থাকবে।', 'Offline Queue enabled. Changes saved locally.', lang));
    }
  };

  // Strict RBAC-Scoped Datasets
  const schoolAdminOwnSchool = useMemo(
    () =>
      schools.find((s) => s.id === activeSchoolAdminSchoolId) ??
      (role === 'school_admin' ? undefined : schools[0]),
    [schools, activeSchoolAdminSchoolId, role]
  );

  const schoolAdminStudents = useMemo(
    () =>
      schoolAdminOwnSchool
        ? students.filter((st) =>
            canAccessStudentData('school_admin', schoolAdminOwnSchool.id, [], st.id, st.schoolId)
          )
        : [],
    [students, schoolAdminOwnSchool]
  );

  const schoolAdminTeachers = useMemo(
    () =>
      schoolAdminOwnSchool
        ? teachers.filter((t) => canAccessSchoolData('school_admin', schoolAdminOwnSchool.id, t.schoolId))
        : [],
    [teachers, schoolAdminOwnSchool]
  );

  const schoolAdminStudentRequests = useMemo(
    () =>
      schoolAdminOwnSchool
        ? studentRequests.filter(
            (r) =>
              r.schoolId === schoolAdminOwnSchool.id ||
              r.targetSchoolId === schoolAdminOwnSchool.id
          )
        : [],
    [studentRequests, schoolAdminOwnSchool]
  );

  const schoolAdminFees = useMemo(() => {
    if (!schoolAdminOwnSchool) return [];
    const stuIds = new Set(schoolAdminStudents.map((s) => s.id));
    return fees.filter(
      (f) =>
        (f.schoolId && f.schoolId === schoolAdminOwnSchool.id) ||
        (!f.schoolId && stuIds.has(f.studentId))
    );
  }, [fees, schoolAdminOwnSchool, schoolAdminStudents]);

  const schoolAdminAuditLogs = useMemo(
    () =>
      schoolAdminOwnSchool
        ? auditLogs.filter(
            (l) => !l.schoolId || canAccessSchoolData('school_admin', schoolAdminOwnSchool.id, l.schoolId)
          )
        : [],
    [auditLogs, schoolAdminOwnSchool]
  );

  const activeParentRecord = useMemo(
    () =>
      registeredParents.find((p) => p.id === activeParentId) ??
      (guardianProfile.phone
        ? registeredParents.find((p) => p.mobile === guardianProfile.phone)
        : undefined),
    [registeredParents, activeParentId, guardianProfile.phone]
  );

  const guardianChildren = useMemo(
    () =>
      students.filter((st) =>
        canAccessStudentData('guardian', null, linkedChildIds, st.id, st.schoolId)
      ),
    [students, linkedChildIds]
  );

  const activeGuardianChild =
    guardianChildren.find((c) => c.id === selectedChildId) ?? guardianChildren[0];

  const activeTeacherRecord = useMemo(
    () =>
      teachers.find((t) => t.id === activeTeacherPortalId) ??
      (role === 'teacher' ? undefined : teachers[0]),
    [teachers, activeTeacherPortalId, role]
  );

  const teacherWorkspaceContext = useMemo(
    () =>
      activeTeacherRecord
        ? filterTeacherWorkspaceBySchoolAssignment(
            activeTeacherRecord.id,
            teacherSchoolAssignments,
            activeTeacherSchoolId
          )
        : {
            activeAssignment: undefined,
            approvedSchools: [],
            scopedSchoolId: activeTeacherSchoolId,
          },
    [activeTeacherRecord, teacherSchoolAssignments, activeTeacherSchoolId]
  );

  const teacherScopedSchoolId = teacherWorkspaceContext.scopedSchoolId;
  const teacherActiveSchool = useMemo(
    () =>
      teacherScopedSchoolId
        ? schools.find((s) => s.id === teacherScopedSchoolId)
        : undefined,
    [schools, teacherScopedSchoolId]
  );

  const schoolAdminRoutineSlots = useMemo(
    () =>
      schoolAdminOwnSchool
        ? routineSlots.filter((r) => !r.schoolId || r.schoolId === schoolAdminOwnSchool.id)
        : [],
    [routineSlots, schoolAdminOwnSchool]
  );
  const schoolAdminExams = useMemo(
    () =>
      schoolAdminOwnSchool
        ? getVisibleExamsForRole(exams, { role: 'school_admin', schoolId: schoolAdminOwnSchool.id })
        : [],
    [exams, schoolAdminOwnSchool]
  );
  const teacherRoutineSlots = useMemo(
    () =>
      teacherScopedSchoolId
        ? routineSlots.filter((r) => !r.schoolId || r.schoolId === teacherScopedSchoolId)
        : [],
    [routineSlots, teacherScopedSchoolId]
  );
  const teacherExams = useMemo(
    () =>
      teacherScopedSchoolId
        ? getVisibleExamsForRole(exams, { role: 'teacher', schoolId: teacherScopedSchoolId })
        : [],
    [exams, teacherScopedSchoolId]
  );
  const teacherScopedStudents = useMemo(
    () =>
      teacherScopedSchoolId
        ? students.filter((s) => s.schoolId === teacherScopedSchoolId)
        : [],
    [students, teacherScopedSchoolId]
  );
  const guardianRoutineSlots = useMemo(
    () =>
      activeGuardianChild
        ? routineSlots.filter((r) => !r.schoolId || r.schoolId === activeGuardianChild.schoolId)
        : [],
    [routineSlots, activeGuardianChild]
  );
  const guardianExams = useMemo(
    () =>
      getVisibleExamsForRole(exams, {
        role: 'guardian',
        schoolId: activeGuardianChild?.schoolId,
        studentClass: activeGuardianChild?.className,
      }),
    [exams, activeGuardianChild?.schoolId, activeGuardianChild?.className]
  );

  const globalSearchResults = useMemo(() => {
    const scopedStudents =
      role === 'central_admin'
        ? students
        : role === 'school_admin'
          ? schoolAdminStudents
          : role === 'teacher'
            ? teacherScopedStudents
            : role === 'guardian' && activeGuardianChild
              ? guardianChildren
              : [];
    const scopedSlots =
      role === 'central_admin'
        ? routineSlots
        : role === 'school_admin'
          ? schoolAdminRoutineSlots
          : role === 'teacher'
            ? teacherRoutineSlots
            : guardianRoutineSlots;
    const scopedExams =
      role === 'central_admin'
        ? exams
        : role === 'school_admin'
          ? schoolAdminExams
          : role === 'teacher'
            ? teacherExams
            : guardianExams;
    const targetSchoolId =
      role === 'school_admin'
        ? schoolAdminOwnSchool?.id
        : role === 'teacher'
          ? activeTeacherRecord?.schoolId
          : role === 'guardian'
            ? activeGuardianChild?.schoolId
            : undefined;
    const scopedLessons = targetSchoolId
      ? dailyLessons.filter((l) => l.schoolId === targetSchoolId)
      : dailyLessons;
    const scopedTeacherAssignments =
      role === 'teacher' && activeTeacherRecord
        ? teacherAssignments.filter((ta) => ta.teacherId === activeTeacherRecord.id)
        : teacherAssignments;

    return buildGlobalAcademicSearchResults(searchQuery, {
      role,
      students: scopedStudents,
      teacherAssignments: scopedTeacherAssignments,
      routineSlots: scopedSlots,
      dailyLessons: scopedLessons,
      exams: scopedExams,
      assignments,
    });
  }, [
    searchQuery,
    role,
    students,
    schoolAdminStudents,
    teacherScopedStudents,
    activeTeacherRecord,
    activeGuardianChild,
    guardianChildren,
    routineSlots,
    schoolAdminRoutineSlots,
    teacherRoutineSlots,
    guardianRoutineSlots,
    exams,
    schoolAdminExams,
    teacherExams,
    guardianExams,
    schoolAdminOwnSchool?.id,
    dailyLessons,
    teacherAssignments,
    assignments,
  ]);

  const handleSelectGlobalSearchResult = (item: GlobalAcademicSearchResult) => {
    if (item.studentId && (role === 'central_admin' || role === 'school_admin')) {
      const targetStu = students.find((s) => s.id === item.studentId);
      if (targetStu) setInspectedStudent(targetStu);
    }
    if (item.targetModule) {
      setExternalAcademicModule(item.targetModule);
      setRecentModules((prev) => [item.targetModule!, ...prev.filter((m) => m !== item.targetModule)].slice(0, 6));
    }
    if (item.targetRoleTab) {
      setActiveTab(item.targetRoleTab);
    }
    setCentralNavVersion((v) => v + 1);
    setSearchQuery('');
  };

  const pendingTeacherCount = useMemo(() => {
    if (role === 'school_admin') {
      const sid = schoolAdminOwnSchool?.id;
      if (!sid) return 0;
      const pendingInSchool = teachers.filter(
        (t) => t.schoolId === sid && (t.status === 'pending' || t.status === 'under_review')
      ).length;
      const pendingReqs = teacherRequests.filter(
        (r) => r.schoolId === sid && (r.status === 'pending' || r.status === 'under_review')
      ).length;
      const pendingJoins = teacherSchoolAssignments.filter(
        (a) => a.schoolId === sid && a.approvalStatus === 'pending'
      ).length;
      return pendingInSchool + pendingReqs + pendingJoins;
    }
    return (
      teachers.filter((t) => t.status === 'pending' || t.status === 'under_review').length +
      teacherRequests.filter((r) => r.status === 'pending' || r.status === 'under_review').length +
      teacherSchoolAssignments.filter((a) => a.approvalStatus === 'pending').length
    );
  }, [role, schoolAdminOwnSchool?.id, teachers, teacherRequests, teacherSchoolAssignments]);

  // Central Admin Handlers
  const handleRegisterSchool = async (
    newSchool: SchoolRecord
  ): Promise<PortalRegistrationOutcome> => {
    const check = canPerformActionUnderSettings(systemSettings, 'new_school_registration');
    if (!check.allowed) {
      const msg = b(
        check.reasonBn ?? 'নতুন বিদ্যালয় নিবন্ধন বন্ধ রয়েছে।',
        check.reasonEn ?? 'School registration is paused.',
        lang
      );
      showToast(msg);
      return { ok: false, error: msg };
    }

    const cleanEmail = (newSchool.email || '').trim().toLowerCase();
    const cleanAdminUser = (newSchool.adminUsername || '').trim().toLowerCase();
    const duplicateLocalSchool = schools.find(
      (s) =>
        (cleanEmail && (s.email || '').trim().toLowerCase() === cleanEmail) ||
        (cleanAdminUser && (s.adminUsername || '').trim().toLowerCase() === cleanAdminUser)
    );
    if (duplicateLocalSchool) {
      const errMsg = b(
        'এই ইমেইল বা অ্যাডমিন ইউজারনেম দিয়ে ইতিমধ্যেই একটি বিদ্যালয় নিবন্ধিত আছে।',
        'A school with this email or admin username is already registered.',
        lang
      );
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }

    const newSchoolReq: ApprovalRequest = {
      id: `REQ-SCH-${newSchool.id}`,
      type: 'school',
      typeLabelBn:
        newSchool.addressSource === 'MANUAL'
          ? 'নতুন বিদ্যালয় (Manual Address)'
          : `নতুন বিদ্যালয় (${newSchool.registrationMethod})`,
      typeLabelEn:
        newSchool.addressSource === 'MANUAL'
          ? 'New School (Manual Address)'
          : `New School (${newSchool.registrationMethod})`,
      applicantName: newSchool.nameBn,
      schoolName: `${newSchool.code} • ${newSchool.district}`,
      schoolId: newSchool.id,
      targetEntityId: newSchool.id,
      schoolType: newSchool.schoolType,
      addressSource: newSchool.addressSource,
      submittedAt: 'এইমাত্র',
      status: 'pending',
      priority: newSchool.addressSource === 'MANUAL' ? 'urgent' : 'normal',
      details:
        newSchool.addressSource === 'MANUAL'
          ? `Manual address entered (${newSchool.division}, ${newSchool.district}, ${newSchool.upazila}). Verification required.`
          : `School Type: ${newSchool.schoolType}. Documents: ${newSchool.documents.join(', ')}`,
    };

    let assignedOwnerUid = newSchool.ownerUid;
    let verificationEmailSent: boolean | undefined;
    let verificationErrorMessage: string | undefined;
    let firebaseSaved = false;

    if (
      newSchool.email &&
      newSchool.loginPassword &&
      !isSaltedPortalSecretHash(newSchool.loginPassword)
    ) {
      const atomicRes = await registerPortalAccountAtomic({
        email: newSchool.email,
        password: newSchool.loginPassword,
        displayName: newSchool.headTeacher || newSchool.nameEn || newSchool.nameBn,
        phone: newSchool.mobile,
        username: newSchool.adminUsername,
        uniqueIdCode: newSchool.code,
        requestedRole: 'school_admin',
        schoolId: newSchool.id,
        entityCollection: 'schools',
        entityDocId: newSchool.id,
        entityPayload: buildFirestoreSchoolPayload(
          { ...newSchool, status: 'pending' },
          'pending'
        ) as unknown as Record<string, unknown>,
        applicationId: newSchoolReq.id,
        applicationPayload: {
          applicationType: 'school',
          schoolId: newSchool.id,
          applicantName: newSchool.headTeacher || newSchool.nameEn || newSchool.nameBn,
          targetEntityId: newSchool.id,
          details: `${newSchool.nameBn} (${newSchool.code})`,
        },
      });
      if (!atomicRes.ok) {
        const errMsg = mapFirebaseAuthErrorMessage(
          { code: atomicRes.errorCode, message: atomicRes.errorMessage },
          lang
        );
        showToast(errMsg);
        return { ok: false, error: errMsg };
      }
      assignedOwnerUid = atomicRes.uid;
      verificationEmailSent = atomicRes.verificationEmailSent;
      verificationErrorMessage = atomicRes.verificationErrorMessage;
      firebaseSaved = true;
    }

    const schoolWithUid: SchoolRecord = assignedOwnerUid
      ? { ...newSchool, ownerUid: assignedOwnerUid }
      : newSchool;

    setSchools((prev) => [schoolWithUid, ...prev]);
    setRequests((prev) => [newSchoolReq, ...prev]);
    setRtdbSyncStatus('syncing');
    setRtdbSyncTick((v) => v + 1);

    try {
      const resp = await authorizedApiFetch('/api/portal/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityType: 'school', payload: schoolWithUid }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        entity?: SchoolRecord;
        errorBn?: string;
        errorEn?: string;
      };
      if (!resp.ok || !data.ok) {
        const mirrorUnavailable = isMirrorUnavailableResponse(resp);
        if (!firebaseSaved && auth.currentUser?.emailVerified && mirrorUnavailable) {
          const [fsSchoolRes, fsAppRes] = await Promise.all([
            syncSchoolToFirestore(schoolWithUid),
            submitApplicationToFirestore(newSchoolReq, 'school_admin'),
          ]);
          if (fsSchoolRes.ok && fsAppRes.ok) {
            setRtdbSyncStatus('synced');
            setRtdbSyncTick((v) => v + 1);
            appendAuditLog({
              who:
                schoolWithUid.registrationMethod === 'MANUAL'
                  ? `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`
                  : `${schoolWithUid.headTeacher} (Online Applicant)`,
              role: 'central_admin',
              what: `নতুন বিদ্যালয় নিবন্ধন (${schoolWithUid.registrationMethod} · ${schoolWithUid.schoolType})`,
              targetName: `${schoolWithUid.nameBn} (${schoolWithUid.code})`,
              schoolId: schoolWithUid.id,
              requestId: `REG-${schoolWithUid.code}`,
              oldValue: 'None',
              newValue: `${schoolWithUid.status} (${schoolWithUid.addressSource})`,
            });
            showToast(
              b(
                `${schoolWithUid.nameBn} সরাসরি ক্লাউড Firestore-এ নিবন্ধিত হয়েছে।`,
                `${schoolWithUid.nameEn} saved directly to Cloud Firestore.`,
                lang
              )
            );
            return {
              ok: true,
              verificationEmailSent,
              verificationErrorMessage,
              verificationEmail: cleanEmail || undefined,
            };
          }
          setSchools((prev) => prev.filter((s) => s.id !== schoolWithUid.id));
          setRequests((prev) => prev.filter((r) => r.id !== newSchoolReq.id));
          setRtdbSyncStatus('error');
          setRtdbSyncTick((v) => v + 1);
          const fsErrMsg = mapFirebaseAuthErrorMessage(
            (!fsSchoolRes.ok ? fsSchoolRes.errorMessage : fsAppRes.errorMessage) ||
              'Cloud Firestore save failed.',
            lang
          );
          showToast(fsErrMsg);
          return { ok: false, error: fsErrMsg };
        }
        if (firebaseSaved && resp.status !== 409) {
          setRtdbSyncStatus('synced');
          setRtdbSyncTick((v) => v + 1);
          showToast(
            b(
              `${schoolWithUid.nameBn} Firebase-এ নিবন্ধিত হয়েছে।`,
              `${schoolWithUid.nameEn} saved to Firebase.`,
              lang
            )
          );
          return {
            ok: true,
            verificationEmailSent,
            verificationErrorMessage,
            verificationEmail: cleanEmail || undefined,
          };
        }
        setSchools((prev) => prev.filter((s) => s.id !== schoolWithUid.id));
        setRequests((prev) => prev.filter((r) => r.id !== newSchoolReq.id));
        setRtdbSyncStatus('error');
        setRtdbSyncTick((v) => v + 1);
        const errMsg = b(
          data.errorBn ?? 'বিদ্যালয় নিবন্ধন সার্ভারে সংরক্ষণ করা যায়নি।',
          data.errorEn ?? 'School registration failed on server.',
          lang
        );
        showToast(errMsg);
        return { ok: false, error: errMsg };
      }

      const savedSchool = data.entity ? { ...schoolWithUid, ...data.entity } : schoolWithUid;
      setSchools((prev) => prev.map((s) => (s.id === schoolWithUid.id ? savedSchool : s)));
      if (auth.currentUser?.emailVerified) {
        await Promise.allSettled([
          syncSchoolToFirestore(savedSchool),
          submitApplicationToFirestore(newSchoolReq, 'school_admin'),
        ]);
      }
      setRtdbSyncStatus('synced');
      setRtdbSyncTick((v) => v + 1);

      appendAuditLog({
        who:
          savedSchool.registrationMethod === 'MANUAL'
            ? `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`
            : `${savedSchool.headTeacher} (Online Applicant)`,
        role: 'central_admin',
        what: `নতুন বিদ্যালয় নিবন্ধন (${savedSchool.registrationMethod} · ${savedSchool.schoolType})`,
        targetName: `${savedSchool.nameBn} (${savedSchool.code})`,
        schoolId: savedSchool.id,
        requestId: `REG-${savedSchool.code}`,
        oldValue: 'None',
        newValue: `${savedSchool.status} (${savedSchool.addressSource})`,
      });
      showToast(
        b(
          `${savedSchool.nameBn} সফলভাবে ডাটাবেজে নিবন্ধিত হয়েছে (Status: ${savedSchool.status})।`,
          `${savedSchool.nameEn} registered and persisted (Status: ${savedSchool.status}).`,
          lang
        )
      );
      return {
        ok: true,
        verificationEmailSent,
        verificationErrorMessage,
        verificationEmail: cleanEmail || undefined,
      };
    } catch {
      if (!firebaseSaved && auth.currentUser?.emailVerified) {
        const [fsSchoolRes, fsAppRes] = await Promise.all([
          syncSchoolToFirestore(schoolWithUid),
          submitApplicationToFirestore(newSchoolReq, 'school_admin'),
        ]);
        if (fsSchoolRes.ok && fsAppRes.ok) {
          setRtdbSyncStatus('synced');
          setRtdbSyncTick((v) => v + 1);
          appendAuditLog({
            who:
              schoolWithUid.registrationMethod === 'MANUAL'
                ? `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`
                : `${schoolWithUid.headTeacher} (Online Applicant)`,
            role: 'central_admin',
            what: `নতুন বিদ্যালয় নিবন্ধন (${schoolWithUid.registrationMethod} · ${schoolWithUid.schoolType})`,
            targetName: `${schoolWithUid.nameBn} (${schoolWithUid.code})`,
            schoolId: schoolWithUid.id,
            requestId: `REG-${schoolWithUid.code}`,
            oldValue: 'None',
            newValue: `${schoolWithUid.status} (${schoolWithUid.addressSource})`,
          });
          showToast(
            b(
              `${schoolWithUid.nameBn} সরাসরি ক্লাউড Firestore-এ নিবন্ধিত হয়েছে।`,
              `${schoolWithUid.nameEn} saved directly to Cloud Firestore.`,
              lang
            )
          );
          return {
            ok: true,
            verificationEmailSent,
            verificationErrorMessage,
            verificationEmail: cleanEmail || undefined,
          };
        }
      }
      if (firebaseSaved) {
        setRtdbSyncStatus('synced');
        setRtdbSyncTick((v) => v + 1);
        showToast(
          b(
            `${schoolWithUid.nameBn} সরাসরি Firebase Auth ও Firestore-এ নিবন্ধিত হয়েছে।`,
            `${schoolWithUid.nameEn} registered directly in Firebase Auth & Firestore.`,
            lang
          )
        );
        return {
          ok: true,
          verificationEmailSent,
          verificationErrorMessage,
          verificationEmail: cleanEmail || undefined,
        };
      }
      setSchools((prev) => prev.filter((s) => s.id !== schoolWithUid.id));
      setRequests((prev) => prev.filter((r) => r.id !== newSchoolReq.id));
      setRtdbSyncStatus('error');
      setRtdbSyncTick((v) => v + 1);
      const errMsg = b(
        'ইন্টারনেট বা সার্ভার সংযোগ না থাকায় বিদ্যালয় নিবন্ধন সম্পন্ন হয়নি।',
        'Unable to reach server to complete school registration.',
        lang
      );
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  const dispatchNotification = (
    cfg: Omit<NotificationItem, 'id' | 'time' | 'read'>
  ) => {
    setNotifications((prev) => [
      {
        ...cfg,
        id: `nf-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
        time: 'এইমাত্র',
        read: false,
      },
      ...prev,
    ]);
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const syncSchoolAndNotifyFailure = (
    updatedSchool: SchoolRecord,
    successToast?: string,
    onRollback?: () => void
  ) => {
    void persistMutation({
      collection: 'schools',
      action: 'upsert',
      item: updatedSchool as unknown as Record<string, unknown>,
      schoolId: updatedSchool.id,
      firestoreSync: () => syncSchoolToFirestore(updatedSchool),
      successToast,
      onRollback,
    });
  };

  const handleUpdateParentStatus = (
    parentId: string,
    nextStatus: ParentAccountRecord['verificationStatus'],
    reason: string,
    actorRole: 'central_admin' | 'school_admin' = 'central_admin'
  ) => {
    const existing = registeredParents.find((p) => p.id === parentId);
    if (!existing) return;

    const firstChild = students.find((s) => existing.linkedChildIds.includes(s.id));
    if (actorRole === 'school_admin') {
      const ownSchoolId = schoolAdminOwnSchool?.id;
      const belongsToSchool =
        Boolean(ownSchoolId) &&
        (existing.schoolId === ownSchoolId ||
          existing.linkedChildIds.some((cid) =>
            students.some((s) => s.id === cid && s.schoolId === ownSchoolId)
          ) ||
          students.some((s) => s.guardianUserId === existing.id && s.schoolId === ownSchoolId));
      if (!belongsToSchool) {
        showToast(
          b(
            'অন্য বিদ্যালয়ের অভিভাবক অ্যাকাউন্ট পরিবর্তন অনুমোদিত নয়।',
            'Cross-school Parent modification denied.',
            lang
          )
        );
        return;
      }
    }

    const actorLabel =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher || 'School Admin'} (${schoolAdminOwnSchool?.code || 'School'} Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;

    const transitionedParent = applyParentStatusTransition(
      existing,
      nextStatus,
      actorLabel,
      reason
    );
    const resolvedSchoolId =
      existing.schoolId ||
      (actorRole === 'school_admin' ? schoolAdminOwnSchool?.id : undefined) ||
      firstChild?.schoolId;
    const updatedParent: ParentAccountRecord = resolvedSchoolId
      ? { ...transitionedParent, schoolId: resolvedSchoolId }
      : transitionedParent;

    const schoolScopeId = resolvedSchoolId || 'global';
    const matchingReq = requests.find(
      (r) => r.id === `REQ-PAR-${parentId}` || (r.type === 'guardian' && r.targetEntityId === parentId)
    );
    const isApproving =
      nextStatus === 'verified' || nextStatus === 'active' || nextStatus === 'approved';
    const isDeactivating = nextStatus === 'deactivated' || nextStatus === 'inactive';
    const nextReqStatus: ApprovalRequest['status'] = isApproving
      ? 'verified'
      : nextStatus === 'suspended' || isDeactivating
        ? 'suspended'
        : nextStatus === 'rejected'
          ? 'rejected'
          : 'pending';

    setRegisteredParents((prev) => prev.map((p) => (p.id === parentId ? updatedParent : p)));
    if (matchingReq) {
      const updatedReq: ApprovalRequest = {
        ...matchingReq,
        status: nextReqStatus,
        verificationStatus: isApproving ? 'verified' : 'pending',
      };
      setRequests((prev) => prev.map((r) => (r.id === matchingReq.id ? updatedReq : r)));
      void persistMutation({
        collection: 'requests',
        action: 'upsert',
        item: updatedReq as unknown as Record<string, unknown>,
        schoolId: updatedReq.schoolId,
      });
    }

    const actionToastBn =
      updatedParent.lastStatusAction === 'reactivated'
        ? `${updatedParent.name}-এর Parent অ্যাকাউন্ট পুনরায় সক্রিয় (Reactivated) করা হয়েছে।`
        : updatedParent.lastStatusAction === 'unsuspended'
          ? `${updatedParent.name}-এর Parent স্থগিতাদেশ তুলে নিয়ে সক্রিয় করা হয়েছে।`
          : updatedParent.lastStatusAction === 'deactivated'
            ? `${updatedParent.name}-এর Parent অ্যাকাউন্ট নিষ্ক্রিয় (Deactivated) করা হয়েছে।`
            : updatedParent.lastStatusAction === 'suspended'
              ? `${updatedParent.name}-এর Parent অ্যাকাউন্ট সাময়িকভাবে স্থগিত (Suspended) করা হয়েছে।`
              : updatedParent.lastStatusAction === 'rejected'
                ? `${updatedParent.name}-এর Parent নিবন্ধন আবেদন প্রত্যাখ্যান (Rejected) করা হয়েছে।`
                : `${updatedParent.name}-এর Parent অ্যাকাউন্ট অনুমোদন ও সক্রিয় করা হয়েছে।`;

    void persistMutation({
      collection: 'parents',
      action: 'upsert',
      item: updatedParent as unknown as Record<string, unknown>,
      schoolId: schoolScopeId,
      firestoreSync: () => syncParentToFirestore(updatedParent, resolvedSchoolId),
      successToast: b(actionToastBn, `Parent account updated to ${nextStatus}.`, lang),
      onRollback: () => {
        setRegisteredParents((prev) => prev.map((p) => (p.id === parentId ? existing : p)));
        if (matchingReq) {
          setRequests((prev) => prev.map((r) => (r.id === matchingReq.id ? matchingReq : r)));
        }
      },
    });

    if (
      isApproving ||
      nextStatus === 'suspended' ||
      isDeactivating ||
      nextStatus === 'rejected'
    ) {
      const wasInactive =
        existing.verificationStatus === 'deactivated' ||
        existing.verificationStatus === 'inactive';
      const firestoreDecision = isApproving
        ? wasInactive
          ? 'reactivate'
          : 'approve'
        : nextStatus === 'suspended'
          ? 'suspend'
          : nextStatus === 'rejected'
            ? 'reject'
            : 'deactivate';
      void syncEntityUserStatusInFirestore({
        collectionName: 'parents',
        entityId: updatedParent.id,
        ownerUid: updatedParent.ownerUid,
        email: updatedParent.email,
        displayName: updatedParent.name,
        decision: firestoreDecision,
        role: 'guardian',
        schoolId: resolvedSchoolId,
        note: reason,
        actorRole,
        applicationId: matchingReq?.id ?? `REQ-PAR-${updatedParent.id}`,
      }).then((syncRes) => {
        if (!syncRes.ok) {
          showToast(
            b(
              `Parent Firebase প্রোফাইল সিঙ্ক হয়নি: ${syncRes.message}`,
              `Parent Firebase user sync warning: ${syncRes.message}`,
              lang
            )
          );
        } else if (syncRes.targetUid && updatedParent.ownerUid !== syncRes.targetUid) {
          const linkedParent: ParentAccountRecord = { ...updatedParent, ownerUid: syncRes.targetUid };
          setRegisteredParents((prev) =>
            prev.map((p) => (p.id === updatedParent.id ? linkedParent : p))
          );
          void persistMutation({
            collection: 'parents',
            action: 'upsert',
            item: linkedParent as unknown as Record<string, unknown>,
            schoolId: schoolScopeId,
            firestoreSync: () => syncParentToFirestore(linkedParent, resolvedSchoolId),
          });
        }
      });
    }

    appendAuditLog({
      who: actorLabel,
      role: actorRole,
      what: `Parent অ্যাকাউন্ট স্ট্যাটাস পরিবর্তন (${updatedParent.lastStatusAction ?? nextStatus})`,
      targetName: `${updatedParent.name} (${updatedParent.uniqueIdCode})`,
      schoolId: resolvedSchoolId,
      requestId: matchingReq?.id ?? `PAR-${updatedParent.id}`,
      oldValue: existing.verificationStatus,
      newValue: nextStatus,
      reason,
    });
  };

  const handleEditParentInfo = (
    parentId: string,
    patch: ParentProfileEditPatch,
    actorRole: 'central_admin' | 'school_admin' = 'central_admin'
  ) => {
    const existing = registeredParents.find((p) => p.id === parentId);
    if (!existing) return;
    const firstChild = students.find((s) => existing.linkedChildIds.includes(s.id));
    if (actorRole === 'school_admin') {
      const ownSchoolId = schoolAdminOwnSchool?.id;
      const belongsToSchool =
        Boolean(ownSchoolId) &&
        (existing.schoolId === ownSchoolId ||
          existing.linkedChildIds.some((cid) =>
            students.some((s) => s.id === cid && s.schoolId === ownSchoolId)
          ) ||
          students.some((s) => s.guardianUserId === existing.id && s.schoolId === ownSchoolId));
      if (!belongsToSchool) {
        showToast(
          b(
            'অন্য বিদ্যালয়ের অভিভাবক প্রোফাইল সম্পাদনা অনুমোদিত নয়।',
            'Cross-school Parent profile edit denied.',
            lang
          )
        );
        return;
      }
    }

    const actorLabel =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher || 'School Admin'} (${schoolAdminOwnSchool?.code || 'School'} Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const updatedParent = editParentAccountProfile(existing, patch, actorLabel);
    const changedFields = (['name', 'mobile', 'email', 'address', 'gender', 'photoUrl'] as const).filter(
      (k) => patch[k] !== undefined && patch[k] !== existing[k]
    );
    const resolvedSchoolId =
      updatedParent.schoolId ||
      (actorRole === 'school_admin' ? schoolAdminOwnSchool?.id : undefined) ||
      firstChild?.schoolId;
    const finalParent: ParentAccountRecord = resolvedSchoolId
      ? { ...updatedParent, schoolId: resolvedSchoolId }
      : updatedParent;

    setRegisteredParents((prev) => prev.map((p) => (p.id === parentId ? finalParent : p)));
    void persistMutation({
      collection: 'parents',
      action: 'upsert',
      item: finalParent as unknown as Record<string, unknown>,
      schoolId: resolvedSchoolId || 'global',
      firestoreSync: () => syncParentToFirestore(finalParent, resolvedSchoolId),
      successToast: b(
        `${finalParent.name}-এর অভিভাবক প্রোফাইল সংরক্ষিত হয়েছে।`,
        `${finalParent.name}'s Parent profile updated.`,
        lang
      ),
      onRollback: () =>
        setRegisteredParents((prev) => prev.map((p) => (p.id === parentId ? existing : p))),
    });
    appendAuditLog({
      who: actorLabel,
      role: actorRole,
      what: 'Parent প্রোফাইল সম্পাদনা (Edit Parent Profile)',
      targetName: `${finalParent.name} (${finalParent.uniqueIdCode})`,
      schoolId: resolvedSchoolId,
      requestId: `PEDT-${finalParent.id}`,
      oldValue: existing.name,
      newValue: changedFields.length > 0 ? changedFields.join(', ') : 'Profile Updated',
    });
  };

  const handleUpdateRequestStatus = (reqId: string, status: ApprovalRequest['status'], reason: string) => {
    const target = requests.find((r) => r.id === reqId);
    const updatedReq = target ? { ...target, status } : null;
    setRequests((prev) => prev.map((r) => (r.id === reqId ? { ...r, status } : r)));
    if (updatedReq) {
      void persistMutation({
        collection: 'requests',
        action: 'upsert',
        item: updatedReq as unknown as Record<string, unknown>,
        schoolId: updatedReq.schoolId,
        ...(!target || (target.type !== 'school' && target.type !== 'guardian' && target.type !== 'teacher')
          ? { successToast: b('কার্যক্রম সম্পন্ন ও ডাটাবেজে সংরক্ষিত হয়েছে।', 'Action saved to database.', lang) }
          : {}),
        onRollback: () => {
          if (target) setRequests((prev) => prev.map((r) => (r.id === reqId ? target : r)));
        },
      });
    }
    if (target && target.type === 'teacher') {
      const targetTeacherId = target.targetEntityId || reqId.replace(/^REQ-TCH-/, '');
      const targetTeacher =
        teachers.find((t) => t.id === targetTeacherId) ||
        teachers.find((t) => t.schoolId === target.schoolId && t.nameBn === target.applicantName);
      if (targetTeacher) {
        const mappedTeacherStatus: TeacherStatus =
          status === 'verified' || status === 'approved'
            ? 'active'
            : status === 'under_review'
              ? 'under_review'
              : status === 'suspended'
                ? 'suspended'
                : status === 'rejected'
                  ? 'rejected'
                  : 'pending';
        handleUpdateTeacherStatus(
          targetTeacher.id,
          mappedTeacherStatus,
          reason || `Request ${status} by Central Admin`,
          'central_admin'
        );
      }
      return;
    }
    if (target && target.type === 'guardian') {
      const targetParentId = target.targetEntityId || reqId.replace(/^REQ-PAR-/, '');
      const mappedParentStatus: ParentAccountRecord['verificationStatus'] =
        status === 'verified' || status === 'approved'
          ? 'verified'
          : status === 'rejected'
            ? 'rejected'
            : status === 'suspended'
              ? 'suspended'
              : 'pending';
      handleUpdateParentStatus(targetParentId, mappedParentStatus, reason);
      return;
    }
    if (target && target.type === 'school') {
      const mappedSchoolStatus: SchoolRecord['status'] =
        status === 'verified' || status === 'approved' ? 'active' : status;
      const mappedApprovalStatus =
        mappedSchoolStatus === 'active'
          ? 'approved'
          : mappedSchoolStatus === 'rejected'
            ? 'rejected'
            : mappedSchoolStatus === 'under_review'
              ? 'under_review'
              : 'pending';
      const targetSchool = schools.find((s) => s.id === target.schoolId);
      if (targetSchool) {
        const nextSchool: SchoolRecord = {
          ...targetSchool,
          status: mappedSchoolStatus,
          approvalStatus: mappedApprovalStatus,
          verifiedDate: mappedSchoolStatus === 'active' ? todayIso : targetSchool.verifiedDate,
          approvalHistory: [
            {
              id: `APH-${Date.now().toString().slice(-5)}`,
              date: todayIso,
              actor: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
              action: `Request Status → ${mappedSchoolStatus}`,
              fromStatus: targetSchool.status,
              toStatus: mappedSchoolStatus,
              note: reason || undefined,
            },
            ...(targetSchool.approvalHistory ?? []),
          ],
        };
        setSchools((prev) => prev.map((s) => (s.id === target.schoolId ? nextSchool : s)));
        syncSchoolAndNotifyFailure(
          nextSchool,
          b('কার্যক্রম সম্পন্ন ও ডাটাবেজে সংরক্ষিত হয়েছে।', 'Action saved and synced to database.', lang),
          () => {
            setSchools((prev) => prev.map((s) => (s.id === targetSchool.id ? targetSchool : s)));
            setRequests((prev) => prev.map((r) => (r.id === reqId ? target : r)));
          }
        );
        if (
          mappedSchoolStatus === 'active' ||
          mappedSchoolStatus === 'rejected' ||
          mappedSchoolStatus === 'suspended'
        ) {
          void syncEntityUserStatusInFirestore({
            collectionName: 'schools',
            entityId: nextSchool.id,
            ownerUid: nextSchool.ownerUid,
            email: nextSchool.email,
            displayName: nextSchool.headTeacher || nextSchool.nameEn || nextSchool.nameBn,
            decision:
              mappedSchoolStatus === 'active'
                ? 'approve'
                : mappedSchoolStatus === 'rejected'
                  ? 'reject'
                  : 'suspend',
            role: 'school_admin',
            schoolId: nextSchool.id,
            note: reason,
            actorRole: 'central_admin',
            applicationId: reqId,
          }).then((syncRes) => {
            if (!syncRes.ok) {
              showToast(
                b(
                  `School Admin Firebase প্রোফাইল সিঙ্ক হয়নি: ${syncRes.message}`,
                  `School Admin Firebase user sync warning: ${syncRes.message}`,
                  lang
                )
              );
            } else if (syncRes.targetUid && nextSchool.ownerUid !== syncRes.targetUid) {
              const linkedSchool: SchoolRecord = { ...nextSchool, ownerUid: syncRes.targetUid };
              setSchools((prev) =>
                prev.map((s) => (s.id === nextSchool.id ? linkedSchool : s))
              );
              syncSchoolAndNotifyFailure(linkedSchool);
            }
          });
        }
      }
      dispatchNotification({
        roleTarget: 'school_admin',
        schoolId: target.schoolId,
        type: mappedSchoolStatus === 'rejected' ? 'alert' : 'success',
        titleBn: `বিদ্যালয় আবেদন আপডেট: ${mappedSchoolStatus}`,
        titleEn: `School Application Update: ${mappedSchoolStatus}`,
        messageBn: `${target.applicantName}-এর আবেদন অবস্থা "${mappedSchoolStatus}" করা হয়েছে। ${reason ? `নোট: ${reason}` : ''}`,
        messageEn: `Application status changed to ${mappedSchoolStatus}. ${reason}`,
      });
    }
    if (target) {
      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: `অনুরোধ আপডেট (${status})`,
        targetName: target.applicantName,
        schoolId: target.schoolId,
        requestId: reqId,
        oldValue: target.status,
        newValue: status,
        reason,
      });
    }
  };

  const handleDeleteApprovalRequest = (reqId: string, reason?: string) => {
    const target = requests.find((r) => r.id === reqId);
    if (!target) return;
    deletedRequestIdsRef.current.add(reqId);
    setRequests((prev) => prev.filter((r) => r.id !== reqId));
    void persistMutation({
      collection: 'requests',
      action: 'delete',
      id: reqId,
      schoolId: target.schoolId,
      firestoreSync: () => deleteApplicationFromFirestore(reqId),
      successToast: b(
        `আবেদন ${reqId} স্থায়ীভাবে সরানো হয়েছে।`,
        `Request ${reqId} permanently removed.`,
        lang
      ),
      onRollback: () => {
        deletedRequestIdsRef.current.delete(reqId);
        setRequests((prev) => (prev.some((r) => r.id === reqId) ? prev : [target, ...prev]));
      },
    });
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'আবেদন মুছে ফেলা (Delete Approval Request)',
      targetName: target.applicantName,
      schoolId: target.schoolId,
      requestId: reqId,
      oldValue: target.status,
      newValue: 'deleted',
      reason: reason || 'Removed stale request by Central Admin',
    });
  };

  const handleClearApprovalRequests = async (
    scope: 'all' | 'resolved' = 'all',
    reason?: string
  ) => {
    const reqIds = selectClearableRequestIds(requests, scope);
    const tchIds = selectClearableRequestIds(teacherRequests, scope);
    const stuIds = selectClearableRequestIds(studentRequests, scope);
    const totalCount = reqIds.length + tchIds.length + stuIds.length;
    if (totalCount === 0) {
      showToast(
        b(
          'মুছে ফেলার মতো কোনো পুরোনো আবেদন পাওয়া যায়নি।',
          'No matching requests found to remove.',
          lang
        )
      );
      return;
    }

    const prevRequests = requests;
    const prevTeacherRequests = teacherRequests;
    const prevStudentRequests = studentRequests;
    const reqIdSet = new Set(reqIds);
    const tchIdSet = new Set(tchIds);
    const stuIdSet = new Set(stuIds);

    reqIds.forEach((id) => deletedRequestIdsRef.current.add(id));
    tchIds.forEach((id) => deletedRequestIdsRef.current.add(id));
    stuIds.forEach((id) => deletedRequestIdsRef.current.add(id));

    setRequests((prev) => prev.filter((r) => !reqIdSet.has(r.id)));
    setTeacherRequests((prev) => prev.filter((r) => !tchIdSet.has(r.id)));
    setStudentRequests((prev) => prev.filter((r) => !stuIdSet.has(r.id)));

    const fsDeleteIds = [...new Set([...reqIds, ...tchIds])];
    let failedFsCount = 0;

    if (auth.currentUser?.emailVerified) {
      const results = await Promise.all(
        fsDeleteIds.map((id) => deleteApplicationFromFirestore(id))
      );
      failedFsCount = results.filter((res) => !res.ok && res.errorCode !== 'NOT_AUTHENTICATED').length;
    }

    await Promise.all([
      ...reqIds.map((id) => {
        const target = prevRequests.find((r) => r.id === id);
        return authorizedApiFetch('/api/data/mutate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            collection: 'requests',
            action: 'delete',
            id,
            schoolId: target?.schoolId,
          }),
        }).catch(() => null);
      }),
      ...tchIds.map((id) => {
        const target = prevTeacherRequests.find((r) => r.id === id);
        return authorizedApiFetch('/api/data/mutate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            collection: 'teacherRequests',
            action: 'delete',
            id,
            schoolId: target?.schoolId,
          }),
        }).catch(() => null);
      }),
      ...stuIds.map((id) => {
        const target = prevStudentRequests.find((r) => r.id === id);
        return authorizedApiFetch('/api/data/mutate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            collection: 'studentRequests',
            action: 'delete',
            id,
            schoolId: target?.schoolId,
          }),
        }).catch(() => null);
      }),
    ]);

    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what:
        scope === 'all'
          ? 'সকল পুরোনো আবেদন পরিষ্কার (Clear All Requests)'
          : 'নিষ্পত্তিকৃত আবেদন পরিষ্কার (Clear Resolved Requests)',
      targetName: `${totalCount} items`,
      schoolId: 'ALL',
      requestId: `CLR-${Date.now().toString().slice(-6)}`,
      oldValue: `${totalCount} requests`,
      newValue: 'cleared',
      reason: reason || 'Cleared stale approval & verification queue',
    });

    if (failedFsCount > 0) {
      showToast(
        b(
          `লোকাল থেকে ${totalCount}টি আবেদন সরানো হয়েছে, তবে ${failedFsCount}টি ক্লাউড আবেদন মুছতে সমস্যা হয়েছে।`,
          `Removed ${totalCount} locally; ${failedFsCount} cloud items failed to delete.`,
          lang
        )
      );
    } else {
      showToast(
        b(
          `${totalCount}টি পুরোনো আবেদন স্থায়ীভাবে সরানো হয়েছে।`,
          `Permanently removed ${totalCount} old request(s).`,
          lang
        )
      );
    }
  };

  const handleReloadRequestsFromCloud = async () => {
    const scope: FirestoreQueryScope = {
      role: authenticatedSession?.role ?? role,
      schoolId: authenticatedSession?.schoolId,
      uid: authenticatedSession?.uid,
      studentId: authenticatedSession?.studentId || selectedChildId,
      linkedStudentIds: authenticatedSession?.linkedStudentIds,
    };

    deletedRequestIdsRef.current.clear();

    const mappedApprovalReqs: ApprovalRequest[] = [];
    const mappedTeacherReqs: TeacherChangeRequest[] = [];
    let loadedFromFirestore = false;

    if (auth.currentUser?.emailVerified) {
      const fresh = await fetchFreshApplicationsFromFirestore(scope);
      if (!fresh.ok) {
        showToast(
          b(
            `ক্লাউড থেকে আবেদন রিলোড করা যায়নি: ${fresh.errorMessage || 'Error'}`,
            `Failed to reload applications from cloud: ${fresh.errorMessage || 'Error'}`,
            lang
          )
        );
        return;
      }
      loadedFromFirestore = true;
      fresh.applications.forEach((raw) => {
        if (!raw.applicationId) return;
        if (raw.applicationType === 'teacher') {
          mappedTeacherReqs.push({
            id: raw.applicationId,
            teacherId: raw.targetEntityId,
            teacherCode: raw.targetEntityId,
            teacherNameBn: raw.applicantName,
            schoolId: raw.schoolId || 'GLOBAL',
            schoolNameBn: raw.schoolId || 'School',
            category: 'new_registration',
            titleBn: 'নতুন শিক্ষক নিবন্ধন / অনুমোদন',
            titleEn: 'New Teacher Registration / Approval',
            requestedBy: raw.applicantName,
            currentValue: 'New Applicant',
            proposedValue: raw.details,
            reason: raw.reviewNote || raw.details,
            submittedAt: raw.updatedAtLabel || 'Live Sync',
            status:
              raw.status === 'approved' || raw.status === 'rejected' || raw.status === 'under_review'
                ? raw.status
                : 'pending',
          });
        } else if (raw.applicationType === 'school' || raw.applicationType === 'guardian') {
          mappedApprovalReqs.push({
            id: raw.applicationId,
            type: raw.applicationType === 'guardian' ? 'guardian' : 'school',
            typeLabelBn:
              raw.applicationType === 'guardian'
                ? 'নতুন অভিভাবক (Parent) অনুমোদন'
                : 'নতুন বিদ্যালয় নিবন্ধন',
            typeLabelEn:
              raw.applicationType === 'guardian'
                ? 'New Parent Registration'
                : 'New School Registration',
            applicantName: raw.applicantName,
            schoolName: raw.schoolId,
            schoolId: raw.schoolId || 'global',
            targetEntityId: raw.targetEntityId,
            submittedAt: raw.updatedAtLabel || 'Live Sync',
            status: raw.status,
            priority: 'normal',
            details: raw.details,
          });
        }
      });
    }

    let apiRequests: ApprovalRequest[] = [];
    let apiTeacherRequests: TeacherChangeRequest[] = [];
    let apiStudentRequests: StudentChangeRequest[] = [];
    let loadedFromApi = false;
    try {
      const resp = await authorizedApiFetch('/api/data/bootstrap');
      if (resp.ok && !isMirrorUnavailableResponse(resp)) {
        const payload = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          data?: Record<string, unknown>;
        } | null;
        if (payload?.ok && payload.data) {
          loadedFromApi = true;
          apiRequests = Array.isArray(payload.data.requests)
            ? (payload.data.requests as ApprovalRequest[])
            : [];
          apiTeacherRequests = Array.isArray(payload.data.teacherRequests)
            ? (payload.data.teacherRequests as TeacherChangeRequest[])
            : [];
          apiStudentRequests = Array.isArray(payload.data.studentRequests)
            ? (payload.data.studentRequests as StudentChangeRequest[])
            : [];
        }
      }
    } catch {
      // ignore unavailable mirror
    }

    if (loadedFromFirestore) {
      const nextReqs = reconcileFirestoreBackedItems(
        apiRequests,
        mappedApprovalReqs,
        isApprovalRequestFirestoreBacked
      );
      const nextTchReqs = reconcileFirestoreBackedItems(
        apiTeacherRequests,
        mappedTeacherReqs,
        isTeacherRequestFirestoreBacked
      );
      setRequests(nextReqs);
      setTeacherRequests(nextTchReqs);
      if (loadedFromApi) {
        setStudentRequests(apiStudentRequests);
      }
      const total = nextReqs.length + nextTchReqs.length;
      showToast(
        b(
          `ক্লাউড থেকে নতুন করে রিলোড সম্পন্ন — বর্তমানে ${total}টি আবেদন আছে।`,
          `Reloaded fresh from cloud — ${total} active request(s).`,
          lang
        )
      );
      return;
    }

    if (loadedFromApi) {
      setRequests(apiRequests);
      setTeacherRequests(apiTeacherRequests);
      setStudentRequests(apiStudentRequests);
      const total = apiRequests.length + apiTeacherRequests.length + apiStudentRequests.length;
      showToast(
        b(
          `সার্ভার থেকে রিলোড সম্পন্ন — বর্তমানে ${total}টি আবেদন আছে।`,
          `Reloaded fresh from server — ${total} active request(s).`,
          lang
        )
      );
      return;
    }

    setRequests([]);
    setTeacherRequests([]);
    setStudentRequests([]);
    showToast(
      b(
        'কোনো নতুন আবেদন পাওয়া যায়নি — তালিকা পরিষ্কার করা হয়েছে।',
        'No remote requests found — local list cleared.',
        lang
      )
    );
  };

  const handleUpdateSchoolStatus = (schoolId: string, status: SchoolRecord['status'], reason: string) => {
    const normalizedStatus: SchoolRecord['status'] =
      status === 'approved' || status === 'verified' ? 'active' : status;
    const target = schools.find((s) => s.id === schoolId);
    const nextAppStatus =
      normalizedStatus === 'active'
        ? 'approved'
        : normalizedStatus === 'rejected'
          ? 'rejected'
          : normalizedStatus === 'under_review'
            ? 'under_review'
            : normalizedStatus === 'revision_requested'
              ? 'revision_requested'
              : target?.approvalStatus;
    if (target) {
      const updatedSchool: SchoolRecord = {
        ...target,
        status: normalizedStatus,
        approvalStatus: nextAppStatus,
        verifiedDate: normalizedStatus === 'active' ? todayIso : target.verifiedDate,
        approvalHistory: [
          {
            id: `APH-${Date.now().toString().slice(-5)}`,
            date: todayIso,
            actor: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
            action: `Status Changed to ${normalizedStatus}`,
            fromStatus: target.status,
            toStatus: normalizedStatus,
            note: reason || undefined,
          },
          ...(target.approvalHistory ?? []),
        ],
      };
      setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
      syncSchoolAndNotifyFailure(
        updatedSchool,
        b(`বিদ্যালয়ের অবস্থা "${normalizedStatus}" হয়েছে।`, `School status updated to ${normalizedStatus}.`, lang),
        () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
      );
      const matchingSchReq = requests.find(
        (r) =>
          r.id === `REQ-SCH-${updatedSchool.id}` ||
          (r.type === 'school' && r.schoolId === updatedSchool.id)
      );
      if (matchingSchReq) {
        const mappedReqStatus: ApprovalRequest['status'] =
          normalizedStatus === 'active'
            ? 'verified'
            : normalizedStatus === 'suspended'
              ? 'suspended'
              : normalizedStatus === 'rejected' || normalizedStatus === 'deactivated'
                ? 'rejected'
                : normalizedStatus === 'under_review'
                  ? 'under_review'
                  : 'pending';
        if (matchingSchReq.status !== mappedReqStatus) {
          const nextReq: ApprovalRequest = { ...matchingSchReq, status: mappedReqStatus };
          setRequests((prev) => prev.map((r) => (r.id === matchingSchReq.id ? nextReq : r)));
          void persistMutation({
            collection: 'requests',
            action: 'upsert',
            item: nextReq as unknown as Record<string, unknown>,
            schoolId: updatedSchool.id,
          });
        }
      }
      if (
        normalizedStatus === 'active' ||
        normalizedStatus === 'suspended' ||
        normalizedStatus === 'rejected' ||
        normalizedStatus === 'deactivated'
      ) {
        void syncEntityUserStatusInFirestore({
          collectionName: 'schools',
          entityId: updatedSchool.id,
          ownerUid: updatedSchool.ownerUid,
          email: updatedSchool.email,
          displayName: updatedSchool.headTeacher || updatedSchool.nameEn || updatedSchool.nameBn,
          decision:
            normalizedStatus === 'active'
              ? 'approve'
              : normalizedStatus === 'suspended'
                ? 'suspend'
                : normalizedStatus === 'rejected'
                  ? 'reject'
                  : 'deactivate',
          role: 'school_admin',
          schoolId: updatedSchool.id,
          note: reason,
          actorRole: 'central_admin',
          applicationId: `REQ-SCH-${updatedSchool.id}`,
        }).then((syncRes) => {
          if (!syncRes.ok) {
            showToast(
              b(
                `School Admin Firebase প্রোফাইল সিঙ্ক হয়নি: ${syncRes.message}`,
                `School Admin Firebase user sync warning: ${syncRes.message}`,
                lang
              )
            );
          } else {
            if (syncRes.rtdbWarning) {
              showToast(b(syncRes.rtdbWarning, syncRes.message, lang));
            }
            if (syncRes.targetUid && updatedSchool.ownerUid !== syncRes.targetUid) {
              const linkedSchool: SchoolRecord = { ...updatedSchool, ownerUid: syncRes.targetUid };
              setSchools((prev) =>
                prev.map((s) => (s.id === schoolId ? linkedSchool : s))
              );
              syncSchoolAndNotifyFailure(linkedSchool);
            }
          }
        });
      }
    }
    if (target) {
      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: `বিদ্যালয়ের অবস্থা পরিবর্তন (${status})`,
        targetName: `${target.nameBn} (${target.code})`,
        schoolId,
        requestId: `SCH-${schoolId}`,
        oldValue: target.status,
        newValue: status,
        reason,
      });
      dispatchNotification({
        roleTarget: 'school_admin',
        schoolId,
        type: status === 'rejected' || status === 'suspended' ? 'alert' : 'success',
        titleBn: `বিদ্যালয়ের অবস্থা হালনাগাদ: ${status}`,
        titleEn: `School Status Updated: ${status}`,
        messageBn: `${target.nameBn}-এর অবস্থা "${status}" করা হয়েছে। ${reason || ''}`,
        messageEn: `${target.nameEn} status updated to ${status}. ${reason || ''}`,
      });
    }
  };

  const handleEditSchoolInfo = (schoolId: string, patch: SchoolEditPatch) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const { updatedSchool, changedFields } = applySchoolInfoEdit(
      target,
      patch,
      `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      todayIso
    );
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b('বিদ্যালয়ের তথ্য সফলভাবে সংরক্ষিত হয়েছে।', 'School information updated & saved.', lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'বিদ্যালয়ের তথ্য পরিবর্তন (Edit School Info)',
      targetName: `${updatedSchool.nameBn} (${updatedSchool.code})`,
      schoolId,
      requestId: `EDT-${schoolId}`,
      oldValue: target.nameBn,
      newValue: changedFields.length > 0 ? changedFields.join(', ') : 'Profile Updated',
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: 'info',
      titleBn: 'বিদ্যালয়ের তথ্য হালনাগাদ করা হয়েছে',
      titleEn: 'School Information Updated',
      messageBn: `কেন্দ্রীয় প্রশাসন কর্তৃক আপনার বিদ্যালয়ের তথ্য (${changedFields.join(', ') || 'General'}) হালনাগাদ হয়েছে।`,
      messageEn: `Central Admin updated school fields: ${changedFields.join(', ') || 'General'}.`,
    });
  };

  const handleSuspendSchool = (schoolId: string, details: SchoolSuspensionDetails) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const updatedSchool: SchoolRecord = {
      ...target,
      status: 'suspended',
      suspensionDetails: details,
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: todayIso,
          actor: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
          action: 'Temporary Suspension',
          fromStatus: target.status,
          toStatus: 'suspended',
          note: `${details.reason} (${details.startDate} → ${details.expectedResumeDate})`,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b(`${target.nameBn} সাময়িকভাবে নিষ্ক্রিয় করা হয়েছে।`, `${target.nameEn} temporarily suspended.`, lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    const matchingSuspendReq = requests.find(
      (r) => r.id === `REQ-SCH-${schoolId}` || (r.type === 'school' && r.schoolId === schoolId)
    );
    if (matchingSuspendReq && matchingSuspendReq.status !== 'suspended') {
      const nextReq: ApprovalRequest = { ...matchingSuspendReq, status: 'suspended' };
      setRequests((prev) => prev.map((r) => (r.id === matchingSuspendReq.id ? nextReq : r)));
      void persistMutation({
        collection: 'requests',
        action: 'upsert',
        item: nextReq as unknown as Record<string, unknown>,
        schoolId,
      });
    }
    void syncEntityUserStatusInFirestore({
      collectionName: 'schools',
      entityId: updatedSchool.id,
      ownerUid: updatedSchool.ownerUid,
      email: updatedSchool.email,
      displayName: updatedSchool.headTeacher || updatedSchool.nameEn || updatedSchool.nameBn,
      decision: 'suspend',
      role: 'school_admin',
      schoolId: updatedSchool.id,
      note: details.reason,
      actorRole: 'central_admin',
      applicationId: `REQ-SCH-${updatedSchool.id}`,
    });
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'সাময়িক বিদ্যালয় নিষ্ক্রিয় (Temporary Suspend)',
      targetName: `${target.nameBn} (${target.code})`,
      schoolId,
      requestId: `SUS-${schoolId}`,
      oldValue: target.status,
      newValue: `suspended (${details.startDate} → ${details.expectedResumeDate})`,
      reason: details.reason,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: 'warning',
      titleBn: 'বিদ্যালয় সাময়িকভাবে নিষ্ক্রিয় করা হয়েছে',
      titleEn: 'School Temporarily Suspended',
      messageBn: `কারণ: ${details.reason} | সম্ভাব্য পুনরায় চালু: ${details.expectedResumeDate}`,
      messageEn: `Reason: ${details.reason} | Expected resume: ${details.expectedResumeDate}`,
    });
  };

  const handleRequestReactivation = (schoolId: string, note: string) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const updatedSchool: SchoolRecord = {
      ...target,
      suspensionDetails: {
        reason: target.suspensionDetails?.reason ?? 'Suspension review',
        startDate: target.suspensionDetails?.startDate ?? todayIso,
        expectedResumeDate: target.suspensionDetails?.expectedResumeDate ?? todayIso,
        reactivationRequested: true,
        reactivationNote: note,
      },
    };
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b('পুনরায় সক্রিয় করার আবেদন কেন্দ্রীয় প্রশাসনে পাঠানো হয়েছে।', 'Reactivation request submitted to Central Admin.', lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    appendAuditLog({
      who: `${target.headTeacher} (School Admin)`,
      role: 'school_admin',
      what: 'পুনরায় সক্রিয় করার আবেদন',
      targetName: `${target.nameBn} (${target.code})`,
      schoolId,
      requestId: `REA-${schoolId}`,
      oldValue: 'suspended',
      newValue: 'reactivation_requested',
      reason: note,
    });
    dispatchNotification({
      roleTarget: 'central_admin',
      schoolId,
      type: 'info',
      titleBn: 'পুনরায় সক্রিয় করার আবেদন পাওয়া গেছে',
      titleEn: 'School Reactivation Request Received',
      messageBn: `${target.nameBn} (${target.code}) পুনরায় সক্রিয় করার আবেদন করেছে: ${note}`,
      messageEn: `${target.nameEn} requested reactivation: ${note}`,
    });
  };

  const handleReactivateSchool = (schoolId: string, reason: string) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const updatedSchool: SchoolRecord = {
      ...target,
      status: 'active',
      approvalStatus: 'approved',
      verifiedDate: todayIso,
      suspensionDetails: undefined,
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: todayIso,
          actor: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
          action: 'Reactivated / Activated',
          fromStatus: target.status,
          toStatus: 'active',
          note: reason || 'School reactivated',
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b(`${target.nameBn} সক্রিয় হয়েছে।`, `${target.nameEn} activated.`, lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    const matchingReactivateReq = requests.find(
      (r) => r.id === `REQ-SCH-${schoolId}` || (r.type === 'school' && r.schoolId === schoolId)
    );
    if (matchingReactivateReq && matchingReactivateReq.status !== 'verified') {
      const nextReq: ApprovalRequest = { ...matchingReactivateReq, status: 'verified' };
      setRequests((prev) => prev.map((r) => (r.id === matchingReactivateReq.id ? nextReq : r)));
      void persistMutation({
        collection: 'requests',
        action: 'upsert',
        item: nextReq as unknown as Record<string, unknown>,
        schoolId,
      });
    }
    void syncEntityUserStatusInFirestore({
      collectionName: 'schools',
      entityId: updatedSchool.id,
      ownerUid: updatedSchool.ownerUid,
      email: updatedSchool.email,
      displayName: updatedSchool.headTeacher || updatedSchool.nameEn || updatedSchool.nameBn,
      decision: 'reactivate',
      role: 'school_admin',
      schoolId: updatedSchool.id,
      note: reason,
      actorRole: 'central_admin',
      applicationId: `REQ-SCH-${updatedSchool.id}`,
    }).then((syncRes) => {
      if (syncRes.targetUid && updatedSchool.ownerUid !== syncRes.targetUid) {
        const linkedSchool: SchoolRecord = { ...updatedSchool, ownerUid: syncRes.targetUid };
        setSchools((prev) => prev.map((s) => (s.id === schoolId ? linkedSchool : s)));
        syncSchoolAndNotifyFailure(linkedSchool);
      }
    });
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'বিদ্যালয় পুনরায় সক্রিয় (Activate / Unsuspend)',
      targetName: `${target.nameBn} (${target.code})`,
      schoolId,
      requestId: `ACT-${schoolId}`,
      oldValue: target.status,
      newValue: 'active',
      reason,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: 'success',
      titleBn: 'বিদ্যালয় পুনরায় সক্রিয় করা হয়েছে',
      titleEn: 'School Activated / Unsuspended',
      messageBn: `${target.nameBn} এখন সক্রিয় (Active) অবস্থায় রয়েছে।`,
      messageEn: `${target.nameEn} has been activated.`,
    });
  };

  const handlePermanentDeactivateSchool = (schoolId: string, record: SchoolDeactivationRecord) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const updatedSchool: SchoolRecord = {
      ...target,
      status: 'deactivated',
      deactivationDetails: record,
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: todayIso,
          actor: record.finalApprovalBy,
          action: 'Permanent Deactivation Approved',
          fromStatus: target.status,
          toStatus: 'deactivated',
          note: `${record.reason} (Inspection Ref: ${record.inspectionReportRef})`,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b(`${target.nameBn} স্থায়ীভাবে বাতিল করা হয়েছে (অডিট রেকর্ড সংরক্ষিত)।`, `${target.nameEn} permanently deactivated.`, lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    const matchingDeactReq = requests.find(
      (r) => r.id === `REQ-SCH-${schoolId}` || (r.type === 'school' && r.schoolId === schoolId)
    );
    if (matchingDeactReq && matchingDeactReq.status !== 'rejected') {
      const nextReq: ApprovalRequest = { ...matchingDeactReq, status: 'rejected' };
      setRequests((prev) => prev.map((r) => (r.id === matchingDeactReq.id ? nextReq : r)));
      void persistMutation({
        collection: 'requests',
        action: 'upsert',
        item: nextReq as unknown as Record<string, unknown>,
        schoolId,
      });
    }
    void syncEntityUserStatusInFirestore({
      collectionName: 'schools',
      entityId: updatedSchool.id,
      ownerUid: updatedSchool.ownerUid,
      email: updatedSchool.email,
      displayName: updatedSchool.headTeacher || updatedSchool.nameEn || updatedSchool.nameBn,
      decision: 'deactivate',
      role: 'school_admin',
      schoolId: updatedSchool.id,
      note: record.reason,
      actorRole: 'central_admin',
      applicationId: `REQ-SCH-${updatedSchool.id}`,
    });
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'স্থায়ী বিদ্যালয় বাতিল (Permanent Closure Approved)',
      targetName: `${target.nameBn} (${target.code})`,
      schoolId,
      requestId: `CLS-${schoolId}`,
      oldValue: target.status,
      newValue: 'deactivated',
      reason: `${record.reason} | Docs: ${record.evidenceDoc}`,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: 'alert',
      titleBn: 'বিদ্যালয় স্থায়ীভাবে বাতিল / নিষ্ক্রিয় করা হয়েছে',
      titleEn: 'School Permanently Deactivated',
      messageBn: `কারণ: ${record.reason} (Inspection Ref: ${record.inspectionReportRef})`,
      messageEn: `Reason: ${record.reason} (Ref: ${record.inspectionReportRef})`,
    });
  };

  const handleSendSchoolNotice = (school: SchoolRecord, notice: NoticeItem) => {
    const prevNotices = notices;
    setNotices((prev) => [notice, ...prev]);
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: notice as unknown as Record<string, unknown>,
      schoolId: school.id,
      firestoreSync: () => syncNoticeToFirestore(notice),
      successToast: b(`${school.nameBn}-এ নোটিশ পাঠানো হয়েছে।`, `Notice sent to ${school.nameEn}.`, lang),
      onRollback: () => setNotices(prevNotices),
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId: school.id,
      type: 'info',
      titleBn: `কেন্দ্রীয় নোটিশ: ${notice.titleBn}`,
      titleEn: `Central Notice: ${notice.titleEn}`,
      messageBn: notice.bodyBn,
      messageEn: notice.bodyEn,
    });
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'বিদ্যালয়-নির্দিষ্ট নোটিশ প্রেরণ',
      targetName: `${school.nameBn} (${school.code})`,
      schoolId: school.id,
      requestId: notice.id,
      oldValue: 'Notice Draft',
      newValue: notice.titleBn,
    });
  };

  const handleSchoolAdminAction = (schoolId: string, payload: AdminManagementPayload) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const { updatedSchool, previousAdminName, newAdminName, actionSummary } = executeSchoolAdminAction(
      target,
      payload,
      `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      todayIso
    );
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b('School Admin হস্তান্তর ও অডিট রেকর্ড সংরক্ষিত হয়েছে।', 'School Admin handover recorded (audit preserved).', lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: `School Admin হস্তান্তর / পরিবর্তন (${payload.mode})`,
      targetName: `${updatedSchool.nameBn} (${updatedSchool.code})`,
      schoolId,
      requestId: `HND-${schoolId}`,
      oldValue: previousAdminName,
      newValue: newAdminName,
      reason: payload.handoverNote || actionSummary,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: 'info',
      titleBn: 'School Admin দায়িত্ব ও অনুমতি আপডেট',
      titleEn: 'School Admin Handover & Permissions Update',
      messageBn: `${actionSummary}। (পূর্বের সকল অডিট রেকর্ড সংরক্ষিত আছে)`,
      messageEn: `${actionSummary}. (Previous admin audit history preserved)`,
    });
  };

  const handleRecordInspection = (schoolId: string, inspection: SchoolInspectionRecord) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const updatedSchool: SchoolRecord = {
      ...target,
      inspectionHistory: [inspection, ...(target.inspectionHistory ?? [])],
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: inspection.date,
          actor: inspection.inspectorName,
          action: `School Inspection (${inspection.recommendation})`,
          fromStatus: target.status,
          toStatus: target.status,
          note: inspection.findings,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b('বিদ্যালয় পরিদর্শন রিপোর্ট সংরক্ষিত হয়েছে।', 'Inspection report saved.', lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    appendAuditLog({
      who: inspection.inspectorName,
      role: 'central_admin',
      what: 'বিদ্যালয় পরিদর্শন রিপোর্ট সংযোজন',
      targetName: `${target.nameBn} (${target.code})`,
      schoolId,
      requestId: inspection.reportRef ?? inspection.id,
      oldValue: target.status,
      newValue: inspection.recommendation,
      reason: inspection.findings,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: inspection.recommendation === 'recommend_approval' ? 'success' : 'warning',
      titleBn: 'নতুন বিদ্যালয় পরিদর্শন রিপোর্ট যুক্ত হয়েছে',
      titleEn: 'New School Inspection Report Logged',
      messageBn: `${inspection.inspectorName}: ${inspection.findings}`,
      messageEn: `${inspection.inspectorName}: ${inspection.findings}`,
    });
  };

  const handleReturnForRevision = (schoolId: string, note: string) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const prevRequests = requests;
    const updatedSchool: SchoolRecord = {
      ...target,
      status: 'revision_requested',
      approvalStatus: 'revision_requested',
      revisionNote: note,
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: todayIso,
          actor: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
          action: 'Returned for Revision',
          fromStatus: target.status,
          toStatus: 'revision_requested',
          note,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    const nextRequests = requests.map((r) =>
      r.schoolId === schoolId && r.type === 'school'
        ? { ...r, status: 'revision_requested' as const, details: `Revision requested: ${note}` }
        : r
    );
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    setRequests(nextRequests);
    persistArrayDelta({ collection: 'requests', prevList: prevRequests, nextList: nextRequests });
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b('সংশোধনের জন্য আবেদন ফেরত পাঠানো হয়েছে।', 'Application returned for revision.', lang),
      () => {
        setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)));
        setRequests(prevRequests);
      }
    );
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'সংশোধনের জন্য আবেদন ফেরত (Return for Revision)',
      targetName: `${target.nameBn} (${target.code})`,
      schoolId,
      requestId: `REV-${schoolId}`,
      oldValue: target.status,
      newValue: 'revision_requested',
      reason: note,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: 'warning',
      titleBn: 'আবেদন সংশোধনের জন্য ফেরত পাঠানো হয়েছে',
      titleEn: 'Application Returned for Revision',
      messageBn: `সংশোধন নির্দেশনা: ${note}`,
      messageEn: `Revision required: ${note}`,
    });
  };

  const handleAssignSchoolCodes = (schoolId: string, registrationId: string, code: string, eiin: string) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const updatedSchool: SchoolRecord = {
      ...target,
      registrationId: registrationId.trim(),
      code: code.trim(),
      eiin: eiin.trim(),
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: todayIso,
          actor: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
          action: 'Assigned Registration ID / EIIN / School Code',
          fromStatus: `${target.code} / ${target.eiin}`,
          toStatus: `${code.trim()} / ${eiin.trim()}`,
          note: `Reg ID: ${registrationId.trim()}`,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      b('Registration ID / Code / EIIN সংরক্ষিত হয়েছে।', 'School codes assigned & saved.', lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'School Registration ID / EIIN / Code প্রদান',
      targetName: target.nameBn,
      schoolId,
      requestId: registrationId.trim(),
      oldValue: `${target.code} / ${target.eiin}`,
      newValue: `${code.trim()} / ${eiin.trim()}`,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: 'success',
      titleBn: 'School Code ও EIIN নির্ধারিত হয়েছে',
      titleEn: 'Official School Code & EIIN Assigned',
      messageBn: `Reg ID: ${registrationId.trim()} · Code: ${code.trim()} · EIIN: ${eiin.trim()}`,
      messageEn: `Reg ID: ${registrationId.trim()} · Code: ${code.trim()} · EIIN: ${eiin.trim()}`,
    });
  };

  const handleChangeSchoolType = (
    schoolId: string,
    newType: SchoolTypeCode,
    customSchoolType: string | undefined,
    reason: string
  ) => {
    const target = schools.find((s) => s.id === schoolId);
    const cfg = getSchoolTypeConfig(newType);
    const newRange = `${cfg.defaultClasses[0]} – ${cfg.defaultClasses[cfg.defaultClasses.length - 1]}`;
    if (target) {
      const updatedSchool: SchoolRecord = {
        ...target,
        schoolType: newType,
        customSchoolType,
        approvedClasses: cfg.defaultClasses,
        classRange: newRange,
      };
      setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
      syncSchoolAndNotifyFailure(
        updatedSchool,
        b(`School Type ${newType}-এ হালনাগাদ হয়েছে।`, `School Type updated to ${newType}.`, lang),
        () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
      );
      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: 'School Type কনফিগারেশন পরিবর্তন',
        targetName: `${target.nameBn} (${target.code})`,
        schoolId,
        requestId: `TYP-${schoolId}`,
        oldValue: target.schoolType,
        newValue: newType,
        reason,
      });
    }
  };

  const handleVerifyManualAddress = (schoolId: string, reason: string) => {
    const target = schools.find((s) => s.id === schoolId);
    if (target) {
      const updatedSchool: SchoolRecord = { ...target, addressVerified: true };
      setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
      syncSchoolAndNotifyFailure(
        updatedSchool,
        b('ম্যানুয়াল ঠিকানা যাচাইকৃত হিসেবে চিহ্নিত হয়েছে।', 'Manual address marked verified.', lang),
        () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
      );
      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: 'ম্যানুয়াল ঠিকানা যাচাই সম্পন্ন',
        targetName: `${target.nameBn} (${target.code})`,
        schoolId,
        requestId: `ADR-${schoolId}`,
        oldValue: 'MANUAL (Unverified)',
        newValue: 'MANUAL (Verified)',
        reason,
      });
    }
  };

  const handleAddLocationNode = (level: keyof BdLocationDatabase, node: LocationNode) => {
    const stampedNode: LocationNode = {
      ...node,
      updatedAt: new Date().toISOString(),
      createdAt: node.createdAt ?? new Date().toISOString(),
    };
    setLocationDb((prev) => ({
      ...prev,
      [level]: [stampedNode, ...(prev[level] || [])],
    }));
    saveLocationOverride({
      level,
      node: stampedNode,
      action: 'upsert',
      updatedAt: new Date().toISOString(),
      updatedBy: authenticatedSession?.displayName || 'Central Admin',
    });
    showToast(b(`নতুন লোকেশন "${node.nameBn}" যুক্ত হয়েছে।`, `Added location "${node.nameEn}".`, lang));
  };

  const handleToggleLocationActive = (level: keyof BdLocationDatabase, nodeId: string) => {
    let toggledNode: LocationNode | null = null;
    setLocationDb((prev) => ({
      ...prev,
      [level]: (prev[level] || []).map((n) => {
        if (n.id !== nodeId) return n;
        toggledNode = { ...n, isActive: !n.isActive, updatedAt: new Date().toISOString() };
        return toggledNode;
      }),
    }));
    if (toggledNode) {
      saveLocationOverride({
        level,
        node: toggledNode,
        action: 'toggle',
        updatedAt: new Date().toISOString(),
        updatedBy: authenticatedSession?.displayName || 'Central Admin',
      });
    }
  };

  const handleDeleteSchool = (schoolId: string, reason: string) => {
    const target = schools.find((s) => s.id === schoolId);
    const prevSchools = schools;
    const prevRequests = requests;
    setSchools((prev) => prev.filter((s) => s.id !== schoolId));
    const nextRequests = requests.filter((r) => r.schoolId !== schoolId);
    setRequests(nextRequests);
    persistArrayDelta({ collection: 'requests', prevList: prevRequests, nextList: nextRequests });
    void persistMutation({
      collection: 'schools',
      action: 'delete',
      id: schoolId,
      schoolId,
      firestoreSync: () =>
        executeClientCascadeDelete({
          targetType: 'school',
          targetId: schoolId,
          schoolId,
          reason,
          actorRole: 'central_admin',
        }),
      successToast: b('বিদ্যালয় তালিকা থেকে স্থায়ীভাবে অপসারণ করা হয়েছে।', 'School permanently deleted.', lang),
      onRollback: () => {
        setSchools(prevSchools);
        setRequests(prevRequests);
      },
    });
    if (target) {
      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: 'বিদ্যালয় অপসারণ (Delete)',
        targetName: `${target.nameBn} (${target.code})`,
        schoolId,
        requestId: `DEL-${schoolId}`,
        oldValue: target.status,
        newValue: 'Deleted',
        reason,
      });
    }
  };

  const dispatchThreeWayStudentNotifications = (
    student: StudentRecord,
    titleBn: string,
    titleEn: string,
    messageBn: string,
    messageEn: string,
    type: NotificationItem['type'] = 'info',
    extraSchoolId?: string
  ) => {
    const stamp = Date.now();
    const newItems: NotificationItem[] = [
      {
        id: `nf-stu-ca-${stamp}`,
        roleTarget: 'central_admin',
        schoolId: student.schoolId,
        studentId: student.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      },
      {
        id: `nf-stu-sa-${stamp + 1}`,
        roleTarget: 'school_admin',
        schoolId: student.schoolId,
        studentId: student.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      },
      {
        id: `nf-stu-gd-${stamp + 2}`,
        roleTarget: 'guardian',
        schoolId: student.schoolId,
        studentId: student.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      },
    ];
    if (extraSchoolId && extraSchoolId !== student.schoolId) {
      newItems.push({
        id: `nf-stu-sa2-${stamp + 3}`,
        roleTarget: 'school_admin',
        schoolId: extraSchoolId,
        studentId: student.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      });
    }
    setNotifications((prev) => [...newItems, ...prev]);
  };

  const handleUpdateStudentStatus = (
    studentId: string,
    status: StudentStatus,
    reason: string,
    actorRole: 'central_admin' | 'school_admin' = role === 'school_admin' ? 'school_admin' : 'central_admin'
  ) => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return;
    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const transition = transitionStudentStatusSafely({
      student: target,
      nextStatus: status,
      reason,
      actor,
      actorRole,
      actorSchoolId: actorRole === 'school_admin' ? schoolAdminOwnSchool?.id : undefined,
      dateStr: new Date().toISOString().slice(0, 10),
    });
    if (!transition.allowed) {
      showToast(
        b(
          transition.errorBn ?? 'অবস্থা পরিবর্তন করার অনুমতি নেই।',
          transition.errorEn ?? 'Permission denied for student status change.',
          lang
        )
      );
      return;
    }
    if (!transition.changed) {
      showToast(b('শিক্ষার্থী ইতিমধ্যেই এই অবস্থায় রয়েছে।', 'Student is already in this status.', lang));
      return;
    }
    const updated = transition.updatedStudent;
    const nextStudents = students.map((s) => (s.id === studentId ? updated : s));
    const nextSchoolStudentCount = nextStudents.filter((s) => {
      const st = String(s.status || '');
      return s.schoolId === updated.schoolId && (st === 'active' || st === 'approved' || st === 'verified');
    }).length;
    setStudents(nextStudents);
    const syncedEnrollment = buildStudentEnrollmentRecord(
      updated,
      actorRole,
      updated.admittedByTeacherId
    );
    const prevEnrollments = studentEnrollments;
    setStudentEnrollments((prev) =>
      prev.some((e) => e.studentId === studentId)
        ? prev.map((e) => (e.studentId === studentId ? { ...e, status: syncedEnrollment.status, updatedAt: syncedEnrollment.updatedAt } : e))
        : [syncedEnrollment, ...prev]
    );
    void persistMutation({
      collection: 'studentEnrollments',
      action: 'upsert',
      item: syncedEnrollment as unknown as Record<string, unknown>,
      schoolId: updated.schoolId,
      onRollback: () => setStudentEnrollments(prevEnrollments),
    });
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: updated.schoolId,
      firestoreSync: () =>
        syncStudentWithEnrollmentAtomicToFirestore(
          updated,
          syncedEnrollment,
          actorRole === 'central_admin' || actorRole === 'school_admin'
            ? nextSchoolStudentCount
            : undefined
        ),
      successToast: b(`${updated.nameBn}-এর অবস্থা ${status} সংরক্ষিত হয়েছে।`, `Student status updated to ${status}.`, lang),
      onRollback: () => setStudents((prev) => prev.map((s) => (s.id === studentId ? target : s))),
    });
    appendAuditLog({
      who: actor,
      role: actorRole,
      what: `শিক্ষার্থীর অবস্থা পরিবর্তন (${status})`,
      targetName: `${target.nameBn} (${target.permanentId})`,
      schoolId: target.schoolId,
      studentId: target.id,
      requestId: target.permanentId,
      oldValue: target.status,
      newValue: status,
      reason,
    });
    dispatchThreeWayStudentNotifications(
      updated,
      `শিক্ষার্থীর অবস্থা আপডেট: ${status}`,
      `Student Status Updated: ${status}`,
      `${updated.nameBn} (${updated.permanentId}) — অবস্থা "${status}"। কারণ: ${reason}`,
      `${updated.nameEn} status updated to ${status}. Reason: ${reason}`,
      status === 'active' ? 'success' : status === 'suspended' ? 'warning' : 'alert'
    );
  };

  const handleDeleteStudent = (
    studentId: string,
    reason: string,
    actorRole: 'central_admin' | 'school_admin' = role === 'school_admin' ? 'school_admin' : 'central_admin'
  ) => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return;
    if (actorRole === 'school_admin' && schoolAdminOwnSchool && target.schoolId !== schoolAdminOwnSchool.id) {
      showToast(b('অন্য বিদ্যালয়ের শিক্ষার্থী ডিলিট করা যাবে না।', 'Cannot delete student from another school.', lang));
      return;
    }
    const prevStudents = students;
    const prevEnrollments = studentEnrollments;
    const prevStudentRequests = studentRequests;
    const prevDeletedIds = deletedStudentIds;
    const nextCollections = removeStudentFromCollections({
      studentId,
      students,
      studentRequests,
    });
    setDeletedStudentIds((prev) => (prev.includes(studentId) ? prev : [...prev, studentId]));
    setStudents(nextCollections.students);
    setStudentEnrollments((prev) => prev.filter((e) => e.studentId !== studentId));
    setStudentRequests(nextCollections.studentRequests);

    persistArrayDelta({
      collection: 'studentRequests',
      prevList: prevStudentRequests,
      nextList: nextCollections.studentRequests,
    });
    void persistMutation({
      collection: 'studentEnrollments',
      action: 'delete',
      id: `ENR-${studentId}`,
      schoolId: target.schoolId,
      onRollback: () => setStudentEnrollments(prevEnrollments),
    });
    void persistMutation({
      collection: 'students',
      action: 'delete',
      id: studentId,
      schoolId: target.schoolId,
      firestoreSync: () =>
        executeClientCascadeDelete({
          targetType: 'student',
          targetId: studentId,
          schoolId: target.schoolId,
          reason,
          actorRole,
        }),
      successToast: b(`${target.nameBn} তালিকা থেকে স্থায়ীভাবে ডিলিট করা হয়েছে।`, 'Student permanently deleted.', lang),
      onRollback: () => {
        setDeletedStudentIds(prevDeletedIds);
        setStudents(prevStudents);
        setStudentEnrollments(prevEnrollments);
        setStudentRequests(prevStudentRequests);
      },
    });

    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    appendAuditLog({
      who: actor,
      role: actorRole,
      what: 'শিক্ষার্থী স্থায়ীভাবে অপসারণ (Delete)',
      targetName: `${target.nameBn} (${target.permanentId})`,
      schoolId: target.schoolId,
      studentId: target.id,
      requestId: `DEL-STU-${studentId}`,
      oldValue: target.status,
      newValue: 'Deleted',
      reason,
    });
  };

  const handleBulkImportStudents = (newStudents: StudentRecord[]) => {
    if (newStudents.length === 0) return;
    const check = canPerformActionUnderSettings(systemSettings, 'new_student_registration');
    if (!check.allowed) {
      showToast(b(check.reasonBn ?? 'নতুন শিক্ষার্থী নিবন্ধন বন্ধ রয়েছে।', check.reasonEn ?? 'Student registration is paused.', lang));
      return;
    }
    const prevStudents = students;
    const prevEnrollments = studentEnrollments;
    const bulkEnrollments = newStudents.map((st) => buildStudentEnrollmentRecord(st, 'school_admin'));
    setStudents((prev) => [...newStudents, ...prev]);
    setStudentEnrollments((prev) => [...bulkEnrollments, ...prev]);
    void persistMutation({
      collection: 'studentEnrollments',
      action: 'upsert_many',
      items: bulkEnrollments as unknown as Array<Record<string, unknown>>,
      schoolId: newStudents[0].schoolId,
      onRollback: () => setStudentEnrollments(prevEnrollments),
    });
    void persistMutation({
      collection: 'students',
      action: 'upsert_many',
      items: newStudents as unknown as Array<Record<string, unknown>>,
      schoolId: newStudents[0].schoolId,
      firestoreSync: async () => {
        const outcomes = await Promise.all(
          newStudents.map((st, idx) => syncStudentWithEnrollmentAtomicToFirestore(st, bulkEnrollments[idx]))
        );
        return outcomes.find((o) => !o.ok) ?? { ok: true };
      },
      successToast: b(
        `${newStudents.length} জন শিক্ষার্থী সফলভাবে ডাটাবেজে ভর্তি ও সংরক্ষিত হয়েছে।`,
        `${newStudents.length} students imported & saved.`,
        lang
      ),
      onRollback: () => {
        setStudents(prevStudents);
        setStudentEnrollments(prevEnrollments);
      },
    });
    appendAuditLog({
      who: `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`,
      role: 'school_admin',
      what: `বাল্ক শিক্ষার্থী ইম্পোর্ট (${newStudents.length} জন)`,
      targetName: `${schoolAdminOwnSchool?.nameBn ?? 'School'} (${newStudents.length} students)`,
      schoolId: newStudents[0].schoolId,
      requestId: `BULK-${Date.now().toString().slice(-5)}`,
      oldValue: '0',
      newValue: `${newStudents.length} Active`,
      reason: 'Bulk CSV/JSON Student Import',
    });
  };

  const handleEditStudentInfo = (
    studentId: string,
    patch: StudentEditPatch,
    actorRole: 'central_admin' | 'school_admin'
  ) => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return;
    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const { updatedStudent, changedFields } = applyStudentEdit(
      target,
      patch,
      actor,
      new Date().toISOString().slice(0, 10)
    );
    setStudents((prev) => prev.map((s) => (s.id === studentId ? updatedStudent : s)));
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: updatedStudent as unknown as Record<string, unknown>,
      schoolId: updatedStudent.schoolId,
      firestoreSync: () => syncStudentToFirestore(updatedStudent),
      successToast: b(`${updatedStudent.nameBn}-এর তথ্য ডাটাবেজে সংরক্ষিত হয়েছে।`, `Student information saved.`, lang),
      onRollback: () => setStudents((prev) => prev.map((s) => (s.id === studentId ? target : s))),
    });
    appendAuditLog({
      who: actor,
      role: actorRole,
      what: 'শিক্ষার্থীর প্রোফাইল তথ্য সম্পাদনা',
      targetName: `${updatedStudent.nameBn} (${updatedStudent.permanentId})`,
      schoolId: updatedStudent.schoolId,
      studentId: updatedStudent.id,
      requestId: `SEDT-${studentId}`,
      oldValue: `${target.nameBn} (${target.className})`,
      newValue: changedFields.join(', ') || 'Profile Updated',
      reason: patch.reason,
    });
    dispatchThreeWayStudentNotifications(
      updatedStudent,
      'শিক্ষার্থীর প্রোফাইল তথ্য হালনাগাদ',
      'Student Profile Updated',
      `${updatedStudent.nameBn}-এর প্রোফাইল তথ্য (${changedFields.join(', ') || 'Profile'}) হালনাগাদ হয়েছে।`,
      `${updatedStudent.nameEn}'s profile was updated.`,
      'info'
    );
  };

  const handleTransferStudent = (
    studentId: string,
    targetSchoolId: string,
    reason: string,
    actorRole: 'central_admin' | 'school_admin'
  ) => {
    const target = students.find((s) => s.id === studentId);
    const destSchool = schools.find((s) => s.id === targetSchoolId);
    if (!target || !destSchool) return;
    if (target.schoolId === destSchool.id) {
      showToast(b('শিক্ষার্থী ইতিমধ্যেই এই বিদ্যালয়ে রয়েছেন।', 'Student is already in this school.', lang));
      return;
    }
    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const prevSchoolId = target.schoolId;
    const prevRequests = studentRequests;
    const { updatedStudent, previousSchoolNameBn } = applyStudentTransfer(
      target,
      destSchool,
      reason,
      actor,
      new Date().toISOString().slice(0, 10)
    );
    const nextRequests = studentRequests.map((r) =>
      r.studentId === studentId && r.status === 'pending' && r.category === 'school_transfer'
        ? { ...r, status: 'approved' as const }
        : r
    );
    const prevEnrollments = studentEnrollments;
    const transferredEnrollment = buildStudentEnrollmentRecord(
      updatedStudent,
      actorRole,
      updatedStudent.admittedByTeacherId
    );
    const nextStudents = students.map((s) => (s.id === studentId ? updatedStudent : s));
    const destActiveCount = nextStudents.filter((s) => {
      const st = String(s.status || '');
      return (
        s.schoolId === updatedStudent.schoolId &&
        (st === 'active' || st === 'approved' || st === 'verified')
      );
    }).length;
    setStudents(nextStudents);
    setStudentEnrollments((prev) =>
      prev.some((e) => e.studentId === studentId)
        ? prev.map((e) =>
            e.studentId === studentId
              ? {
                  ...e,
                  schoolId: updatedStudent.schoolId,
                  status: transferredEnrollment.status,
                  updatedAt: transferredEnrollment.updatedAt,
                }
              : e
          )
        : [transferredEnrollment, ...prev]
    );
    setStudentRequests(nextRequests);
    persistArrayDelta({ collection: 'studentRequests', prevList: prevRequests, nextList: nextRequests });
    void persistMutation({
      collection: 'studentEnrollments',
      action: 'upsert',
      item: transferredEnrollment as unknown as Record<string, unknown>,
      schoolId: updatedStudent.schoolId,
      onRollback: () => setStudentEnrollments(prevEnrollments),
    });
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: updatedStudent as unknown as Record<string, unknown>,
      schoolId: updatedStudent.schoolId,
      firestoreSync: async () => {
        const res = await syncStudentWithEnrollmentAtomicToFirestore(
          updatedStudent,
          transferredEnrollment,
          destActiveCount
        );
        if (res.ok && prevSchoolId && prevSchoolId !== destSchool.id) {
          void removeRtdbEntityNode(`schools/${prevSchoolId}/students/${updatedStudent.id}`);
        }
        return res;
      },
      successToast: b(`${updatedStudent.nameBn} নতুন বিদ্যালয়ে স্থানান্তরিত হয়েছেন।`, `Student transferred to ${destSchool.nameEn}.`, lang),
      onRollback: () => {
        setStudents((prev) => prev.map((s) => (s.id === studentId ? target : s)));
        setStudentEnrollments(prevEnrollments);
        setStudentRequests(prevRequests);
      },
    });
    appendAuditLog({
      who: actor,
      role: actorRole,
      what: 'শিক্ষার্থী বিদ্যালয় পরিবর্তন (School Transfer)',
      targetName: `${updatedStudent.nameBn} (${updatedStudent.permanentId})`,
      schoolId: updatedStudent.schoolId,
      studentId: updatedStudent.id,
      requestId: `STR-${updatedStudent.permanentId}`,
      oldValue: previousSchoolNameBn,
      newValue: destSchool.nameBn,
      reason,
    });
    dispatchThreeWayStudentNotifications(
      updatedStudent,
      'শিক্ষার্থীর বিদ্যালয় পরিবর্তন সম্পন্ন',
      'Student School Transfer Completed',
      `${updatedStudent.nameBn} (${updatedStudent.permanentId}): ${previousSchoolNameBn} → ${destSchool.nameBn}। কারণ: ${reason}`,
      `${updatedStudent.nameEn} transferred from ${previousSchoolNameBn} to ${destSchool.nameBn}.`,
      'success',
      prevSchoolId
    );
  };

  const handleSendStudentNotice = (
    student: StudentRecord,
    notice: NoticeItem,
    actorRole: 'central_admin' | 'school_admin'
  ) => {
    const prevNotices = notices;
    setNotices((prev) => [notice, ...prev]);
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: notice as unknown as Record<string, unknown>,
      schoolId: student.schoolId,
      firestoreSync: () => syncNoticeToFirestore(notice),
      successToast: b(`${student.nameBn}-কে নোটিশ পাঠানো হয়েছে।`, `Notice sent to ${student.nameEn}.`, lang),
      onRollback: () => setNotices(prevNotices),
    });
    appendAuditLog({
      who: notice.author,
      role: actorRole,
      what: 'শিক্ষার্থীকে নোটিশ / বার্তা প্রেরণ',
      targetName: `${student.nameBn} (${student.permanentId})`,
      schoolId: student.schoolId,
      studentId: student.id,
      requestId: notice.id,
      oldValue: 'Notice Draft',
      newValue: notice.titleBn,
      reason: notice.bodyBn,
    });
    dispatchThreeWayStudentNotifications(
      student,
      notice.titleBn,
      notice.titleEn,
      notice.bodyBn,
      notice.bodyEn,
      'info'
    );
  };

  const handleVerifyStudentDocument = (
    studentId: string,
    docId: string,
    verified: boolean,
    actorRole: 'central_admin' | 'school_admin'
  ) => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return;
    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const updated = verifyStudentDocument(
      target,
      docId,
      verified,
      actor,
      new Date().toISOString().slice(0, 10)
    );
    setStudents((prev) => prev.map((s) => (s.id === studentId ? updated : s)));
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: updated.schoolId,
      firestoreSync: () => syncStudentToFirestore(updated),
      successToast: verified
        ? b('ডকুমেন্ট যাচাইকৃত হিসেবে সংরক্ষিত হয়েছে।', 'Document marked verified.', lang)
        : b('ডকুমেন্ট যাচাই বাতিল করা হয়েছে।', 'Document verification reset.', lang),
      onRollback: () => setStudents((prev) => prev.map((s) => (s.id === studentId ? target : s))),
    });
    appendAuditLog({
      who: actor,
      role: actorRole,
      what: verified ? 'শিক্ষার্থীর ডকুমেন্ট যাচাই সম্পন্ন' : 'ডকুমেন্ট যাচাই পুনরায় খোলা',
      targetName: `${updated.nameBn} (${updated.permanentId})`,
      schoolId: updated.schoolId,
      studentId: updated.id,
      requestId: docId,
      oldValue: verified ? 'Unverified' : 'Verified',
      newValue: verified ? 'Verified' : 'Unverified',
    });
  };

  const handleProcessStudentRequest = (
    reqId: string,
    decision: 'approved' | 'rejected' | 'under_review' | 'pending',
    note: string,
    actorRole: 'central_admin' | 'school_admin'
  ) => {
    const req = studentRequests.find((r) => r.id === reqId);
    if (!req) return;
    const targetStudent = students.find((s) => s.id === req.studentId);
    if (!targetStudent) return;
    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;

    const result = processStudentChangeRequest(
      req,
      targetStudent,
      schools,
      decision,
      note,
      actor,
      actorRole,
      new Date().toISOString().slice(0, 10)
    );

    if (!result.allowed) {
      showToast(result.errorBn ?? b('অনুমতি নেই।', 'Action not permitted.', lang));
      return;
    }

    setStudentRequests((prev) => prev.map((r) => (r.id === reqId ? result.updatedRequest : r)));
    setStudents((prev) =>
      prev.map((s) => (s.id === result.updatedStudent.id ? result.updatedStudent : s))
    );
    const updatedReqEnrollment = buildStudentEnrollmentRecord(
      result.updatedStudent,
      actorRole,
      result.updatedStudent.admittedByTeacherId
    );
    const prevEnrollments = studentEnrollments;
    setStudentEnrollments((prev) =>
      prev.some((e) => e.studentId === result.updatedStudent.id)
        ? prev.map((e) =>
            e.studentId === result.updatedStudent.id
              ? {
                  ...e,
                  schoolId: result.updatedStudent.schoolId,
                  className: result.updatedStudent.className,
                  section: result.updatedStudent.section,
                  status: updatedReqEnrollment.status,
                  updatedAt: updatedReqEnrollment.updatedAt,
                }
              : e
          )
        : [updatedReqEnrollment, ...prev]
    );
    void persistMutation({
      collection: 'studentRequests',
      action: 'upsert',
      item: result.updatedRequest as unknown as Record<string, unknown>,
      schoolId: result.updatedRequest.schoolId,
      onRollback: () => setStudentRequests((prev) => prev.map((r) => (r.id === reqId ? req : r))),
    });
    void persistMutation({
      collection: 'studentEnrollments',
      action: 'upsert',
      item: updatedReqEnrollment as unknown as Record<string, unknown>,
      schoolId: result.updatedStudent.schoolId,
      onRollback: () => setStudentEnrollments(prevEnrollments),
    });
    const nextStudentsForReq = students.map((s) =>
      s.id === targetStudent.id ? result.updatedStudent : s
    );
    const nextReqSchoolStudentCount = nextStudentsForReq.filter((s) => {
      const st = String(s.status || '');
      return (
        s.schoolId === result.updatedStudent.schoolId &&
        (st === 'active' || st === 'approved' || st === 'verified')
      );
    }).length;
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: result.updatedStudent as unknown as Record<string, unknown>,
      schoolId: result.updatedStudent.schoolId,
      firestoreSync: async () => {
        const res = await syncStudentWithEnrollmentAtomicToFirestore(
          result.updatedStudent,
          updatedReqEnrollment,
          actorRole === 'central_admin' || actorRole === 'school_admin'
            ? nextReqSchoolStudentCount
            : undefined
        );
        if (res.ok && targetStudent.schoolId && targetStudent.schoolId !== result.updatedStudent.schoolId) {
          void removeRtdbEntityNode(`schools/${targetStudent.schoolId}/students/${result.updatedStudent.id}`);
        }
        return res;
      },
      successToast: b(`${req.id} সিদ্ধান্ত (${decision}) ডাটাবেজে সংরক্ষিত হয়েছে।`, `${req.id} updated to ${decision}.`, lang),
      onRollback: () => setStudents((prev) => prev.map((s) => (s.id === targetStudent.id ? targetStudent : s))),
    });

    appendAuditLog({
      who: actor,
      role: actorRole,
      what: `${req.titleBn} (${decision})`,
      targetName: `${result.updatedStudent.nameBn} (${result.updatedStudent.permanentId})`,
      schoolId: result.updatedStudent.schoolId,
      studentId: result.updatedStudent.id,
      requestId: req.id,
      oldValue: req.currentValue,
      newValue: decision === 'approved' ? req.proposedValue : decision,
      reason: note || req.reason,
    });

    dispatchThreeWayStudentNotifications(
      result.updatedStudent,
      `${req.titleBn}: ${decision}`,
      `${req.titleEn}: ${decision}`,
      `${result.updatedStudent.nameBn} (${req.id}) — ${req.proposedValue}। নোট: ${note || req.reason}`,
      `${result.updatedStudent.nameEn} (${req.id}) — ${req.proposedValue}. Note: ${note || req.reason}`,
      decision === 'approved' ? 'success' : decision === 'rejected' ? 'warning' : 'info',
      req.schoolId
    );
  };

  const handleToggleAdminStatus = (adminId: string, reason: string) => {
    const prevAdmins = adminAccounts;
    const target = adminAccounts.find((a) => a.id === adminId);
    const res = toggleSubordinateAdminStatus(adminAccounts, activeCentralAdmin, adminId);
    if (!res.ok) {
      showToast(b(res.errorBn ?? 'অনুমতি নেই।', res.errorEn ?? 'Permission denied.', lang));
      return;
    }
    setAdminAccounts(res.accounts);
    const updatedAdm = res.accounts.find((a) => a.id === adminId);
    if (updatedAdm) {
      void persistMutation({
        collection: 'adminAccounts',
        action: 'upsert',
        item: updatedAdm as unknown as Record<string, unknown>,
        successToast: b('অ্যাডমিন অ্যাকাউন্ট অবস্থা সংরক্ষিত হয়েছে।', 'Admin status saved.', lang),
        onRollback: () => setAdminAccounts(prevAdmins),
      });
    }
    if (target) {
      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: 'Admin অ্যাক্সেস পরিবর্তন',
        targetName: target.name,
        requestId: target.username,
        oldValue: target.status,
        newValue: target.status === 'active' ? 'suspended' : 'active',
        reason,
      });
    }
  };

  const handleUpdateAdminPermissions = (
    adminId: string,
    permissions: string[],
    accessLevel: AdminAccount['accessLevel']
  ) => {
    const prevAdmins = adminAccounts;
    const res = updateSubordinateAdminPermissions(
      adminAccounts,
      activeCentralAdmin,
      adminId,
      permissions,
      accessLevel
    );
    if (!res.ok) {
      showToast(b(res.errorBn ?? 'ব্যর্থ হয়েছে।', res.errorEn ?? 'Failed.', lang));
      return;
    }
    setAdminAccounts(res.accounts);
    const updatedAdm = res.accounts.find((a) => a.id === adminId);
    if (updatedAdm) {
      void persistMutation({
        collection: 'adminAccounts',
        action: 'upsert',
        item: updatedAdm as unknown as Record<string, unknown>,
        successToast: b('অ্যাডমিনের অনুমতি সফলভাবে সংরক্ষিত হয়েছে।', 'Admin permissions saved.', lang),
        onRollback: () => setAdminAccounts(prevAdmins),
      });
    }
  };

  const handleDeleteAdmin = (adminId: string) => {
    const prevAdmins = adminAccounts;
    const res = deleteSubordinateAdmin(adminAccounts, activeCentralAdmin, adminId);
    if (!res.ok) {
      showToast(b(res.errorBn ?? 'অপসারণ সম্ভব নয়।', res.errorEn ?? 'Cannot remove admin.', lang));
      return;
    }
    setAdminAccounts(res.accounts);
    void persistMutation({
      collection: 'adminAccounts',
      action: 'delete',
      id: adminId,
      successToast: b('সাব-অ্যাডমিন অ্যাকাউন্ট অপসারণ করা হয়েছে।', 'Subordinate admin removed.', lang),
      onRollback: () => setAdminAccounts(prevAdmins),
    });
  };

  const handleSubmitContactAdminMessage = (payload: {
    senderName: string;
    senderRole: Role | 'guest';
    senderSchoolId?: string;
    senderContact: string;
    subject: string;
    message: string;
  }) => {
    const created: ContactAdminMessage = {
      id: `cam-${Date.now().toString().slice(-5)}`,
      senderName: payload.senderName,
      senderRole: payload.senderRole,
      senderSchoolId: payload.senderSchoolId,
      senderContact: payload.senderContact,
      subject: payload.subject,
      message: payload.message,
      createdAt: new Date().toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: 'Pending',
    };
    setContactAdminMessages((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified || loadPortalApiToken()) {
      void persistMutation({
        collection: 'contactAdminMessages',
        action: 'upsert',
        item: created as unknown as Record<string, unknown>,
        schoolId: created.senderSchoolId,
      });
    }
    setNotifications((prev) => [
      {
        id: `nf-cam-${Date.now()}`,
        roleTarget: 'central_admin',
        category: 'message',
        priority: 'important',
        titleBn: `Admin যোগাযোগ বার্তা: ${payload.subject}`,
        titleEn: `Contact Admin Message: ${payload.subject}`,
        messageBn: `${payload.senderName} (${payload.senderRole}) একটি সরাসরি বার্তা পাঠিয়েছেন।`,
        messageEn: `${payload.senderName} (${payload.senderRole}) sent a direct support message.`,
        time: 'এইমাত্র',
        read: false,
        type: 'info',
        targetTab: 'security',
      },
      ...prev,
    ]);
    showToast(b('Main Admin ইনবক্সে আপনার বার্তা সফলভাবে পাঠানো হয়েছে।', 'Message delivered to Central Admin Inbox.', lang));
  };

  const handleUpdateContactMessageStatus = (
    id: string,
    status: ContactAdminMessage['status'],
    replyNote?: string
  ) => {
    const prevMessages = contactAdminMessages;
    const targetMsg = contactAdminMessages.find((m) => m.id === id);
    const updatedMsg = targetMsg ? { ...targetMsg, status, replyNote } : null;
    setContactAdminMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status, replyNote } : m))
    );
    if (updatedMsg) {
      void persistMutation({
        collection: 'contactAdminMessages',
        action: 'upsert',
        item: updatedMsg as unknown as Record<string, unknown>,
        schoolId: updatedMsg.senderSchoolId,
        successToast: b(`বার্তার অবস্থা "${status}" করা হয়েছে।`, `Message marked ${status}.`, lang),
        onRollback: () => setContactAdminMessages(prevMessages),
      });
    }
  };

  const handleApplyJoinSchool = (
    schoolId: string,
    designation: string,
    subjects: string[]
  ) => {
    const check = canPerformActionUnderSettings(systemSettings, 'join_school_by_code');
    if (!check.allowed) {
      showToast(b(check.reasonBn ?? 'স্কুলে যোগদান আবেদন বন্ধ রয়েছে।', check.reasonEn ?? 'School joining is currently disabled.', lang));
      return;
    }
    const targetSchool = schools.find((s) => s.id === schoolId);
    if (!targetSchool || !activeTeacherRecord) return;
    const res = createTeacherJoinApplication(
      teacherSchoolAssignments,
      activeTeacherRecord,
      targetSchool,
      designation,
      subjects
    );
    if (!res.ok || !res.assignment) {
      showToast(b(res.errorBn ?? 'আবেদন করা যায়নি।', res.errorEn ?? 'Could not apply.', lang));
      return;
    }
    const createdAssignment = res.assignment;
    const prevAssignments = teacherSchoolAssignments;
    setTeacherSchoolAssignments((prev) => [createdAssignment, ...prev]);
    setNotifications((prev) => [
      {
        id: `nf-tjoin-${Date.now()}`,
        roleTarget: 'school_admin',
        schoolId: targetSchool.id,
        category: 'account',
        priority: 'important',
        titleBn: `নতুন শিক্ষক যোগদান আবেদন: ${activeTeacherRecord.nameBn}`,
        titleEn: `New Teacher Join Request: ${activeTeacherRecord.nameEn}`,
        messageBn: `${activeTeacherRecord.teacherCode} · ${designation} পদে যোগদানের আবেদন করেছেন।`,
        messageEn: `${activeTeacherRecord.teacherCode} applied to join as ${designation}.`,
        time: 'এইমাত্র',
        read: false,
        type: 'info',
        targetTab: 'teachers',
      },
      ...prev,
    ]);
    void persistMutation({
      collection: 'teacherSchoolAssignments',
      action: 'upsert',
      item: createdAssignment as unknown as Record<string, unknown>,
      schoolId: targetSchool.id,
      firestoreSync: () =>
        syncTeacherAssignmentToFirestore('school_assignment', createdAssignment, targetSchool.id),
      successToast: b(
        `${targetSchool.nameBn}-এ যোগদানের আবেদন পাঠানো হয়েছে (Pending)।`,
        `Join application sent to ${targetSchool.nameEn}.`,
        lang
      ),
      onRollback: () => setTeacherSchoolAssignments(prevAssignments),
    });
  };

  const handleReviewTeacherJoinApplication = (
    assignmentId: string,
    decision: 'approved' | 'rejected',
    permissions?: Partial<TeacherSchoolPermissions>,
    assignedClasses?: string[],
    assignedSubjects?: string[]
  ) => {
    const prevAssignments = teacherSchoolAssignments;
    const prevTeachers = teachers;
    const target = teacherSchoolAssignments.find((a) => a.id === assignmentId);
    const updated = reviewTeacherJoinApplication(
      teacherSchoolAssignments,
      assignmentId,
      decision,
      schoolAdminOwnSchool?.headTeacher ?? 'School Admin',
      {
        permissions,
        assignedClasses,
        assignedSubjects,
      }
    );
    setTeacherSchoolAssignments(updated);
    const updatedAssign = updated.find((a) => a.id === assignmentId);

    let updatedTeacherRecord: TeacherRecord | null = null;
    if (decision === 'approved' && target) {
      const targetTeacher = teachers.find((t) => t.id === target.teacherId);
      if (targetTeacher && targetTeacher.schoolId === 'UNASSIGNED') {
        updatedTeacherRecord = {
          ...targetTeacher,
          schoolId: target.schoolId,
          schoolNameBn: target.schoolNameBn,
          status: 'active',
          approvalStatus: 'approved',
          assignedClasses: assignedClasses ?? targetTeacher.assignedClasses,
          subjects: assignedSubjects ?? targetTeacher.subjects,
        };
        setTeachers((prev) =>
          prev.map((t) => (t.id === updatedTeacherRecord!.id ? updatedTeacherRecord! : t))
        );
      }
      setActiveTeacherSchoolId(target.schoolId);
    }

    const doneToast =
      decision === 'approved'
        ? b('শিক্ষকের যোগদান আবেদন অনুমোদিত ও অনুমতি নির্ধারিত হয়েছে।', 'Teacher join application approved.', lang)
        : b('শিক্ষকের যোগদান আবেদন বাতিল করা হয়েছে।', 'Teacher join application rejected.', lang);

    if (updatedAssign) {
      void persistMutation({
        collection: 'teacherSchoolAssignments',
        action: 'upsert',
        item: updatedAssign as unknown as Record<string, unknown>,
        schoolId: updatedAssign.schoolId,
        firestoreSync: () =>
          syncTeacherAssignmentToFirestore('school_assignment', updatedAssign, updatedAssign.schoolId),
        successToast: updatedTeacherRecord ? undefined : doneToast,
        onRollback: () => {
          setTeacherSchoolAssignments(prevAssignments);
          setTeachers(prevTeachers);
        },
      });
    }
    if (updatedTeacherRecord) {
      const tSave = updatedTeacherRecord;
      void persistMutation({
        collection: 'teachers',
        action: 'upsert',
        item: tSave as unknown as Record<string, unknown>,
        schoolId: tSave.schoolId,
        firestoreSync: () => syncTeacherToFirestore(tSave),
        successToast: doneToast,
        onRollback: () => setTeachers(prevTeachers),
      });
    }
  };

  const handleToggleTeacherAssignmentStatus = (
    assignmentId: string,
    nextStatus: 'Active' | 'Suspended' | 'Inactive'
  ) => {
    const prevAssignments = teacherSchoolAssignments;
    const nextAssignments = leaveOrSuspendSchoolAssignment(prevAssignments, assignmentId, nextStatus);
    setTeacherSchoolAssignments(nextAssignments);
    const updatedAssign = nextAssignments.find((a) => a.id === assignmentId);
    if (updatedAssign) {
      void persistMutation({
        collection: 'teacherSchoolAssignments',
        action: 'upsert',
        item: updatedAssign as unknown as Record<string, unknown>,
        schoolId: updatedAssign.schoolId,
        firestoreSync: () =>
          syncTeacherAssignmentToFirestore('school_assignment', updatedAssign, updatedAssign.schoolId),
        successToast: b(
          `বিদ্যালয় দায়িত্বের অবস্থা "${nextStatus}" করা হয়েছে।`,
          `School assignment set to ${nextStatus}.`,
          lang
        ),
        onRollback: () => setTeacherSchoolAssignments(prevAssignments),
      });
    }
  };

  const handleUpdateTeacherPartB = (
    teacherId: string,
    payload: TeacherPartBUpdatePayload
  ) => {
    const existing = teachers.find((t) => t.id === teacherId);
    if (!existing) return;
    const updatedTeacher = updateTeacherPartBProfessional(existing, payload);
    setTeachers((prev) => prev.map((t) => (t.id === teacherId ? updatedTeacher : t)));
    void persistMutation({
      collection: 'teachers',
      action: 'upsert',
      item: updatedTeacher as unknown as Record<string, unknown>,
      schoolId: updatedTeacher.schoolId,
      firestoreSync: () => syncTeacherToFirestore(updatedTeacher),
      successToast: b(
        'শিক্ষকের প্রফেশনাল প্রোফাইল (অংশ-খ) হালনাগাদ হয়েছে।',
        'Teacher Part B professional profile saved.',
        lang
      ),
      onRollback: () => setTeachers((prev) => prev.map((t) => (t.id === teacherId ? existing : t))),
    });
  };

  // Teacher Governance & 3-Way Notification Helpers
  const dispatchThreeWayTeacherNotifications = (
    teacher: TeacherRecord,
    titleBn: string,
    titleEn: string,
    messageBn: string,
    messageEn: string,
    type: NotificationItem['type'] = 'info',
    extraSchoolId?: string
  ) => {
    const stamp = Date.now();
    const newItems: NotificationItem[] = [
      {
        id: `nf-tch-ca-${stamp}`,
        roleTarget: 'central_admin',
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      },
      {
        id: `nf-tch-sa-${stamp + 1}`,
        roleTarget: 'school_admin',
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      },
      {
        id: `nf-tch-tr-${stamp + 2}`,
        roleTarget: 'teacher',
        schoolId: teacher.schoolId,
        teacherId: teacher.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      },
    ];
    if (extraSchoolId && extraSchoolId !== teacher.schoolId) {
      newItems.push({
        id: `nf-tch-sa2-${stamp + 3}`,
        roleTarget: 'school_admin',
        schoolId: extraSchoolId,
        teacherId: teacher.id,
        titleBn,
        titleEn,
        messageBn,
        messageEn,
        time: 'এইমাত্র',
        read: false,
        type,
      });
    }
    setNotifications((prev) => [...newItems, ...prev]);
  };

  const handleRegisterTeacher = async (
    newTeacher: TeacherRecord,
    rawPassword?: string
  ): Promise<PortalRegistrationOutcome> => {
    const check = canPerformActionUnderSettings(systemSettings, 'new_teacher_registration');
    if (!check.allowed) {
      const msg = b(
        check.reasonBn ?? 'নতুন শিক্ষক নিবন্ধন বন্ধ রয়েছে।',
        check.reasonEn ?? 'Teacher registration is paused.',
        lang
      );
      showToast(msg);
      return { ok: false, error: msg };
    }

    const cleanEmail = (newTeacher.email || '').trim().toLowerCase();
    const cleanUsername = (newTeacher.username || '').trim().toLowerCase();
    const duplicateLocalTeacher = teachers.find(
      (t) =>
        (cleanEmail && (t.email || '').trim().toLowerCase() === cleanEmail) ||
        (cleanUsername && (t.username || '').trim().toLowerCase() === cleanUsername)
    );
    if (duplicateLocalTeacher) {
      const errMsg = b(
        'এই ইমেইল বা ইউজারনেম দিয়ে ইতিমধ্যেই একজন শিক্ষক নিবন্ধিত আছেন।',
        'A teacher with this email or username is already registered.',
        lang
      );
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }

    const reqId = `TREQ-${Date.now().toString().slice(-4)}`;
    const newTeacherReq: TeacherChangeRequest = {
      id: reqId,
      teacherId: newTeacher.id,
      teacherCode: newTeacher.teacherCode,
      teacherNameBn: newTeacher.nameBn,
      schoolId: newTeacher.schoolId,
      schoolNameBn: newTeacher.schoolNameBn,
      category: 'new_registration',
      titleBn: 'নতুন শিক্ষক নিবন্ধন / অনুমোদন',
      titleEn: 'New Teacher Registration / Approval',
      requestedBy: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      currentValue: 'New Applicant',
      proposedValue: `${newTeacher.designation} (${newTeacher.subjects.join(', ')})`,
      reason: 'নতুন শিক্ষক নিবন্ধন ও সনদ যাচাইয়ের আবেদন।',
      submittedAt: 'এইমাত্র',
      status: 'pending',
    };

    let assignedOwnerUid = newTeacher.ownerUid;
    let verificationEmailSent: boolean | undefined;
    let verificationErrorMessage: string | undefined;
    let firebaseSaved = false;

    if (newTeacher.email && rawPassword && rawPassword.length >= 6) {
      const atomicRes = await registerPortalAccountAtomic({
        email: newTeacher.email,
        password: rawPassword,
        displayName: newTeacher.nameEn || newTeacher.nameBn,
        phone: newTeacher.mobile,
        username: newTeacher.username || newTeacher.teacherCode,
        uniqueIdCode: newTeacher.teacherCode,
        requestedRole: 'teacher',
        schoolId: newTeacher.schoolId || 'GLOBAL',
        teacherId: newTeacher.id,
        entityCollection: 'teachers',
        entityDocId: newTeacher.id,
        entityPayload: buildFirestoreTeacherPayload(
          { ...newTeacher, status: 'pending' },
          'pending'
        ) as unknown as Record<string, unknown>,
        applicationId: reqId,
        applicationPayload: {
          applicationType: 'teacher',
          schoolId: newTeacher.schoolId || 'GLOBAL',
          applicantName: newTeacher.nameBn || newTeacher.nameEn,
          targetEntityId: newTeacher.id,
          details: `${newTeacher.nameBn} (${newTeacher.teacherCode})`,
        },
      });
      if (!atomicRes.ok) {
        const errMsg = mapFirebaseAuthErrorMessage(
          { code: atomicRes.errorCode, message: atomicRes.errorMessage },
          lang
        );
        showToast(errMsg);
        return { ok: false, error: errMsg };
      }
      assignedOwnerUid = atomicRes.uid;
      verificationEmailSent = atomicRes.verificationEmailSent;
      verificationErrorMessage = atomicRes.verificationErrorMessage;
      firebaseSaved = true;
    }

    const teacherWithUid: TeacherRecord = assignedOwnerUid
      ? { ...newTeacher, ownerUid: assignedOwnerUid }
      : newTeacher;

    setTeachers((prev) => [teacherWithUid, ...prev]);
    setTeacherRequests((prev) => [newTeacherReq, ...prev]);
    setRtdbSyncStatus('syncing');
    setRtdbSyncTick((v) => v + 1);

    try {
      const resp = await authorizedApiFetch('/api/portal/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: 'teacher',
          payload: rawPassword ? { ...teacherWithUid, password: rawPassword } : teacherWithUid,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        entity?: TeacherRecord;
        errorBn?: string;
        errorEn?: string;
      };
      if (!resp.ok || !data.ok) {
        if (firebaseSaved && resp.status !== 409) {
          setRtdbSyncStatus('synced');
          setRtdbSyncTick((v) => v + 1);
          showToast(
            b(
              `নতুন শিক্ষক ${teacherWithUid.nameBn} Firebase-এ নিবন্ধিত হয়েছেন।`,
              `Teacher ${teacherWithUid.nameEn} saved to Firebase.`,
              lang
            )
          );
          return {
            ok: true,
            verificationEmailSent,
            verificationErrorMessage,
            verificationEmail: cleanEmail || undefined,
          };
        }
        setTeachers((prev) => prev.filter((t) => t.id !== teacherWithUid.id));
        setTeacherRequests((prev) => prev.filter((r) => r.id !== reqId));
        setRtdbSyncStatus('error');
        setRtdbSyncTick((v) => v + 1);
        const errMsg = b(
          data.errorBn ?? 'শিক্ষক নিবন্ধন সার্ভারে সংরক্ষণ করা যায়নি।',
          data.errorEn ?? 'Teacher registration failed on server.',
          lang
        );
        showToast(errMsg);
        return { ok: false, error: errMsg };
      }

      const savedTeacher = data.entity ? { ...teacherWithUid, ...data.entity } : teacherWithUid;
      setTeachers((prev) => prev.map((t) => (t.id === teacherWithUid.id ? savedTeacher : t)));

      void persistMutation({
        collection: 'teacherRequests',
        action: 'upsert',
        item: newTeacherReq as unknown as Record<string, unknown>,
        schoolId: savedTeacher.schoolId,
        firestoreSync: () =>
          submitApplicationToFirestore(
            {
              id: reqId,
              type: 'teacher',
              typeLabelBn: 'নতুন শিক্ষক নিবন্ধন / অনুমোদন',
              typeLabelEn: 'New Teacher Registration / Approval',
              applicantName: savedTeacher.nameBn,
              schoolName: savedTeacher.schoolNameBn,
              schoolId: savedTeacher.schoolId,
              targetEntityId: savedTeacher.id,
              submittedAt: 'এইমাত্র',
              status: 'pending',
              priority: 'normal',
              details: `${savedTeacher.designation} (${savedTeacher.subjects.join(', ')})`,
            },
            'teacher'
          ),
      });

      if (auth.currentUser?.emailVerified) {
        await syncTeacherToFirestore(savedTeacher);
      }
      setRtdbSyncStatus('synced');
      setRtdbSyncTick((v) => v + 1);

      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: 'নতুন শিক্ষক নিবন্ধন আবেদন',
        targetName: `${savedTeacher.nameBn} (${savedTeacher.teacherCode})`,
        schoolId: savedTeacher.schoolId,
        teacherId: savedTeacher.id,
        requestId: reqId,
        oldValue: 'New',
        newValue: 'pending',
      });
      dispatchThreeWayTeacherNotifications(
        savedTeacher,
        'নতুন শিক্ষক নিবন্ধন আবেদন',
        'New Teacher Registration',
        `${savedTeacher.nameBn} (${savedTeacher.teacherCode}) নিবন্ধনের জন্য যুক্ত হয়েছেন।`,
        `${savedTeacher.nameEn} (${savedTeacher.teacherCode}) submitted for approval.`,
        'info'
      );
      showToast(
        b(
          `নতুন শিক্ষক ${savedTeacher.nameBn} নিবন্ধিত ও ডাটাবেজে সংরক্ষিত হয়েছেন।`,
          `Teacher ${savedTeacher.nameEn} registered and saved.`,
          lang
        )
      );
      return {
        ok: true,
        verificationEmailSent,
        verificationErrorMessage,
        verificationEmail: cleanEmail || undefined,
      };
    } catch {
      if (firebaseSaved) {
        setRtdbSyncStatus('synced');
        setRtdbSyncTick((v) => v + 1);
        showToast(
          b(
            `নতুন শিক্ষক ${teacherWithUid.nameBn} সরাসরি Firebase Auth ও Firestore-এ নিবন্ধিত হয়েছেন।`,
            `Teacher ${teacherWithUid.nameEn} registered in Firebase Auth & Firestore.`,
            lang
          )
        );
        return {
          ok: true,
          verificationEmailSent,
          verificationErrorMessage,
          verificationEmail: cleanEmail || undefined,
        };
      }
      setTeachers((prev) => prev.filter((t) => t.id !== teacherWithUid.id));
      setTeacherRequests((prev) => prev.filter((r) => r.id !== reqId));
      setRtdbSyncStatus('error');
      setRtdbSyncTick((v) => v + 1);
      const errMsg = b(
        'ইন্টারনেট বা সার্ভার সংযোগ না থাকায় শিক্ষক নিবন্ধন সম্পন্ন হয়নি।',
        'Unable to reach server to complete teacher registration.',
        lang
      );
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  const handleEditTeacherInfo = (teacherId: string, patch: TeacherEditPatch) => {
    const actor = `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const existing = teachers.find((t) => t.id === teacherId);
    if (!existing) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const { updatedTeacher } = applyTeacherEdit(existing, patch, actor, todayIso);
    setTeachers((prev) => prev.map((t) => (t.id === teacherId ? updatedTeacher : t)));
    void persistMutation({
      collection: 'teachers',
      action: 'upsert',
      item: updatedTeacher as unknown as Record<string, unknown>,
      schoolId: updatedTeacher.schoolId,
      firestoreSync: () => syncTeacherToFirestore(updatedTeacher),
      successToast: b(`${updatedTeacher.nameBn}-এর তথ্য হালনাগাদ হয়েছে।`, `Teacher profile updated.`, lang),
      onRollback: () => setTeachers((prev) => prev.map((t) => (t.id === teacherId ? existing : t))),
    });
    appendAuditLog({
      who: actor,
      role: 'central_admin',
      what: 'শিক্ষকের তথ্য পরিবর্তন (Edit)',
      targetName: `${updatedTeacher.nameBn} (${updatedTeacher.teacherCode})`,
      schoolId: updatedTeacher.schoolId,
      teacherId: updatedTeacher.id,
      requestId: `TEDIT-${teacherId}`,
      oldValue: `${existing.designation} · ${existing.mobile}`,
      newValue: `${updatedTeacher.designation} · ${updatedTeacher.mobile}`,
      reason: patch.reason,
    });
    dispatchThreeWayTeacherNotifications(
      updatedTeacher,
      'শিক্ষকের প্রোফাইল তথ্য হালনাগাদ',
      'Teacher Profile Updated',
      `${updatedTeacher.nameBn}-এর তথ্য সংশোধন করা হয়েছে: ${patch.reason || 'Profile updated'}`,
      `${updatedTeacher.nameEn}'s profile was updated: ${patch.reason || 'Profile updated'}`,
      'info'
    );
  };

  const handleTeacherWorkflowAction = (
    teacherId: string,
    payload: TeacherWorkflowActionPayload,
    actorRole: 'central_admin' | 'school_admin' = 'central_admin'
  ) => {
    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const existing = teachers.find((t) => t.id === teacherId);
    if (!existing) return;
    const prevSchoolId = existing.schoolId;
    const todayIso = new Date().toISOString().slice(0, 10);
    const { updatedTeacher, fromValue, toValue, categoryMeta } = applyTeacherWorkflowAction(
      existing,
      payload,
      actor,
      todayIso
    );

    const prevAssignments = teacherSchoolAssignments;
    const prevSlots = routineSlots;
    const prevSchools = schools;

    setTeachers((prev) => prev.map((t) => (t.id === teacherId ? updatedTeacher : t)));

    if (prevSchoolId !== updatedTeacher.schoolId) {
      const updatedAssignments = prevAssignments.map((a) =>
        a.teacherId === teacherId && a.schoolId === prevSchoolId
          ? {
              ...a,
              schoolId: updatedTeacher.schoolId,
              schoolNameBn: updatedTeacher.schoolNameBn,
              approvalStatus: 'approved' as const,
              employmentStatus: 'Active' as const,
              approvedAt: todayIso,
              approvedBy: actor,
            }
          : a
      );
      const hasTarget = updatedAssignments.some(
        (a) => a.teacherId === teacherId && a.schoolId === updatedTeacher.schoolId
      );
      if (!hasTarget) {
        updatedAssignments.unshift({
          id: `TSA-${Date.now().toString().slice(-5)}`,
          teacherId: updatedTeacher.id,
          teacherCode: updatedTeacher.teacherCode,
          schoolId: updatedTeacher.schoolId,
          schoolNameBn: updatedTeacher.schoolNameBn,
          designation: updatedTeacher.designation,
          joiningDate: todayIso,
          department: updatedTeacher.subjects?.[0] || 'General',
          assignedClasses: updatedTeacher.assignedClasses ?? [],
          assignedSubjects: updatedTeacher.subjects ?? [],
          sections: ['A'],
          room: '101',
          employmentStatus: 'Active',
          approvalStatus: 'approved',
          appliedAt: todayIso,
          approvedAt: todayIso,
          approvedBy: actor,
          permissions: {
            addStudent: true,
            createNotice: true,
            generateDocs: true,
            takeAttendance: true,
          },
        });
      }
      setTeacherSchoolAssignments(updatedAssignments);
      persistArrayDelta({
        collection: 'teacherSchoolAssignments',
        prevList: prevAssignments,
        nextList: updatedAssignments,
        firestoreSyncItem: (a) => syncTeacherAssignmentToFirestore('school_assignment', a, a.schoolId),
      });

      const nextSlots = prevSlots.map((slot) =>
        slot.teacherId === teacherId && (!slot.schoolId || slot.schoolId === prevSchoolId)
          ? { ...slot, teacherId: '', teacherName: `${slot.teacherName} (Transferred)` }
          : slot
      );
      setRoutineSlots(nextSlots);
      persistArrayDelta({
        collection: 'routineSlots',
        prevList: prevSlots,
        nextList: nextSlots,
        firestoreSyncItem: (s) =>
          syncRoutineToFirestore('slot', s, s.schoolId || updatedTeacher.schoolId),
      });
    }

    void persistMutation({
      collection: 'teachers',
      action: 'upsert',
      item: updatedTeacher as unknown as Record<string, unknown>,
      schoolId: updatedTeacher.schoolId,
      firestoreSync: async () => {
        const res = await syncTeacherToFirestore(updatedTeacher);
        if (prevSchoolId && prevSchoolId !== updatedTeacher.schoolId) {
          await removeRtdbEntityNode(`schools/${prevSchoolId}/teachers/${updatedTeacher.id}`);
        }
        return res;
      },
      successToast: b(`${categoryMeta.labelBn} সম্পন্ন হয়েছে।`, `${categoryMeta.labelEn} applied.`, lang),
      onRollback: () => {
        setTeachers((prev) => prev.map((t) => (t.id === teacherId ? existing : t)));
        setTeacherSchoolAssignments(prevAssignments);
        setRoutineSlots(prevSlots);
        setSchools(prevSchools);
      },
    });

    // Sync Head Teacher / School Admin name if school_admin_role_change was executed
    if (payload.category === 'school_admin_role_change') {
      const targetSchool = prevSchools.find((s) => s.id === updatedTeacher.schoolId);
      if (targetSchool) {
        const updatedSchool: SchoolRecord = { ...targetSchool, headTeacher: updatedTeacher.nameBn };
        setSchools((prev) => prev.map((s) => (s.id === updatedTeacher.schoolId ? updatedSchool : s)));
        syncSchoolAndNotifyFailure(updatedSchool);
      }
    }

    appendAuditLog({
      who: actor,
      role: actorRole,
      what: categoryMeta.labelBn,
      targetName: `${updatedTeacher.nameBn} (${updatedTeacher.teacherCode})`,
      schoolId: updatedTeacher.schoolId,
      teacherId: updatedTeacher.id,
      requestId: `TWF-${Date.now().toString().slice(-4)}`,
      oldValue: fromValue,
      newValue: toValue,
      reason: payload.reason,
    });

    dispatchThreeWayTeacherNotifications(
      updatedTeacher,
      categoryMeta.labelBn,
      categoryMeta.labelEn,
      `${updatedTeacher.nameBn}-এর জন্য "${categoryMeta.labelBn}" অনুমোদিত ও কার্যকর হয়েছে। (${payload.reason})`,
      `"${categoryMeta.labelEn}" applied for ${updatedTeacher.nameEn}. (${payload.reason})`,
      updatedTeacher.status === 'active' ? 'success' : 'warning',
      prevSchoolId
    );
  };

  const handleTransferTeacher = (
    teacherId: string,
    targetSchoolId: string,
    reason: string,
    actorRole: 'central_admin' | 'school_admin' = role === 'school_admin' ? 'school_admin' : 'central_admin'
  ) => {
    const existing = teachers.find((t) => t.id === teacherId);
    const destSchool = schools.find((s) => s.id === targetSchoolId);
    if (!existing || !destSchool) return;
    if (actorRole === 'school_admin' && schoolAdminOwnSchool && existing.schoolId !== schoolAdminOwnSchool.id) {
      showToast(b('অন্য বিদ্যালয়ের শিক্ষক বদলি করা যাবে না।', 'Cannot transfer teacher from another school.', lang));
      return;
    }
    if (existing.schoolId === destSchool.id) {
      showToast(b('শিক্ষক ইতিমধ্যেই এই বিদ্যালয়ে কর্মরত আছেন।', 'Teacher is already assigned to this school.', lang));
      return;
    }
    handleTeacherWorkflowAction(
      teacherId,
      {
        category: 'transfer_approval',
        targetSchoolId: destSchool.id,
        targetSchoolNameBn: destSchool.nameBn,
        reason: reason.trim() || b('প্রশাসনিক বদলি', 'Administrative Transfer', lang),
      },
      actorRole
    );
  };

  const handleUpdateTeacherStatus = (
    teacherId: string,
    status: TeacherStatus,
    reason: string,
    actorRole: 'central_admin' | 'school_admin' = role === 'school_admin' ? 'school_admin' : 'central_admin'
  ) => {
    const existing = teachers.find((t) => t.id === teacherId);
    if (!existing) return;
    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const todayIso = new Date().toISOString().slice(0, 10);
    const transition = transitionTeacherStatusSafely({
      teacher: existing,
      newStatus: status,
      reason,
      actor,
      actorRole,
      actorSchoolId: actorRole === 'school_admin' ? schoolAdminOwnSchool?.id : undefined,
      dateIso: todayIso,
    });
    if (!transition.allowed) {
      showToast(
        b(
          transition.errorBn ?? 'শিক্ষকের অবস্থা পরিবর্তন করার অনুমতি আপনার নেই।',
          transition.errorEn ?? 'Permission denied for teacher status change.',
          lang
        )
      );
      return;
    }
    if (!transition.changed) {
      showToast(b('শিক্ষক ইতিমধ্যেই এই অবস্থায় রয়েছেন।', 'Teacher is already in this status.', lang));
      return;
    }
    const updated = transition.updatedTeacher;
    setTeachers((prev) => prev.map((t) => (t.id === teacherId ? updated : t)));
    void persistMutation({
      collection: 'teachers',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: updated.schoolId,
      firestoreSync: () => syncTeacherToFirestore(updated),
      successToast: b(`${updated.nameBn}-এর অবস্থা ${status} করা হয়েছে।`, `Teacher status updated to ${status}.`, lang),
      onRollback: () => setTeachers((prev) => prev.map((t) => (t.id === teacherId ? existing : t))),
    });
    if (
      status === 'active' ||
      status === 'suspended' ||
      status === 'rejected' ||
      status === 'deactivated'
    ) {
      const matchingTReq = teacherRequests.find(
        (r) => r.teacherId === updated.id && (r.category === 'new_registration' || r.category === 'appointment_approval')
      );
      void syncEntityUserStatusInFirestore({
        collectionName: 'teachers',
        entityId: updated.id,
        ownerUid: updated.ownerUid,
        email: updated.email,
        displayName: updated.nameEn || updated.nameBn,
        decision:
          status === 'active'
            ? 'approve'
            : status === 'suspended'
              ? 'suspend'
              : status === 'rejected'
                ? 'reject'
                : 'deactivate',
        role: 'teacher',
        schoolId: updated.schoolId,
        note: reason,
        actorRole,
        applicationId: matchingTReq?.id,
      }).then((syncRes) => {
        if (!syncRes.ok) {
          showToast(
            b(
              `Teacher Firebase প্রোফাইল সিঙ্ক হয়নি: ${syncRes.message}`,
              `Teacher Firebase user sync warning: ${syncRes.message}`,
              lang
            )
          );
        } else {
          if (syncRes.rtdbWarning) {
            showToast(b(syncRes.rtdbWarning, syncRes.message, lang));
          }
          if (syncRes.targetUid && updated.ownerUid !== syncRes.targetUid) {
            const linkedTeacher: TeacherRecord = { ...updated, ownerUid: syncRes.targetUid };
            setTeachers((prev) =>
              prev.map((t) => (t.id === updated.id ? linkedTeacher : t))
            );
            void persistMutation({
              collection: 'teachers',
              action: 'upsert',
              item: linkedTeacher as unknown as Record<string, unknown>,
              schoolId: linkedTeacher.schoolId,
              firestoreSync: () => syncTeacherToFirestore(linkedTeacher),
            });
          }
        }
      });
    }
    const matchingGenericTeacherReq = requests.find(
      (r) =>
        r.id === `REQ-TCH-${updated.id}` ||
        (r.type === 'teacher' && r.targetEntityId === updated.id)
    );
    if (matchingGenericTeacherReq) {
      const mappedApprovalStatus: ApprovalRequest['status'] =
        status === 'active'
          ? 'verified'
          : status === 'under_review'
            ? 'under_review'
            : status === 'suspended'
              ? 'suspended'
              : status === 'rejected' || status === 'deactivated'
                ? 'rejected'
                : 'pending';
      if (matchingGenericTeacherReq.status !== mappedApprovalStatus) {
        const nextReq: ApprovalRequest = { ...matchingGenericTeacherReq, status: mappedApprovalStatus };
        setRequests((prev) => prev.map((r) => (r.id === matchingGenericTeacherReq.id ? nextReq : r)));
        void persistMutation({
          collection: 'requests',
          action: 'upsert',
          item: nextReq as unknown as Record<string, unknown>,
          schoolId: updated.schoolId,
        });
      }
    }
    const matchingTChangeReq = teacherRequests.find(
      (r) =>
        r.teacherId === updated.id &&
        (r.category === 'new_registration' || r.category === 'appointment_approval')
    );
    if (matchingTChangeReq) {
      const mappedTReqStatus: TeacherChangeRequest['status'] =
        status === 'active'
          ? 'approved'
          : status === 'under_review'
            ? 'under_review'
            : status === 'rejected' || status === 'deactivated'
              ? 'rejected'
              : matchingTChangeReq.status;
      if (matchingTChangeReq.status !== mappedTReqStatus) {
        const nextTReq: TeacherChangeRequest = { ...matchingTChangeReq, status: mappedTReqStatus };
        setTeacherRequests((prev) => prev.map((r) => (r.id === matchingTChangeReq.id ? nextTReq : r)));
        void persistMutation({
          collection: 'teacherRequests',
          action: 'upsert',
          item: nextTReq as unknown as Record<string, unknown>,
          schoolId: updated.schoolId,
        });
      }
    }
    appendAuditLog({
      who: actor,
      role: actorRole,
      what:
        status === 'active'
          ? 'শিক্ষক অনুমোদন / পুনর্বহাল'
          : status === 'pending'
            ? 'শিক্ষক অপেক্ষমাণ (Pending) তালিকায় স্থানান্তর'
            : status === 'suspended'
              ? 'শিক্ষক সাময়িক স্থগিত'
              : status === 'rejected'
                ? 'শিক্ষক আবেদন প্রত্যাখ্যান'
                : status === 'deactivated'
                  ? 'শিক্ষক নিষেধাজ্ঞা / বাতিল'
                  : 'শিক্ষকের অবস্থা পরিবর্তন',
      targetName: `${updated.nameBn} (${updated.teacherCode})`,
      schoolId: updated.schoolId,
      teacherId: updated.id,
      requestId: `TSTS-${teacherId}`,
      oldValue: existing.status,
      newValue: status,
      reason,
    });
    dispatchThreeWayTeacherNotifications(
      updated,
      status === 'active'
        ? 'শিক্ষক প্রোফাইল অনুমোদিত ও সক্রিয়'
        : status === 'suspended'
          ? 'শিক্ষক সাময়িক স্থগিত'
          : 'শিক্ষকের অবস্থায় পরিবর্তন',
      `Teacher Status: ${status}`,
      `${updated.nameBn}-এর অবস্থা "${status}" করা হয়েছে। কারণ: ${reason}`,
      `${updated.nameEn} status changed to ${status}. Reason: ${reason}`,
      status === 'active' ? 'success' : status === 'suspended' || status === 'rejected' ? 'warning' : 'alert'
    );
  };

  const handleDeleteTeacher = (
    teacherId: string,
    reason: string,
    actorRole: 'central_admin' | 'school_admin' = role === 'school_admin' ? 'school_admin' : 'central_admin'
  ) => {
    const existing = teachers.find((t) => t.id === teacherId);
    if (!existing) return;
    if (actorRole === 'school_admin' && schoolAdminOwnSchool && existing.schoolId !== schoolAdminOwnSchool.id) {
      showToast(b('অন্য বিদ্যালয়ের শিক্ষক ডিলিট করা যাবে না।', 'Cannot delete teacher from another school.', lang));
      return;
    }
    const prevTeachers = teachers;
    const prevRequests = teacherRequests;
    const prevSchoolAssignments = teacherSchoolAssignments;
    const prevAssignments = teacherAssignments;
    const prevRoutineSlots = routineSlots;
    const prevDeletedTeacherIds = deletedTeacherIds;
    const next = removeTeacherFromCollections({
      teacherId,
      teachers,
      teacherRequests,
      teacherSchoolAssignments,
      teacherAssignments,
    });
    const nextSlots = routineSlots.map((slot) =>
      slot.teacherId === teacherId
        ? { ...slot, teacherId: '', teacherName: `${slot.teacherName} (Removed)` }
        : slot
    );

    setDeletedTeacherIds((prev) => (prev.includes(teacherId) ? prev : [...prev, teacherId]));
    setTeachers(next.teachers);
    setTeacherRequests(next.teacherRequests);
    setTeacherSchoolAssignments(next.teacherSchoolAssignments);
    setTeacherAssignments(next.teacherAssignments);
    setRoutineSlots(nextSlots);

    persistArrayDelta({
      collection: 'teacherRequests',
      prevList: prevRequests,
      nextList: next.teacherRequests,
    });
    persistArrayDelta({
      collection: 'teacherSchoolAssignments',
      prevList: prevSchoolAssignments,
      nextList: next.teacherSchoolAssignments,
    });
    persistArrayDelta({
      collection: 'teacherAssignments',
      prevList: prevAssignments,
      nextList: next.teacherAssignments,
    });
    persistArrayDelta({
      collection: 'routineSlots',
      prevList: prevRoutineSlots,
      nextList: nextSlots,
    });

    void persistMutation({
      collection: 'teachers',
      action: 'delete',
      id: teacherId,
      schoolId: existing.schoolId,
      firestoreSync: () =>
        executeClientCascadeDelete({
          targetType: 'teacher',
          targetId: teacherId,
          schoolId: existing.schoolId,
          reason,
          actorRole,
        }),
      successToast: b(`${existing.nameBn} তালিকা থেকে স্থায়ীভাবে ডিলিট করা হয়েছে।`, 'Teacher permanently deleted.', lang),
      onRollback: () => {
        setDeletedTeacherIds(prevDeletedTeacherIds);
        setTeachers(prevTeachers);
        setTeacherRequests(prevRequests);
        setTeacherSchoolAssignments(prevSchoolAssignments);
        setTeacherAssignments(prevAssignments);
        setRoutineSlots(prevRoutineSlots);
      },
    });

    const actor =
      actorRole === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    appendAuditLog({
      who: actor,
      role: actorRole,
      what: 'শিক্ষক স্থায়ীভাবে অপসারণ (Delete)',
      targetName: `${existing.nameBn} (${existing.teacherCode})`,
      schoolId: existing.schoolId,
      teacherId: existing.id,
      requestId: `DEL-TCH-${teacherId}`,
      oldValue: existing.status,
      newValue: 'Deleted',
      reason,
    });
  };

  const handleSendTeacherNotice = (teacher: TeacherRecord, notice: NoticeItem) => {
    const prevNotices = notices;
    setNotices((prev) => [notice, ...prev]);
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: notice as unknown as Record<string, unknown>,
      schoolId: notice.schoolId ?? teacher.schoolId,
      firestoreSync: () => syncNoticeToFirestore(notice),
      successToast: b(`${teacher.nameBn}-কে নোটিশ ও নোটিফিকেশন পাঠানো হয়েছে।`, `Notice sent to ${teacher.nameEn}.`, lang),
      onRollback: () => setNotices(prevNotices),
    });
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'শিক্ষককে নোটিশ প্রেরণ',
      targetName: `${teacher.nameBn} (${teacher.teacherCode})`,
      schoolId: teacher.schoolId,
      teacherId: teacher.id,
      requestId: notice.id,
      oldValue: 'Notice',
      newValue: notice.titleBn,
      reason: notice.bodyBn,
    });
    dispatchThreeWayTeacherNotifications(
      teacher,
      notice.titleBn,
      notice.titleEn,
      notice.bodyBn,
      notice.bodyEn,
      'info'
    );
  };

  const handleProcessTeacherRequest = (
    reqId: string,
    decision: 'approved' | 'rejected' | 'under_review',
    note: string
  ) => {
    const req = teacherRequests.find((r) => r.id === reqId);
    if (!req) return;
    const actor = `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`;
    const todayIso = new Date().toISOString().slice(0, 10);
    const updatedReq: TeacherChangeRequest = {
      ...req,
      status: decision,
      reason: note ? `${req.reason} · [${note}]` : req.reason,
    };
    setTeacherRequests((prev) => prev.map((r) => (r.id === reqId ? updatedReq : r)));

    const targetTeacher = teachers.find((t) => t.id === req.teacherId);
    if (!targetTeacher) {
      void persistMutation({
        collection: 'teacherRequests',
        action: 'upsert',
        item: updatedReq as unknown as Record<string, unknown>,
        schoolId: updatedReq.schoolId,
        onRollback: () => setTeacherRequests((prev) => prev.map((r) => (r.id === reqId ? req : r))),
      });
      return;
    }

    let updatedTeacher = targetTeacher;
    if (decision === 'approved') {
      if (req.category === 'new_registration' || req.category === 'appointment_approval') {
        updatedTeacher = executeTeacherStatusChange(
          targetTeacher,
          'active',
          note || req.reason,
          actor,
          todayIso
        );
      } else {
        updatedTeacher = applyTeacherWorkflowAction(
          targetTeacher,
          {
            category: req.category,
            targetSchoolId: req.targetSchoolId,
            targetSchoolNameBn: req.targetSchoolNameBn,
            newDesignation: req.newDesignation ?? req.proposedValue,
            newSubjects: req.newSubjects,
            newAssignedClasses: req.newAssignedClasses,
            newJoiningDate: req.newJoiningDate ?? req.proposedValue,
            newBranch: req.newBranch,
            newDuty: req.newDuty,
            leaveRange: req.leaveRange ?? req.proposedValue,
            reason: note || req.reason,
          },
          actor,
          todayIso
        ).updatedTeacher;
      }
    } else if (decision === 'under_review') {
      updatedTeacher = executeTeacherStatusChange(
        targetTeacher,
        'under_review',
        note || 'কেন্দ্রীয় পর্যালোচনা চলছে',
        actor,
        todayIso
      );
    } else if (decision === 'rejected') {
      updatedTeacher = executeTeacherStatusChange(
        targetTeacher,
        targetTeacher.status === 'pending' || targetTeacher.status === 'under_review'
          ? 'rejected'
          : targetTeacher.status,
        note || 'আবেদন প্রত্যাখ্যাত',
        actor,
        todayIso
      );
    }

    setTeachers((prev) => prev.map((t) => (t.id === updatedTeacher.id ? updatedTeacher : t)));
    void persistMutation({
      collection: 'teacherRequests',
      action: 'upsert',
      item: updatedReq as unknown as Record<string, unknown>,
      schoolId: updatedReq.schoolId,
      onRollback: () => setTeacherRequests((prev) => prev.map((r) => (r.id === reqId ? req : r))),
    });
    void persistMutation({
      collection: 'teachers',
      action: 'upsert',
      item: updatedTeacher as unknown as Record<string, unknown>,
      schoolId: updatedTeacher.schoolId,
      firestoreSync: async () => {
        const res = await syncTeacherToFirestore(updatedTeacher);
        if (targetTeacher.schoolId && targetTeacher.schoolId !== updatedTeacher.schoolId) {
          await removeRtdbEntityNode(`schools/${targetTeacher.schoolId}/teachers/${updatedTeacher.id}`);
        }
        return res;
      },
      successToast: b(
        `${req.id} (${targetTeacher.nameBn}) — ${decision} সম্পন্ন হয়েছে।`,
        `${req.id} updated to ${decision}.`,
        lang
      ),
      onRollback: () => {
        setTeachers((prev) => prev.map((t) => (t.id === targetTeacher.id ? targetTeacher : t)));
        setTeacherRequests((prev) => prev.map((r) => (r.id === reqId ? req : r)));
      },
    });

    if (
      updatedTeacher.status === 'active' ||
      updatedTeacher.status === 'rejected' ||
      updatedTeacher.status === 'suspended' ||
      updatedTeacher.status === 'deactivated'
    ) {
      void syncEntityUserStatusInFirestore({
        collectionName: 'teachers',
        entityId: updatedTeacher.id,
        ownerUid: updatedTeacher.ownerUid,
        email: updatedTeacher.email,
        displayName: updatedTeacher.nameEn || updatedTeacher.nameBn,
        decision:
          updatedTeacher.status === 'active'
            ? 'approve'
            : updatedTeacher.status === 'suspended'
              ? 'suspend'
              : updatedTeacher.status === 'rejected'
                ? 'reject'
                : 'deactivate',
        role: 'teacher',
        schoolId: updatedTeacher.schoolId,
        note: note || req.reason,
        actorRole: 'central_admin',
        applicationId: req.id,
      }).then((syncRes) => {
        if (!syncRes.ok) {
          showToast(
            b(
              `Teacher Firebase প্রোফাইল সিঙ্ক হয়নি: ${syncRes.message}`,
              `Teacher Firebase user sync warning: ${syncRes.message}`,
              lang
            )
          );
        } else {
          if (syncRes.rtdbWarning) {
            showToast(b(syncRes.rtdbWarning, syncRes.message, lang));
          }
          if (syncRes.targetUid && updatedTeacher.ownerUid !== syncRes.targetUid) {
            const linkedTeacher: TeacherRecord = { ...updatedTeacher, ownerUid: syncRes.targetUid };
            setTeachers((prev) =>
              prev.map((t) => (t.id === updatedTeacher.id ? linkedTeacher : t))
            );
            void persistMutation({
              collection: 'teachers',
              action: 'upsert',
              item: linkedTeacher as unknown as Record<string, unknown>,
              schoolId: linkedTeacher.schoolId,
              firestoreSync: () => syncTeacherToFirestore(linkedTeacher),
            });
          }
        }
      });
    }
    const matchingPortalTReq = requests.find(
      (r) =>
        r.id === `REQ-TCH-${updatedTeacher.id}` ||
        (r.type === 'teacher' && r.targetEntityId === updatedTeacher.id)
    );
    if (matchingPortalTReq) {
      const mappedPortalStatus: ApprovalRequest['status'] =
        updatedTeacher.status === 'active'
          ? 'verified'
          : updatedTeacher.status === 'under_review'
            ? 'under_review'
            : updatedTeacher.status === 'suspended'
              ? 'suspended'
              : updatedTeacher.status === 'rejected' || updatedTeacher.status === 'deactivated'
                ? 'rejected'
                : 'pending';
      if (matchingPortalTReq.status !== mappedPortalStatus) {
        const nextReq: ApprovalRequest = { ...matchingPortalTReq, status: mappedPortalStatus };
        setRequests((prev) => prev.map((r) => (r.id === matchingPortalTReq.id ? nextReq : r)));
        void persistMutation({
          collection: 'requests',
          action: 'upsert',
          item: nextReq as unknown as Record<string, unknown>,
          schoolId: updatedTeacher.schoolId,
        });
      }
    }

    appendAuditLog({
      who: actor,
      role: 'central_admin',
      what: `${req.titleBn} (${decision})`,
      targetName: `${targetTeacher.nameBn} (${targetTeacher.teacherCode})`,
      schoolId: updatedTeacher.schoolId,
      teacherId: updatedTeacher.id,
      requestId: req.id,
      oldValue: req.currentValue,
      newValue: decision === 'approved' ? req.proposedValue : decision,
      reason: note || req.reason,
    });

    dispatchThreeWayTeacherNotifications(
      updatedTeacher,
      `${req.titleBn}: ${decision === 'approved' ? 'অনুমোদিত' : decision === 'rejected' ? 'প্রত্যাখ্যাত' : 'পর্যালোচনাধীন'}`,
      `${req.titleEn}: ${decision}`,
      `${targetTeacher.nameBn} (${req.id}) — ${req.proposedValue}। নোট: ${note || req.reason}`,
      `${targetTeacher.nameEn} (${req.id}) — ${req.proposedValue}. Note: ${note || req.reason}`,
      decision === 'approved' ? 'success' : decision === 'rejected' ? 'warning' : 'info',
      targetTeacher.schoolId
    );
  };

  const handleVisitTeacherDashboard = (teacher: TeacherRecord) => {
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'শিক্ষক ড্যাশবোর্ড ভিজিট (Admin Visit Mode)',
      targetName: `${teacher.nameBn} (${teacher.teacherCode})`,
      schoolId: teacher.schoolId,
      teacherId: teacher.id,
      requestId: `TVISIT-${teacher.teacherCode}`,
      oldValue: 'Admin Directory',
      newValue: 'Teacher Dashboard Viewed',
    });
  };

  const handleVisitParentDashboard = (
    parent: ParentAccountRecord,
    actorRole: 'central_admin' | 'school_admin' = 'central_admin'
  ) => {
    const firstChild = students.find((s) => parent.linkedChildIds.includes(s.id));
    appendAuditLog({
      who:
        actorRole === 'school_admin'
          ? `${schoolAdminOwnSchool?.headTeacher || 'School Admin'} (${schoolAdminOwnSchool?.code || 'School'} Admin)`
          : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: actorRole,
      what: 'অভিভাবক (Parent) আইডি ও ড্যাশবোর্ড ভিজিট (Admin Visit Mode)',
      targetName: `${parent.name} (${parent.uniqueIdCode})`,
      schoolId: parent.schoolId ?? firstChild?.schoolId ?? schoolAdminOwnSchool?.id,
      requestId: `PVISIT-${parent.uniqueIdCode}`,
      oldValue: 'Parent Directory',
      newValue: 'Parent Dashboard Viewed',
    });
  };

  // Governance Permission, Verification (Separate from Approval), ID Re-issue & TC Handlers
  const handleTogglePermission = (targetRole: AdminReviewerRole, key: PermissionKey) => {
    setPermissionMatrix((prev) => toggleRolePermission(prev, targetRole, key));
  };

  const handleVerifySchool = (
    schoolId: string,
    note: string,
    decision: 'verified' | 'flagged' = 'verified'
  ) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const actor = `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (${activeReviewerRole})`;
    const dateStr = new Date().toISOString().slice(0, 10);
    const updatedSchool: SchoolRecord = {
      ...target,
      verificationStatus: decision,
      verifiedBy: actor,
      verificationNote: note || (decision === 'verified' ? 'সকল তথ্য ও নথি যাচাইকৃত' : 'সংশোধন প্রয়োজন'),
      addressVerified: decision === 'verified' ? true : target.addressVerified,
      approvalHistory: [
        {
          id: `APH-${Date.now().toString().slice(-5)}`,
          date: dateStr,
          actor,
          action: decision === 'verified' ? 'Verification Passed' : 'Verification Flagged',
          fromStatus: target.verificationStatus ?? 'pending',
          toStatus: decision,
          note: note || undefined,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
    syncSchoolAndNotifyFailure(
      updatedSchool,
      decision === 'verified'
        ? b(`${target.nameBn}-এর তথ্য যাচাই সম্পন্ন হয়েছে।`, `${target.nameEn} verified.`, lang)
        : b(`${target.nameBn}-এ যাচাই আপত্তি চিহ্নিত হয়েছে।`, `${target.nameEn} flagged during verification.`, lang),
      () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? target : s)))
    );
    appendAuditLog({
      who: actor,
      role: 'central_admin',
      what: decision === 'verified' ? 'বিদ্যালয় তথ্য যাচাই সম্পন্ন (Verification)' : 'বিদ্যালয় তথ্য যাচাইয়ে আপত্তি (Flagged)',
      targetName: `${target.nameBn} (${target.code})`,
      schoolId,
      requestId: `VER-${target.code}`,
      oldValue: target.verificationStatus ?? 'pending',
      newValue: decision,
      reason: note,
    });
    dispatchNotification({
      roleTarget: 'school_admin',
      schoolId,
      type: decision === 'verified' ? 'success' : 'warning',
      titleBn: decision === 'verified' ? 'বিদ্যালয়ের তথ্য যাচাই সম্পন্ন' : 'বিদ্যালয়ের তথ্যে সংশোধন প্রয়োজন',
      titleEn: decision === 'verified' ? 'School Verification Completed' : 'School Verification Flagged',
      messageBn: `${target.nameBn}-এর যাচাই অবস্থা: ${decision}। ${note || ''}`,
      messageEn: `${target.nameEn} verification marked ${decision}. ${note || ''}`,
    });
  };

  const handleVerifyTeacher = (
    teacherId: string,
    note: string,
    decision: 'verified' | 'flagged' = 'verified'
  ) => {
    const target = teachers.find((t) => t.id === teacherId);
    if (!target) return;
    const actor = `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (${activeReviewerRole})`;
    const dateStr = new Date().toISOString().slice(0, 10);
    const updatedTeacher: TeacherRecord = {
      ...target,
      verificationStatus: decision,
      verifiedBy: actor,
      verificationNote: note || (decision === 'verified' ? 'এনআইডি ও সনদ যাচাইকৃত' : 'তথ্য অসামঞ্জস্য'),
      activityHistory: [
        `${dateStr}: ${decision === 'verified' ? 'তথ্য যাচাই সম্পন্ন' : 'যাচাই আপত্তি'} — ${actor}`,
        ...(target.activityHistory ?? []),
      ],
      approvalHistory: [
        {
          id: `TAPH-${Date.now().toString().slice(-5)}`,
          date: dateStr,
          actor,
          category: 'verification',
          actionTitleBn: decision === 'verified' ? 'শিক্ষকের তথ্য ও সনদ যাচাই' : 'তথ্য যাচাইয়ে আপত্তি',
          actionTitleEn: decision === 'verified' ? 'Teacher Record Verified' : 'Teacher Verification Flagged',
          fromValue: target.verificationStatus ?? 'pending',
          toValue: decision,
          decision: decision === 'verified' ? 'verified' : 'flagged',
          note: note || undefined,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setTeachers((prev) => prev.map((t) => (t.id === teacherId ? updatedTeacher : t)));
    void persistMutation({
      collection: 'teachers',
      action: 'upsert',
      item: updatedTeacher as unknown as Record<string, unknown>,
      schoolId: updatedTeacher.schoolId,
      firestoreSync: () => syncTeacherToFirestore(updatedTeacher),
      successToast: b(`${target.nameBn}-এর যাচাই অবস্থা ${decision} হয়েছে।`, `Teacher verification marked ${decision}.`, lang),
      onRollback: () => setTeachers((prev) => prev.map((t) => (t.id === teacherId ? target : t))),
    });
    appendAuditLog({
      who: actor,
      role: 'central_admin',
      what: decision === 'verified' ? 'শিক্ষকের তথ্য যাচাই সম্পন্ন' : 'শিক্ষকের তথ্যে যাচাই আপত্তি',
      targetName: `${target.nameBn} (${target.teacherCode})`,
      schoolId: target.schoolId,
      teacherId: target.id,
      requestId: `TVER-${target.teacherCode}`,
      oldValue: target.verificationStatus ?? 'pending',
      newValue: decision,
      reason: note,
    });
    dispatchThreeWayTeacherNotifications(
      target,
      decision === 'verified' ? 'শিক্ষকের তথ্য যাচাই সম্পন্ন' : 'শিক্ষকের তথ্যে যাচাই আপত্তি',
      decision === 'verified' ? 'Teacher Verification Passed' : 'Teacher Verification Flagged',
      `${target.nameBn} (${target.teacherCode}): ${decision}। ${note || ''}`,
      `${target.nameEn}: ${decision}. ${note || ''}`,
      decision === 'verified' ? 'success' : 'warning'
    );
  };

  const handleVerifyStudent = (
    studentId: string,
    note: string,
    decision: 'verified' | 'flagged' = 'verified'
  ) => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return;
    const actor =
      role === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (${activeReviewerRole})`;
    const dateStr = new Date().toISOString().slice(0, 10);
    const updated: StudentRecord = {
      ...target,
      verificationStatus: decision,
      verifiedBy: actor,
      verificationNote: note || (decision === 'verified' ? 'জন্মনিবন্ধন ও পরিচয়পত্র যাচাইকৃত' : 'নথি পুনঃপরীক্ষা প্রয়োজন'),
      documents:
        decision === 'verified'
          ? (target.documents ?? []).map((d) => ({
              ...d,
              verified: true,
              verifiedBy: actor,
              verifiedAt: dateStr,
            }))
          : target.documents,
      approvalHistory: [
        {
          id: `SAPH-${Date.now().toString().slice(-5)}`,
          date: dateStr,
          actor,
          category: 'document_verification',
          actionTitleBn: decision === 'verified' ? 'শিক্ষার্থীর তথ্য ও নথি যাচাই' : 'তথ্য যাচাইয়ে আপত্তি',
          actionTitleEn: decision === 'verified' ? 'Student Verification Passed' : 'Student Verification Flagged',
          fromValue: target.verificationStatus ?? 'pending',
          toValue: decision,
          decision: decision === 'verified' ? 'verified' : 'flagged',
          note: note || undefined,
        },
        ...(target.approvalHistory ?? []),
      ],
    };
    setStudents((prev) => prev.map((s) => (s.id === studentId ? updated : s)));
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: updated.schoolId,
      firestoreSync: () => syncStudentToFirestore(updated),
      successToast: b(`${target.nameBn}-এর যাচাই অবস্থা ${decision} হয়েছে।`, `Student verification marked ${decision}.`, lang),
      onRollback: () => setStudents((prev) => prev.map((s) => (s.id === studentId ? target : s))),
    });
    appendAuditLog({
      who: actor,
      role: role === 'school_admin' ? 'school_admin' : 'central_admin',
      what: decision === 'verified' ? 'শিক্ষার্থীর তথ্য ও নথি যাচাই সম্পন্ন' : 'শিক্ষার্থীর তথ্যে যাচাই আপত্তি',
      targetName: `${target.nameBn} (${target.permanentId})`,
      schoolId: target.schoolId,
      studentId: target.id,
      requestId: `SVER-${target.permanentId}`,
      oldValue: target.verificationStatus ?? 'pending',
      newValue: decision,
      reason: note,
    });
    dispatchThreeWayStudentNotifications(
      updated,
      decision === 'verified' ? 'শিক্ষার্থীর তথ্য যাচাই সম্পন্ন' : 'শিক্ষার্থীর নথিতে আপত্তি',
      decision === 'verified' ? 'Student Verification Passed' : 'Student Verification Flagged',
      `${updated.nameBn} (${updated.permanentId}): ${decision}। ${note || ''}`,
      `${updated.nameEn}: ${decision}. ${note || ''}`,
      decision === 'verified' ? 'success' : 'warning'
    );
  };

  const handleVerifyQueueItem = (
    item: VerificationQueueItem,
    decision: 'verified' | 'flagged',
    note: string
  ) => {
    if (item.entityType === 'school') {
      handleVerifySchool(item.entityId, note, decision);
      return;
    }
    if (item.entityType === 'teacher') {
      handleVerifyTeacher(item.entityId, note, decision);
      return;
    }
    if (item.entityType === 'student') {
      handleVerifyStudent(item.entityId, note, decision);
      return;
    }
    // entityType === 'request'
    const actor = `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (${activeReviewerRole})`;
    const targetReq = requests.find((r) => r.id === item.entityId);
    const updatedReq = targetReq
      ? {
          ...targetReq,
          verificationStatus: decision,
          verifiedBy: actor,
          verificationNote: note,
        }
      : null;
    if (updatedReq) {
      setRequests((prev) => prev.map((r) => (r.id === item.entityId ? updatedReq : r)));
      void persistMutation({
        collection: 'requests',
        action: 'upsert',
        item: updatedReq as unknown as Record<string, unknown>,
        schoolId: updatedReq.schoolId,
        ...(targetReq?.type !== 'school'
          ? { successToast: b(`${item.identifierLabel} যাচাই (${decision}) সম্পন্ন।`, `${item.identifierLabel} marked ${decision}.`, lang) }
          : {}),
        onRollback: () => {
          if (targetReq) setRequests((prev) => prev.map((r) => (r.id === item.entityId ? targetReq : r)));
        },
      });
    }
    if (targetReq?.type === 'school' && targetReq.schoolId) {
      handleVerifySchool(targetReq.schoolId, note, decision);
      return;
    }
    appendAuditLog({
      who: actor,
      role: 'central_admin',
      what: `আবেদন ID যাচাই (${decision})`,
      targetName: item.titleBn,
      schoolId: item.schoolId,
      requestId: item.entityId,
      oldValue: item.verificationStatus,
      newValue: decision,
      reason: note,
    });
  };

  const handleReissueTeacherId = (teacherId: string) => {
    const target = teachers.find((t) => t.id === teacherId);
    if (!target) return;
    const actor = `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (${activeReviewerRole})`;
    const dateStr = new Date().toISOString().slice(0, 10);
    const updated = reissueTeacherId(target, actor, dateStr);
    setTeachers((prev) => prev.map((t) => (t.id === teacherId ? updated : t)));
    void persistMutation({
      collection: 'teachers',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: updated.schoolId,
      firestoreSync: () => syncTeacherToFirestore(updated),
      successToast: b(
        `${updated.nameBn}-এর আইডি কার্ড পুনঃইস্যু (#${updated.reissuedIdCount}) সম্পন্ন হয়েছে।`,
        `Teacher ID re-issued (#${updated.reissuedIdCount}).`,
        lang
      ),
      onRollback: () => setTeachers((prev) => prev.map((t) => (t.id === teacherId ? target : t))),
    });
    appendAuditLog({
      who: actor,
      role: 'central_admin',
      what: 'শিক্ষক আইডি কার্ড পুনঃইস্যু (Re-issue ID)',
      targetName: `${target.nameBn} (${target.teacherCode})`,
      schoolId: target.schoolId,
      teacherId: target.id,
      requestId: `TID-${target.teacherCode}-${updated.reissuedIdCount}`,
      oldValue: target.teacherCode,
      newValue: `${target.teacherCode} (Rev #${updated.reissuedIdCount})`,
    });
    dispatchThreeWayTeacherNotifications(
      updated,
      'শিক্ষক আইডি কার্ড পুনঃইস্যু সম্পন্ন',
      'Teacher ID Card Re-issued',
      `${updated.nameBn} (${updated.teacherCode})-এর ডিজিটাল আইডি কার্ড (#${updated.reissuedIdCount}) ইস্যু হয়েছে।`,
      `Teacher ID re-issued for ${updated.nameEn}.`,
      'success'
    );
  };

  const handleReissueStudentId = (studentId: string): string => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return '';
    const actor =
      role === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (${activeReviewerRole})`;
    const dateStr = new Date().toISOString().slice(0, 10);
    const updated = reissueStudentDigitalId(target, actor, dateStr);
    setStudents((prev) => prev.map((s) => (s.id === studentId ? updated : s)));
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: updated.schoolId,
      firestoreSync: () => syncStudentToFirestore(updated),
      successToast: b(
        `ডিজিটাল আইডি কার্ড (${updated.digitalIdSerial}) সফলভাবে ইস্যু হয়েছে।`,
        `Digital ID Card (${updated.digitalIdSerial}) issued.`,
        lang
      ),
      onRollback: () => setStudents((prev) => prev.map((s) => (s.id === studentId ? target : s))),
    });
    appendAuditLog({
      who: actor,
      role: role === 'school_admin' ? 'school_admin' : 'central_admin',
      what: 'ডিজিটাল শিক্ষার্থী আইডি কার্ড ইস্যু / পুনঃইস্যু',
      targetName: `${updated.nameBn} (${updated.permanentId})`,
      schoolId: updated.schoolId,
      studentId: updated.id,
      requestId: updated.digitalIdSerial ?? updated.permanentId,
      oldValue: target.digitalIdSerial ?? 'Initial Card',
      newValue: updated.digitalIdSerial ?? 'Issued',
    });
    dispatchThreeWayStudentNotifications(
      updated,
      `ডিজিটাল আইডি কার্ড ইস্যু (${updated.digitalIdSerial})`,
      `Digital ID Card Issued (${updated.digitalIdSerial})`,
      `${updated.nameBn}-এর ডিজিটাল QR আইডি কার্ড (${updated.digitalIdSerial}) ইস্যু হয়েছে।`,
      `Digital QR ID card ${updated.digitalIdSerial} issued for ${updated.nameEn}.`,
      'success'
    );
    return updated.digitalIdSerial ?? '';
  };

  const handleIssueTransferLetter = (
    studentId: string,
    targetSchoolName: string,
    reason: string
  ): string => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return '';
    const actor =
      role === 'school_admin'
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (${activeReviewerRole})`;
    const dateStr = new Date().toISOString().slice(0, 10);
    const { updatedStudent, tcNumber } = issueStudentTransferLetter(
      target,
      targetSchoolName,
      reason,
      actor,
      dateStr
    );
    setStudents((prev) => prev.map((s) => (s.id === studentId ? updatedStudent : s)));
    void persistMutation({
      collection: 'students',
      action: 'upsert',
      item: updatedStudent as unknown as Record<string, unknown>,
      schoolId: updatedStudent.schoolId,
      firestoreSync: () => syncStudentToFirestore(updatedStudent),
      successToast: b(
        `ছাড়পত্র (${tcNumber}) সফলভাবে তৈরি ও সংরক্ষিত হয়েছে।`,
        `Transfer Letter (${tcNumber}) generated & logged.`,
        lang
      ),
      onRollback: () => setStudents((prev) => prev.map((s) => (s.id === studentId ? target : s))),
    });
    appendAuditLog({
      who: actor,
      role: role === 'school_admin' ? 'school_admin' : 'central_admin',
      what: `ছাড়পত্র / ট্রান্সফার লেটার ইস্যু (${tcNumber})`,
      targetName: `${updatedStudent.nameBn} (${updatedStudent.permanentId})`,
      schoolId: updatedStudent.schoolId,
      studentId: updatedStudent.id,
      requestId: tcNumber,
      oldValue: updatedStudent.schoolNameBn,
      newValue: targetSchoolName || 'Open Transfer',
      reason,
    });
    dispatchThreeWayStudentNotifications(
      updatedStudent,
      `ছাড়পত্র (Transfer Letter) ইস্যু: ${tcNumber}`,
      `Transfer Letter Issued: ${tcNumber}`,
      `${updatedStudent.nameBn} (${updatedStudent.permanentId})-এর ছাড়পত্র (${tcNumber}) ইস্যু হয়েছে। গন্তব্য: ${targetSchoolName}`,
      `Transfer certificate ${tcNumber} issued for ${updatedStudent.nameEn}.`,
      'info'
    );
    return tcNumber;
  };

  // School Admin Handlers
  const handleAddStudent = async (
    newStudent: StudentRecord,
    providedEnrollment?: StudentEnrollmentRecord
  ): Promise<{ ok: boolean; error?: string }> => {
    const check = canPerformActionUnderSettings(systemSettings, 'new_student_registration');
    if (!check.allowed) {
      const msg = b(
        check.reasonBn ?? 'নতুন শিক্ষার্থী নিবন্ধন বন্ধ রয়েছে।',
        check.reasonEn ?? 'Student registration is paused.',
        lang
      );
      showToast(msg);
      return { ok: false, error: msg };
    }

    const targetSchool = schools.find((s) => s.id === newStudent.schoolId);
    if (!targetSchool) {
      const msg = b('নির্বাচিত বিদ্যালয় ডাটাবেজে পাওয়া যায়নি।', 'Target school not found.', lang);
      showToast(msg);
      return { ok: false, error: msg };
    }

    const activeStructure = resolveSchoolActiveAdmissionStructure(
      targetSchool,
      schoolSetupConfigs[targetSchool.id]
    );
    if (activeStructure.classes.length === 0) {
      const msg = b(
        `${targetSchool.nameBn}-এ কোনো সক্রিয় শ্রেণি কনফিগার করা নেই। আগে Institution Setup থেকে শ্রেণি যুক্ত করুন।`,
        `No active classes configured for ${targetSchool.nameEn}. Configure Institution Setup first.`,
        lang
      );
      showToast(msg);
      return { ok: false, error: msg };
    }
    if (!activeStructure.classes.includes(newStudent.className)) {
      const msg = b(
        `${targetSchool.nameBn}-এর অনুমোদিত শ্রেণির মধ্যে "${newStudent.className}" নেই।`,
        `Class "${newStudent.className}" is not configured for ${targetSchool.nameEn}.`,
        lang
      );
      showToast(msg);
      return { ok: false, error: msg };
    }

    const configuredSections = activeStructure.sectionsByClass[newStudent.className] ?? [];
    if (
      configuredSections.length > 0 &&
      newStudent.section &&
      !configuredSections.includes(newStudent.section)
    ) {
      const msg = b(
        `"${newStudent.className}" শ্রেণির নির্ধারিত শাখার মধ্যে "${newStudent.section}" নেই।`,
        `Section "${newStudent.section}" is not configured for class "${newStudent.className}".`,
        lang
      );
      showToast(msg);
      return { ok: false, error: msg };
    }

    const dup = checkDuplicateStudent(students, {
      schoolId: newStudent.schoolId,
      className: newStudent.className,
      section: newStudent.section,
      roll: newStudent.roll,
      birthRegNo: newStudent.birthRegNo,
    });
    if (dup.isDuplicate) {
      const msg = b(
        dup.warningBn ?? 'একই শ্রেণি/শাখা/রোল বা জন্মনিবন্ধনের শিক্ষার্থী ইতিমধ্যেই রয়েছে।',
        dup.warningEn ?? 'Duplicate student detected.',
        lang
      );
      showToast(msg);
      return { ok: false, error: msg };
    }

    const inferredRole: StudentEnrollmentRecord['admittedByRole'] =
      newStudent.admittedByTeacherId
        ? 'teacher'
        : authenticatedSession?.role === 'central_admin'
          ? 'central_admin'
          : 'school_admin';
    const enrollment =
      providedEnrollment ??
      buildStudentEnrollmentRecord(newStudent, inferredRole, newStudent.admittedByTeacherId);

    const prevStudents = students;
    const prevEnrollments = studentEnrollments;
    const prevStudentReqs = studentRequests;
    const prevSchools = schools;

    const nextStudents = [newStudent, ...prevStudents];
    const newStatusStr = String(newStudent.status || '');
    const isNewStudentActive =
      newStatusStr === 'active' ||
      newStatusStr === 'approved' ||
      newStatusStr === 'verified';
    const nextStudentCount = nextStudents.filter((s) => {
      const st = String(s.status || '');
      return s.schoolId === targetSchool.id && (st === 'active' || st === 'approved' || st === 'verified');
    }).length;

    setStudents(nextStudents);
    setStudentEnrollments((prev) => [enrollment, ...prev]);
    setSchools((prev) => reconcileSchoolEntityCounts(prev, nextStudents, teachers));

    let newStuReq: StudentChangeRequest | null = null;
    if (newStudent.status === 'pending') {
      const sReqId = `SREQ-${Date.now().toString().slice(-4)}`;
      newStuReq = {
        id: sReqId,
        studentId: newStudent.id,
        permanentId: newStudent.permanentId,
        studentNameBn: newStudent.nameBn,
        schoolId: newStudent.schoolId,
        schoolNameBn: newStudent.schoolNameBn,
        category: 'new_registration',
        titleBn: 'নতুন শিক্ষার্থীর নিবন্ধন ও ভর্তি আবেদন',
        titleEn: 'New Student Admission Application',
        requestedBy: `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Intake)`,
        requestedByRole: inferredRole === 'teacher' ? 'teacher' : 'school_admin',
        submittedAt: 'এইমাত্র',
        status: 'pending',
        currentValue: 'New Applicant',
        proposedValue: `${newStudent.className} (${newStudent.section})`,
        reason: 'নথি যাচাই ও স্কুল এডমিন অনুমোদনের জন্য জমাকৃত।',
      };
      setStudentRequests((prev) => [newStuReq!, ...prev]);
    }

    const studentOutcome = await persistMutation({
      collection: 'students',
      action: 'upsert',
      item: newStudent as unknown as Record<string, unknown>,
      schoolId: newStudent.schoolId,
      firestoreSync: () =>
        syncStudentWithEnrollmentAtomicToFirestore(
          newStudent,
          enrollment,
          isNewStudentActive ? nextStudentCount : undefined
        ),
      successToast: b(
        `ভর্তি সম্পন্ন! Permanent ID: ${newStudent.permanentId}`,
        `Admitted! Permanent ID: ${newStudent.permanentId}`,
        lang
      ),
      onRollback: () => {
        setStudents(prevStudents);
        setStudentEnrollments(prevEnrollments);
        setSchools(prevSchools);
        if (newStuReq) setStudentRequests(prevStudentReqs);
      },
    });

    const isOfflineQueued =
      !studentOutcome.ok && studentOutcome.errorMessage === 'Offline queued';
    if (!studentOutcome.ok && !isOfflineQueued) {
      return {
        ok: false,
        error:
          studentOutcome.errorMessage ||
          b('শিক্ষার্থীর ভর্তি ডাটাবেজে সংরক্ষণ করা যায়নি।', 'Failed to save admission to database.', lang),
      };
    }

    void persistMutation({
      collection: 'studentEnrollments',
      action: 'upsert',
      item: enrollment as unknown as Record<string, unknown>,
      schoolId: newStudent.schoolId,
    });

    if (newStuReq) {
      void persistMutation({
        collection: 'studentRequests',
        action: 'upsert',
        item: newStuReq as unknown as Record<string, unknown>,
        schoolId: newStudent.schoolId,
        firestoreSync: () =>
          submitApplicationToFirestore(
            {
              id: newStuReq!.id,
              type: 'student',
              typeLabelBn: 'নতুন শিক্ষার্থীর নিবন্ধন ও ভর্তি আবেদন',
              typeLabelEn: 'New Student Admission Application',
              applicantName: newStudent.nameBn,
              schoolName: newStudent.schoolNameBn,
              schoolId: newStudent.schoolId,
              targetEntityId: newStudent.id,
              submittedAt: 'এইমাত্র',
              status: 'pending',
              priority: 'normal',
              details: `${newStudent.className} (${newStudent.section})`,
            },
            'student'
          ),
      });
    }

    appendAuditLog({
      who: `${
        newStudent.admittedByTeacherName ?? schoolAdminOwnSchool?.headTeacher ?? 'School Admin'
      } (${inferredRole === 'teacher' ? 'Teacher' : 'School Admin'})`,
      role: inferredRole === 'teacher' ? 'teacher' : 'school_admin',
      what: newStudent.status === 'pending' ? 'নতুন শিক্ষার্থী ভর্তি আবেদন জমা' : 'নতুন শিক্ষার্থী ভর্তি',
      targetName: `${newStudent.nameBn} (${newStudent.permanentId})`,
      schoolId: newStudent.schoolId,
      studentId: newStudent.id,
      requestId: newStudent.permanentId,
      oldValue: 'New',
      newValue: `${newStudent.className} Roll ${newStudent.roll} (${newStudent.status})`,
    });

    return { ok: true };
  };

  const handleUpdateRoutineSlot = (slotId: string, patch: Partial<RoutineSlot>, unlockNext = false) => {
    const prevSlots = routineSlots;
    const idx = prevSlots.findIndex((s) => s.id === slotId);
    const nextSlots = prevSlots.map((s, i) => {
      if (s.id === slotId) return { ...s, ...patch };
      if (unlockNext && i === idx + 1 && s.status === 'pending') {
        return { ...s, status: 'in_progress' as const };
      }
      return s;
    });
    setRoutineSlots(nextSlots);
    persistArrayDelta({
      collection: 'routineSlots',
      prevList: prevSlots,
      nextList: nextSlots,
      firestoreSyncItem: (s) =>
        syncRoutineToFirestore(
          'slot',
          s,
          s.schoolId || schoolAdminOwnSchool?.id || teacherScopedSchoolId || 'global'
        ),
      successToast: unlockNext
        ? b('বাড়ির কাজ সংরক্ষিত হয়েছে এবং পরবর্তী ক্লাস আনলক হয়েছে।', 'Homework saved & next period unlocked.', lang)
        : undefined,
    });
  };

  const handleSimulateKioskScan = (studentId: string, isLate: boolean) => {
    const st = students.find((s) => s.id === studentId);
    if (!st) return;
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const scanItem: KioskScanEvent = {
      id: `k-${Date.now()}`,
      studentId: st.id,
      studentName: st.nameBn,
      className: st.className,
      roll: st.roll,
      scanTime: nowTime,
      type: 'entry',
      attendanceState: isLate ? 'late' : 'present',
      schoolId: st.schoolId,
      dateIso: todayIso,
    };
    const prevScans = kioskScans;
    setKioskScans((prev) => [scanItem, ...prev]);
    void persistMutation({
      collection: 'kioskScans',
      action: 'upsert',
      item: scanItem as unknown as Record<string, unknown>,
      schoolId: st.schoolId,
      successToast: b(`${st.nameBn}-এর প্রবেশ রেকর্ড হয়েছে (${nowTime})।`, `Recorded entry for ${st.nameEn}.`, lang),
      onRollback: () => setKioskScans(prevScans),
    });
  };

  const handleToggleExamStatus = (examId: string, status: ExamRecord['status'], reason: string) => {
    const existing = exams.find((ex) => ex.id === examId);
    if (!existing) return;
    const updatedExam: ExamRecord = { ...existing, status };
    setExams((prev) => prev.map((ex) => (ex.id === examId ? updatedExam : ex)));
    void persistMutation({
      collection: 'exams',
      action: 'upsert',
      item: updatedExam as unknown as Record<string, unknown>,
      schoolId: updatedExam.schoolId,
      firestoreSync: () => syncExamToFirestore(updatedExam),
      successToast:
        status === 'published'
          ? b('ফলাফল সফলভাবে প্রকাশিত হয়েছে।', 'Exam results published.', lang)
          : b('ফলাফল স্থগিত করা হয়েছে।', 'Exam results held.', lang),
      onRollback: () => setExams((prev) => prev.map((ex) => (ex.id === examId ? existing : ex))),
    });
    appendAuditLog({
      who: `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`,
      role: 'school_admin',
      what: status === 'published' ? 'পরীক্ষার ফলাফল প্রকাশ' : 'পরীক্ষার ফলাফল স্থগিত',
      targetName: existing.titleBn || 'তৃতীয় সাময়িক পরীক্ষা ২০২৬',
      schoolId: updatedExam.schoolId ?? schoolAdminOwnSchool?.id ?? '',
      requestId: examId,
      oldValue: existing.status,
      newValue: status,
      reason,
    });
  };

  const handleUpdateExamMark = (
    examId: string,
    studentId: string,
    subjectEn: string,
    written: number,
    mcq?: number,
    oral?: number,
    continuous?: number,
    absent?: boolean,
    markStatus?: SpecialMarkStatus,
    remarks?: string
  ) => {
    const guard = isCentralAdminActionBlocked(role, 'enter_marks');
    if (guard.blocked) {
      showToast(b(guard.reasonBn, guard.reasonEn, lang));
      return;
    }
    const baseExam = pendingExamMarkRecordsRef.current[examId] ?? exams.find((ex) => ex.id === examId);
    if (baseExam && (baseExam.status === 'finalized' || baseExam.status === 'published')) {
      showToast(
        b(
          'ফলাফল চূড়ান্ত বা প্রকাশিত অবস্থায় নম্বর পরিবর্তন করা যাবে না।',
          'Marks are locked because this exam result is finalized or published.',
          lang
        )
      );
      return;
    }
    if (role === 'teacher' && activeTeacherRecord && baseExam) {
      const existingEntry = baseExam.entries.find(
        (en) => en.studentId === studentId && en.subjectEn.toLowerCase() === subjectEn.toLowerCase()
      );
      const isCreator = baseExam.createdByTeacherId === activeTeacherRecord.id;
      const hasAssignment = canTeacherEnterSubjectMarks(
        activeTeacherRecord,
        teacherAssignments,
        existingEntry?.className ?? baseExam.className,
        existingEntry?.subjectBn ?? baseExam.subjectBn ?? subjectEn,
        subjectEn
      );
      if (!isCreator && !hasAssignment) {
        showToast(
          b(
            'অননুমোদিত বিষয়: আপনি শুধুমাত্র নির্ধারিত শ্রেণি ও বিষয়ের নম্বর এন্ট্রি করতে পারবেন।',
            'Unauthorized subject: You may only enter marks for your assigned classes and subjects.',
            lang
          )
        );
        return;
      }
    }

    const computeNextExam = (ex: ExamRecord): ExamRecord => {
      const normalizeEntry = (entry: (typeof ex.entries)[number]) => {
        const effectiveStatus: SpecialMarkStatus | undefined =
          markStatus ?? (absent === true ? 'absent' : absent === false ? 'present' : entry.markStatus);
        if (effectiveStatus === 'absent' || effectiveStatus === 'exempted' || effectiveStatus === 'not_applicable') {
          return {
            ...entry,
            written: 0,
            mcq: 0,
            oral: 0,
            continuous: 0,
            absent: effectiveStatus === 'absent',
            markStatus: effectiveStatus,
            ...(remarks !== undefined ? { remarks: remarks.slice(0, 160) } : {}),
          };
        }
        const safeFull = Math.max(1, Number.isFinite(entry.fullMarks) ? entry.fullMarks : 100);
        const nextOral =
          oral !== undefined
            ? Math.max(0, Math.min(safeFull, Number.isFinite(oral) ? oral : 0))
            : Math.max(0, Number.isFinite(entry.oral) ? entry.oral : 0);
        const nextContinuous =
          continuous !== undefined
            ? Math.max(0, Math.min(safeFull - nextOral, Number.isFinite(continuous) ? continuous : 0))
            : Math.max(0, Math.min(safeFull - nextOral, Number.isFinite(entry.continuous) ? entry.continuous : 0));
        const maxMcq = Math.max(0, safeFull - nextOral - nextContinuous);
        const nextMcq =
          typeof mcq === 'number'
            ? Math.max(0, Math.min(maxMcq, Number.isFinite(mcq) ? mcq : 0))
            : Math.max(0, Math.min(maxMcq, Number.isFinite(entry.mcq ?? 0) ? (entry.mcq ?? 0) : 0));
        const maxWritten = Math.max(0, safeFull - nextMcq - nextOral - nextContinuous);
        const nextWritten = Math.max(0, Math.min(maxWritten, Number.isFinite(written) ? written : 0));
        return {
          ...entry,
          written: nextWritten,
          mcq: nextMcq,
          oral: nextOral,
          continuous: nextContinuous,
          absent: false,
          markStatus: effectiveStatus ?? 'present',
          ...(remarks !== undefined ? { remarks: remarks.slice(0, 160) } : {}),
        };
      };

      const hasMatch = ex.entries.some(
        (entry) =>
          entry.studentId === studentId &&
          entry.subjectEn.toLowerCase() === subjectEn.toLowerCase()
      );
      if (hasMatch) {
        return {
          ...ex,
          entries: ex.entries.map((entry) =>
            entry.studentId === studentId &&
            entry.subjectEn.toLowerCase() === subjectEn.toLowerCase()
              ? normalizeEntry(entry)
              : entry
          ),
        };
      }

      const matchedStudent = students.find(
        (s) => s.id === studentId && (!ex.schoolId || s.schoolId === ex.schoolId)
      );
      if (!matchedStudent) return ex;
      const fullMarks = Math.max(1, ex.fullMarks ?? 100);
      const synthesized = normalizeEntry({
        studentId: matchedStudent.id,
        studentName: matchedStudent.nameBn,
        roll: matchedStudent.roll,
        className: matchedStudent.className,
        subjectBn: ex.subjectBn ?? subjectEn,
        subjectEn,
        written: 0,
        mcq: 0,
        oral: 0,
        continuous: 0,
        fullMarks,
        passMarks: Math.round(fullMarks * 0.33),
      });
      return {
        ...ex,
        entries: [...ex.entries, synthesized],
      };
    };

    if (baseExam) {
      const nextExam = computeNextExam(baseExam);
      pendingExamMarkRecordsRef.current[examId] = nextExam;
      setExams((prev) => prev.map((ex) => (ex.id === examId ? computeNextExam(ex) : ex)));

      if (examMarkDebounceRef.current[examId]) {
        window.clearTimeout(examMarkDebounceRef.current[examId]);
      }
      examMarkDebounceRef.current[examId] = window.setTimeout(() => {
        const latestExam = pendingExamMarkRecordsRef.current[examId];
        delete pendingExamMarkRecordsRef.current[examId];
        delete examMarkDebounceRef.current[examId];
        if (!latestExam) return;
        void persistMutation({
          collection: 'exams',
          action: 'upsert',
          item: latestExam as unknown as Record<string, unknown>,
          schoolId: latestExam.schoolId,
          firestoreSync: () => syncExamToFirestore(latestExam),
        });
      }, 400);
    }
  };

  // Academic Management Handlers
  const handleCreateAcademicYear = (yearLabel: string, startDate: string, endDate: string) => {
    const newId = `ay-${yearLabel.replace(/\s+/g, '')}-${Date.now().toString().slice(-3)}`;
    const newYear: AcademicYearRecord = {
      id: newId,
      yearLabel,
      startDate,
      endDate,
      isCurrent: false,
      isArchived: false,
      passRatePct: 0,
      avgAttendancePct: 0,
      terms: [
        {
          id: `${newId}-t1`,
          nameBn: '১ম সাময়িক / টার্ম',
          nameEn: '1st Term',
          startDate,
          endDate,
          status: 'upcoming',
        },
      ],
    };
    const prevYears = academicYears;
    setAcademicYears((prev) => [newYear, ...prev]);
    const scopeSchoolId = schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'academicYears',
      action: 'upsert',
      item: newYear as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncAcademicYearRecordToFirestore('year', newYear, scopeSchoolId),
      successToast: b(`নতুন শিক্ষাবর্ষ ${yearLabel} তৈরি ও সংরক্ষিত হয়েছে।`, `Created Academic Year ${yearLabel}.`, lang),
      onRollback: () => setAcademicYears(prevYears),
    });
  };

  const handleSelectCurrentAcademicYear = (yearId: string) => {
    const prevYears = academicYears;
    const nextYears = prevYears.map((y) => ({
      ...y,
      isCurrent: y.id === yearId,
      isArchived: y.id !== yearId && y.yearLabel < '2026',
    }));
    setAcademicYears(nextYears);
    const scopeSchoolId = schoolAdminOwnSchool?.id ?? 'global';
    persistArrayDelta({
      collection: 'academicYears',
      prevList: prevYears,
      nextList: nextYears,
      firestoreSyncItem: (y) => syncAcademicYearRecordToFirestore('year', y, scopeSchoolId),
      successToast: b('বর্তমান শিক্ষাবর্ষ পরিবর্তন ও সংরক্ষিত হয়েছে।', 'Active Academic Year updated.', lang),
    });
  };

  const handleAddTermToYear = (yearId: string, nameBn: string, startDate: string, endDate: string) => {
    const existing = academicYears.find((y) => y.id === yearId);
    if (!existing) return;
    const updatedYear: AcademicYearRecord = {
      ...existing,
      terms: [
        ...existing.terms,
        {
          id: `term-${Date.now().toString().slice(-4)}`,
          nameBn,
          nameEn: nameBn,
          startDate,
          endDate,
          status: 'upcoming',
        },
      ],
    };
    setAcademicYears((prev) => prev.map((y) => (y.id === yearId ? updatedYear : y)));
    const scopeSchoolId = schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'academicYears',
      action: 'upsert',
      item: updatedYear as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncAcademicYearRecordToFirestore('year', updatedYear, scopeSchoolId),
      successToast: b(`টার্ম "${nameBn}" যুক্ত ও সংরক্ষিত হয়েছে।`, `Added term "${nameBn}".`, lang),
      onRollback: () => setAcademicYears((prev) => prev.map((y) => (y.id === yearId ? existing : y))),
    });
  };

  const handleAddCalendarEvent = (ev: Omit<AcademicCalendarEvent, 'id'>) => {
    const newEv: AcademicCalendarEvent = { ...ev, id: `cal-${Date.now().toString().slice(-4)}` };
    const prevEvents = calendarEvents;
    setCalendarEvents((prev) => [newEv, ...prev]);
    const scopeSchoolId = schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'calendarEvents',
      action: 'upsert',
      item: newEv as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncAcademicYearRecordToFirestore('calendar_event', newEv, scopeSchoolId),
      successToast: b('একাডেমিক ক্যালেন্ডার ইভেন্ট যুক্ত হয়েছে।', 'Calendar event added.', lang),
      onRollback: () => setCalendarEvents(prevEvents),
    });
  };

  const handleAddClassSection = (cfg: Omit<ClassSectionRoomConfig, 'id'>) => {
    const scopeSchoolId = cfg.schoolId || schoolAdminOwnSchool?.id || 'global';
    const newCls: ClassSectionRoomConfig = {
      ...cfg,
      schoolId: scopeSchoolId,
      id: nextUniqueStructureId('cs'),
    };
    const prevClasses = classSections;
    setClassSections((prev) => [...prev, newCls]);
    void persistMutation({
      collection: 'classSections',
      action: 'upsert',
      item: newCls as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncClassToFirestore(newCls, scopeSchoolId),
      successToast: b(`শ্রেণি ${cfg.className} (${cfg.section}) যুক্ত হয়েছে।`, `Added ${cfg.className} (${cfg.section}).`, lang),
      onRollback: () => setClassSections(prevClasses),
    });
  };

  const handleUpdateClassSection = (id: string, patch: Partial<ClassSectionRoomConfig>) => {
    const existing = classSections.find((c) => c.id === id);
    if (!existing) return;
    const prevClasses = classSections;
    const updated: ClassSectionRoomConfig = { ...existing, ...patch };
    const scopeSchoolId = updated.schoolId || schoolAdminOwnSchool?.id || 'global';
    setClassSections((prev) => prev.map((c) => (c.id === id ? updated : c)));
    void persistMutation({
      collection: 'classSections',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncClassToFirestore(updated, scopeSchoolId),
      successToast: b(`শ্রেণি ${updated.className} আপডেট হয়েছে।`, `Class ${updated.className} updated.`, lang),
      onRollback: () => setClassSections(prevClasses),
    });
  };

  const handleDeleteClassSection = (id: string) => {
    const existing = classSections.find((c) => c.id === id);
    if (!existing) return;
    const prevClasses = classSections;
    const scopeSchoolId = existing.schoolId || schoolAdminOwnSchool?.id || 'global';
    setClassSections((prev) => prev.filter((c) => c.id !== id));
    void persistMutation({
      collection: 'classSections',
      action: 'delete',
      id,
      schoolId: scopeSchoolId,
      firestoreSync: async () => {
        const res = await deleteFirestoreDocStrict('classes', id);
        await deleteInstitutionClassFromFirestore(
          scopeSchoolId,
          existing.academicYear || '2026',
          existing.className
        ).catch(() => {});
        return res;
      },
      successToast: b(`শ্রেণি "${existing.className}" মুছে ফেলা হয়েছে।`, `Removed "${existing.className}".`, lang),
      onRollback: () => setClassSections(prevClasses),
    });
  };

  const handleAddSubject = (sub: Omit<AcademicSubjectConfig, 'id'>) => {
    const scopeSchoolId = sub.schoolId || schoolAdminOwnSchool?.id || 'global';
    const newSub: AcademicSubjectConfig = {
      ...sub,
      schoolId: scopeSchoolId,
      id: nextUniqueStructureId('sub'),
    };
    const prevSubjects = academicSubjects;
    setAcademicSubjects((prev) => [...prev, newSub]);
    void persistMutation({
      collection: 'academicSubjects',
      action: 'upsert',
      item: newSub as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncSubjectToFirestore(newSub, scopeSchoolId),
      successToast: b(`বিষয় "${sub.nameBn}" যুক্ত হয়েছে।`, `Subject "${sub.nameEn}" added.`, lang),
      onRollback: () => setAcademicSubjects(prevSubjects),
    });
  };

  const handleUpdateAcademicSubject = (id: string, patch: Partial<AcademicSubjectConfig>) => {
    const existing = academicSubjects.find((s) => s.id === id);
    if (!existing) return;
    const prevSubjects = academicSubjects;
    const updated: AcademicSubjectConfig = { ...existing, ...patch };
    const scopeSchoolId = updated.schoolId || schoolAdminOwnSchool?.id || 'global';
    setAcademicSubjects((prev) => prev.map((s) => (s.id === id ? updated : s)));
    void persistMutation({
      collection: 'academicSubjects',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncSubjectToFirestore(updated, scopeSchoolId),
      successToast: b(`বিষয় "${updated.nameBn}" আপডেট হয়েছে।`, `Subject "${updated.nameEn}" updated.`, lang),
      onRollback: () => setAcademicSubjects(prevSubjects),
    });
  };

  const handleDeleteAcademicSubject = (id: string) => {
    const existing = academicSubjects.find((s) => s.id === id);
    if (!existing) return;
    const prevSubjects = academicSubjects;
    const scopeSchoolId = existing.schoolId || schoolAdminOwnSchool?.id || 'global';
    setAcademicSubjects((prev) => prev.filter((s) => s.id !== id));
    void persistMutation({
      collection: 'academicSubjects',
      action: 'delete',
      id,
      schoolId: scopeSchoolId,
      firestoreSync: () => deleteFirestoreDocStrict('subjects', id),
      successToast: b(`বিষয় "${existing.nameBn}" মুছে ফেলা হয়েছে।`, `Subject "${existing.nameEn}" deleted.`, lang),
      onRollback: () => setAcademicSubjects(prevSubjects),
    });
  };

  const handleSaveTeacherAssignment = (item: Omit<TeacherSubjectAssignment, 'id' | 'assignedDate'>) => {
    const newAssign: TeacherSubjectAssignment = {
      ...item,
      id: `tsa-${Date.now().toString().slice(-4)}`,
      assignedDate: todayIso,
    };
    const prevAssignments = teacherAssignments;
    setTeacherAssignments((prev) => [newAssign, ...prev]);
    const scopeSchoolId =
      teachers.find((t) => t.id === item.teacherId)?.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'teacherAssignments',
      action: 'upsert',
      item: newAssign as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncTeacherAssignmentToFirestore('subject_assignment', newAssign, scopeSchoolId),
      successToast: b('শিক্ষক ও বিষয় অ্যাসাইনমেন্ট সংরক্ষিত হয়েছে।', 'Teacher subject assignment saved.', lang),
      onRollback: () => setTeacherAssignments(prevAssignments),
    });
    appendAuditLog({
      who: `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`,
      role: 'school_admin',
      what: 'শিক্ষক-বিষয় দায়িত্ব বণ্টন',
      targetName: `${item.teacherName} → ${item.className} ${item.subjectEn}`,
      schoolId: schoolAdminOwnSchool?.id ?? '',
      requestId: `TSA-${Date.now().toString().slice(-3)}`,
      oldValue: 'Unassigned',
      newValue: `${item.weeklyPeriods} periods/wk`,
    });
  };

  const handleReplaceAssignedTeacher = (assignmentId: string, newTeacherId: string) => {
    const newTeacher = teachers.find((t) => t.id === newTeacherId);
    const existing = teacherAssignments.find((a) => a.id === assignmentId);
    if (!newTeacher || !existing) return;
    const updatedAssign: TeacherSubjectAssignment = {
      ...existing,
      teacherId: newTeacher.id,
      teacherName: newTeacher.nameBn,
    };
    setTeacherAssignments((prev) => prev.map((a) => (a.id === assignmentId ? updatedAssign : a)));
    const scopeSchoolId = newTeacher.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'teacherAssignments',
      action: 'upsert',
      item: updatedAssign as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncTeacherAssignmentToFirestore('subject_assignment', updatedAssign, scopeSchoolId),
      successToast: b(`শিক্ষক পরিবর্তন করে ${newTeacher.nameBn}-কে দায়িত্ব দেওয়া হয়েছে।`, `Reassigned to ${newTeacher.nameEn}.`, lang),
      onRollback: () => setTeacherAssignments((prev) => prev.map((a) => (a.id === assignmentId ? existing : a))),
    });
  };

  const handleCreateRoutineSlot = (slot: Omit<RoutineSlot, 'id'>) => {
    const newSlot: RoutineSlot = {
      ...slot,
      id: `rt-${Date.now().toString().slice(-4)}`,
      schoolId: slot.schoolId || schoolAdminOwnSchool?.id,
    };
    const prevSlots = routineSlots;
    setRoutineSlots((prev) => [...prev, newSlot]);
    const scopeSchoolId = newSlot.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'routineSlots',
      action: 'upsert',
      item: newSlot as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncRoutineToFirestore('slot', newSlot, scopeSchoolId),
      successToast: b('নতুন রুটিন পিরিয়ড যুক্ত হয়েছে।', 'New routine period created.', lang),
      onRollback: () => setRoutineSlots(prevSlots),
    });
  };

  const handleAssignSubstituteTeacher = (slotId: string, teacherId: string, reason: SubstituteReason) => {
    const subTeacher = teachers.find((t) => t.id === teacherId);
    const targetSlot = routineSlots.find((s) => s.id === slotId);
    if (!subTeacher || !targetSlot) return;
    const updatedSlot = assignSubstituteWithReason(targetSlot, subTeacher.id, subTeacher.nameBn, reason);
    setRoutineSlots((prev) => prev.map((slot) => (slot.id === slotId ? updatedSlot : slot)));
    const scopeSchoolId = updatedSlot.schoolId ?? subTeacher.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'routineSlots',
      action: 'upsert',
      item: updatedSlot as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncRoutineToFirestore('slot', updatedSlot, scopeSchoolId),
      successToast: b(
        `বিকল্প শিক্ষক ${subTeacher.nameBn} নির্ধারিত (${reason})।`,
        `Assigned substitute ${subTeacher.nameEn} (${reason}).`,
        lang
      ),
      onRollback: () => setRoutineSlots((prev) => prev.map((slot) => (slot.id === slotId ? targetSlot : slot))),
    });
    appendAuditLog({
      who: `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`,
      role: 'school_admin',
      what: 'বিকল্প শিক্ষক নির্ধারণ (Substitute)',
      targetName: `${targetSlot.className} ${targetSlot.subjectEn} → ${subTeacher.nameBn}`,
      schoolId: schoolAdminOwnSchool?.id ?? '',
      requestId: slotId,
      oldValue: targetSlot.teacherName ?? 'Assigned',
      newValue: `${subTeacher.nameBn} (${reason})`,
      reason,
    });
  };

  const handleTeacherCheckInOut = (
    teacherId: string,
    action: 'present' | 'late' | 'leave' | 'checkout'
  ) => {
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const prevAttendance = teacherAttendance;
    const existing =
      prevAttendance.find((l) => l.teacherId === teacherId && l.date === todayIso) ??
      prevAttendance.find((l) => l.teacherId === teacherId);
    let changedLog: TeacherAttendanceLog;
    let nextAttendance: TeacherAttendanceLog[];

    if (action === 'checkout') {
      if (!existing) {
        changedLog = {
          id: `ta-${Date.now()}`,
          teacherId,
          date: todayIso,
          status: 'present',
          checkInTime: nowTime,
          checkOutTime: nowTime,
        };
        nextAttendance = [changedLog, ...prevAttendance];
      } else {
        changedLog = { ...existing, checkOutTime: nowTime };
        nextAttendance = prevAttendance.map((l) => (l.id === existing.id ? changedLog : l));
      }
    } else if (existing) {
      changedLog = { ...existing, status: action, checkInTime: action === 'leave' ? undefined : nowTime };
      nextAttendance = prevAttendance.map((l) => (l.id === existing.id ? changedLog : l));
    } else {
      changedLog = {
        id: `ta-${Date.now()}`,
        teacherId,
        date: todayIso,
        status: action,
        checkInTime: action === 'leave' ? undefined : nowTime,
      };
      nextAttendance = [changedLog, ...prevAttendance];
    }

    setTeacherAttendance(nextAttendance);
    const scopeSchoolId =
      teachers.find((t) => t.id === teacherId)?.schoolId ??
      schoolAdminOwnSchool?.id ??
      teacherScopedSchoolId ??
      'global';
    void persistMutation({
      collection: 'teacherAttendance',
      action: 'upsert',
      item: changedLog as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncTeacherAssignmentToFirestore('teacher_attendance', changedLog, scopeSchoolId),
      successToast:
        action === 'checkout'
          ? b(`Check-Out রেকর্ড হয়েছে (${nowTime})।`, `Checked out at ${nowTime}.`, lang)
          : b(`Check-In (${action}) রেকর্ড হয়েছে (${nowTime})।`, `Checked in (${action}) at ${nowTime}.`, lang),
      onRollback: () => setTeacherAttendance(prevAttendance),
    });
  };

  const handleStartClassSession = (slotId: string, lessonTopic: string) => {
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const targetSlot = routineSlots.find((s) => s.id === slotId);
    if (!targetSlot || !activeTeacherRecord) return;
    const classStudents = students.filter(
      (s) => s.schoolId === activeTeacherRecord.schoolId && s.className === targetSlot.className
    );
    const scannedIds = kioskScans
      .filter((k) => k.className === targetSlot.className)
      .map((k) => k.studentId);
    const presentIds =
      scannedIds.length > 0
        ? Array.from(new Set(scannedIds))
        : classStudents.map((s) => s.id);
    const updatedSlot = startClassSessionOnSlot(
      targetSlot,
      presentIds,
      Math.max(classStudents.length, presentIds.length),
      nowTime,
      lessonTopic
    );
    setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? updatedSlot : s)));
    const scopeSchoolId = updatedSlot.schoolId ?? activeTeacherRecord.schoolId;
    void persistMutation({
      collection: 'routineSlots',
      action: 'upsert',
      item: updatedSlot as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncRoutineToFirestore('slot', updatedSlot, scopeSchoolId),
      successToast: b(
        `${targetSlot.subjectBn} (${targetSlot.className}) লাইভ ক্লাস শুরু হয়েছে! Kiosk উপস্থিতি সিঙ্ক হয়েছে।`,
        `${targetSlot.subjectEn} Live Class started with auto Kiosk attendance.`,
        lang
      ),
      onRollback: () => setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? targetSlot : s))),
    });
  };

  const handleUpdateSessionDetails = (
    slotId: string,
    patch: {
      lessonTopic?: string;
      learningObjective?: string;
      classworkSummary?: string;
      teachingActivity?: string;
      teacherPrivateNotes?: string;
      homeworkSummary?: string;
    }
  ) => {
    const targetSlot = routineSlots.find((s) => s.id === slotId);
    if (!targetSlot) return;
    const baseSession = targetSlot.session ?? {
      sessionId: `SES-${targetSlot.id}`,
      slotId: targetSlot.id,
      date: todayIso,
      startedAt: targetSlot.startedAt ?? new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      autoAttendanceCount: 0,
      autoAttendanceTotal: 0,
      presentStudentIds: [],
      lessonTopic: targetSlot.lessonTopic ?? '',
      learningObjective: '',
      classworkSummary: '',
      teachingActivity: '',
      teacherPrivateNotes: '',
      homeworkSummary: targetSlot.homeworkText ?? '',
    };
    const updatedSlot: RoutineSlot = {
      ...targetSlot,
      lessonTopic: patch.lessonTopic ?? targetSlot.lessonTopic,
      homeworkText: patch.homeworkSummary ?? targetSlot.homeworkText,
      session: {
        ...baseSession,
        ...patch,
      },
    };
    setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? updatedSlot : s)));
    const scopeSchoolId = updatedSlot.schoolId ?? teacherScopedSchoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'routineSlots',
      action: 'upsert',
      item: updatedSlot as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncRoutineToFirestore('slot', updatedSlot, scopeSchoolId),
      successToast: b('ক্লাস সেশনের বিবরণ সংরক্ষিত হয়েছে।', 'Live class session notes saved.', lang),
      onRollback: () => setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? targetSlot : s))),
    });
  };

  const handleCreateClasswork = (cw: Omit<ClassworkItem, 'id'>) => {
    const scopeSchoolId =
      cw.schoolId ??
      teachers.find((t) => t.id === cw.teacherId)?.schoolId ??
      activeTeacherRecord?.schoolId ??
      schoolAdminOwnSchool?.id ??
      'global';
    const newCw: ClassworkItem = {
      ...cw,
      id: `cw-${Date.now().toString().slice(-4)}`,
      ...(scopeSchoolId !== 'global' ? { schoolId: scopeSchoolId } : {}),
    };
    const prevCws = classworks;
    setClassworks((prev) => [newCw, ...prev]);
    void persistMutation({
      collection: 'classworks',
      action: 'upsert',
      item: newCw as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncLessonToFirestore('classwork', newCw, scopeSchoolId),
      successToast: b(`নতুন Classwork "${cw.titleBn}" যোগ হয়েছে।`, `Classwork "${cw.titleEn}" created.`, lang),
      onRollback: () => setClassworks(prevCws),
    });
  };

  const handleUpdateClassworkStudentStatus = (
    classworkId: string,
    studentId: string,
    status: 'completed' | 'pending' | 'not_submitted',
    feedback?: string
  ) => {
    const stu = students.find((s) => s.id === studentId);
    const existing = classworks.find((cw) => cw.id === classworkId);
    if (!existing) return;
    const exists = existing.studentStatuses.some((st) => st.studentId === studentId);
    const nextStatuses = exists
      ? existing.studentStatuses.map((st) =>
          st.studentId === studentId ? { ...st, status, feedback: feedback ?? st.feedback } : st
        )
      : [
          ...existing.studentStatuses,
          {
            studentId,
            studentName: stu?.nameBn ?? 'শিক্ষার্থী',
            roll: stu?.roll ?? 1,
            status,
            feedback,
          },
        ];
    const updatedCw: ClassworkItem = { ...existing, studentStatuses: nextStatuses };
    setClassworks((prev) => prev.map((cw) => (cw.id === classworkId ? updatedCw : cw)));
    const scopeSchoolId = stu?.schoolId ?? activeTeacherRecord?.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'classworks',
      action: 'upsert',
      item: updatedCw as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncLessonToFirestore('classwork', updatedCw, scopeSchoolId),
      onRollback: () => setClassworks((prev) => prev.map((cw) => (cw.id === classworkId ? existing : cw))),
    });
  };

  const handleAddLessonPlan = (lp: Omit<LessonPlanItem, 'id'>) => {
    const newLp: LessonPlanItem = { ...lp, id: `lp-${Date.now().toString().slice(-4)}` };
    const prevPlans = lessonPlans;
    setLessonPlans((prev) => [newLp, ...prev]);
    const scopeSchoolId =
      teachers.find((t) => t.id === newLp.teacherId)?.schoolId ??
      schoolAdminOwnSchool?.id ??
      activeTeacherRecord?.schoolId ??
      'global';
    void persistMutation({
      collection: 'lessonPlans',
      action: 'upsert',
      item: newLp as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncLessonToFirestore('lesson_plan', newLp, scopeSchoolId),
      successToast: b(`পাঠ পরিকল্পনা "${lp.lessonTopic}" সংরক্ষিত হয়েছে।`, `Lesson plan "${lp.lessonTopic}" added.`, lang),
      onRollback: () => setLessonPlans(prevPlans),
    });
  };

  const handleUpdateGradingRule = (ruleId: string, patch: Partial<GradingRuleItem>) => {
    const existing = gradingRules.find((r) => r.id === ruleId);
    if (!existing) return;
    const rawMax =
      patch.maxPercent !== undefined && Number.isFinite(patch.maxPercent)
        ? Math.max(0, Math.min(100, patch.maxPercent))
        : existing.maxPercent;
    const rawMin =
      patch.minPercent !== undefined && Number.isFinite(patch.minPercent)
        ? Math.max(0, Math.min(100, patch.minPercent))
        : existing.minPercent;
    const safeMax = Math.max(rawMin, rawMax);
    const safeMin = Math.min(rawMin, safeMax);
    const safeGpa =
      patch.gradePoint !== undefined && Number.isFinite(patch.gradePoint)
        ? Math.max(0, Math.min(5, Math.round(patch.gradePoint * 100) / 100))
        : existing.gradePoint;
    const updatedRule: GradingRuleItem = {
      ...existing,
      ...patch,
      minPercent: safeMin,
      maxPercent: safeMax,
      gradePoint: safeGpa,
    };
    setGradingRules((prev) => prev.map((r) => (r.id === ruleId ? updatedRule : r)));
    const scopeSchoolId = schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'gradingRules',
      action: 'upsert',
      item: updatedRule as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncResultSubmissionToFirestore('grading_rule', updatedRule, scopeSchoolId),
      successToast: b('গ্রেডিং নীতিমালা আপডেট হয়েছে।', 'Grading rule updated.', lang),
      onRollback: () => setGradingRules((prev) => prev.map((r) => (r.id === ruleId ? existing : r))),
    });
  };

  // === New Academic Governance, Substitute Permission, Cancel/Restore, Today's Lessons & Result Handlers ===

  const handleToggleFavoriteModule = (moduleId: AcademicModuleId) => {
    setFavoriteModules((prev) =>
      prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [moduleId, ...prev]
    );
  };

  const handleRecordRecentModule = (moduleId: AcademicModuleId) => {
    setRecentModules((prev) => [moduleId, ...prev.filter((id) => id !== moduleId)].slice(0, 6));
  };

  const handleGrantSubstitutePermission = (
    slotId: string,
    substituteTeacherId: string,
    date: string,
    reason: string,
    durationDays: number
  ) => {
    const slot = routineSlots.find((s) => s.id === slotId);
    const subTeacher = teachers.find((t) => t.id === substituteTeacherId);
    if (!slot || !subTeacher || !activeTeacherRecord) return;
    try {
      const permission = grantSubstitutePermission(
        slot,
        activeTeacherRecord,
        subTeacher,
        date,
        reason,
        durationDays
      );
      const updatedSlot: RoutineSlot = {
        ...slot,
        status: 'sub_requested',
        substituteReason: reason,
      };
      const prevPerms = substitutePermissions;
      setSubstitutePermissions((prev) => [permission, ...prev]);
      setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? updatedSlot : s)));
      setNotifications((prev) => [
        {
          id: `nt-${Date.now().toString().slice(-5)}`,
          roleTarget: 'school_admin',
          schoolId: activeTeacherRecord.schoolId,
          titleBn: `বিকল্প শিক্ষক অনুমতি অনুরোধ: ${slot.className} · ${slot.subjectBn}`,
          titleEn: `Substitute Permission Request: ${slot.className} · ${slot.subjectEn}`,
          messageBn: `${activeTeacherRecord.nameBn} → ${subTeacher.nameBn} (${date}, ${durationDays} দিন)। কারণ: ${reason}`,
          messageEn: `${activeTeacherRecord.nameEn} → ${subTeacher.nameEn} (${date}, ${durationDays} days). Reason: ${reason}`,
          type: 'info',
          time: 'এইমাত্র',
          read: false,
        },
        ...prev,
      ]);
      void persistMutation({
        collection: 'routineSlots',
        action: 'upsert',
        item: updatedSlot as unknown as Record<string, unknown>,
        schoolId: activeTeacherRecord.schoolId,
        firestoreSync: () => syncRoutineToFirestore('slot', updatedSlot, activeTeacherRecord.schoolId),
        onRollback: () => setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? slot : s))),
      });
      void persistMutation({
        collection: 'substitutePermissions',
        action: 'upsert',
        item: permission as unknown as Record<string, unknown>,
        schoolId: activeTeacherRecord.schoolId,
        firestoreSync: () =>
          syncRoutineToFirestore('substitute_permission', permission, activeTeacherRecord.schoolId),
        successToast: b(
          `${subTeacher.nameBn}-কে বিকল্প শিক্ষক হিসেবে অনুমতির অনুরোধ পাঠানো হয়েছে।`,
          `Substitute permission request submitted for ${subTeacher.nameEn}.`,
          lang
        ),
        onRollback: () => {
          setSubstitutePermissions(prevPerms);
          setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? slot : s)));
        },
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to grant substitute permission');
    }
  };

  const handleReviewSubstitutePermission = (permissionId: string, action: 'approve' | 'revoke') => {
    const perm = substitutePermissions.find((p) => p.id === permissionId);
    if (!perm) return;
    const targetSlot = routineSlots.find((s) => s.id === perm.slotId);
    if (!targetSlot) return;
    const actorName = `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`;
    const { permission: updatedPerm, slot: updatedSlot } = reviewSubstitutePermission(
      perm,
      targetSlot,
      action,
      actorName
    );
    setSubstitutePermissions((prev) => prev.map((p) => (p.id === permissionId ? updatedPerm : p)));
    setRoutineSlots((prev) => prev.map((s) => (s.id === updatedSlot.id ? updatedSlot : s)));
    void persistMutation({
      collection: 'routineSlots',
      action: 'upsert',
      item: updatedSlot as unknown as Record<string, unknown>,
      schoolId: perm.schoolId,
      firestoreSync: () => syncRoutineToFirestore('slot', updatedSlot, perm.schoolId),
      onRollback: () => setRoutineSlots((prev) => prev.map((s) => (s.id === targetSlot.id ? targetSlot : s))),
    });
    void persistMutation({
      collection: 'substitutePermissions',
      action: 'upsert',
      item: updatedPerm as unknown as Record<string, unknown>,
      schoolId: perm.schoolId,
      firestoreSync: () =>
        syncRoutineToFirestore('substitute_permission', updatedPerm, perm.schoolId),
      successToast:
        action === 'approve'
          ? b('বিকল্প শিক্ষকের অনুমতি অনুমোদিত হয়েছে।', 'Substitute permission approved.', lang)
          : b('বিকল্প শিক্ষকের অনুমতি বাতিল (Revoke) করা হয়েছে।', 'Substitute permission revoked.', lang),
      onRollback: () => {
        setSubstitutePermissions((prev) => prev.map((p) => (p.id === permissionId ? perm : p)));
        setRoutineSlots((prev) => prev.map((s) => (s.id === targetSlot.id ? targetSlot : s)));
      },
    });
    appendAuditLog({
      who: actorName,
      role: 'school_admin',
      what: action === 'approve' ? 'বিকল্প শিক্ষক অনুমতি অনুমোদন' : 'বিকল্প শিক্ষক অনুমতি বাতিল (Revoke)',
      targetName: `${perm.className} ${perm.subjectBn} (${perm.substituteTeacherName})`,
      schoolId: perm.schoolId,
      requestId: permissionId,
      oldValue: perm.status,
      newValue: updatedPerm.status,
      reason: perm.reason,
    });
    setNotifications((prev) => [
      {
        id: `nt-${Date.now().toString().slice(-5)}`,
        roleTarget: 'teacher',
        schoolId: perm.schoolId,
        teacherId: perm.ownerTeacherId,
        titleBn:
          action === 'approve'
            ? `বিকল্প অনুমতি অনুমোদিত: ${perm.className} ${perm.subjectBn}`
            : `বিকল্প অনুমতি বাতিল: ${perm.className} ${perm.subjectBn}`,
        titleEn:
          action === 'approve'
            ? `Substitute Approved: ${perm.className} ${perm.subjectEn}`
            : `Substitute Revoked: ${perm.className} ${perm.subjectEn}`,
        messageBn: `${perm.substituteTeacherName} (${perm.date})`,
        messageEn: `${perm.substituteTeacherName} (${perm.date})`,
        type: action === 'approve' ? 'success' : 'warning',
        time: 'এইমাত্র',
        read: false,
      },
      ...prev,
    ]);
  };

  const handleCancelClassSlot = (
    slotId: string,
    reason: AcademicCancelClassReason | string,
    remarks?: string,
    isSchoolAdmin = false
  ) => {
    const slot = routineSlots.find((s) => s.id === slotId);
    if (!slot || (!isSchoolAdmin && !activeTeacherRecord)) return;
    try {
      const updated = cancelClassSlotWithReason(
        slot,
        isSchoolAdmin ? null : activeTeacherRecord?.id ?? null,
        isSchoolAdmin,
        reason,
        remarks
      );
      setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? updated : s)));
      const scopeSchoolId = slot.schoolId ?? schoolAdminOwnSchool?.id ?? activeTeacherRecord?.schoolId ?? 'global';
      void persistMutation({
        collection: 'routineSlots',
        action: 'upsert',
        item: updated as unknown as Record<string, unknown>,
        schoolId: scopeSchoolId,
        firestoreSync: () => syncRoutineToFirestore('slot', updated, scopeSchoolId),
        successToast: b(
          `${slot.className} · ${slot.subjectBn} ক্লাস বাতিল করা হয়েছে (${reason})।`,
          `Class cancelled (${reason}).`,
          lang
        ),
        onRollback: () => setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? slot : s))),
      });
      const actorName = isSchoolAdmin
        ? `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`
        : activeTeacherRecord?.nameBn ?? 'Teacher';
      appendAuditLog({
        who: actorName,
        role: isSchoolAdmin ? 'school_admin' : 'teacher',
        what: 'ক্লাস বাতিল (Class Cancelled)',
        targetName: `${slot.className} · ${slot.subjectBn} (${slot.timeRange})`,
        schoolId: slot.schoolId ?? schoolAdminOwnSchool?.id ?? '',
        requestId: slotId,
        oldValue: slot.status,
        newValue: 'cancelled',
        reason: remarks ? `${reason}: ${remarks}` : String(reason),
      });
      setNotifications((prev) => [
        {
          id: `nt-${Date.now().toString().slice(-5)}`,
          roleTarget: 'all',
          schoolId: slot.schoolId ?? schoolAdminOwnSchool?.id ?? '',
          titleBn: `ক্লাস স্থগিত/বাতিল: ${slot.className} · ${slot.subjectBn}`,
          titleEn: `Class Cancelled: ${slot.className} · ${slot.subjectEn}`,
          messageBn: `কারণ: ${reason}${remarks ? ` — ${remarks}` : ''}`,
          messageEn: `Reason: ${reason}${remarks ? ` — ${remarks}` : ''}`,
          type: 'warning',
          time: 'এইমাত্র',
          read: false,
        },
        ...prev,
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel class');
    }
  };

  const handleRestoreClassSlot = (slotId: string) => {
    const slot = routineSlots.find((s) => s.id === slotId);
    if (!slot) return;
    const restored = restoreCancelledClassSlot(slot, true);
    setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? restored : s)));
    const scopeSchoolId = slot.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'routineSlots',
      action: 'upsert',
      item: restored as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncRoutineToFirestore('slot', restored, scopeSchoolId),
      successToast: b('বাতিল ক্লাস পুনরুদ্ধার (Restore) করা হয়েছে।', 'Cancelled class restored.', lang),
      onRollback: () => setRoutineSlots((prev) => prev.map((s) => (s.id === slotId ? slot : s))),
    });
    appendAuditLog({
      who: `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`,
      role: 'school_admin',
      what: 'বাতিল ক্লাস পুনরুদ্ধার (Class Restored)',
      targetName: `${slot.className} · ${slot.subjectBn}`,
      schoolId: slot.schoolId ?? schoolAdminOwnSchool?.id ?? '',
      requestId: slotId,
      oldValue: 'cancelled',
      newValue: 'pending',
    });
  };

  const handlePublishDailyLesson = (lesson: Omit<DailyLessonHomeworkItem, 'id' | 'studentStates'>) => {
    const targetStudents = students.filter(
      (s) => s.schoolId === lesson.schoolId && s.className === lesson.className
    );
    const studentStates: Record<string, DailyLessonStatus> = {};
    targetStudents.forEach((st) => {
      studentStates[st.id] = 'pending';
    });
    const newItem: DailyLessonHomeworkItem = {
      ...lesson,
      id: `dlh-${Date.now().toString().slice(-5)}`,
      studentStates,
    };
    const prevLessons = dailyLessons;
    setDailyLessons((prev) => [newItem, ...prev]);
    void persistMutation({
      collection: 'dailyLessons',
      action: 'upsert',
      item: newItem as unknown as Record<string, unknown>,
      schoolId: newItem.schoolId,
      firestoreSync: () => syncLessonToFirestore('daily_lesson', newItem, newItem.schoolId),
      successToast: b(
        `আজকের পড়া ও Homework (${lesson.className} · ${lesson.subjectBn}) প্রকাশিত হয়েছে।`,
        `Today's lesson & homework published.`,
        lang
      ),
      onRollback: () => setDailyLessons(prevLessons),
    });
    setNotifications((prev) => [
      {
        id: `nt-${Date.now().toString().slice(-5)}`,
        roleTarget: 'all',
        schoolId: lesson.schoolId,
        titleBn: `আজকের পড়া প্রকাশিত: ${lesson.className} · ${lesson.subjectBn}`,
        titleEn: `Today's Lesson Published: ${lesson.className} · ${lesson.subjectEn}`,
        messageBn: `${lesson.lessonTitleBn} — Homework: ${lesson.homeworkTextBn}`,
        messageEn: `${lesson.lessonTitleEn} — Homework: ${lesson.homeworkTextEn}`,
        type: 'info',
        time: 'এইমাত্র',
        read: false,
      },
      ...prev,
    ]);
  };

  const handleSubmitSubjectMarks = (
    examId: string,
    className: string,
    subjectBn: string,
    subjectEn: string
  ) => {
    const exam = exams.find((e) => e.id === examId);
    if (!exam || !activeTeacherRecord) return;
    const timestamp = 'এইমাত্র (' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ')';
    try {
      const prevSubmissions = subjectSubmissions;
      const prevAudits = resultAuditLogs;
      const { submissions: nextSubmissions, auditEntry } = submitSubjectResultMarks(
        subjectSubmissions,
        activeTeacherRecord,
        teacherAssignments,
        exam,
        className,
        subjectBn,
        subjectEn,
        timestamp
      );
      setSubjectSubmissions(nextSubmissions);
      setResultAuditLogs((prev) => [auditEntry, ...prev]);
      persistArrayDelta({
        collection: 'subjectSubmissions',
        prevList: prevSubmissions,
        nextList: nextSubmissions,
        firestoreSyncItem: (s) =>
          syncResultSubmissionToFirestore('submission', s, activeTeacherRecord.schoolId),
        successToast: b(`${className} · ${subjectBn} নম্বর সফলভাবে জমা দেওয়া হয়েছে।`, `Marks submitted for ${subjectEn}.`, lang),
      });
      void persistMutation({
        collection: 'resultAuditLogs',
        action: 'upsert',
        item: auditEntry as unknown as Record<string, unknown>,
        schoolId: activeTeacherRecord.schoolId,
        firestoreSync: () =>
          syncResultSubmissionToFirestore('result_audit', auditEntry, activeTeacherRecord.schoolId),
        onRollback: () => setResultAuditLogs(prevAudits),
      });
      setNotifications((prev) => [
        {
          id: `nt-${Date.now().toString().slice(-5)}`,
          roleTarget: 'school_admin',
          schoolId: activeTeacherRecord.schoolId,
          titleBn: `বিষয়ভিত্তিক নম্বর জমা: ${className} · ${subjectBn}`,
          titleEn: `Subject Marks Submitted: ${className} · ${subjectEn}`,
          messageBn: `${activeTeacherRecord.nameBn} চূড়ান্ত নম্বর জমা দিয়েছেন।`,
          messageEn: `${activeTeacherRecord.nameEn} submitted final subject marks.`,
          type: 'success',
          time: 'এইমাত্র',
          read: false,
        },
        ...prev,
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit marks');
    }
  };

  const handleRequestResultCorrection = (
    examId: string,
    className: string,
    subjectEn: string,
    note: string
  ) => {
    if (!activeTeacherRecord) return;
    const timestamp = 'এইমাত্র';
    const prevSubmissions = subjectSubmissions;
    const nextSubmissions = prevSubmissions.map((s) =>
      s.examId === examId &&
      s.className === className &&
      s.subjectEn.toLowerCase() === subjectEn.toLowerCase()
        ? { ...s, status: 'correction_requested' as const, correctionNote: note }
        : s
    );
    const prevAudits = resultAuditLogs;
    const auditEntry: ResultAuditEntry = {
      id: `raud-${Date.now().toString().slice(-5)}`,
      schoolId: activeTeacherRecord.schoolId,
      examId,
      className,
      subjectEn,
      actorName: activeTeacherRecord.nameBn,
      actorRole: 'teacher',
      action: 'correction_requested',
      timestamp,
      note,
    };
    setSubjectSubmissions(nextSubmissions);
    setResultAuditLogs((prev) => [auditEntry, ...prev]);
    persistArrayDelta({
      collection: 'subjectSubmissions',
      prevList: prevSubmissions,
      nextList: nextSubmissions,
      firestoreSyncItem: (s) =>
        syncResultSubmissionToFirestore('submission', s, activeTeacherRecord.schoolId),
      successToast: b('নম্বর সংশোধনের অনুরোধ প্রধান শিক্ষকের কাছে পাঠানো হয়েছে।', 'Correction request sent to School Admin.', lang),
    });
    void persistMutation({
      collection: 'resultAuditLogs',
      action: 'upsert',
      item: auditEntry as unknown as Record<string, unknown>,
      schoolId: activeTeacherRecord.schoolId,
      firestoreSync: () =>
        syncResultSubmissionToFirestore('result_audit', auditEntry, activeTeacherRecord.schoolId),
      onRollback: () => setResultAuditLogs(prevAudits),
    });
    setNotifications((prev) => [
      {
        id: `nt-${Date.now().toString().slice(-5)}`,
        roleTarget: 'school_admin',
        schoolId: activeTeacherRecord.schoolId,
        titleBn: `নম্বর সংশোধন অনুরোধ: ${className} · ${subjectEn}`,
        titleEn: `Marks Correction Request: ${className} · ${subjectEn}`,
        messageBn: `${activeTeacherRecord.nameBn}: ${note}`,
        messageEn: `${activeTeacherRecord.nameEn}: ${note}`,
        type: 'warning',
        time: 'এইমাত্র',
        read: false,
      },
      ...prev,
    ]);
  };

  const handleSendDelayedTeacherAlert = (
    teacherId: string,
    teacherName: string,
    subjectBn: string,
    channel: 'notice' | 'message'
  ) => {
    if (!schoolAdminOwnSchool) return;
    setNotifications((prev) => [
      {
        id: `nt-${Date.now().toString().slice(-5)}`,
        roleTarget: 'teacher',
        schoolId: schoolAdminOwnSchool.id,
        teacherId,
        titleBn:
          channel === 'notice'
            ? `জরুরি নোটিশ: ${subjectBn} পরীক্ষার নম্বর জমা দিন`
            : `রিমাইন্ডার বার্তা: ${subjectBn} নম্বর পেন্ডিং`,
        titleEn: `Reminder: Submit ${subjectBn} Marks`,
        messageBn: `${schoolAdminOwnSchool.headTeacher} (${schoolAdminOwnSchool.nameBn}) দ্রুত নম্বর জমা দেওয়ার নির্দেশ দিয়েছেন।`,
        messageEn: `${schoolAdminOwnSchool.headTeacher} requested urgent marks submission for ${subjectBn}.`,
        type: 'alert',
        time: 'এইমাত্র',
        read: false,
      },
      ...prev,
    ]);
    showToast(
      b(
        `${teacherName}-কে ${channel === 'notice' ? 'নোটিশ' : 'বার্তা'} পাঠানো হয়েছে।`,
        `Alert sent to ${teacherName}.`,
        lang
      )
    );
  };

  const handleTogglePublishResult = (examId: string, publish: boolean) => {
    const exam = exams.find((e) => e.id === examId);
    if (!exam || !schoolAdminOwnSchool) return;
    if (publish) {
      const eligibility = canSchoolPublishResult(schoolAdminOwnSchool, exam, subjectSubmissions);
      if (!eligibility.allowed) {
        showToast(b(eligibility.reasonBn, eligibility.reasonEn, lang));
        return;
      }
    }
    const nextStatus: ExamRecord['status'] = publish ? 'published' : 'held';
    handleToggleExamStatus(
      examId,
      nextStatus,
      publish ? 'School Admin Result Publication Governance' : 'School Admin Hold Result'
    );
    const prevAudits = resultAuditLogs;
    const auditEntry: ResultAuditEntry = {
      id: `raud-${Date.now().toString().slice(-5)}`,
      schoolId: schoolAdminOwnSchool.id,
      examId,
      className: exam.className,
      subjectEn: 'All Subjects',
      actorName: schoolAdminOwnSchool.headTeacher,
      actorRole: 'school_admin',
      action: publish ? 'published' : 'unpublished',
      timestamp: 'এইমাত্র',
      note: publish ? 'ফলাফল আনুষ্ঠানিকভাবে প্রকাশিত।' : 'ফলাফল সাময়িকভাবে স্থগিত।',
    };
    setResultAuditLogs((prev) => [auditEntry, ...prev]);
    void persistMutation({
      collection: 'resultAuditLogs',
      action: 'upsert',
      item: auditEntry as unknown as Record<string, unknown>,
      schoolId: schoolAdminOwnSchool.id,
      firestoreSync: async () => {
        const auditRes = await syncResultSubmissionToFirestore(
          'result_audit',
          auditEntry,
          schoolAdminOwnSchool.id
        );
        if (publish && exam.entries.length > 0) {
          await Promise.allSettled(
            exam.entries.map((entry) =>
              syncResultToFirestore(exam.id, exam.schoolId || schoolAdminOwnSchool.id, entry, 'published')
            )
          );
        }
        return auditRes;
      },
      onRollback: () => setResultAuditLogs(prevAudits),
    });
  };

  const handleFinalizeExam = (examId: string): { allowed: boolean; message: string } => {
    const exam = exams.find((e) => e.id === examId);
    if (!exam) {
      return { allowed: false, message: b('পরীক্ষা খুঁজে পাওয়া যায়নি।', 'Exam not found.', lang) };
    }
    const actorName = schoolAdminOwnSchool?.headTeacher ?? 'School Admin';
    const timestamp = new Date().toISOString();
    const res = finalizeExamResult(exam, subjectSubmissions, schoolAdminOwnSchool, actorName, timestamp);
    if (!res.allowed) {
      const msg = b(res.reasonBn, res.reasonEn, lang);
      showToast(msg);
      return { allowed: false, message: msg };
    }
    const prevAudits = resultAuditLogs;
    const auditEntry: ResultAuditEntry = {
      id: `raud-${Date.now().toString().slice(-5)}`,
      schoolId: schoolAdminOwnSchool?.id ?? exam.schoolId ?? '',
      examId,
      className: exam.className,
      subjectEn: 'All Subjects',
      actorName,
      actorRole: 'school_admin',
      action: 'verified',
      timestamp: 'এইমাত্র',
      note: 'ফলাফল চূড়ান্ত (Finalized) ও লক করা হয়েছে।',
    };
    setExams((prev) => prev.map((e) => (e.id === examId ? res.exam : e)));
    setResultAuditLogs((prev) => [auditEntry, ...prev]);
    const okMsg = b(res.reasonBn, res.reasonEn, lang);
    void persistMutation({
      collection: 'exams',
      action: 'upsert',
      item: res.exam as unknown as Record<string, unknown>,
      schoolId: res.exam.schoolId,
      firestoreSync: () => syncExamToFirestore(res.exam),
      successToast: okMsg,
      onRollback: () => {
        setExams((prev) => prev.map((e) => (e.id === examId ? exam : e)));
        setResultAuditLogs(prevAudits);
      },
    });
    void persistMutation({
      collection: 'resultAuditLogs',
      action: 'upsert',
      item: auditEntry as unknown as Record<string, unknown>,
      schoolId: auditEntry.schoolId,
      firestoreSync: () =>
        syncResultSubmissionToFirestore('result_audit', auditEntry, auditEntry.schoolId),
      onRollback: () => setResultAuditLogs(prevAudits),
    });
    return { allowed: true, message: okMsg };
  };

  const handlePublishExam = (examId: string): { allowed: boolean; message: string } => {
    const exam = exams.find((e) => e.id === examId);
    if (!exam) {
      return { allowed: false, message: b('পরীক্ষা খুঁজে পাওয়া যায়নি।', 'Exam not found.', lang) };
    }
    const timestamp = new Date().toISOString();
    const res = publishExamAfterFinalize(exam, schoolAdminOwnSchool, subjectSubmissions, timestamp);
    if (!res.allowed) {
      const msg = b(res.reasonBn, res.reasonEn, lang);
      showToast(msg);
      return { allowed: false, message: msg };
    }
    const prevAudits = resultAuditLogs;
    const auditEntry: ResultAuditEntry = {
      id: `raud-${Date.now().toString().slice(-5)}`,
      schoolId: schoolAdminOwnSchool?.id ?? exam.schoolId ?? '',
      examId,
      className: exam.className,
      subjectEn: 'All Subjects',
      actorName: schoolAdminOwnSchool?.headTeacher ?? 'School Admin',
      actorRole: 'school_admin',
      action: 'published',
      timestamp: 'এইমাত্র',
      note: 'চূড়ান্ত ফলাফল অভিভাবক পোর্টালে প্রকাশিত।',
    };
    setExams((prev) => prev.map((e) => (e.id === examId ? res.exam : e)));
    setResultAuditLogs((prev) => [auditEntry, ...prev]);
    const okMsg = b(res.reasonBn, res.reasonEn, lang);
    void persistMutation({
      collection: 'exams',
      action: 'upsert',
      item: res.exam as unknown as Record<string, unknown>,
      schoolId: res.exam.schoolId,
      firestoreSync: async () => {
        const examRes = await syncExamToFirestore(res.exam);
        if (res.exam.entries.length > 0) {
          await Promise.allSettled(
            res.exam.entries.map((entry) =>
              syncResultToFirestore(res.exam.id, res.exam.schoolId ?? 'global', entry, 'published')
            )
          );
        }
        return examRes;
      },
      successToast: okMsg,
      onRollback: () => {
        setExams((prev) => prev.map((e) => (e.id === examId ? exam : e)));
        setResultAuditLogs(prevAudits);
      },
    });
    void persistMutation({
      collection: 'resultAuditLogs',
      action: 'upsert',
      item: auditEntry as unknown as Record<string, unknown>,
      schoolId: auditEntry.schoolId,
      firestoreSync: () =>
        syncResultSubmissionToFirestore('result_audit', auditEntry, auditEntry.schoolId),
      onRollback: () => setResultAuditLogs(prevAudits),
    });
    return { allowed: true, message: okMsg };
  };

  const handleToggleSchoolPublishPermission = (schoolId: string, allow: boolean) => {
    const targetSchool = schools.find((s) => s.id === schoolId);
    const prevExams = exams;
    if (targetSchool) {
      const updatedSchool: SchoolRecord = { ...targetSchool, resultPublishAllowed: allow };
      setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
      syncSchoolAndNotifyFailure(
        updatedSchool,
        allow
          ? b(`${targetSchool.nameBn}-এর ফলাফল প্রকাশ অনুমোদিত হয়েছে।`, 'Result publishing unlocked for school.', lang)
          : b(`${targetSchool.nameBn}-এর ফলাফল প্রকাশ লক করা হয়েছে।`, 'Result publishing locked for school.', lang),
        () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? targetSchool : s)))
      );
    }
    if (!allow) {
      const nextExams = prevExams.map((e) =>
        e.schoolId === schoolId && e.status === 'published' ? { ...e, status: 'held' as const } : e
      );
      setExams(nextExams);
      persistArrayDelta({
        collection: 'exams',
        prevList: prevExams,
        nextList: nextExams,
        firestoreSyncItem: (e) => syncExamToFirestore(e),
      });
    }
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: allow ? 'ফলাফল প্রকাশ অনুমতি সক্রিয় (Publish Unlocked)' : 'ফলাফল প্রকাশ লক (Publish Locked)',
      targetName: targetSchool?.nameBn ?? schoolId,
      schoolId,
      requestId: schoolId,
      oldValue: allow ? 'Locked' : 'Allowed',
      newValue: allow ? 'Allowed' : 'Locked',
    });
  };

  const handlePublishAllEligibleResults = () => {
    const prevExams = exams;
    const { updatedExams, publishedSchoolIds, skippedSchoolIds } = publishAllEligibleSchoolsResults(
      schools,
      prevExams,
      subjectSubmissions
    );
    setExams(updatedExams);
    persistArrayDelta({
      collection: 'exams',
      prevList: prevExams,
      nextList: updatedExams,
      firestoreSyncItem: (e) => syncExamToFirestore(e),
      successToast: b(
        `${publishedSchoolIds.length}টি যোগ্য স্কুলের ফলাফল প্রকাশিত হয়েছে (${skippedSchoolIds.length}টি স্কুলে নম্বর/অনুমতি পেন্ডিং)।`,
        `Published ${publishedSchoolIds.length} eligible schools (${skippedSchoolIds.length} skipped).`,
        lang
      ),
    });
    appendAuditLog({
      who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
      role: 'central_admin',
      what: 'Batch Publish Eligible School Results',
      targetName: `${publishedSchoolIds.length} Schools Published, ${skippedSchoolIds.length} Skipped`,
      requestId: 'BATCH-PUB',
      oldValue: 'Mixed',
      newValue: `${publishedSchoolIds.length} Published`,
    });
  };

  const handleCollectFee = (feeId: string, method: FeeRecord['method'], ref: string) => {
    const existing = fees.find((f) => f.id === feeId);
    if (!existing) return;
    const updatedFee: FeeRecord = {
      ...existing,
      paidAmount: existing.totalAmount,
      method,
      transactionRef: ref,
      paidDate: todayIso,
      receiptNo: existing.receiptNo.replace('DUE', 'RCP'),
    };
    setFees((prev) => prev.map((f) => (f.id === feeId ? updatedFee : f)));
    void persistMutation({
      collection: 'fees',
      action: 'upsert',
      item: updatedFee as unknown as Record<string, unknown>,
      schoolId: updatedFee.schoolId,
      firestoreSync: () => syncFeeToFirestore(updatedFee),
      successToast: b(`ফি আদায় সম্পন্ন (${method} · Ref: ${ref})`, `Fee collected via ${method}`, lang),
      onRollback: () => setFees((prev) => prev.map((f) => (f.id === feeId ? existing : f))),
    });
  };

  const handleAddFeeRecord = (fee: FeeRecord) => {
    const prevFees = fees;
    setFees((prev) => [fee, ...prev]);
    void persistMutation({
      collection: 'fees',
      action: 'upsert',
      item: fee as unknown as Record<string, unknown>,
      schoolId: fee.schoolId,
      firestoreSync: () => syncFeeToFirestore(fee),
      successToast: b(
        `${fee.studentName}-এর নতুন ফি রেকর্ড যুক্ত হয়েছে।`,
        `Fee record created for ${fee.studentName}.`,
        lang
      ),
      onRollback: () => setFees(prevFees),
    });
  };

  // Parent Handlers
  const handleLinkChildByCode = (schoolCode: string, studentIdOrGlc: string): string | null => {
    if (activeParentRecord) {
      const prevParents = registeredParents;
      const prevStudents = students;
      const prevLinked = linkedChildIds;
      const prevSelected = selectedChildId;
      const res = linkChildToParentAccount({
        parentAccount: activeParentRecord,
        schoolQuery: schoolCode,
        studentQuery: studentIdOrGlc,
        schools,
        students,
      });
      if (!res.ok || !res.parent || !res.linkedStudent) {
        return b(
          res.errorBn ?? 'সঠিক স্কুল কোড ও Student ID / Username পাওয়া যায়নি।',
          res.errorEn ?? 'No matching student found.',
          lang
        );
      }
      const nextParent = res.parent;
      const nextStudents = res.students ?? prevStudents;
      const linkedStu = res.linkedStudent;
      setRegisteredParents((prev) => prev.map((p) => (p.id === activeParentRecord.id ? nextParent : p)));
      if (res.students) setStudents(nextStudents);
      setLinkedChildIds(nextParent.linkedChildIds);
      setSelectedChildId(linkedStu.id);

      persistArrayDelta({
        collection: 'students',
        prevList: prevStudents,
        nextList: nextStudents,
        firestoreSyncItem: (st) => syncStudentToFirestore(st),
      });
      void persistMutation({
        collection: 'parents',
        action: 'upsert',
        item: nextParent as unknown as Record<string, unknown>,
        schoolId: linkedStu.schoolId,
        firestoreSync: () => syncParentToFirestore(nextParent, linkedStu.schoolId),
        onRollback: () => {
          setRegisteredParents(prevParents);
          setStudents(prevStudents);
          setLinkedChildIds(prevLinked);
          setSelectedChildId(prevSelected);
        },
      });
      return b(
        res.successBn ?? `${linkedStu.nameBn} সফলভাবে সংযুক্ত হয়েছেন!`,
        res.successEn ?? `${linkedStu.nameEn} linked to your account!`,
        lang
      );
    }

    const found = students.find(
      (s) =>
        s.schoolId.toUpperCase() === schoolCode.trim().toUpperCase() &&
        (s.permanentId.toUpperCase() === studentIdOrGlc.trim().toUpperCase() ||
          (s.username ?? '').toUpperCase() === studentIdOrGlc.trim().toUpperCase() ||
          s.guardianLinkCode.toUpperCase() === studentIdOrGlc.trim().toUpperCase())
    );
    if (!found) {
      return b('সঠিক স্কুল কোড ও Student ID / Username পাওয়া যায়নি।', 'No matching student found for that School Code and Student ID/Username.', lang);
    }
    if (!linkedChildIds.includes(found.id)) {
      setLinkedChildIds((prev) => [...prev, found.id]);
      setSelectedChildId(found.id);
    }
    return b(`${found.nameBn} সফলভাবে সংযুক্ত হয়েছেন!`, `${found.nameEn} linked to your account!`, lang);
  };

  // Notification Center Handlers
  const handleMarkNotificationRead = (id: string, read: boolean) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read } : n)));
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleTogglePinNotification = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isPinned: !n.isPinned } : n)));
  };

  const handleNavigateFromNotification = (item: NotificationItem) => {
    handleMarkNotificationRead(item.id, true);
    if (item.targetTab) {
      setActiveTab(item.targetTab);
      setCentralNavVersion((v) => v + 1);
    }
    if (item.targetAcademicModule && (role === 'school_admin' || role === 'central_admin')) {
      setExternalAcademicModule(item.targetAcademicModule);
    }
  };

  const handleResetLastVisitIso = (iso: string) => {
    setLastLoginIso(iso);
    showToast(b('সর্বশেষ ভিজিট সময়সূচি আপডেট হয়েছে।', 'Last visit checkpoint updated.', lang));
  };

  // Notice & Communication Handlers
  const dispatchNotificationsForNotice = (notice: NoticeItem) => {
    if (notice.status !== 'Published' && notice.status !== 'Edited') return;
    const rolesToNotify: Role[] =
      notice.audienceGroup === 'teachers'
        ? ['teacher']
        : notice.audienceGroup === 'students'
          ? ['guardian']
          : notice.audienceGroup === 'guardians'
            ? ['guardian']
            : notice.audienceGroup === 'class_group'
              ? ['teacher', 'guardian']
              : ['school_admin', 'teacher', 'guardian'];

    const nowIso = new Date().toISOString();
    const dateLabel = nowIso.slice(0, 10);
    const created: NotificationItem[] = rolesToNotify.map((r, idx) => ({
      id: `nt-not-${Date.now()}-${idx}`,
      roleTarget: r,
      schoolId: notice.schoolId,
      category: notice.isEmergency ? 'emergency' : 'notice',
      priority: notice.isEmergency ? 'emergency' : 'important',
      type: notice.isEmergency ? 'alert' : 'info',
      time: 'এইমাত্র',
      createdAtIso: nowIso,
      dateLabel,
      read: false,
      targetTab: 'notices',
      titleBn: notice.isEmergency ? `🚨 জরুরি নোটিশ: ${notice.titleBn}` : `📢 নতুন নোটিশ: ${notice.titleBn}`,
      titleEn: notice.isEmergency ? `Emergency Notice: ${notice.titleEn}` : `New Notice: ${notice.titleEn}`,
      messageBn: notice.bodyBn.slice(0, 120),
      messageEn: notice.bodyEn.slice(0, 120),
    }));
    setNotifications((prev) => [...created, ...prev]);
  };

  const handleCreateNoticeStructured = (payload: CreateNoticePayload) => {
    const resolvedSchoolId =
      payload.schoolId?.trim() ||
      (role === 'school_admin'
        ? schoolAdminOwnSchool?.id
        : role === 'teacher'
          ? teacherScopedSchoolId
          : undefined);
    const created = createNoticeRecord({
      ...payload,
      ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
    });
    const prevNotices = notices;
    setNotices((prev) => [created, ...prev]);
    dispatchNotificationsForNotice(created);
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: created as unknown as Record<string, unknown>,
      schoolId: created.schoolId,
      firestoreSync: () => syncNoticeToFirestore(created),
      successToast:
        created.status === 'Scheduled'
          ? b('নোটিশ নির্ধারিত সময়ের জন্য শিডিউল হয়েছে।', 'Notice scheduled.', lang)
          : created.status === 'Draft'
            ? b('নোটিশ খসড়া হিসেবে সংরক্ষিত হয়েছে।', 'Notice saved as draft.', lang)
            : b('নোটিশ সফলভাবে প্রকাশিত ও নোটিফিকেশন পাঠানো হয়েছে।', 'Notice published & notifications dispatched.', lang),
      onRollback: () => setNotices(prevNotices),
    });
    appendAuditLog({
      who: payload.author,
      role: payload.authorRole,
      what: `নোটিশ ${created.status}: ${created.titleBn}`,
      targetName: created.audienceGroup ?? 'all',
      schoolId: created.schoolId,
      requestId: created.id,
      oldValue: 'New',
      newValue: created.status ?? 'Published',
    });
  };

  const handleEditNotice = (
    noticeId: string,
    patch: {
      titleBn: string;
      titleEn: string;
      bodyBn: string;
      bodyEn: string;
      validityLabel?: string;
      isEmergency?: boolean;
      allowImageDownload?: boolean;
    }
  ) => {
    const actorName =
      role === 'central_admin'
        ? CENTRAL_ADMIN_CREDENTIALS.displayNameBn
        : role === 'school_admin'
          ? schoolAdminOwnSchool?.headTeacher ?? 'School Admin'
          : activeTeacherRecord?.nameBn ?? 'Teacher';
    const existing = notices.find((n) => n.id === noticeId);
    if (!existing) return;
    const updatedNotice = editNoticeRecord(existing, patch, actorName);
    setNotices((prev) => prev.map((n) => (n.id === noticeId ? updatedNotice : n)));
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: updatedNotice as unknown as Record<string, unknown>,
      schoolId: updatedNotice.schoolId,
      firestoreSync: () => syncNoticeToFirestore(updatedNotice),
      successToast: b('নোটিশ সংশোধিত (Edited) এবং ইতিহাস সংরক্ষিত হয়েছে।', 'Notice updated (Edited).', lang),
      onRollback: () => setNotices((prev) => prev.map((n) => (n.id === noticeId ? existing : n))),
    });
  };

  const handleUpdateNoticeImages = (
    noticeId: string,
    nextImages: NoticeImageAttachment[],
    actionType: 'Image Added' | 'Image Removed' | 'Image Replaced',
    summary: string
  ) => {
    const actorName =
      role === 'central_admin'
        ? CENTRAL_ADMIN_CREDENTIALS.displayNameBn
        : role === 'school_admin'
          ? schoolAdminOwnSchool?.headTeacher ?? 'School Admin'
          : activeTeacherRecord?.nameBn ?? 'Teacher';
    const existing = notices.find((n) => n.id === noticeId);
    if (!existing) return;
    const updatedNotice = updateNoticeImagesWithHistory(
      existing,
      nextImages,
      actionType,
      actorName,
      summary
    );
    setNotices((prev) => prev.map((n) => (n.id === noticeId ? updatedNotice : n)));
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: updatedNotice as unknown as Record<string, unknown>,
      schoolId: updatedNotice.schoolId,
      firestoreSync: () => syncNoticeToFirestore(updatedNotice),
      successToast: b(`নোটিশের ছবি আপডেট হয়েছে (${actionType})।`, `Notice images updated (${actionType}).`, lang),
      onRollback: () => setNotices((prev) => prev.map((n) => (n.id === noticeId ? existing : n))),
    });
  };

  const handleTransitionNoticeStatus = (noticeId: string, nextStatus: NoticeLifecycleStatus) => {
    const actorName =
      role === 'central_admin'
        ? CENTRAL_ADMIN_CREDENTIALS.displayNameBn
        : role === 'school_admin'
          ? schoolAdminOwnSchool?.headTeacher ?? 'School Admin'
          : activeTeacherRecord?.nameBn ?? 'Teacher';
    const existing = notices.find((n) => n.id === noticeId);
    if (!existing) return;
    const updatedNotice = transitionNoticeStatus(existing, nextStatus, actorName);
    setNotices((prev) => prev.map((n) => (n.id === noticeId ? updatedNotice : n)));
    if (nextStatus === 'Published') {
      dispatchNotificationsForNotice({ ...existing, status: 'Published' });
    }
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: updatedNotice as unknown as Record<string, unknown>,
      schoolId: updatedNotice.schoolId,
      firestoreSync: () => syncNoticeToFirestore(updatedNotice),
      successToast: b(`নোটিশের অবস্থা "${nextStatus}"-এ পরিবর্তিত হয়েছে।`, `Notice status updated to ${nextStatus}.`, lang),
      onRollback: () => setNotices((prev) => prev.map((n) => (n.id === noticeId ? existing : n))),
    });
  };

  const handleMarkNoticeRead = (noticeId: string, userId: string) => {
    const existing = notices.find((n) => n.id === noticeId);
    if (!existing) return;
    const updatedNotice = markNoticeReadByUser(existing, userId);
    setNotices((prev) => prev.map((n) => (n.id === noticeId ? updatedNotice : n)));
    void persistMutation({
      collection: 'notices',
      action: 'upsert',
      item: updatedNotice as unknown as Record<string, unknown>,
      schoolId: updatedNotice.schoolId,
    });
  };

  // Automatic ID Card Attendance Scanner Handlers
  const handleRecordAutoScan = (params: {
    rawCode: string;
    schoolId: string;
    isLate: boolean;
    source: 'auto_camera' | 'manual_teacher' | 'kiosk';
    dateIso: string;
    allowedClasses?: string[];
  }) => {
    const guard = isCentralAdminActionBlocked(role, 'take_attendance');
    if (guard.blocked) {
      showToast(b(guard.reasonBn, guard.reasonEn, lang));
      return {
        status: 'not_found' as const,
        messageBn: guard.reasonBn,
        messageEn: guard.reasonEn,
      };
    }
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const res = processAutoIdCardScan({
      rawCode: params.rawCode,
      schoolId: params.schoolId,
      students,
      existingScans: kioskScans,
      dateIso: params.dateIso,
      scanTime: nowTime,
      isLate: params.isLate,
      source: params.source,
      allowedClasses: params.allowedClasses,
    });
    if (res.status === 'recorded' && res.scanEvent && res.historyEntry && res.guardianNotification) {
      const scanEvt = res.scanEvent;
      const histEntry = res.historyEntry;
      const prevScans = kioskScans;
      const prevHistory = attendanceHistory;
      setKioskScans((prev) => [scanEvt, ...prev]);
      setAttendanceHistory((prev) => [histEntry, ...prev]);
      setNotifications((prev) => [
        {
          ...res.guardianNotification!,
          id: `nt-att-${Date.now()}-${Math.floor(Math.random() * 90 + 10)}`,
          time: 'এইমাত্র',
          read: false,
        },
        ...prev,
      ]);
      void persistMutation({
        collection: 'kioskScans',
        action: 'upsert',
        item: scanEvt as unknown as Record<string, unknown>,
        schoolId: params.schoolId,
        onRollback: () => setKioskScans(prevScans),
      });
      void persistMutation({
        collection: 'attendanceHistory',
        action: 'upsert',
        item: histEntry as unknown as Record<string, unknown>,
        schoolId: params.schoolId,
        firestoreSync: () => syncAttendanceToFirestore(histEntry),
        successToast: b(res.messageBn, res.messageEn, lang),
        onRollback: () => {
          setAttendanceHistory(prevHistory);
          setKioskScans(prevScans);
        },
      });
    } else if (
      res.status === 'duplicate' ||
      res.status === 'wrong_school' ||
      res.status === 'unauthorized_class'
    ) {
      showToast(b(res.messageBn, res.messageEn, lang));
    }
    return {
      status: res.status,
      messageBn: res.messageBn,
      messageEn: res.messageEn,
      student: res.student,
      firstScanTime: res.firstScanTime,
      scanEvent: res.scanEvent,
    };
  };

  const handleManualAttendanceMark = (
    student: StudentRecord,
    status: 'present' | 'late' | 'absent',
    dateIso: string
  ) => {
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const newEntry: StudentAttendanceHistoryEntry = {
      id: `ah-man-${Date.now()}-${student.id}`,
      studentId: student.id,
      schoolId: student.schoolId,
      dateIso,
      status,
      scanTime: status === 'absent' ? undefined : nowTime,
      source: 'manual_teacher',
      guardianNotified: true,
    };
    const prevHistory = attendanceHistory;
    const prevScans = kioskScans;
    setAttendanceHistory((prev) => [
      newEntry,
      ...prev.filter((h) => !(h.studentId === student.id && h.dateIso === dateIso)),
    ]);

    if (status === 'present' || status === 'late') {
      const alreadyScanned = kioskScans.some(
        (k) => k.studentId === student.id && (!k.dateIso || k.dateIso === dateIso)
      );
      if (!alreadyScanned) {
        const newScan: KioskScanEvent = {
          id: `k-man-${Date.now()}`,
          studentId: student.id,
          studentName: student.nameBn,
          className: student.className,
          roll: student.roll,
          scanTime: nowTime,
          type: 'entry',
          attendanceState: status,
          schoolId: student.schoolId,
          dateIso,
          source: 'manual_teacher',
          guardianNotified: true,
        };
        setKioskScans((prev) => [newScan, ...prev]);
        void persistMutation({
          collection: 'kioskScans',
          action: 'upsert',
          item: newScan as unknown as Record<string, unknown>,
          schoolId: student.schoolId,
          onRollback: () => setKioskScans(prevScans),
        });
      }
      setNotifications((prev) => [
        {
          id: `nt-man-${Date.now()}-${student.id}`,
          roleTarget: 'guardian',
          schoolId: student.schoolId,
          studentId: student.id,
          category: 'account',
          priority: status === 'late' ? 'important' : 'normal',
          type: status === 'late' ? 'warning' : 'success',
          time: 'এইমাত্র',
          createdAtIso: `${dateIso}T09:30:00`,
          dateLabel: dateIso,
          read: false,
          targetTab: 'attendance',
          titleBn:
            status === 'late'
              ? `বিলম্বে উপস্থিতি: ${student.nameBn}`
              : `নিরাপদ উপস্থিতি: ${student.nameBn} বিদ্যালয়ে পৌঁছেছে`,
          titleEn:
            status === 'late'
              ? `Late Arrival: ${student.nameEn}`
              : `Arrival Confirmed: ${student.nameEn}`,
          messageBn: `শিক্ষক কর্তৃক ${nowTime}-এ উপস্থিতি (${status}) নিশ্চিত হয়েছে।`,
          messageEn: `Attendance marked (${status}) at ${nowTime}.`,
        },
        ...prev,
      ]);
    } else {
      const nextScans = prevScans.filter(
        (k) => !(k.studentId === student.id && (!k.dateIso || k.dateIso === dateIso))
      );
      setKioskScans(nextScans);
      if (role !== 'teacher') {
        persistArrayDelta({
          collection: 'kioskScans',
          prevList: prevScans,
          nextList: nextScans,
        });
      }
      setNotifications((prev) => [
        {
          id: `nt-abs-${Date.now()}-${student.id}`,
          roleTarget: 'guardian',
          schoolId: student.schoolId,
          studentId: student.id,
          category: 'account',
          priority: 'important',
          type: 'warning',
          time: 'এইমাত্র',
          createdAtIso: `${dateIso}T10:15:00`,
          dateLabel: dateIso,
          read: false,
          targetTab: 'attendance',
          titleBn: `অনুপস্থিতি বার্তা: ${student.nameBn} আজ বিদ্যালয়ে অনুপস্থিত`,
          titleEn: `Absence Alert: ${student.nameEn} Absent Today`,
          messageBn: `${student.nameBn} (${student.className}) আজ ${dateIso} তারিখে অনুপস্থিত রয়েছে।`,
          messageEn: `${student.nameEn} was marked absent on ${dateIso}.`,
        },
        ...prev,
      ]);
    }

    void persistMutation({
      collection: 'attendanceHistory',
      action: 'upsert',
      item: newEntry as unknown as Record<string, unknown>,
      schoolId: student.schoolId,
      firestoreSync: () => syncAttendanceToFirestore(newEntry),
      successToast: b(`${student.nameBn}: ${status} রেকর্ড হয়েছে।`, `${student.nameEn} marked ${status}.`, lang),
      onRollback: () => {
        setAttendanceHistory(prevHistory);
        setKioskScans(prevScans);
      },
    });
  };

  const handleNotifyAllAbsentGuardians = (
    absentStudents: StudentRecord[],
    schoolId: string,
    dateIso: string
  ) => {
    if (absentStudents.length === 0) return;
    const alerts: NotificationItem[] = absentStudents.map((stu, idx) => ({
      id: `nt-abs-bulk-${Date.now()}-${idx}`,
      roleTarget: 'guardian',
      schoolId,
      studentId: stu.id,
      category: 'account',
      priority: 'important',
      type: 'warning',
      time: 'এইমাত্র',
      createdAtIso: `${dateIso}T10:30:00`,
      dateLabel: dateIso,
      read: false,
      targetTab: 'attendance',
      targetStudentId: stu.id,
      titleBn: `অনুপস্থিতি সতর্কতা: ${stu.nameBn} আজ উপস্থিত হয়নি`,
      titleEn: `Absence Alert: ${stu.nameEn} Not Checked In`,
      messageBn: `ID স্ক্যান ও রোল কল শেষে ${stu.nameBn} (${stu.className}, Roll ${stu.roll}) অনুপস্থিত রয়েছে। অনুগ্রহ করে কারণ জানান।`,
      messageEn: `${stu.nameEn} (${stu.className}) did not check in on ${dateIso}.`,
    }));
    const absEntries: StudentAttendanceHistoryEntry[] = absentStudents.map((stu, idx) => ({
      id: `ah-abs-${Date.now()}-${idx}`,
      studentId: stu.id,
      schoolId,
      dateIso,
      status: 'absent',
      source: 'manual_teacher',
      guardianNotified: true,
    }));
    const prevHistory = attendanceHistory;
    setAttendanceHistory((prev) => [...absEntries, ...prev]);
    setNotifications((prev) => [...alerts, ...prev]);
    void persistMutation({
      collection: 'attendanceHistory',
      action: 'upsert_many',
      items: absEntries as unknown as Array<Record<string, unknown>>,
      schoolId,
      firestoreSync: async () => {
        const res = await Promise.all(absEntries.map((entry) => syncAttendanceToFirestore(entry)));
        return res.find((r) => !r.ok) ?? { ok: true };
      },
      successToast: b(
        `${absentStudents.length} জন অনুপস্থিত শিক্ষার্থীর অভিভাবকদের কাছে তাৎক্ষণিক বার্তা পাঠানো হয়েছে।`,
        `Notified ${absentStudents.length} absent student guardian(s).`,
        lang
      ),
      onRollback: () => setAttendanceHistory(prevHistory),
    });
    appendAuditLog({
      who:
        role === 'teacher'
          ? activeTeacherRecord?.nameBn ?? 'Teacher'
          : schoolAdminOwnSchool?.headTeacher ?? 'School Admin',
      role,
      what: 'অনুপস্থিত শিক্ষার্থীদের অভিভাবকদের সতর্কবার্তা প্রেরণ',
      targetName: `${absentStudents.length} জন অনুপস্থিত শিক্ষার্থী`,
      schoolId,
      requestId: `ATT-${dateIso}`,
      oldValue: 'Pending',
      newValue: `${absentStudents.length} Notified`,
    });
  };

  // Examination Governance Handlers
  const handleToggleCentralTermPublish = (examId: string, publish: boolean) => {
    const prevExams = exams;
    const { updatedExams, targetExam, notificationsToSend } = setCentralTermExamPublished(
      prevExams,
      examId,
      publish
    );
    setExams(updatedExams);
    if (notificationsToSend.length > 0) {
      setNotifications((prev) => [
        ...notificationsToSend.map((n, idx) => ({
          ...n,
          id: `nt-exm-pub-${Date.now()}-${idx}`,
          time: 'এইমাত্র',
          read: false,
        })),
        ...prev,
      ]);
    }
    const toastMsg = publish
      ? b('সাময়িক পরীক্ষা প্রকাশিত হয়েছে এবং সকল রোলে নোটিফিকেশন পাঠানো হয়েছে।', 'Term exam published & notifications sent.', lang)
      : b('সাময়িক পরীক্ষা কেন্দ্রীয়ভাবে লক ও অদৃশ্য করা হয়েছে।', 'Term exam locked & hidden from non-central portals.', lang);
    if (targetExam) {
      const updatedTarget = updatedExams.find((e) => e.id === examId) ?? targetExam;
      void persistMutation({
        collection: 'exams',
        action: 'upsert',
        item: updatedTarget as unknown as Record<string, unknown>,
        schoolId: updatedTarget.schoolId,
        firestoreSync: async () => {
          const examRes = await syncExamToFirestore(updatedTarget);
          if (publish && updatedTarget.entries.length > 0) {
            await Promise.allSettled(
              updatedTarget.entries.map((entry) =>
                syncResultToFirestore(updatedTarget.id, updatedTarget.schoolId ?? 'global', entry, 'published')
              )
            );
          }
          return examRes;
        },
        successToast: toastMsg,
        onRollback: () => setExams(prevExams),
      });
      appendAuditLog({
        who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
        role: 'central_admin',
        what: publish ? 'কেন্দ্রীয় সাময়িক পরীক্ষা ও ফলাফল প্রকাশ' : 'কেন্দ্রীয় সাময়িক পরীক্ষা গোপন/স্থগিত',
        targetName: targetExam.titleBn,
        schoolId: targetExam.schoolId,
        requestId: targetExam.id,
        oldValue: publish ? 'Hidden (Locked)' : 'Published',
        newValue: publish ? 'Published' : 'Hidden (Locked)',
      });
    } else {
      showToast(toastMsg);
    }
  };

  const handleCreateLocalExam = (payload: CreateLocalExamPayload) => {
    const created = createExamWithGovernance(payload);
    const prevExams = exams;
    setExams((prev) => [created, ...prev]);
    void persistMutation({
      collection: 'exams',
      action: 'upsert',
      item: created as unknown as Record<string, unknown>,
      schoolId: created.schoolId,
      firestoreSync: () => syncExamToFirestore(created),
      successToast: b(`"${created.titleBn}" সফলভাবে তৈরি হয়েছে।`, `"${created.titleEn}" created.`, lang),
      onRollback: () => setExams(prevExams),
    });
    const localNotifs: NotificationItem[] = (['school_admin', 'guardian'] as Role[]).map(
      (r, idx) => ({
        id: `nt-local-exm-${Date.now()}-${idx}`,
        roleTarget: r,
        schoolId: created.schoolId,
        category: 'exam_result',
        priority: 'normal',
        type: 'info',
        time: 'এইমাত্র',
        createdAtIso: new Date().toISOString(),
        dateLabel: todayIso,
        read: false,
        targetTab: 'exams',
        titleBn: `নতুন পরীক্ষা ঘোষিত: ${created.titleBn}`,
        titleEn: `New Test Scheduled: ${created.titleEn}`,
        messageBn: `${created.className} · ${created.subjectBn} (${created.fullMarks} নম্বর) — তারিখ: ${created.dateRange}`,
        messageEn: `${created.className} · ${created.subjectEn} (${created.fullMarks} marks) — ${created.dateRange}`,
      })
    );
    setNotifications((prev) => [...localNotifs, ...prev]);
    appendAuditLog({
      who: payload.createdByName,
      role: payload.createdByRole,
      what: `স্থানীয় পরীক্ষা তৈরি (${created.examCategory})`,
      targetName: `${created.titleBn} (${created.className})`,
      schoolId: created.schoolId,
      requestId: created.id,
      oldValue: 'None',
      newValue: `${created.entries.length} Students`,
    });
  };

  const handleUpdateMasterRoutines = (nextRoutines: MasterRoutineRecord[], toastMessage?: string) => {
    const prevRoutines = masterRoutines;
    const newlyActivated = nextRoutines.filter((nr) => {
      const prev = prevRoutines.find((pr) => pr.id === nr.id);
      const isNowLive = nr.status === 'Active' || nr.status === 'Published';
      const wasLive = prev && (prev.status === 'Active' || prev.status === 'Published');
      return isNowLive && !wasLive;
    });
    setMasterRoutines(nextRoutines);
    persistArrayDelta({
      collection: 'masterRoutines',
      prevList: prevRoutines,
      nextList: nextRoutines,
      firestoreSyncItem: (r) => syncRoutineToFirestore('master', r, r.schoolId),
      successToast: toastMessage,
    });
    if (newlyActivated.length > 0) {
      const pubNotifs: NotificationItem[] = newlyActivated.flatMap((rt, rIdx) =>
        (['teacher', 'guardian'] as Role[]).map((targetRole, idx) => ({
          id: `nt-mrout-${Date.now()}-${rIdx}-${idx}`,
          roleTarget: targetRole,
          schoolId: rt.schoolId,
          category: 'academic',
          priority: 'normal',
          type: 'success',
          time: 'এইমাত্র',
          createdAtIso: new Date().toISOString().slice(0, 19),
          dateLabel: new Date().toISOString().slice(0, 10),
          read: false,
          targetTab: targetRole === 'teacher' ? 'my_routine' : 'routine',
          titleBn: `ক্লাস রুটিন প্রকাশিত: ${rt.titleBn}`,
          titleEn: `Class Routine Published: ${rt.titleEn}`,
          messageBn: `${rt.className} (${rt.section}) · ${rt.routineType} রুটিন (v${rt.version}) এখন সকল পোর্টালে দৃশ্যমান।`,
          messageEn: `${rt.className} (${rt.section}) · ${rt.routineType} routine (v${rt.version}) is now live.`,
        }))
      );
      setNotifications((prev) => [...pubNotifs, ...prev]);
      newlyActivated.forEach((rt) => {
        appendAuditLog({
          who: `${schoolAdminOwnSchool?.headTeacher ?? 'School Admin'} (School Admin)`,
          role: 'school_admin',
          what: `রুটিন প্রকাশ / সক্রিয় (${rt.routineType} v${rt.version})`,
          targetName: `${rt.titleBn} · ${rt.className} (${rt.section})`,
          schoolId: rt.schoolId,
          requestId: rt.id,
          oldValue: 'Draft / Inactive',
          newValue: rt.status,
        });
      });
    }
  };

  const handleRecordEntryExitScan = (params: {
    rawCode: string;
    schoolId: string;
    mode: 'entry' | 'exit';
    dateIso: string;
    timeText: string;
    allowedClasses?: string[];
  }): {
    ok: boolean;
    status: 'recorded' | 'duplicate' | 'not_found' | 'wrong_school' | 'unauthorized_class' | 'invalid_qr';
    messageBn: string;
    messageEn: string;
    student?: StudentRecord;
    parentNotified?: boolean;
  } => {
    const parsed = parseAndValidateStudentQrPayload(params.rawCode, params.schoolId || undefined);
    if (!parsed.valid || !parsed.permanentId) {
      const msgBn = parsed.reason ? `অকার্যকর QR কোড (${parsed.reason})` : 'সঠিক শিক্ষার্থী QR বা ID পাওয়া যায়নি।';
      const msgEn = parsed.reason || 'Invalid QR code or Student ID.';
      return {
        ok: false,
        status: parsed.schoolId && params.schoolId && parsed.schoolId !== params.schoolId ? 'wrong_school' : 'invalid_qr',
        messageBn: msgBn,
        messageEn: msgEn,
      };
    }

    const matchedStudent = students.find(
      (s) =>
        s.permanentId.toLowerCase() === parsed.permanentId!.toLowerCase() ||
        s.id.toLowerCase() === parsed.permanentId!.toLowerCase() ||
        (s.digitalIdSerial ?? '').toLowerCase() === parsed.permanentId!.toLowerCase()
    );

    if (!matchedStudent) {
      return {
        ok: false,
        status: 'not_found',
        messageBn: `"${parsed.permanentId}" আইডি নম্বরের কোনো শিক্ষার্থী খুঁজে পাওয়া যায়নি।`,
        messageEn: `No student found matching "${parsed.permanentId}".`,
      };
    }

    if (params.schoolId && matchedStudent.schoolId !== params.schoolId) {
      return {
        ok: false,
        status: 'wrong_school',
        student: matchedStudent,
        messageBn: `${matchedStudent.nameBn} অন্য বিদ্যালয়ের শিক্ষার্থী (${matchedStudent.schoolNameBn})।`,
        messageEn: `${matchedStudent.nameEn} belongs to a different school (${matchedStudent.schoolNameBn}).`,
      };
    }

    if (
      params.allowedClasses &&
      params.allowedClasses.length > 0 &&
      !params.allowedClasses.includes(matchedStudent.className)
    ) {
      return {
        ok: false,
        status: 'unauthorized_class',
        student: matchedStudent,
        messageBn: `আপনি ${matchedStudent.className}-এর উপস্থিতি স্ক্যান করার জন্য অনুমোদিত নন।`,
        messageEn: `You are not assigned to take attendance for ${matchedStudent.className}.`,
      };
    }

    const dedup = evaluateAttendanceParentNotification({
      student: matchedStudent,
      schoolId: matchedStudent.schoolId,
      dateIso: params.dateIso,
      timeText: params.timeText,
      mode: params.mode,
      existingRecords: attendanceDedupRecords,
    });

    if (dedup.duplicatePrevented) {
      const msgBn =
        params.mode === 'entry'
          ? `${matchedStudent.nameBn}-এর আজকের প্রবেশ (Entry) ইতোমধ্যে রেকর্ড হয়েছে।`
          : `${matchedStudent.nameBn}-এর আজকের প্রস্থান (Exit) ইতোমধ্যে রেকর্ড হয়েছে।`;
      const msgEn =
        params.mode === 'entry'
          ? `${matchedStudent.nameEn} entry is already recorded today.`
          : `${matchedStudent.nameEn} exit is already recorded today.`;
      showToast(b(msgBn, msgEn, lang));
      return {
        ok: false,
        status: 'duplicate',
        student: matchedStudent,
        parentNotified: false,
        messageBn: msgBn,
        messageEn: msgEn,
      };
    }

    setAttendanceDedupRecords(dedup.nextDedupRecords);
    const historyEntry: StudentAttendanceHistoryEntry = {
      id: `ah-qr-${Date.now()}-${matchedStudent.id}`,
      studentId: matchedStudent.id,
      schoolId: matchedStudent.schoolId,
      dateIso: params.dateIso,
      status: 'present',
      scanTime: params.timeText,
      source: 'auto_camera',
      guardianNotified: dedup.shouldNotifyParent,
    };
    const scanItem: KioskScanEvent = {
      id: `k-qr-${Date.now()}`,
      studentId: matchedStudent.id,
      studentName: matchedStudent.nameBn,
      className: matchedStudent.className,
      roll: matchedStudent.roll,
      scanTime: params.timeText,
      type: params.mode,
      attendanceState: 'present',
      schoolId: matchedStudent.schoolId,
      dateIso: params.dateIso,
      source: 'auto_camera',
      guardianNotified: dedup.shouldNotifyParent,
    };
    const prevScans = kioskScans;
    const prevHistory = attendanceHistory;
    setKioskScans((prev) => [scanItem, ...prev]);
    setAttendanceHistory((prev) => [
      historyEntry,
      ...prev.filter((h) => !(h.studentId === matchedStudent.id && h.dateIso === params.dateIso)),
    ]);

    if (dedup.shouldNotifyParent) {
      setNotifications((prev) => [
        {
          id: `nt-qr-${Date.now()}-${matchedStudent.id}`,
          roleTarget: 'guardian',
          schoolId: matchedStudent.schoolId,
          studentId: matchedStudent.id,
          category: 'account',
          priority: 'important',
          type: 'success',
          time: 'এইমাত্র',
          createdAtIso: new Date().toISOString().slice(0, 19),
          dateLabel: params.dateIso,
          read: false,
          targetTab: 'attendance',
          titleBn:
            params.mode === 'entry'
              ? `স্কুলে প্রবেশ নিশ্চিত: ${matchedStudent.nameBn}`
              : `স্কুল ত্যাগ নিশ্চিত: ${matchedStudent.nameBn}`,
          titleEn:
            params.mode === 'entry'
              ? `School Entry Confirmed: ${matchedStudent.nameEn}`
              : `School Exit Confirmed: ${matchedStudent.nameEn}`,
          messageBn: dedup.messageBn ?? '',
          messageEn: dedup.messageEn ?? '',
        },
        ...prev,
      ]);
    }

    const okMsgBn =
      params.mode === 'entry'
        ? `${matchedStudent.nameBn} — প্রবেশ (${params.timeText}) রেকর্ড হয়েছে ও অভিভাবককে জানানো হয়েছে।`
        : `${matchedStudent.nameBn} — প্রস্থান (${params.timeText}) রেকর্ড হয়েছে ও অভিভাবককে জানানো হয়েছে।`;
    const okMsgEn =
      params.mode === 'entry'
        ? `${matchedStudent.nameEn} entry (${params.timeText}) recorded & parent notified.`
        : `${matchedStudent.nameEn} exit (${params.timeText}) recorded & parent notified.`;

    void persistMutation({
      collection: 'kioskScans',
      action: 'upsert',
      item: scanItem as unknown as Record<string, unknown>,
      schoolId: matchedStudent.schoolId,
      onRollback: () => setKioskScans(prevScans),
    });
    void persistMutation({
      collection: 'attendanceHistory',
      action: 'upsert',
      item: historyEntry as unknown as Record<string, unknown>,
      schoolId: matchedStudent.schoolId,
      firestoreSync: () => syncAttendanceToFirestore(historyEntry),
      successToast: b(okMsgBn, okMsgEn, lang),
      onRollback: () => {
        setAttendanceHistory(prevHistory);
        setKioskScans(prevScans);
      },
    });
    return {
      ok: true,
      status: 'recorded',
      student: matchedStudent,
      parentNotified: dedup.shouldNotifyParent,
      messageBn: okMsgBn,
      messageEn: okMsgEn,
    };
  };

  const handleCommitPromotionOrRelease = (
    nextStudents: StudentRecord[],
    historyEntry: PromotionReleaseHistoryEntry
  ) => {
    const prevStudents = students;
    const prevEnrollments = studentEnrollments;
    const prevPromo = promotionHistory;
    let nextEnrollments = prevEnrollments;
    const affectedIds = new Set(historyEntry.studentIds);

    if (historyEntry.actionType === 'promote' && historyEntry.targetClassName) {
      const promoResult = promoteStudentsToNextClass({
        studentIds: historyEntry.studentIds,
        fromAcademicYear: historyEntry.sourceAcademicYear || '2026',
        toAcademicYear: historyEntry.targetAcademicYear ?? String(Number(historyEntry.sourceAcademicYear || '2026') + 1),
        toClassName: historyEntry.targetClassName,
        toSection: 'A',
        actorName: historyEntry.actorName,
        actorRole: role === 'central_admin' || role === 'school_admin' || role === 'teacher' ? role : 'school_admin',
        students: prevStudents,
        enrollments: prevEnrollments,
      });
      nextEnrollments = promoResult.enrollments;
    } else if (historyEntry.actionType === 'release') {
      const stamp = new Date().toISOString();
      nextEnrollments = prevEnrollments.map((enr) =>
        enr.schoolId === historyEntry.schoolId &&
        affectedIds.has(enr.studentId) &&
        enr.isCurrent !== false
          ? {
              ...enr,
              status: 'released',
              isCurrent: false,
              releasedAt: stamp,
              updatedAt: stamp,
            }
          : enr
      );
    }

    setStudents(nextStudents);
    setStudentEnrollments(nextEnrollments);
    setPromotionHistory((prev) => [historyEntry, ...prev]);
    persistArrayDelta({
      collection: 'students',
      prevList: prevStudents,
      nextList: nextStudents,
      firestoreSyncItem: (st) => syncStudentToFirestore(st),
    });
    persistArrayDelta({
      collection: 'studentEnrollments',
      prevList: prevEnrollments,
      nextList: nextEnrollments,
    });
    void persistMutation({
      collection: 'promotionHistory',
      action: 'upsert',
      item: historyEntry as unknown as Record<string, unknown>,
      schoolId: historyEntry.schoolId,
      firestoreSync: () =>
        syncSchoolConfigToFirestore(
          'promotion',
          historyEntry.id,
          historyEntry.schoolId,
          historyEntry as unknown as Record<string, unknown>
        ),
      successToast:
        historyEntry.actionType === 'promote'
          ? b(
              `${historyEntry.studentIds.length} জন শিক্ষার্থী পরবর্তী শ্রেণিতে উন্নীত হয়েছে।`,
              `${historyEntry.studentIds.length} student(s) promoted.`,
              lang
            )
          : b(
              `${historyEntry.studentIds.length} জন শিক্ষার্থী রিলিজড (Released) হিসেবে সংরক্ষিত হয়েছে।`,
              `${historyEntry.studentIds.length} student(s) released.`,
              lang
            ),
      onRollback: () => {
        setStudents(prevStudents);
        setStudentEnrollments(prevEnrollments);
        setPromotionHistory(prevPromo);
      },
    });
    appendAuditLog({
      who: historyEntry.actorName,
      role: role === 'central_admin' || role === 'school_admin' || role === 'teacher' ? role : 'school_admin',
      what:
        historyEntry.actionType === 'promote'
          ? `শ্রেণি উন্নয়ন (${historyEntry.sourceClassName} → ${historyEntry.targetClassName})`
          : `শ্রেণি রিলিজ / সমাপ্তি (${historyEntry.sourceClassName})`,
      targetName: `${historyEntry.studentIds.length} জন শিক্ষার্থী`,
      schoolId: historyEntry.schoolId,
      requestId: historyEntry.id,
      oldValue: `${historyEntry.sourceClassName} (${historyEntry.sourceAcademicYear})`,
      newValue:
        historyEntry.actionType === 'promote'
          ? `${historyEntry.targetClassName} (${historyEntry.targetAcademicYear ?? ''})`
          : 'Released',
      reason: historyEntry.note,
    });
  };

  // === Complete Class Management & Beneficiary Handlers ===
  const handleUpdateStudentAndEnrollments = (
    nextStudents: StudentRecord[],
    nextEnrollments: StudentEnrollmentRecord[],
    messageBn: string,
    messageEn: string
  ) => {
    const prevStudents = students;
    const prevEnrollments = studentEnrollments;
    setStudents(nextStudents);
    setStudentEnrollments(nextEnrollments);
    setSchools((prev) => reconcileSchoolEntityCounts(prev, nextStudents, teachers));
    persistArrayDelta({
      collection: 'students',
      prevList: prevStudents,
      nextList: nextStudents,
      firestoreSyncItem: (st) => syncStudentToFirestore(st),
    });
    persistArrayDelta({
      collection: 'studentEnrollments',
      prevList: prevEnrollments,
      nextList: nextEnrollments,
    });
    showToast(b(messageBn, messageEn, lang));
  };

  const handlePromoteStudentsFromClass = (
    studentIds: string[],
    toAcademicYear: string,
    toClassName: string,
    toSection: string
  ) => {
    if (!schoolAdminOwnSchool || studentIds.length === 0) return;
    const sourceStu = students.find((s) => studentIds.includes(s.id));
    const fromYear = sourceStu?.academicYear ?? '2026';
    const actorName = schoolAdminOwnSchool.headTeacher || 'School Admin';
    const result = promoteStudentsToNextClass({
      studentIds,
      fromAcademicYear: fromYear,
      toAcademicYear,
      toClassName,
      toSection,
      actorName,
      actorRole: role === 'central_admin' ? 'central_admin' : 'school_admin',
      students,
      enrollments: studentEnrollments,
    });
    const entry: PromotionReleaseHistoryEntry = {
      id: `promo-${Date.now().toString(36)}`,
      schoolId: schoolAdminOwnSchool.id,
      actionType: 'promote',
      sourceAcademicYear: fromYear,
      sourceClassName: sourceStu?.className ?? 'Class 1',
      targetAcademicYear: toAcademicYear,
      targetClassName: toClassName,
      studentIds,
      studentNames: studentIds.map((sid) => students.find((s) => s.id === sid)?.nameBn ?? sid),
      actorName,
      timestamp: new Date().toISOString(),
      note: `Class promotion to ${toClassName} (${toSection})`,
    };
    handleCommitPromotionOrRelease(result.students, entry);
  };

  const handleSaveClassSectionFull = (cls: ClassSectionRoomConfig) => {
    const prevClasses = classSections;
    const exists = prevClasses.some((c) => c.id === cls.id);
    const nextClasses = exists
      ? prevClasses.map((c) => (c.id === cls.id ? cls : c))
      : [cls, ...prevClasses];
    setClassSections(nextClasses);
    const scopeSchoolId = cls.schoolId || schoolAdminOwnSchool?.id || 'global';
    void persistMutation({
      collection: 'classSections',
      action: 'upsert',
      item: cls as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncClassToFirestore(cls, scopeSchoolId),
      successToast: b(`শ্রেণি সেটিংস (${cls.className}) সংরক্ষিত হয়েছে।`, `Class settings (${cls.className}) saved.`, lang),
      onRollback: () => setClassSections(prevClasses),
    });
  };

  const handleSaveTeacherAssignmentFull = (
    assignment: TeacherSubjectAssignment,
    historyEntry?: TeacherAssignmentHistoryEntry
  ) => {
    const prevAssignments = teacherAssignments;
    const exists = prevAssignments.some((a) => a.id === assignment.id);
    setTeacherAssignments(
      exists
        ? prevAssignments.map((a) => (a.id === assignment.id ? assignment : a))
        : [assignment, ...prevAssignments]
    );
    const scopeSchoolId =
      teachers.find((t) => t.id === assignment.teacherId)?.schoolId ??
      schoolAdminOwnSchool?.id ??
      'global';
    void persistMutation({
      collection: 'teacherAssignments',
      action: 'upsert',
      item: assignment as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncTeacherAssignmentToFirestore('subject_assignment', assignment, scopeSchoolId),
      successToast: b('শিক্ষক দায়িত্ব সংরক্ষিত হয়েছে।', 'Teacher assignment saved.', lang),
      onRollback: () => setTeacherAssignments(prevAssignments),
    });
    if (historyEntry) {
      const prevHist = teacherAssignmentHistory;
      setTeacherAssignmentHistory((prev) => [historyEntry, ...prev]);
      void persistMutation({
        collection: 'teacherAssignmentHistory',
        action: 'upsert',
        item: historyEntry as unknown as Record<string, unknown>,
        schoolId: historyEntry.schoolId,
        firestoreSync: () => syncTeacherAssignmentHistoryToFirestore(historyEntry),
        onRollback: () => setTeacherAssignmentHistory(prevHist),
      });
    }
  };

  const handleDeleteTeacherSubjectAssignment = (id: string) => {
    const existing = teacherAssignments.find((a) => a.id === id);
    if (!existing) return;
    const prevAssignments = teacherAssignments;
    setTeacherAssignments((prev) => prev.filter((a) => a.id !== id));
    const scopeSchoolId =
      teachers.find((t) => t.id === existing.teacherId)?.schoolId ??
      schoolAdminOwnSchool?.id ??
      'global';
    void persistMutation({
      collection: 'teacherAssignments',
      action: 'delete',
      id,
      schoolId: scopeSchoolId,
      successToast: b('শিক্ষক দায়িত্ব অপসারিত হয়েছে।', 'Teacher assignment removed.', lang),
      onRollback: () => setTeacherAssignments(prevAssignments),
    });
  };

  const handleSaveSchoolSubjectRecord = (subject: SchoolSubjectRecord) => {
    const prev = schoolSubjects;
    const exists = prev.some((s) => s.id === subject.id);
    const next = exists ? prev.map((s) => (s.id === subject.id ? subject : s)) : [subject, ...prev];
    handleChangeSchoolSubjectsList(next);
    showToast(b(`বিষয় "${subject.nameBn}" সংরক্ষিত হয়েছে।`, `Subject "${subject.nameEn}" saved.`, lang));
  };

  const handleArchiveSchoolSubjectRecord = (id: string) => {
    const next = schoolSubjects.map((s) =>
      s.id === id ? { ...s, status: (s.status === 'archived' ? 'active' : 'archived') as 'active' | 'archived' } : s
    );
    handleChangeSchoolSubjectsList(next);
    showToast(b('বিষয়ের অবস্থা আপডেট করা হয়েছে।', 'Subject archive status updated.', lang));
  };

  const handleSaveRoutineSlotRecord = (slot: RoutineSlot) => {
    const prev = routineSlots;
    const exists = prev.some((s) => s.id === slot.id);
    const scopeSchoolId = slot.schoolId || schoolAdminOwnSchool?.id || 'global';
    const nextSlot = { ...slot, schoolId: scopeSchoolId };
    setRoutineSlots(exists ? prev.map((s) => (s.id === slot.id ? nextSlot : s)) : [...prev, nextSlot]);
    void persistMutation({
      collection: 'routineSlots',
      action: 'upsert',
      item: nextSlot as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncRoutineToFirestore('slot', nextSlot, scopeSchoolId),
      successToast: b('ক্লাস রুটিন পিরিয়ড সংরক্ষিত হয়েছে।', 'Class timetable period saved.', lang),
      onRollback: () => setRoutineSlots(prev),
    });
  };

  const handleDeleteRoutineSlotRecord = (id: string) => {
    const existing = routineSlots.find((s) => s.id === id);
    if (!existing) return;
    const prev = routineSlots;
    setRoutineSlots((p) => p.filter((s) => s.id !== id));
    const scopeSchoolId = existing.schoolId || schoolAdminOwnSchool?.id || 'global';
    void persistMutation({
      collection: 'routineSlots',
      action: 'delete',
      id,
      schoolId: scopeSchoolId,
      successToast: b('রুটিন পিরিয়ড মুছে ফেলা হয়েছে।', 'Timetable slot removed.', lang),
      onRollback: () => setRoutineSlots(prev),
    });
  };

  const handleMarkClassAttendanceBatch = (entries: StudentAttendanceHistoryEntry[]) => {
    if (entries.length === 0) return;
    const prev = attendanceHistory;
    const replaceKeys = new Set(entries.map((e) => `${e.studentId}__${e.dateIso}`));
    const next = [
      ...entries,
      ...prev.filter((h) => !replaceKeys.has(`${h.studentId}__${h.dateIso}`)),
    ];
    setAttendanceHistory(next);
    persistArrayDelta({
      collection: 'attendanceHistory',
      prevList: prev,
      nextList: next,
      firestoreSyncItem: (item) => syncAttendanceToFirestore(item),
      successToast: b(`${entries.length} জন শিক্ষার্থীর উপস্থিতি সংরক্ষিত হয়েছে।`, `Saved attendance for ${entries.length} students.`, lang),
    });
  };

  const handleCreateClassExamRecord = (exam: ExamRecord) => {
    const prev = exams;
    setExams([exam, ...prev]);
    void persistMutation({
      collection: 'exams',
      action: 'upsert',
      item: exam as unknown as Record<string, unknown>,
      schoolId: exam.schoolId,
      firestoreSync: () => syncExamToFirestore(exam),
      successToast: b(`পরীক্ষা "${exam.titleBn}" সংরক্ষিত হয়েছে।`, `Exam "${exam.titleEn}" saved.`, lang),
      onRollback: () => setExams(prev),
    });
  };

  const handleUpdateClassExamRecord = (exam: ExamRecord) => {
    const prev = exams;
    setExams((p) => p.map((e) => (e.id === exam.id ? exam : e)));
    void persistMutation({
      collection: 'exams',
      action: 'upsert',
      item: exam as unknown as Record<string, unknown>,
      schoolId: exam.schoolId,
      firestoreSync: () => syncExamToFirestore(exam),
      successToast: b('পরীক্ষা ও নম্বর আপডেট হয়েছে।', 'Exam & marks updated.', lang),
      onRollback: () => setExams(prev),
    });
  };

  const handlePublishDailyLessonFull = (lesson: DailyLessonHomeworkItem) => {
    const prev = dailyLessons;
    const exists = prev.some((d) => d.id === lesson.id);
    setDailyLessons(exists ? prev.map((d) => (d.id === lesson.id ? lesson : d)) : [lesson, ...prev]);
    void persistMutation({
      collection: 'dailyLessons',
      action: 'upsert',
      item: lesson as unknown as Record<string, unknown>,
      schoolId: lesson.schoolId,
      firestoreSync: () => syncLessonToFirestore('daily_lesson', lesson, lesson.schoolId),
      successToast: b('বাড়ির কাজ ও পড়া প্রকাশিত হয়েছে।', 'Homework & lesson published.', lang),
      onRollback: () => setDailyLessons(prev),
    });
  };

  const handleAddClassLessonPlanFull = (plan: LessonPlanItem) => {
    const prev = lessonPlans;
    setLessonPlans([plan, ...prev]);
    const scopeSchoolId =
      teachers.find((t) => t.id === plan.teacherId)?.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'lessonPlans',
      action: 'upsert',
      item: plan as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncLessonToFirestore('lesson_plan', plan, scopeSchoolId),
      successToast: b('পাঠ পরিকল্পনা সংরক্ষিত হয়েছে।', 'Lesson plan added.', lang),
      onRollback: () => setLessonPlans(prev),
    });
  };

  const handleUpdateLessonPlanStatusFull = (id: string, status: LessonPlanItem['status']) => {
    const existing = lessonPlans.find((p) => p.id === id);
    if (!existing) return;
    const prev = lessonPlans;
    const updated = { ...existing, status };
    setLessonPlans((p) => p.map((lp) => (lp.id === id ? updated : lp)));
    const scopeSchoolId =
      teachers.find((t) => t.id === existing.teacherId)?.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
    void persistMutation({
      collection: 'lessonPlans',
      action: 'upsert',
      item: updated as unknown as Record<string, unknown>,
      schoolId: scopeSchoolId,
      firestoreSync: () => syncLessonToFirestore('lesson_plan', updated, scopeSchoolId),
      successToast: b('পাঠ পরিকল্পনার অবস্থা আপডেট হয়েছে।', 'Lesson plan status updated.', lang),
      onRollback: () => setLessonPlans(prev),
    });
  };

  const handleSaveBenefitProgramRecord = (program: BenefitProgramRecord) => {
    const prev = benefitPrograms;
    const exists = prev.some((p) => p.id === program.id);
    setBenefitPrograms(exists ? prev.map((p) => (p.id === program.id ? program : p)) : [program, ...prev]);
    void persistMutation({
      collection: 'benefitPrograms',
      action: 'upsert',
      item: program as unknown as Record<string, unknown>,
      schoolId: program.schoolId,
      firestoreSync: () => syncBenefitProgramToFirestore(program),
      successToast: b(`প্রোগ্রাম "${program.nameBn}" সংরক্ষিত হয়েছে।`, `Program "${program.nameEn}" saved.`, lang),
      onRollback: () => setBenefitPrograms(prev),
    });
  };

  const handleSaveBeneficiaryRecordItem = (record: BeneficiaryRecord) => {
    const prev = beneficiaryRecords;
    const exists = prev.some((bRec) => bRec.id === record.id);
    setBeneficiaryRecords(
      exists ? prev.map((bRec) => (bRec.id === record.id ? record : bRec)) : [record, ...prev]
    );
    void persistMutation({
      collection: 'beneficiaryRecords',
      action: 'upsert',
      item: record as unknown as Record<string, unknown>,
      schoolId: record.schoolId,
      firestoreSync: () => syncBeneficiaryToFirestore(record),
      successToast: b('সুবিধাভোগী তালিকা আপডেট হয়েছে।', 'Beneficiary record saved.', lang),
      onRollback: () => setBeneficiaryRecords(prev),
    });
  };

  const handleRecordBenefitDistributionSafe = async (
    record: BenefitDistributionRecord
  ): Promise<{ ok: boolean; error?: string }> => {
    const matchedBeneficiary = beneficiaryRecords.find((bRec) => bRec.id === record.beneficiaryId);
    if (!matchedBeneficiary) {
      const msg = b('সুবিধাভোগী রেকর্ড পাওয়া যায়নি।', 'Beneficiary record not found.', lang);
      showToast(msg);
      return { ok: false, error: msg };
    }
    const check = validateBenefitDistribution({
      beneficiary: matchedBeneficiary,
      periodKey: record.periodKey,
      existingDistributions: benefitDistributions,
      distributedAt: record.distributedAt,
    });
    if (!check.ok) {
      const msg = b(check.reasonBn, check.reasonEn, lang);
      showToast(msg);
      return { ok: false, error: msg };
    }
    const prev = benefitDistributions;
    setBenefitDistributions([record, ...prev]);
    const outcome = await persistMutation({
      collection: 'benefitDistributions',
      action: 'upsert',
      item: record as unknown as Record<string, unknown>,
      schoolId: record.schoolId,
      firestoreSync: () => syncBenefitDistributionToFirestore(record),
      successToast: b(`${record.periodKey} মাসের বিতরণ সংরক্ষিত হয়েছে।`, `Distribution recorded for ${record.periodKey}.`, lang),
      onRollback: () => setBenefitDistributions(prev),
    });
    const okOrOffline = outcome.ok || outcome.errorMessage === 'Offline queued';
    return okOrOffline
      ? { ok: true }
      : { ok: false, error: outcome.errorMessage || 'Distribution rejected by server' };
  };

  const handlePersistOfficialDocuments = (
    nextDocs: OfficialDocumentRecord[],
    toastMessage?: string
  ) => {
    const prevDocs = officialDocuments;
    setOfficialDocuments(nextDocs);
    persistArrayDelta({
      collection: 'officialDocuments',
      prevList: prevDocs,
      nextList: nextDocs,
      firestoreSyncItem: (docItem) => {
        const sc = schools.find((s) => s.id === docItem.schoolId);
        const lowerStatus = String(docItem.status || '').toLowerCase();
        if (lowerStatus !== 'draft' && lowerStatus !== 'pending approval') {
          void syncIssuedDocumentToFirestore(docItem as unknown as Parameters<typeof syncIssuedDocumentToFirestore>[0]);
          void syncPublicDocumentVerificationSummary(docItem, sc?.nameBn ?? '');
        }
        return syncSchoolConfigToFirestore(
          'official_doc',
          docItem.id,
          docItem.schoolId || 'global',
          docItem as unknown as Record<string, unknown>
        );
      },
      // Strictly NO deletion of issued official documents (cancel with reason + reissue only)
      successToast: toastMessage,
      onRollback: () => setOfficialDocuments(prevDocs),
    });
  };

  const handlePersistExamRoutines = (
    nextRoutines: ExamRoutineRecord[],
    toastMessage?: string
  ) => {
    const prevRoutines = examRoutines;
    setExamRoutines(nextRoutines);
    persistArrayDelta({
      collection: 'examRoutines',
      prevList: prevRoutines,
      nextList: nextRoutines,
      firestoreSyncItem: (rt) => syncExamRoutineToFirestore(rt),
      firestoreDeleteItem: (rt) => deleteFirestoreDocStrict('exam_routines', rt.id),
      successToast: toastMessage,
      onRollback: () => setExamRoutines(prevRoutines),
    });
  };

  const handleSaveSchoolSetupConfig = (next: SchoolSetupConfig) => {
    const prev = schoolSetupConfigs;
    const prevSchools = schools;
    const prevCfg = prev[next.schoolId];
    const targetSchool = prevSchools.find((s) => s.id === next.schoolId);
    const syncedSchool = targetSchool ? syncSchoolRecordFromSetup(targetSchool, next) : undefined;
    const activeYr = academicYears.find((y) => y.isCurrent)?.yearLabel || '2026';
    const prevNames = new Set([
      ...(prevCfg?.selectedClasses ?? []),
      ...(prevCfg?.archivedClasses ?? []),
    ]);
    const nextNames = new Set([
      ...(next.selectedClasses ?? []),
      ...(next.archivedClasses ?? []),
    ]);
    const removedClasses = Array.from(prevNames).filter((name) => !nextNames.has(name));

    setSchoolSetupConfigs((p) => ({ ...p, [next.schoolId]: next }));
    if (syncedSchool) {
      setSchools((p) => p.map((s) => (s.id === next.schoolId ? syncedSchool : s)));
      void persistMutation({
        collection: 'schools',
        action: 'upsert',
        item: syncedSchool as unknown as Record<string, unknown>,
        schoolId: syncedSchool.id,
        firestoreSync: () => syncSchoolToFirestore(syncedSchool),
        onRollback: () => setSchools(prevSchools),
      });
    }
    void persistMutation({
      collection: 'schoolSetupConfigs',
      action: 'set_map_entry',
      mapKey: next.schoolId,
      schoolId: next.schoolId,
      item: next as unknown as Record<string, unknown>,
      firestoreSync: async () => {
        const cfgOutcome = await syncSchoolConfigToFirestore(
          'school_setup',
          next.schoolId,
          next.schoolId,
          next as unknown as Record<string, unknown>
        );
        const hierOutcome = await syncSchoolHierarchyToFirestore(next, syncedSchool ?? targetSchool, activeYr);
        if (removedClasses.length > 0) {
          await Promise.allSettled(
            removedClasses.map((clsName) =>
              deleteInstitutionClassFromFirestore(next.schoolId, activeYr, clsName)
            )
          );
        }
        return cfgOutcome.ok ? hierOutcome : cfgOutcome;
      },
      onRollback: () => {
        setSchoolSetupConfigs(prev);
        setSchools(prevSchools);
      },
    });
  };

  const handleChangeTeacherSubjectPermission = (next: TeacherSubjectPermissionConfig) => {
    const prev = teacherSubjectPermissions;
    setTeacherSubjectPermissions((p) => ({ ...p, [next.schoolId]: next }));
    void persistMutation({
      collection: 'teacherSubjectPermissions',
      action: 'set_map_entry',
      mapKey: next.schoolId,
      schoolId: next.schoolId,
      item: next as unknown as Record<string, unknown>,
      firestoreSync: () =>
        syncSchoolConfigToFirestore(
          'teacher_permission',
          next.schoolId,
          next.schoolId,
          next as unknown as Record<string, unknown>
        ),
      onRollback: () => setTeacherSubjectPermissions(prev),
    });
  };

  const handleChangeMasterFramework = (next: MasterSubjectFrameworkItem[]) => {
    const prev = masterSubjectFramework;
    setMasterSubjectFramework(next);
    persistArrayDelta({
      collection: 'masterSubjectFramework',
      prevList: prev,
      nextList: next,
      firestoreSyncItem: (item) =>
        syncSchoolConfigToFirestore(
          'master_framework',
          item.id,
          'global',
          item as unknown as Record<string, unknown>
        ),
      firestoreDeleteItem: (item) => deleteFirestoreDocStrict('school_configs', item.id),
      onRollback: () => setMasterSubjectFramework(prev),
    });
  };

  const handleChangeSchoolSubjectsList = (next: SchoolSubjectRecord[]) => {
    const prev = schoolSubjects;
    setSchoolSubjects(next);
    persistArrayDelta({
      collection: 'schoolSubjects',
      prevList: prev,
      nextList: next,
      firestoreSyncItem: (s) => syncSchoolSubjectHierarchyToFirestore(s),
      firestoreDeleteItem: (s) => deleteSchoolSubjectFromFirestore(s),
      onRollback: () => setSchoolSubjects(prev),
    });
  };

  const handleChangeLockConfigsList = (next: SubjectYearLockConfig[]) => {
    const withId = (arr: SubjectYearLockConfig[]) =>
      arr.map((c) => ({ ...c, id: c.id || `${c.schoolId}__${c.academicYear}` }));
    const prevRaw = subjectLockConfigs;
    const prevWithId = withId(prevRaw);
    const nextWithId = withId(next);
    setSubjectLockConfigs(nextWithId);
    persistArrayDelta({
      collection: 'subjectLockConfigs',
      prevList: prevWithId,
      nextList: nextWithId,
      firestoreSyncItem: (c) =>
        syncSchoolConfigToFirestore(
          'subject_lock',
          c.id,
          c.schoolId,
          c as unknown as Record<string, unknown>
        ),
      firestoreDeleteItem: (c) => deleteFirestoreDocStrict('school_configs', c.id),
      onRollback: () => setSubjectLockConfigs(prevRaw),
    });
  };

  const handleChangeDailyOpsList = (next: SchoolDailyOperationsState[]) => {
    const withId = (arr: SchoolDailyOperationsState[]) =>
      arr.map((d) => ({ ...d, id: d.id || `${d.schoolId}__${d.dateIso}` }));
    const prevRaw = dailyOpsList;
    const prevWithId = withId(prevRaw);
    const nextWithId = withId(next);
    setDailyOpsList(nextWithId);
    persistArrayDelta({
      collection: 'dailyOpsList',
      prevList: prevWithId,
      nextList: nextWithId,
      firestoreSyncItem: (d) =>
        syncSchoolConfigToFirestore(
          'daily_ops',
          d.id,
          d.schoolId,
          d as unknown as Record<string, unknown>
        ),
      firestoreDeleteItem: (d) => deleteFirestoreDocStrict('school_configs', d.id),
      onRollback: () => setDailyOpsList(prevRaw),
    });
  };

  const handleChangeHolidayPlansList = (next: HolidayPlanRecord[]) => {
    const prev = holidayPlans;
    setHolidayPlans(next);
    persistArrayDelta({
      collection: 'holidayPlans',
      prevList: prev,
      nextList: next,
      firestoreSyncItem: (h) =>
        syncSchoolConfigToFirestore(
          'holiday',
          h.id,
          h.schoolId,
          h as unknown as Record<string, unknown>
        ),
      firestoreDeleteItem: (h) => deleteFirestoreDocStrict('school_configs', h.id),
      onRollback: () => setHolidayPlans(prev),
    });
  };

  const handleChangeTeacherLeavesList = (next: TeacherLeaveRecord[]) => {
    const prev = teacherLeaves;
    setTeacherLeaves(next);
    persistArrayDelta({
      collection: 'teacherLeaves',
      prevList: prev,
      nextList: next,
      firestoreSyncItem: (lv) => syncTeacherAssignmentToFirestore('teacher_leave', lv, lv.schoolId),
      firestoreDeleteItem: (lv) => deleteFirestoreDocStrict('teacher_assignments', lv.id),
      onRollback: () => setTeacherLeaves(prev),
    });
  };

  const currentUserProfileRecord = useMemo<UserProfileRecord | null>(() => {
    const activeRole = role === 'central_admin' || role === 'school_admin' || role === 'teacher' || role === 'guardian'
      ? role
      : 'guardian';
    if (activeRole === 'central_admin') {
      const entityId = activeCentralAdmin?.id ?? 'adm-1';
      const override = extraUserProfiles.find((p) => p.entityId === entityId);
      if (override) return override;
      return {
        entityId,
        role: 'central_admin',
        displayName: activeCentralAdmin?.name ?? CENTRAL_ADMIN_CREDENTIALS.displayNameBn,
        username: activeCentralAdmin?.username ?? 'main-owner',
        uniqueIdCode: activeCentralAdmin?.uniqueIdCode ?? 'CA-001',
        gender: activeCentralAdmin?.gender ?? 'Other',
        email: activeCentralAdmin?.email ?? CENTRAL_ADMIN_CREDENTIALS.email,
        mobile: activeCentralAdmin?.mobile ?? systemSettings.accountRecoveryPhone,
        photoUrl: activeCentralAdmin?.photoUrl,
        verificationStatus: 'verified',
        lastUpdatedAt: new Date().toISOString(),
      };
    }
    if (activeRole === 'school_admin' && schoolAdminOwnSchool) {
      const override = extraUserProfiles.find((p) => p.entityId === schoolAdminOwnSchool.id);
      if (override) return override;
      return {
        entityId: schoolAdminOwnSchool.id,
        role: 'school_admin',
        displayName: schoolAdminOwnSchool.headTeacher,
        username: schoolAdminOwnSchool.adminUsername,
        uniqueIdCode: schoolAdminOwnSchool.uniqueIdCode ?? schoolAdminOwnSchool.code,
        gender: schoolAdminOwnSchool.headTeacherGender ?? 'Other',
        email: schoolAdminOwnSchool.email,
        mobile: schoolAdminOwnSchool.mobile,
        photoUrl: schoolAdminOwnSchool.headTeacherPhotoUrl,
        verificationStatus: schoolAdminOwnSchool.verificationStatus === 'verified' ? 'verified' : 'pending',
        lastUpdatedAt: new Date().toISOString(),
      };
    }
    if (activeRole === 'teacher' && activeTeacherRecord) {
      const override = extraUserProfiles.find((p) => p.entityId === activeTeacherRecord.id);
      if (override) return override;
      return {
        entityId: activeTeacherRecord.id,
        role: 'teacher',
        displayName: activeTeacherRecord.nameBn,
        username: activeTeacherRecord.username ?? activeTeacherRecord.teacherCode.toLowerCase(),
        uniqueIdCode: activeTeacherRecord.uniqueIdCode ?? activeTeacherRecord.teacherCode,
        gender:
          activeTeacherRecord.gender === 'Female' ||
          activeTeacherRecord.gender === 'Male' ||
          activeTeacherRecord.gender === 'Other'
            ? activeTeacherRecord.gender
            : 'Other',
        email: activeTeacherRecord.email ?? '',
        mobile: activeTeacherRecord.mobile,
        photoUrl: activeTeacherRecord.photoUrl,
        verificationStatus: activeTeacherRecord.verificationStatus === 'verified' ? 'verified' : 'pending',
        lastUpdatedAt: new Date().toISOString(),
      };
    }
    if (activeParentRecord) {
      const override = extraUserProfiles.find((p) => p.entityId === activeParentRecord.id);
      if (override) return override;
      return {
        entityId: activeParentRecord.id,
        role: 'guardian',
        displayName: activeParentRecord.name,
        username: activeParentRecord.username,
        uniqueIdCode: activeParentRecord.uniqueIdCode,
        gender: activeParentRecord.gender,
        email: activeParentRecord.email ?? '',
        mobile: activeParentRecord.mobile,
        photoUrl: activeParentRecord.photoUrl,
        verificationStatus: activeParentRecord.verificationStatus,
        lastUpdatedAt: activeParentRecord.updatedAt ?? activeParentRecord.createdAt,
      };
    }
    return {
      entityId: 'guardian-1',
      role: 'guardian',
      displayName: guardianProfile.displayName || 'Parent',
      username: 'parent-user',
      uniqueIdCode: 'PAR-001',
      gender: 'Other',
      email: guardianProfile.email || '',
      mobile: guardianProfile.phone || '',
      photoUrl: guardianPhotoUrl,
      verificationStatus: 'pending',
      lastUpdatedAt: new Date().toISOString(),
    };
  }, [
    role,
    activeCentralAdmin,
    schoolAdminOwnSchool,
    activeTeacherRecord,
    activeParentRecord,
    guardianProfile,
    guardianPhotoUrl,
    systemSettings.accountRecoveryPhone,
    extraUserProfiles,
  ]);

  const handleSaveUserProfile = (updated: UserProfileRecord) => {
    const rbacCheck = assertAccountProfileUniqueIdAccess(authenticatedSession?.role);
    if (!rbacCheck.allowed) {
      setUserProfileModalOpen(false);
      showToast(b(rbacCheck.errorBn ?? 'অননুমোদিত প্রবেশাধিকার।', rbacCheck.errorEn ?? 'Access denied.', lang));
      return;
    }
    setExtraUserProfiles((prev) => [
      updated,
      ...prev.filter((p) => p.entityId !== updated.entityId),
    ]);
    const okToast =
      updated.verificationStatus === 'reverification_required'
        ? b('প্রোফাইল সংরক্ষিত হয়েছে — পুনরায় যাচাই (Re-verification) প্রয়োজন।', 'Profile updated — re-verification required.', lang)
        : b('প্রোফাইল সফলভাবে হালনাগাদ হয়েছে।', 'Profile updated successfully.', lang);

    if (updated.role === 'central_admin') {
      const existingAdm = adminAccounts.find((a) => a.id === updated.entityId);
      if (existingAdm) {
        const updatedAdm: AdminAccount = {
          ...existingAdm,
          name: updated.displayName,
          username: updated.username,
          uniqueIdCode: updated.uniqueIdCode,
          gender: updated.gender,
          email: updated.email,
          mobile: updated.mobile,
          photoUrl: updated.photoUrl,
        };
        setAdminAccounts((prev) => prev.map((a) => (a.id === updated.entityId ? updatedAdm : a)));
        void persistMutation({
          collection: 'adminAccounts',
          action: 'upsert',
          item: updatedAdm as unknown as Record<string, unknown>,
          successToast: okToast,
          onRollback: () => setAdminAccounts((prev) => prev.map((a) => (a.id === updated.entityId ? existingAdm : a))),
        });
      } else {
        showToast(okToast);
      }
    } else if (updated.role === 'school_admin') {
      const existingSch = schools.find((s) => s.id === updated.entityId);
      if (existingSch) {
        const updatedSch: SchoolRecord = {
          ...existingSch,
          headTeacher: updated.displayName,
          headTeacherGender: updated.gender,
          adminUsername: updated.username,
          uniqueIdCode: updated.uniqueIdCode,
          email: updated.email,
          mobile: updated.mobile,
          headTeacherPhotoUrl: updated.photoUrl,
        };
        setSchools((prev) => prev.map((s) => (s.id === updated.entityId ? updatedSch : s)));
        syncSchoolAndNotifyFailure(
          updatedSch,
          okToast,
          () => setSchools((prev) => prev.map((s) => (s.id === updated.entityId ? existingSch : s)))
        );
      } else {
        showToast(okToast);
      }
    } else if (updated.role === 'teacher') {
      const existingTch = teachers.find((t) => t.id === updated.entityId);
      if (existingTch) {
        const isAdminActor =
          authenticatedSession?.role === 'central_admin' ||
          authenticatedSession?.role === 'school_admin';
        const updatedTch: TeacherRecord = {
          ...existingTch,
          nameBn: updated.displayName,
          nameEn: updated.displayName,
          username: isAdminActor ? updated.username : existingTch.username,
          uniqueIdCode: isAdminActor ? updated.uniqueIdCode : existingTch.uniqueIdCode,
          gender: updated.gender,
          email: updated.email,
          mobile: updated.mobile,
          photoUrl: updated.photoUrl,
        };
        setTeachers((prev) => prev.map((t) => (t.id === updated.entityId ? updatedTch : t)));
        void persistMutation({
          collection: 'teachers',
          action: 'upsert',
          item: updatedTch as unknown as Record<string, unknown>,
          schoolId: updatedTch.schoolId,
          firestoreSync: () => syncTeacherToFirestore(updatedTch),
          successToast: okToast,
          onRollback: () => setTeachers((prev) => prev.map((t) => (t.id === updated.entityId ? existingTch : t))),
        });
      } else {
        showToast(okToast);
      }
    } else if (updated.role === 'guardian') {
      setGuardianProfile((prev) => ({
        ...prev,
        displayName: updated.displayName,
        email: updated.email,
        phone: updated.mobile,
        photoUrl: updated.photoUrl,
      }));
      const existingParent = registeredParents.find((p) => p.id === updated.entityId);
      if (existingParent) {
        const isAdminActor =
          authenticatedSession?.role === 'central_admin' ||
          authenticatedSession?.role === 'school_admin';
        const updatedParent: ParentAccountRecord = {
          ...existingParent,
          name: updated.displayName,
          username: isAdminActor ? updated.username : existingParent.username,
          uniqueIdCode: isAdminActor ? updated.uniqueIdCode : existingParent.uniqueIdCode,
          gender: updated.gender,
          email: updated.email,
          mobile: updated.mobile,
          photoUrl: updated.photoUrl,
          verificationStatus: isAdminActor ? updated.verificationStatus : existingParent.verificationStatus,
          updatedAt: updated.lastUpdatedAt,
        };
        setRegisteredParents((prev) => prev.map((p) => (p.id === updated.entityId ? updatedParent : p)));
        void persistMutation({
          collection: 'parents',
          action: 'upsert',
          item: updatedParent as unknown as Record<string, unknown>,
          firestoreSync: () => syncParentToFirestore(updatedParent),
          successToast: okToast,
          onRollback: () => setRegisteredParents((prev) => prev.map((p) => (p.id === updated.entityId ? existingParent : p))),
        });
      } else {
        showToast(okToast);
      }
    }
    setAuthenticatedSession((prev) => {
      if (!prev) return prev;
      const nextSession: AuthenticatedSession = {
        ...prev,
        displayName: updated.displayName,
        email: updated.email || prev.email,
        phone: updated.mobile || prev.phone,
      };
      persistPortalSession(nextSession);
      return nextSession;
    });
    if (
      authenticatedSession?.uid &&
      auth.currentUser?.uid === authenticatedSession.uid &&
      updated.entityId === currentUserProfileRecord?.entityId
    ) {
      void syncOwnFirebaseProfile({
        displayName: updated.displayName,
        phone: updated.mobile,
        gender: updated.gender,
        photoUrl: updated.photoUrl,
      }).then((cloudRes) => {
        if (!cloudRes.ok) {
          showToast(
            cloudRes.errorMessage ||
              b(
                'Firebase প্রোফাইল সিঙ্ক ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।',
                'Firebase profile sync failed. Please try again.',
                lang
              )
          );
        }
      });
    }
  };

  const handlePreloadOfflineSnapshot = async () => {
    const snap = latestDomainStateRef.current;
    if (!snap) return;
    const meta = await idbSaveSchoolSnapshot(
      activeSchoolScopeKey,
      snap,
      authenticatedSession?.schoolId
    );
    setOfflineSyncMeta((prev) => ({
      ...prev,
      lastPreloadByScope: { ...prev.lastPreloadByScope, [activeSchoolScopeKey]: meta },
    }));
    recordSyncHistory({
      schoolScopeKey: activeSchoolScopeKey,
      collection: 'offline_snapshot',
      action: 'preload',
      outcome: 'preloaded',
      detail: `${meta.recordCounts.students} students, ${meta.recordCounts.teachers} teachers`,
    });
    void createAutoBackupSnapshot('preload', true);
    showToast(
      b(
        'অফলাইন কাজের জন্য বিদ্যালয়ের তথ্য সফলভাবে ডিভাইসে সংরক্ষিত হয়েছে।',
        'School data saved locally for offline use.',
        lang
      )
    );
  };

  const handleExportLocalBackup = () => {
    const snap = latestDomainStateRef.current;
    if (!snap) return;
    const envelope = buildOfflineBackupEnvelope({
      schoolScopeKey: activeSchoolScopeKey,
      schoolId: authenticatedSession?.schoolId,
      state: snap,
      pendingQueue: scopedOfflineQueue,
      lastSuccessfulSyncAt: offlineSyncMeta.lastSuccessfulSyncAt,
    });
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeScope = activeSchoolScopeKey.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.href = url;
    a.download = `psms-local-backup-${safeScope}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    void createAutoBackupSnapshot('manual', true);
    showToast(
      b(
        `লোকাল JSON ব্যাকআপ ডাউনলোড হয়েছে (চেকসাম: ${(envelope.checksum || '').slice(0, 8)})।`,
        `Local JSON backup downloaded (checksum: ${(envelope.checksum || '').slice(0, 8)}).`,
        lang
      )
    );
  };

  const applyVerifiedBackupEnvelope = (
    envelope: ReturnType<typeof buildOfflineBackupEnvelope>,
    sourceLabelBn: string,
    sourceLabelEn: string
  ) => {
    savePersistedDomainState(envelope.state);
    latestDomainStateRef.current = envelope.state;
    void idbSaveSchoolSnapshot(
      activeSchoolScopeKey,
      envelope.state,
      envelope.schoolId
    );
    const existingKeys = new Set(
      offlineSyncQueueRef.current.map((q) => q.operationId || q.id)
    );
    const restoredOps = envelope.pendingQueue.filter(
      (q) => !existingKeys.has(q.operationId || q.id)
    );
    if (restoredOps.length > 0) {
      offlineSyncQueueRef.current = [...offlineSyncQueueRef.current, ...restoredOps];
      persistQueueSnapshot();
    }
    showToast(
      b(
        `${sourceLabelBn} যাচাই ও সংরক্ষণ সম্পন্ন হয়েছে — নতুন ডেটা দেখতে পেজ রিলোড করুন।`,
        `${sourceLabelEn} verified and restored — reload the page to view restored records.`,
        lang
      )
    );
  };

  const handleImportLocalBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as unknown;
        const result = validateOfflineBackupEnvelope(
          parsed,
          activeSchoolScopeKey,
          authenticatedSession?.role === 'central_admin'
        );
        if (!result.ok) {
          showToast(
            `${b('ব্যাকআপ রিস্টোর ব্যর্থ', 'Backup restore blocked', lang)}: ${result.error}`
          );
          return;
        }
        void createAutoBackupSnapshot('pre_restore', true).finally(() => {
          const verifiedLabelBn =
            result.checksumStatus === 'verified'
              ? 'লোকাল ব্যাকআপ (চেকসাম যাচাইকৃত)'
              : 'লিগ্যাসি লোকাল ব্যাকআপ';
          const verifiedLabelEn =
            result.checksumStatus === 'verified'
              ? 'Local backup (checksum verified)'
              : 'Legacy local backup';
          applyVerifiedBackupEnvelope(result.envelope, verifiedLabelBn, verifiedLabelEn);
        });
      } catch {
        showToast(
          b('অবৈধ ব্যাকআপ JSON ফাইল।', 'Invalid backup JSON file.', lang)
        );
      }
    };
    reader.readAsText(file);
  };

  const handleRestoreAutoBackup = async (backupId: string) => {
    const target = autoBackups.find((bk) => bk.id === backupId);
    if (!target) return;
    const result = validateOfflineBackupEnvelope(
      target.envelope,
      activeSchoolScopeKey,
      authenticatedSession?.role === 'central_admin'
    );
    if (!result.ok) {
      showToast(
        `${b('অটো-ব্যাকআপ রিস্টোর ব্যর্থ', 'Auto-backup restore blocked', lang)}: ${result.error}`
      );
      return;
    }
    await createAutoBackupSnapshot('pre_restore', true);
    applyVerifiedBackupEnvelope(
      result.envelope,
      'স্বয়ংক্রিয় নিরাপত্তা ব্যাকআপ',
      'Automatic safety backup'
    );
  };

  const handleResolveConflictKeepLocal = async (queueId: string) => {
    const idx = offlineSyncQueueRef.current.findIndex((q) => q.id === queueId);
    if (idx < 0) return;
    const item = offlineSyncQueueRef.current[idx];
    const freshOpId = generateOperationId();
    offlineSyncQueueRef.current[idx] = {
      ...item,
      operationId: freshOpId,
      status: 'pending',
      forceOverwrite: true,
      nextRetryAtMs: undefined,
      lastError: undefined,
      conflictServerItem: undefined,
    };
    persistQueueSnapshot();
    recordSyncHistory({
      operationId: freshOpId,
      schoolScopeKey: item.schoolScopeKey || activeSchoolScopeKey,
      collection: item.collection,
      action: item.action,
      outcome: 'resolved_local',
      detail: 'User selected Keep Local',
    });
    await flushOfflineSyncQueue(true);
  };

  const handleResolveConflictAcceptCloud = (queueId: string) => {
    const target = offlineSyncQueueRef.current.find((q) => q.id === queueId);
    if (!target) return;
    offlineSyncQueueRef.current = offlineSyncQueueRef.current.filter((q) => q.id !== queueId);
    persistQueueSnapshot();
    recordSyncHistory({
      operationId: target.operationId,
      schoolScopeKey: target.schoolScopeKey || activeSchoolScopeKey,
      collection: target.collection,
      action: target.action,
      outcome: 'resolved_cloud',
      detail: 'User accepted cloud version',
    });
    showToast(
      b(
        'ক্লাউড সংস্করণ গ্রহণ করা হয়েছে এবং লোকাল দ্বন্দ্ব বাতিল করা হয়েছে।',
        'Cloud version accepted and local conflict cleared.',
        lang
      )
    );
  };

  const handleRetryFailedQueueItem = async (queueId: string) => {
    const idx = offlineSyncQueueRef.current.findIndex((q) => q.id === queueId);
    if (idx < 0) return;
    offlineSyncQueueRef.current[idx] = {
      ...offlineSyncQueueRef.current[idx],
      status: 'pending',
      nextRetryAtMs: undefined,
      lastError: undefined,
    };
    persistQueueSnapshot();
    await flushOfflineSyncQueue(true);
  };

  const handleClearStaleMirrorQueue = () => {
    if (!auth.currentUser?.emailVerified) return;
    const isCentral = authenticatedSession?.role === 'central_admin';
    const removedItems: QueuedCloudMutation[] = [];
    offlineSyncQueueRef.current = offlineSyncQueueRef.current.filter((q) => {
      const inScope = isCentral || !q.schoolScopeKey || q.schoolScopeKey === activeSchoolScopeKey;
      if (inScope && q.needsFirestoreSync === false) {
        removedItems.push(q);
        return false;
      }
      return true;
    });
    if (removedItems.length === 0) return;
    persistQueueSnapshot();
    removedItems.forEach((item) => {
      recordSyncHistory({
        operationId: item.operationId || generateOperationId(),
        schoolScopeKey: item.schoolScopeKey || activeSchoolScopeKey,
        collection: item.collection,
        action: item.action,
        outcome: 'duplicate_ignored',
        detail: 'Cleared stale server-mirror-only item (Firestore authoritative)',
      });
    });
    if (offlineSyncQueueRef.current.length === 0) {
      setRtdbSyncStatus('synced');
    }
    showToast(
      b(
        `${removedItems.length}টি পুরোনো সার্ভার-মিরর কিউ এন্ট্রি পরিষ্কার করা হয়েছে (ক্লাউড Firestore অক্ষুণ্ণ রয়েছে)।`,
        `Cleared ${removedItems.length} stale server-mirror queue item(s) (Cloud Firestore unchanged).`,
        lang
      )
    );
  };

  const settingsCenterElement = (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {b('সেটিংস লোড হচ্ছে...', 'Loading settings...', lang)}
        </div>
      }
    >
      <SettingsCenterView
        appUpdate={appUpdate}
      superAdminCloudMonitorPanel={
        role === 'central_admin' ? (
          <SuperAdminCloudMonitorPanel
            lang={lang}
            isOffline={isOffline}
            pendingSyncCount={
              scopedOfflineQueue.filter((q) => q.status === 'pending' || q.status === 'syncing').length
            }
            failedSyncCount={scopedOfflineQueue.filter((q) => q.status === 'failed').length}
            lastSuccessfulSyncAt={offlineSyncMeta.lastSuccessfulSyncAt}
            actorEmail={authenticatedSession?.email || activeCentralAdmin?.email || 'central_admin'}
            schoolScope={activeSchoolScopeKey || 'global'}
            snapshotData={{
              schools,
              teachers,
              students,
              fees,
              exams,
              notices,
            }}
            onRetryFailedSync={() => flushOfflineSyncQueue(true)}
          />
        ) : undefined
      }
      offlineSyncPanel={
        <OfflineSyncCenterPanel
          lang={lang}
          isOffline={isOffline}
          isSyncing={isFlushingQueue && !isOffline}
          schoolScopeKey={activeSchoolScopeKey}
          schoolId={authenticatedSession?.schoolId}
          scopedQueue={scopedOfflineQueue}
          syncHistory={syncHistory}
          lastSuccessfulSyncAt={offlineSyncMeta.lastSuccessfulSyncAt}
          snapshotMeta={offlineSyncMeta.lastPreloadByScope[activeSchoolScopeKey]}
          autoBackups={autoBackups}
          onManualSync={() => flushOfflineSyncQueue(true)}
          onPreloadOfflineSnapshot={handlePreloadOfflineSnapshot}
          onExportLocalBackup={handleExportLocalBackup}
          onImportLocalBackup={handleImportLocalBackup}
          onRestoreAutoBackup={handleRestoreAutoBackup}
          onResolveConflictKeepLocal={handleResolveConflictKeepLocal}
          onResolveConflictAcceptCloud={handleResolveConflictAcceptCloud}
          onRetryFailedItem={handleRetryFailedQueueItem}
          hasVerifiedFirebaseAuth={Boolean(auth.currentUser?.emailVerified)}
          onClearMirrorOnlyItems={handleClearStaleMirrorQueue}
        />
      }
      role={role}
      lang={lang}
      theme={theme}
      settings={systemSettings}
      actorName={
        role === 'central_admin'
          ? activeCentralAdmin?.name ?? CENTRAL_ADMIN_CREDENTIALS.displayNameBn
          : role === 'school_admin'
            ? schoolAdminOwnSchool?.headTeacher ?? 'School Admin'
            : role === 'teacher'
              ? activeTeacherRecord?.nameBn ?? 'Teacher'
              : activeParentRecord?.name || guardianProfile.displayName || 'Parent'
      }
      actorId={
        role === 'central_admin'
          ? activeCentralAdmin?.username ?? 'main-owner'
          : role === 'school_admin'
            ? schoolAdminOwnSchool?.code ?? 'SCH'
            : role === 'teacher'
              ? activeTeacherRecord?.teacherCode ?? 'TCH'
              : activeParentRecord?.uniqueIdCode ?? 'PAR-001'
      }
      actorEmail={
        authenticatedSession?.email ||
        (role === 'central_admin'
          ? activeCentralAdmin?.email ?? CENTRAL_ADMIN_CREDENTIALS.email
          : role === 'school_admin'
            ? schoolAdminOwnSchool?.email ?? ''
            : role === 'teacher'
              ? activeTeacherRecord?.email ?? ''
              : activeParentRecord?.email || guardianProfile.email || systemSettings.accountRecoveryEmail || 'user@psms.gov.bd')
      }
      actorPhone={
        role === 'central_admin'
          ? activeCentralAdmin?.mobile ?? systemSettings.accountRecoveryPhone
          : role === 'school_admin'
            ? schoolAdminOwnSchool?.mobile ?? ''
            : role === 'teacher'
              ? activeTeacherRecord?.mobile ?? ''
              : activeParentRecord?.mobile || guardianProfile.phone || systemSettings.accountRecoveryPhone
      }
      actorAvatarUrl={
        role === 'central_admin'
          ? activeCentralAdmin?.photoUrl
          : role === 'school_admin'
            ? schoolAdminOwnSchool?.headTeacherPhotoUrl
            : role === 'teacher'
              ? activeTeacherRecord?.photoUrl
              : activeParentRecord?.photoUrl ?? guardianPhotoUrl
      }
      actorCoverUrl={
        (() => {
          const scopeKey =
            role === 'central_admin'
              ? activeCentralAdmin?.username ?? 'main-owner'
              : role === 'school_admin'
                ? schoolAdminOwnSchool?.code ?? 'SCH'
                : role === 'teacher'
                  ? activeTeacherRecord?.teacherCode ?? 'TCH'
                  : activeParentRecord?.uniqueIdCode ?? 'PAR-001';
          if (Object.prototype.hasOwnProperty.call(profileCovers, scopeKey)) {
            return profileCovers[scopeKey] || undefined;
          }
          if (role === 'central_admin') return activeCentralAdmin?.coverImageUrl;
          if (role === 'teacher') return activeTeacherRecord?.coverImageUrl;
          if (role === 'guardian') return activeParentRecord?.coverImageUrl;
          return undefined;
        })()
      }
      activeSchool={schoolAdminOwnSchool}
      schools={schools}
      teachers={role === 'central_admin' ? teachers : schoolAdminTeachers}
      students={role === 'central_admin' ? students : schoolAdminStudents}
      auditLogs={auditLogs}
      onUpdateSettings={handleUpdateSystemSettings}
      onChangeTheme={handleChangeThemePersistent}
      onChangeLang={handleChangeLangPersistent}
      onOpenPhotoEditor={() => openProfilePhotoEditorForRole(role)}
      onUpdateActorCoverUrl={(nextCoverUrl) => {
        const scopeKey =
          role === 'central_admin'
            ? activeCentralAdmin?.username ?? 'main-owner'
            : role === 'school_admin'
              ? schoolAdminOwnSchool?.code ?? 'SCH'
              : role === 'teacher'
                ? activeTeacherRecord?.teacherCode ?? 'TCH'
                : activeParentRecord?.uniqueIdCode ?? 'PAR-001';
        persistProfileCoverOverride(scopeKey, nextCoverUrl);
        setProfileCovers((prev) => {
          const next = { ...prev };
          if (nextCoverUrl) next[scopeKey] = nextCoverUrl;
          else delete next[scopeKey];
          return next;
        });
        if (role === 'central_admin' && activeCentralAdmin) {
          setAdminAccounts((prev) =>
            prev.map((adm) =>
              adm.id === activeCentralAdmin.id
                ? { ...adm, coverImageUrl: nextCoverUrl || undefined }
                : adm
            )
          );
        } else if (role === 'teacher' && activeTeacherRecord) {
          setTeachers((prev) =>
            prev.map((t) =>
              t.id === activeTeacherRecord.id
                ? { ...t, coverImageUrl: nextCoverUrl || undefined }
                : t
            )
          );
        } else if (role === 'guardian' && activeParentRecord) {
          setRegisteredParents((prev) =>
            prev.map((p) =>
              p.id === activeParentRecord.id
                ? { ...p, coverImageUrl: nextCoverUrl || undefined }
                : p
            )
          );
        }
      }}
      onOpenContactAdmin={() => setContactAdminModalOpen(true)}
      onNavigateTab={(tab) => {
        setActiveTab(tab);
        setCentralNavVersion((v) => v + 1);
      }}
      onToggleTeacherStatus={(teacherId, nextStatus) =>
        handleUpdateTeacherStatus(teacherId, nextStatus, 'Updated via Settings Users & Permissions')
      }
      onToggleStudentStatus={(studentId, nextStatus) =>
        handleUpdateStudentStatus(
          studentId,
          nextStatus,
          'Updated via Settings Users & Permissions',
          role === 'central_admin' ? 'central_admin' : 'school_admin'
        )
      }
      onUpdateSchoolInfo={(schoolId, patch) => {
        if (typeof patch.coverImageUrl === 'string') {
          persistSchoolCoverOverride(schoolId, patch.coverImageUrl);
        }
        if (typeof patch.logoUrl === 'string') {
          persistSchoolLogoOverride(schoolId, patch.logoUrl);
        }
        const existingSchool = schools.find((s) => s.id === schoolId);
        if (!existingSchool) return;
        const updatedSchool: SchoolRecord = {
          ...existingSchool,
          ...patch,
          ...(patch.logoUrl === '' ? { logoUrl: undefined } : {}),
        };
        setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
        syncSchoolAndNotifyFailure(
          updatedSchool,
          undefined,
          () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? existingSchool : s)))
        );
      }}
      onUpdateActorProfile={(patch, options) => {
        setAuthenticatedSession((prev) => {
          if (!prev) return prev;
          const nextSession: AuthenticatedSession = {
            ...prev,
            displayName: patch.displayName,
            email: patch.email,
            phone: patch.phone,
          };
          persistPortalSession(nextSession);
          return nextSession;
        });
        if (role === 'central_admin' && activeCentralAdmin) {
          const updatedAdm: AdminAccount = {
            ...activeCentralAdmin,
            name: patch.displayName,
            email: patch.email,
            mobile: patch.phone,
          };
          setAdminAccounts((prev) =>
            prev.map((adm) => (adm.id === activeCentralAdmin.id ? updatedAdm : adm))
          );
          void persistMutation({
            collection: 'adminAccounts',
            action: 'upsert',
            item: updatedAdm as unknown as Record<string, unknown>,
            onRollback: () =>
              setAdminAccounts((prev) =>
                prev.map((adm) => (adm.id === activeCentralAdmin.id ? activeCentralAdmin : adm))
              ),
          });
        } else if (role === 'school_admin' && schoolAdminOwnSchool) {
          const updatedSchool: SchoolRecord = {
            ...schoolAdminOwnSchool,
            headTeacher: patch.displayName,
            email: patch.email,
            mobile: patch.phone,
          };
          setSchools((prev) =>
            prev.map((s) => (s.id === schoolAdminOwnSchool.id ? updatedSchool : s))
          );
          syncSchoolAndNotifyFailure(
            updatedSchool,
            undefined,
            () =>
              setSchools((prev) =>
                prev.map((s) => (s.id === schoolAdminOwnSchool.id ? schoolAdminOwnSchool : s))
              )
          );
        } else if (role === 'teacher' && activeTeacherRecord) {
          const updatedTeacher: TeacherRecord = {
            ...activeTeacherRecord,
            nameBn: patch.displayName,
            nameEn: patch.displayName,
            email: patch.email,
            mobile: patch.phone,
          };
          setTeachers((prev) =>
            prev.map((t) => (t.id === activeTeacherRecord.id ? updatedTeacher : t))
          );
          void persistMutation({
            collection: 'teachers',
            action: 'upsert',
            item: updatedTeacher as unknown as Record<string, unknown>,
            schoolId: updatedTeacher.schoolId,
            firestoreSync: () => syncTeacherToFirestore(updatedTeacher),
            onRollback: () =>
              setTeachers((prev) =>
                prev.map((t) => (t.id === activeTeacherRecord.id ? activeTeacherRecord : t))
              ),
          });
        } else if (role === 'guardian') {
          setGuardianProfile((prev) => ({
            ...prev,
            displayName: patch.displayName,
            email: patch.email,
            phone: patch.phone,
          }));
          if (activeParentRecord) {
            const updatedParent: ParentAccountRecord = {
              ...activeParentRecord,
              name: patch.displayName,
              email: patch.email,
              mobile: patch.phone,
            };
            setRegisteredParents((prev) =>
              prev.map((p) => (p.id === activeParentRecord.id ? updatedParent : p))
            );
            void persistMutation({
              collection: 'parents',
              action: 'upsert',
              item: updatedParent as unknown as Record<string, unknown>,
              firestoreSync: () => syncParentToFirestore(updatedParent),
              onRollback: () =>
                setRegisteredParents((prev) =>
                  prev.map((p) => (p.id === activeParentRecord.id ? activeParentRecord : p))
                ),
            });
          }
        }
        if (auth.currentUser?.emailVerified && !options?.skipCloudUserSync) {
          setRtdbSyncStatus('syncing');
          setRtdbSyncTick((v) => v + 1);
          void syncOwnFirebaseProfile({
            displayName: patch.displayName,
            phone: patch.phone,
          })
            .then((syncRes) => {
              if (!syncRes.ok) {
                triggerRtdbSyncPulse('error');
                showToast(
                  b(
                    `প্রোফাইল ক্লাউড সিঙ্ক ব্যর্থ হয়েছে (${syncRes.errorCode || 'ERROR'})`,
                    `Cloud profile sync failed (${syncRes.errorCode || 'ERROR'})${syncRes.errorMessage ? `: ${syncRes.errorMessage}` : ''}`,
                    lang
                  )
                );
                return;
              }
              triggerRtdbSyncPulse('synced');
            })
            .catch(() => triggerRtdbSyncPulse('error'));
        } else if (!options?.skipCloudUserSync) {
          triggerRtdbSyncPulse('synced');
        }
      }}
      onOpenCoverGallery={() => setCoverGalleryOpen(true)}
      onOpenBannerCrop={() => {
        if (schoolAdminOwnSchool) openBannerCropEditor(schoolAdminOwnSchool);
      }}
      onOpenAppDownloadAndShare={() => setAppDownloadShareModalOpen(true)}
      onboardingProgress={onboardingProgress}
      activeSuperAdminCount={Math.max(
        1,
        adminAccounts.filter(
          (a) => a.accessLevel === 'Super Central Admin' && a.status === 'active'
        ).length
      )}
      activeSchoolAdminCount={(() => {
        if (!schoolAdminOwnSchool) return 1;
        const activeMembers = (schoolAdminOwnSchool.schoolAdmins ?? []).filter(
          (a) => a.status === 'active'
        ).length;
        if (activeMembers > 0) return activeMembers;
        const activeHeadTeachers = teachers.filter(
          (t) =>
            t.schoolId === schoolAdminOwnSchool.id &&
            t.status === 'active' &&
            (t.designation.toLowerCase().includes('head') ||
              t.designation.includes('প্রধান'))
        ).length;
        return Math.max(1, activeHeadTeachers);
      })()}
      onStartOrReplayTutorial={(fromStepIndex = 0) => {
        if (!authenticatedSession) return;
        const base =
          onboardingProgress ??
          createDefaultOnboardingProgress(authenticatedSession.uid, role);
        const restarted = restartTutorial(base);
        const next: OnboardingProgressRecord = {
          ...restarted,
          currentTutorialStep: Math.max(0, fromStepIndex),
        };
        persistOnboardingState(next);
        setWelcomeGuideOpen(false);
        setTourActive(true);
      }}
      onResumeTutorial={() => {
        if (!authenticatedSession) return;
        const base =
          onboardingProgress ??
          createDefaultOnboardingProgress(authenticatedSession.uid, role);
        const resumed = resumeTutorial(base);
        persistOnboardingState(resumed);
        setWelcomeGuideOpen(false);
        setTourActive(true);
      }}
      onToggleHideFutureIntro={(hide) => {
        if (!authenticatedSession) return;
        const base =
          onboardingProgress ??
          createDefaultOnboardingProgress(authenticatedSession.uid, role);
        persistOnboardingState(setHideFutureIntroduction(base, hide));
      }}
      onMarkWhatsNewSeen={() => {
        if (!authenticatedSession) return;
        let next =
          onboardingProgress ??
          createDefaultOnboardingProgress(authenticatedSession.uid, role);
        for (const item of WHATS_NEW_FEATURES) {
          next = markWhatsNewSeen(next, item.id);
        }
        persistOnboardingState(next);
      }}
      onForceSignOutAfterLifecycleChange={(messageBn, messageEn) => {
        void handleLogout().then(() => {
          showToast(b(messageBn, messageEn, lang));
        });
      }}
    />
    </Suspense>
  );

  const unseenWhatsNew = React.useMemo(
    () => getUnseenWhatsNew(onboardingProgress),
    [onboardingProgress]
  );

  const handleMarkAllWhatsNewSeen = React.useCallback(() => {
    if (!authenticatedSession) return;
    let next =
      onboardingProgress ??
      createDefaultOnboardingProgress(authenticatedSession.uid, role);
    for (const item of WHATS_NEW_FEATURES) {
      next = markWhatsNewSeen(next, item.id);
    }
    persistOnboardingState(next);
  }, [authenticatedSession, onboardingProgress, role, persistOnboardingState]);

  const helpCenterElement = (
    <HelpCenterPanel
      role={role}
      lang={lang}
      onboardingProgress={onboardingProgress}
      onStartOrReplayTutorial={(fromStepIndex = 0) => {
        if (!authenticatedSession) return;
        const base =
          onboardingProgress ??
          createDefaultOnboardingProgress(authenticatedSession.uid, role);
        const restarted = restartTutorial(base);
        const next: OnboardingProgressRecord = {
          ...restarted,
          currentTutorialStep: Math.max(0, fromStepIndex),
        };
        persistOnboardingState(next);
        setWelcomeGuideOpen(false);
        setTourActive(true);
      }}
      onResumeTutorial={() => {
        if (!authenticatedSession) return;
        const base =
          onboardingProgress ??
          createDefaultOnboardingProgress(authenticatedSession.uid, role);
        const resumed = resumeTutorial(base);
        persistOnboardingState(resumed);
        setWelcomeGuideOpen(false);
        setTourActive(true);
      }}
      onToggleHideFutureIntro={(hide) => {
        if (!authenticatedSession) return;
        const base =
          onboardingProgress ??
          createDefaultOnboardingProgress(authenticatedSession.uid, role);
        persistOnboardingState(setHideFutureIntroduction(base, hide));
      }}
      onMarkWhatsNewSeen={handleMarkAllWhatsNewSeen}
      onOpenContactAdmin={() => setContactAdminModalOpen(true)}
      onCreateSupportTicket={({ type, subject, message }) => {
        const newTicket = {
          id: `TKT-${Date.now()}`,
          type,
          subject,
          message,
          createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          status: 'Submitted' as const,
        };
        handleUpdateSystemSettings({
          ...systemSettings,
          supportTickets: [newTicket, ...systemSettings.supportTickets],
        });
        showToast(b('আপনার সাপোর্ট টিকেট জমা হয়েছে।', 'Support ticket submitted.', lang));
      }}
    />
  );

  const routeDecision = resolveProtectedRouteAccess(
    authStatus,
    authenticatedSession,
    role,
    activeTab
  );
  const protectedRole = routeDecision.effectiveRole;
  const protectedTab = routeDecision.effectiveTab ?? 'dashboard';
  const isProtectedBlocked = shouldBlockProtectedContent(authStatus, routeDecision);

  return (
    <div
      data-device-category={detectedDeviceCategory}
      data-platform={previewPlatform}
      data-environment={isProductionEnvironment ? 'production' : 'development'}
      data-auth-status={authStatus}
      className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {routeDecision.screen === 'loading' ? (
        <AuthLoadingScreen lang={lang} />
      ) : !isProtectedBlocked &&
        routeDecision.screen === 'dashboard' &&
        routeDecision.allowProtectedRender &&
        protectedRole ? (
        <>
          <TopHeader
                role={protectedRole}
                onRoleChange={handleRoleChange}
                roleSwitchLocked={true}
                onLogout={() => void handleLogout()}
                authenticatedUserEmail={authenticatedSession?.email}
                lang={lang}
                onToggleLang={handleToggleLangPersistent}
                theme={theme}
                onToggleTheme={handleToggleThemePersistent}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onOpenQuickSearch={() => setQuickSearchOpen(true)}
                notifications={notifications}
                onMarkAllNotificationsRead={() =>
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                }
                onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
                isOffline={isOffline}
                pendingSyncCount={pendingSyncCount}
                onToggleOffline={handleToggleOffline}
                onOpenSyncCenter={() => {
                  setActiveTab('settings');
                  setCentralNavVersion((v) => v + 1);
                  if (!isOffline && pendingSyncCount > 0) {
                    void flushOfflineSyncQueue(true);
                  }
                }}
                guardianChildren={guardianChildren}
                selectedChildId={activeGuardianChild?.id ?? ''}
                onSelectChild={(id) => setSelectedChildId(id)}
                activeSchool={schoolAdminOwnSchool}
                activeTeacher={activeTeacherRecord}
                pendingTeacherCount={pendingTeacherCount}
                onOpenLoginModal={() => {
                  setLoginPresetMode('teacher');
                  setLoginModalOpen(true);
                }}
                onOpenOnlineSchoolReg={() => setSchoolRegModal({ open: true, mode: 'ONLINE' })}
                onNavigateTab={(tab) => {
                  setActiveTab(tab);
                  setCentralNavVersion((v) => v + 1);
                }}
                globalSearchResults={globalSearchResults}
                onSelectGlobalSearchResult={handleSelectGlobalSearchResult}
                notificationPreferences={notificationPreferences}
                onNavigateFromNotification={handleNavigateFromNotification}
                onMarkNotificationRead={handleMarkNotificationRead}
                onOpenContactAdmin={() => setContactAdminModalOpen(true)}
                onOpenAppDownloadAndShare={() => setAppDownloadShareModalOpen(true)}
                centralAdminPhotoUrl={activeCentralAdmin?.photoUrl}
                centralAdminGender={activeCentralAdmin?.gender}
                guardianPhotoUrl={activeParentRecord?.photoUrl ?? guardianPhotoUrl}
                guardianGender={activeParentRecord?.gender}
                centralAdminName={activeCentralAdmin?.name}
                guardianName={activeParentRecord?.name || guardianProfile.displayName || 'Parent'}
                onOpenPhotoEditor={() => openProfilePhotoEditorForRole(protectedRole)}
                onOpenUserProfileManager={
                  canAccessAccountProfileUniqueIdManager(protectedRole)
                    ? () => setUserProfileModalOpen(true)
                    : undefined
                }
                isSchoolLoginLocked={Boolean(authenticatedSchoolLockId)}
                onUnlockSchoolLogin={() => {
                  setAuthenticatedSchoolLockId(null);
                  showToast(b('স্কুল লগইন লক আনলক করা হয়েছে।', 'School login isolation lock released.', lang));
                }}
                platform={previewPlatform}
                rtdbSyncStatus={rtdbSyncStatus}
                appUpdate={appUpdate}
                onOpenHelpOrReplayTutorial={() => {
                  if (!authenticatedSession) {
                    setActiveTab('settings');
                    setCentralNavVersion((v) => v + 1);
                    return;
                  }
                  const base =
                    onboardingProgress ??
                    createDefaultOnboardingProgress(authenticatedSession.uid, protectedRole);
                  const restarted = restartTutorial(base);
                  persistOnboardingState(restarted);
                  setWelcomeGuideOpen(false);
                  setTourActive(true);
                }}
              />

              <div className="flex flex-1 min-h-0">
                <Sidebar
                  role={protectedRole}
                  activeTab={protectedTab}
                  onSelectTab={(tab) => {
                    setActiveTab(tab);
                    setCentralNavVersion((v) => v + 1);
                  }}
                  lang={lang}
                  collapsed={sidebarCollapsed}
                  onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
                  mobileOpen={mobileSidebarOpen}
                  onCloseMobile={() => setMobileSidebarOpen(false)}
                  activeSchool={schoolAdminOwnSchool}
                  activeGuardianChild={activeGuardianChild}
                  activeTeacher={activeTeacherRecord}
                  onOpenContactAdmin={() => setContactAdminModalOpen(true)}
                  onOpenPhotoEditor={() => openProfilePhotoEditorForRole(protectedRole)}
                  previewViewMode="auto"
                  showUpdateBadge={appUpdate.updateAvailable}
                />

                <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7 pb-24 lg:pb-8 max-w-[1600px] mx-auto w-full">
                  <PWAInstallBanner
                    lang={lang}
                    isAuthenticated={authStatus === 'authenticated' && Boolean(authenticatedSession)}
                    sessionKey={authenticatedSession?.uid || authenticatedSession?.email || authenticatedSession?.role}
                  />
                  {authenticatedSession &&
                    onboardingProgress?.onboardingCompleted &&
                    !welcomeGuideOpen &&
                    !tourActive &&
                    unseenWhatsNew.length > 0 && (
                      <div
                        data-testid="whats-new-dashboard-banner"
                        className="mb-4 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-blue-900 dark:text-blue-200">
                            {b(
                              `নতুন আপডেট (${unseenWhatsNew.length}টি): ${unseenWhatsNew[0].titleBn}`,
                              `What's New (${unseenWhatsNew.length}): ${unseenWhatsNew[0].titleEn}`,
                              lang
                            )}
                          </div>
                          <p className="text-[11px] text-blue-800/90 dark:text-blue-300 mt-0.5">
                            {b(unseenWhatsNew[0].summaryBn, unseenWhatsNew[0].summaryEn, lang)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            data-testid="whats-new-open-help-btn"
                            onClick={() => {
                              handleMarkAllWhatsNewSeen();
                              setActiveTab(protectedRole === 'central_admin' ? 'settings' : 'support');
                              setCentralNavVersion((v) => v + 1);
                            }}
                            className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            {b('বিস্তারিত দেখুন', 'Explore Updates', lang)}
                          </button>
                          <button
                            type="button"
                            data-testid="whats-new-dismiss-btn"
                            onClick={handleMarkAllWhatsNewSeen}
                            className="h-8 px-3 rounded-lg border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 text-[11px] font-bold cursor-pointer"
                          >
                            {b('বুঝেছি', 'Dismiss', lang)}
                          </button>
                        </div>
                      </div>
                    )}
                  <Suspense
                    fallback={
                      <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                        {b('পোর্টাল লোড হচ্ছে...', 'Loading portal...', lang)}
                      </div>
                    }
                  >
                  {protectedRole === 'central_admin' && (
                    <CentralAdminViews
                      activeTab={protectedTab}
                      onSelectTab={setActiveTab}
                      navKey={centralNavVersion}
                      lang={lang}
                      superAdminCoverUrl={
                        activeCentralAdmin?.coverImageUrl ||
                        profileCovers[activeCentralAdmin?.id || 'central_admin'] ||
                        profileCovers['central_admin']
                      }
              searchQuery={searchQuery}
              schools={schools}
              teachers={teachers}
              students={students}
              requests={requests}
              teacherRequests={teacherRequests}
              studentRequests={studentRequests}
              routineSlots={routineSlots}
              auditLogs={auditLogs}
              adminAccounts={adminAccounts}
              notices={notices}
              notifications={notifications}
              locationDb={locationDb}
              locationPostcodes={locationPostcodes}
              locationAuditReport={locationAuditReport}
              locationLoadedSource={locationLoadedSource}
              onRefreshLocationBundle={handleRefreshLocationBundle}
              onOpenConfirm={(cfg) => setConfirmState({ ...cfg, open: true })}
              onOpenSchoolReg={(mode) => setSchoolRegModal({ open: true, mode })}
              onOpenAddAdmin={() => setAddAdminOpen(true)}
              onInspectStudent={(s) => setInspectedStudent(s)}
              onUpdateRequestStatus={handleUpdateRequestStatus}
              onDeleteRequest={handleDeleteApprovalRequest}
              onClearRequests={handleClearApprovalRequests}
              onReloadRequests={handleReloadRequestsFromCloud}
              onUpdateSchoolStatus={handleUpdateSchoolStatus}
              onChangeSchoolType={handleChangeSchoolType}
              onVerifyManualAddress={handleVerifyManualAddress}
              onDeleteSchool={handleDeleteSchool}
              onUpdateStudentStatus={(stId, status, reason) =>
                handleUpdateStudentStatus(stId, status, reason, 'central_admin')
              }
              onDeleteStudent={(stId, reason) =>
                handleDeleteStudent(stId, reason, 'central_admin')
              }
              onEditStudent={(stId, patch) => handleEditStudentInfo(stId, patch, 'central_admin')}
              onTransferStudent={(stId, targetSchoolId, reason) =>
                handleTransferStudent(stId, targetSchoolId, reason, 'central_admin')
              }
              onSendStudentNotice={(student, notice) =>
                handleSendStudentNotice(student, notice, 'central_admin')
              }
              onVerifyStudentDocument={(stId, docId, verified) =>
                handleVerifyStudentDocument(stId, docId, verified, 'central_admin')
              }
              onProcessStudentRequest={(reqId, decision, note) =>
                handleProcessStudentRequest(reqId, decision, note, 'central_admin')
              }
              onAddNotice={(n) => {
                const prevNotices = notices;
                setNotices((prev) => [n, ...prev]);
                void persistMutation({
                  collection: 'notices',
                  action: 'upsert',
                  item: n as unknown as Record<string, unknown>,
                  schoolId: n.schoolId,
                  firestoreSync: () => syncNoticeToFirestore(n),
                  successToast: b('কেন্দ্রীয় নোটিশ প্রকাশিত হয়েছে।', 'Central notice published.', lang),
                  onRollback: () => setNotices(prevNotices),
                });
              }}
              onToggleAdminStatus={handleToggleAdminStatus}
              onAddLocationNode={handleAddLocationNode}
              onToggleLocationActive={handleToggleLocationActive}
              onEditSchoolInfo={handleEditSchoolInfo}
              onSuspendSchool={handleSuspendSchool}
              onReactivateSchool={handleReactivateSchool}
              onPermanentDeactivateSchool={handlePermanentDeactivateSchool}
              onSendSchoolNotice={handleSendSchoolNotice}
              onSchoolAdminAction={handleSchoolAdminAction}
              onRecordInspection={handleRecordInspection}
              onReturnForRevision={handleReturnForRevision}
              onAssignSchoolCodes={handleAssignSchoolCodes}
              onRegisterTeacher={handleRegisterTeacher}
              registeredParents={registeredParents}
              onUpdateParentStatus={(pid, st, reason) =>
                handleUpdateParentStatus(pid, st, reason, 'central_admin')
              }
              onEditParent={(pid, patch) => handleEditParentInfo(pid, patch, 'central_admin')}
              onVisitParentDashboard={(par) => handleVisitParentDashboard(par, 'central_admin')}
              fees={fees}
              attendanceHistory={attendanceHistory}
              leaveRequests={leaveRequests}
              messages={messages}
              onEditTeacherInfo={handleEditTeacherInfo}
              onTeacherWorkflowAction={handleTeacherWorkflowAction}
              onUpdateTeacherStatus={(teacherId, status, reason) =>
                handleUpdateTeacherStatus(teacherId, status, reason, 'central_admin')
              }
              onDeleteTeacher={(teacherId, reason) =>
                handleDeleteTeacher(teacherId, reason, 'central_admin')
              }
              onSendTeacherNotice={handleSendTeacherNotice}
              onProcessTeacherRequest={handleProcessTeacherRequest}
              onVisitTeacherDashboard={handleVisitTeacherDashboard}
              permissionMatrix={permissionMatrix}
              activeReviewerRole={activeReviewerRole}
              onChangeReviewerRole={setActiveReviewerRole}
              onTogglePermission={handleTogglePermission}
              onVerifyQueueItem={handleVerifyQueueItem}
              onVerifySchool={(id, note) => handleVerifySchool(id, note, 'verified')}
              onVerifyTeacher={(id, note) => handleVerifyTeacher(id, note, 'verified')}
              onVerifyStudent={(id, note) => handleVerifyStudent(id, note, 'verified')}
              onReissueTeacherId={handleReissueTeacherId}
              onReissueStudentId={(id) => {
                handleReissueStudentId(id);
              }}
              exams={exams}
              assignments={assignments}
              academicYears={academicYears}
              calendarEvents={calendarEvents}
              classSections={classSections}
              subjects={academicSubjects}
              teacherAssignments={teacherAssignments}
              classworks={classworks}
              curriculumUnits={curriculumUnits}
              lessonPlans={lessonPlans}
              studyMaterials={studyMaterials}
              classTests={classTests}
              questionBank={questionBank}
              examSchedules={examSchedules}
              gradingRules={gradingRules}
              extraItems={extraAcademicItems}
              dailyLessons={dailyLessons}
              substitutePermissions={substitutePermissions}
              subjectSubmissions={subjectSubmissions}
              resultAuditLogs={resultAuditLogs}
              onToggleSchoolPublishPermission={handleToggleSchoolPublishPermission}
              onPublishAllEligibleResults={handlePublishAllEligibleResults}
              notificationPreferences={notificationPreferences}
              lastLoginIso={lastLoginIso}
              onUpdateNotificationPreferences={setNotificationPreferences}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onTogglePinNotification={handleTogglePinNotification}
              onNavigateFromNotification={handleNavigateFromNotification}
              onResetLastVisitIso={handleResetLastVisitIso}
              onCreateNoticeStructured={handleCreateNoticeStructured}
              onEditNotice={handleEditNotice}
              onTransitionNoticeStatus={handleTransitionNoticeStatus}
              onMarkNoticeRead={handleMarkNoticeRead}
              onToggleCentralTermPublish={handleToggleCentralTermPublish}
              onCreateLocalExam={handleCreateLocalExam}
              onUpdateExamMark={handleUpdateExamMark}
              masterRoutines={masterRoutines}
              currentAdmin={activeCentralAdmin}
              contactAdminMessages={contactAdminMessages}
              onUpdateContactMessageStatus={handleUpdateContactMessageStatus}
              onUpdateAdminPermissions={handleUpdateAdminPermissions}
              onDeleteAdmin={handleDeleteAdmin}
              onOpenAddStudent={() => {
                setAdmissionActorRole('central_admin');
                setTeacherStudentAdmissionOpen(true);
              }}
              officialDocuments={officialDocuments}
              documentTemplates={documentTemplates}
              onUpdateOfficialDocuments={handlePersistOfficialDocuments}
              examRoutines={examRoutines}
              onUpdateExamRoutines={handlePersistExamRoutines}
              maxNoticeImages={maxNoticeImages}
              onUpdateMaxNoticeImages={setMaxNoticeImages}
              onUpdateNoticeImages={handleUpdateNoticeImages}
              onOpenAdminPhotoEditor={() => openProfilePhotoEditorForRole('central_admin')}
              onEditStudentPhoto={openStudentPhotoEditor}
              onEditTeacherPhoto={openTeacherPhotoEditor}
              onEditSchoolCover={openBannerCropEditor}
              settingsCenterElement={settingsCenterElement}
              masterFramework={masterSubjectFramework}
              onChangeMasterFramework={handleChangeMasterFramework}
              schoolSetupConfigs={schoolSetupConfigs}
              schoolSubjects={schoolSubjects}
              lockConfigs={subjectLockConfigs}
              teacherSubjectPermissions={teacherSubjectPermissions}
              onSaveSchoolSetup={handleSaveSchoolSetupConfig}
              onChangeSchoolSubjects={handleChangeSchoolSubjectsList}
              onChangeLockConfigs={handleChangeLockConfigsList}
              onChangeTeacherPermission={handleChangeTeacherSubjectPermission}
              dailyOps={dailyOpsList}
              holidays={holidayPlans}
              teacherLeaves={teacherLeaves}
              onChangeDailyOps={handleChangeDailyOpsList}
              onChangeHolidays={handleChangeHolidayPlansList}
              onChangeTeacherLeaves={handleChangeTeacherLeavesList}
              promotionHistory={promotionHistory}
              onCommitPromotionOrRelease={handleCommitPromotionOrRelease}
              onRtdbUserUpdated={(rtdbUser) => {
                if (rtdbUser.role === 'central_admin') {
                  setAdminAccounts((prev) =>
                    prev.map((adm) =>
                      adm.email === rtdbUser.email || adm.id === activeCentralAdmin?.id
                        ? {
                            ...adm,
                            name: rtdbUser.displayName || adm.name,
                            email: rtdbUser.email || adm.email,
                            mobile: rtdbUser.phone || adm.mobile,
                          }
                        : adm
                    )
                  );
                } else if (rtdbUser.role === 'school_admin' && rtdbUser.schoolId) {
                  setSchools((prev) =>
                    prev.map((sc) =>
                      sc.id === rtdbUser.schoolId
                        ? {
                            ...sc,
                            headTeacher: rtdbUser.displayName || sc.headTeacher,
                            email: rtdbUser.email || sc.email,
                            mobile: rtdbUser.phone || sc.mobile,
                          }
                        : sc
                    )
                  );
                } else if (rtdbUser.role === 'teacher') {
                  setTeachers((prev) =>
                    prev.map((t) =>
                      (rtdbUser.teacherId && t.id === rtdbUser.teacherId) ||
                      (rtdbUser.email && (t.email ?? '').toLowerCase() === rtdbUser.email.toLowerCase())
                        ? {
                            ...t,
                            nameBn: rtdbUser.displayName || t.nameBn,
                            nameEn: rtdbUser.displayName || t.nameEn,
                            email: rtdbUser.email || t.email,
                            mobile: rtdbUser.phone || t.mobile,
                          }
                        : t
                    )
                  );
                } else if (rtdbUser.role === 'guardian') {
                  setGuardianProfile((prev) => ({
                    ...prev,
                    displayName: rtdbUser.displayName || prev.displayName,
                    email: rtdbUser.email || prev.email,
                    phone: rtdbUser.phone || prev.phone,
                  }));
                  setRegisteredParents((prev) =>
                    prev.map((p) =>
                      (rtdbUser.email && (p.email ?? '').toLowerCase() === rtdbUser.email.toLowerCase()) ||
                      (rtdbUser.phone && p.mobile === rtdbUser.phone)
                        ? {
                            ...p,
                            name: rtdbUser.displayName || p.name,
                            email: rtdbUser.email || p.email,
                            mobile: rtdbUser.phone || p.mobile,
                          }
                        : p
                    )
                  );
                }
                triggerRtdbSyncPulse('synced');
              }}
              helpCenterElement={helpCenterElement}
              onShowToast={showToast}
              onAccountDirectoryChanged={handleAccountDirectoryChanged}
            />
          )}

          {protectedRole === 'school_admin' && (
            <SchoolAdminViews
              activeTab={protectedTab}
              onSelectTab={setActiveTab}
              lang={lang}
              searchQuery={searchQuery}
              ownSchool={schoolAdminOwnSchool}
              allSchools={schools}
              locationDb={locationDb}
              locationPostcodes={locationPostcodes}
              onSwitchActiveSchool={(id) => {
                if (authenticatedSchoolLockId) {
                  showToast(
                    b(
                      'লগইনকৃত বিদ্যালয়ে আইসোলেশন লক চালু আছে। অন্য বিদ্যালয়ে সুইচ করতে আনলক করুন।',
                      'Locked to authenticated school. Unlock first to preview other schools.',
                      lang
                    )
                  );
                  return;
                }
                setActiveSchoolAdminSchoolId(id);
              }}
              isSchoolLoginLocked={Boolean(authenticatedSchoolLockId)}
              onOpenCoverGallery={() => setCoverGalleryOpen(true)}
              onOpenBannerCrop={() => {
                if (schoolAdminOwnSchool) openBannerCropEditor(schoolAdminOwnSchool);
              }}
              onOpenPhotoEditor={() => openProfilePhotoEditorForRole('school_admin')}
              onUpdateSchoolLogo={(schoolId, logoUrl) => {
                persistSchoolLogoOverride(schoolId, logoUrl);
                const existingSchool = schools.find((s) => s.id === schoolId);
                if (!existingSchool) return;
                const updatedSchool: SchoolRecord = {
                  ...existingSchool,
                  logoUrl: logoUrl || undefined,
                };
                setSchools((prev) => prev.map((s) => (s.id === schoolId ? updatedSchool : s)));
                syncSchoolAndNotifyFailure(
                  updatedSchool,
                  undefined,
                  () => setSchools((prev) => prev.map((s) => (s.id === schoolId ? existingSchool : s)))
                );
              }}
              onEditStudentPhoto={openStudentPhotoEditor}
              onEditTeacherPhoto={openTeacherPhotoEditor}
              students={schoolAdminStudents}
              teachers={schoolAdminTeachers}
              teacherAttendance={teacherAttendance.filter((a) =>
                schoolAdminTeachers.some((t) => t.id === a.teacherId)
              )}
              routineSlots={schoolAdminRoutineSlots}
              kioskScans={kioskScans}
              exams={schoolAdminExams}
              fees={schoolAdminFees}
              notices={notices}
              notifications={notifications}
              auditLogs={schoolAdminAuditLogs}
              onOpenAddStudent={() => {
                setAdmissionActorRole('school_admin');
                setTeacherStudentAdmissionOpen(true);
              }}
              onBulkImportStudents={handleBulkImportStudents}
              onInspectStudent={(s) => setInspectedStudent(s)}
              studentRequests={schoolAdminStudentRequests}
              onEditStudent={(stId, patch) => handleEditStudentInfo(stId, patch, 'school_admin')}
              onTransferStudent={(stId, targetSchoolId, reason) =>
                handleTransferStudent(stId, targetSchoolId, reason, 'school_admin')
              }
              onUpdateStudentStatus={(stId, status, reason) =>
                handleUpdateStudentStatus(stId, status, reason, 'school_admin')
              }
              onDeleteStudent={(stId, reason) =>
                handleDeleteStudent(stId, reason, 'school_admin')
              }
              onSendStudentNotice={(student, notice) =>
                handleSendStudentNotice(student, notice, 'school_admin')
              }
              onVerifyStudentDocument={(stId, docId, verified) =>
                handleVerifyStudentDocument(stId, docId, verified, 'school_admin')
              }
              onProcessStudentRequest={(reqId, decision, note) =>
                handleProcessStudentRequest(reqId, decision, note, 'school_admin')
              }
              onOpenConfirm={(cfg) => setConfirmState({ ...cfg, open: true })}
              onUpdateRoutineSlot={handleUpdateRoutineSlot}
              onSimulateKioskScan={handleSimulateKioskScan}
              onToggleExamStatus={handleToggleExamStatus}
              onUpdateExamMark={handleUpdateExamMark}
              onCollectFee={handleCollectFee}
              onAddFeeRecord={handleAddFeeRecord}
              resultPublicationElement={
                schoolAdminOwnSchool ? (() => {
                  const pushPublicSnapshot = (
                    ex: ExamRecord,
                    nextRec: ResultPublicationRecord,
                    effSettings: ResultPublicationSettings
                  ) => {
                    const pubId = nextRec.id;
                    if (!effSettings.publicPortalEnabled) {
                      void authorizedApiFetch(`/api/public-results/${encodeURIComponent(pubId)}`, {
                        method: 'DELETE',
                      }).catch(() => {});
                      return;
                    }
                    const examStudentIds = Array.from(new Set(ex.entries.map((e) => e.studentId)));
                    const publicRecords = examStudentIds
                      .map((sid) => {
                        const stu = schoolAdminStudents.find((s) => s.id === sid);
                        if (!stu) return null;
                        const ms = buildStudentDigitalMarksheet({
                          school: schoolAdminOwnSchool,
                          exam: ex,
                          student: stu,
                          allStudents: schoolAdminStudents,
                          publication: nextRec,
                          settings: effSettings,
                          gradingRules,
                          originUrl: typeof window !== 'undefined' ? window.location.origin : '',
                        });
                        if (!ms) return null;
                        return {
                          verificationId: ms.verificationId,
                          studentNameBn: ms.studentNameBn,
                          studentNameEn: ms.studentNameEn,
                          className: ms.className,
                          section: ms.section,
                          roll: ms.roll,
                          subjects: ms.subjects.map((sub) => ({
                            subjectEn: sub.subjectEn,
                            subjectBn: sub.subjectBn,
                            obtained: sub.obtained,
                            fullMarks: sub.fullMarks,
                            passMarks: sub.passMarks,
                            letterGrade: sub.letterGrade,
                            gpa: sub.gpa,
                            passed: sub.passed,
                            absent: sub.absent,
                            markStatus: sub.markStatus,
                            written: sub.written,
                            mcq: sub.mcq,
                            oral: sub.oral,
                            continuous: sub.continuous,
                          })),
                          totalObtained: ms.totalObtained,
                          totalFull: ms.totalFull,
                          percentage: ms.percentage,
                          gpa: ms.gpa,
                          letterGrade: ms.letterGrade,
                          passed: ms.passed,
                          anyAbsent: ms.anyAbsent,
                          position: ms.position,
                        };
                      })
                      .filter((item): item is NonNullable<typeof item> => Boolean(item));
                    void authorizedApiFetch('/api/public-results/sync', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        publicationId: pubId,
                        schoolId: schoolAdminOwnSchool.id,
                        schoolCode: schoolAdminOwnSchool.code,
                        schoolNameBn: schoolAdminOwnSchool.nameBn,
                        schoolNameEn: schoolAdminOwnSchool.nameEn,
                        schoolLogoUrl: schoolAdminOwnSchool.logoUrl,
                        schoolAddress: schoolAdminOwnSchool.fullAddress,
                        schoolEiin: schoolAdminOwnSchool.eiin,
                        examId: ex.id,
                        examTitleBn: ex.titleBn,
                        examTitleEn: ex.titleEn,
                        academicYear: nextRec.academicYear,
                        className: ex.className,
                        versionNumber: nextRec.currentVersion,
                        publishedAt: nextRec.publishedAt,
                        showMeritList: effSettings.showMeritList,
                        headTeacherLabelBn: effSettings.headTeacherLabelBn,
                        headTeacherLabelEn: effSettings.headTeacherLabelEn,
                        classTeacherLabelBn: effSettings.classTeacherLabelBn,
                        classTeacherLabelEn: effSettings.classTeacherLabelEn,
                        publicPortalEnabled: true,
                        status: nextRec.status === 'republished' ? 'republished' : 'published',
                        records: publicRecords,
                      }),
                    })
                      .then((resp) => {
                        if (!resp.ok) {
                          showToast(b('পাবলিক রেজাল্ট সার্ভার সিঙ্ক সম্পন্ন হয়নি।', 'Public result server sync did not succeed.', lang));
                        }
                      })
                      .catch(() => {
                        showToast(b('পাবলিক রেজাল্ট সার্ভারে সংযোগ করা যায়নি।', 'Could not reach public result server.', lang));
                      });
                  };
                  const renderControl = (initialSubTab: ControlSubTab) => (
                    <ResultPublicationControlCenter
                      initialSubTab={initialSubTab}
                      lang={lang}
                      school={schoolAdminOwnSchool}
                      exams={schoolAdminExams}
                      students={schoolAdminStudents}
                      publications={resultPublications.filter((p) => p.schoolId === schoolAdminOwnSchool.id)}
                      settings={
                        resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                        createDefaultResultPublicationSettings(schoolAdminOwnSchool.id)
                      }
                      resultAuditLogs={resultAuditLogs.filter((l) => l.schoolId === schoolAdminOwnSchool.id)}
                      gradingRules={gradingRules}
                      actorName={schoolAdminOwnSchool.headTeacher || 'School Admin'}
                      onRequestLoadVersions={(pubId) => {
                        void fetchResultVersionsFromFirestore(pubId).then((res) => {
                          if (!res.ok || res.versions.length === 0) return;
                          setResultPublications((prev) =>
                            prev.map((p) => {
                              if (p.id !== pubId) return p;
                              const existingNums = new Set(p.versions.map((v) => v.versionNumber));
                              const hydrated: ResultVersionSnapshot[] = res.versions
                                .filter((rv) => !existingNums.has(rv.versionNumber))
                                .map((rv) => ({
                                  versionNumber: rv.versionNumber,
                                  verificationId: rv.verificationId,
                                  status: rv.status,
                                  publishedAt: rv.publishedAt,
                                  publishedBy: rv.publishedBy,
                                  publishedByRole: 'school_admin' as Role,
                                  revisionReason: rv.revisionReason,
                                  entries: rv.entries as unknown as ResultMarkSnapshotEntry[],
                                  settingsSnapshot: {
                                    showMeritList: true,
                                    publishStatistics: true,
                                    publicPortalEnabled: true,
                                    showSubjectPosition: true,
                                    headTeacherLabelBn: 'প্রধান শিক্ষক',
                                    headTeacherLabelEn: 'Head Teacher',
                                    classTeacherLabelBn: 'শ্রেণিশিক্ষক',
                                    classTeacherLabelEn: 'Class Teacher',
                                  },
                                  changedCount: rv.changedCount,
                                }));
                              if (hydrated.length === 0) return p;
                              const merged = [...p.versions, ...hydrated].sort(
                                (a, b) => a.versionNumber - b.versionNumber
                              );
                              return { ...p, versions: merged };
                            })
                          );
                        });
                      }}
                      onUpdateSettings={(next) => {
                        const prevSettings =
                          resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                          createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                        setResultSettingsBySchool((prev) => ({ ...prev, [schoolAdminOwnSchool.id]: next }));
                        const portalChanged = prevSettings.publicPortalEnabled !== next.publicPortalEnabled;
                        const meritChanged = prevSettings.showMeritList !== next.showMeritList;
                        if (portalChanged || meritChanged) {
                          const publishedForSchool = resultPublications.filter(
                            (p) =>
                              p.schoolId === schoolAdminOwnSchool.id &&
                              (p.status === 'published' || p.status === 'republished')
                          );
                          publishedForSchool.forEach((pub) => {
                            void syncResultPublicationToFirestore(pub, {
                              publicPortalEnabled: next.publicPortalEnabled,
                              showMeritList: next.showMeritList,
                            }).then((res) => {
                              if (!res.ok) {
                                showToast(b(`সেটিংস ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Settings cloud sync failed: ${res.error ?? ''}`, lang));
                              }
                            });
                            const ex = schoolAdminExams.find((e) => e.id === pub.examId);
                            if (!next.publicPortalEnabled) {
                              void authorizedApiFetch(`/api/public-results/${encodeURIComponent(pub.id)}`, {
                                method: 'DELETE',
                              }).catch(() => {});
                            } else if (ex) {
                              pushPublicSnapshot(ex, pub, next);
                            }
                          });
                        }
                      }}
                      onApproveResult={(examId) => {
                        const ex = schoolAdminExams.find((e) => e.id === examId);
                        if (!ex) return;
                        const nowIso = new Date().toISOString();
                        const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                        const effSettings =
                          resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                          createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                        const existing = resultPublications.find((p) => p.id === pubId);
                        const nextRec: ResultPublicationRecord = existing
                          ? { ...existing, status: 'approved', approvedAt: nowIso, approvedBy: schoolAdminOwnSchool.headTeacher || 'School Admin', updatedAt: nowIso }
                          : {
                              id: pubId,
                              schoolId: schoolAdminOwnSchool.id,
                              examId: ex.id,
                              examTitleBn: ex.titleBn,
                              examTitleEn: ex.titleEn,
                              className: ex.className,
                              academicYear: ex.academicYear ?? String(new Date().getFullYear()),
                              status: 'approved',
                              approvedAt: nowIso,
                              approvedBy: schoolAdminOwnSchool.headTeacher || 'School Admin',
                              currentVersion: 0,
                              versions: [],
                              updatedAt: nowIso,
                            };
                        setResultPublications((prev) => [...prev.filter((p) => p.id !== pubId), nextRec]);
                        void syncResultPublicationToFirestore(nextRec, {
                          publicPortalEnabled: effSettings.publicPortalEnabled,
                          showMeritList: effSettings.showMeritList,
                        }).then((res) => {
                          if (!res.ok) {
                            showToast(b(`ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Cloud sync failed: ${res.error ?? ''}`, lang));
                          }
                        });
                      }}
                      onSchedulePublish={(examId, scheduledIso) => {
                        const ex = schoolAdminExams.find((e) => e.id === examId);
                        if (!ex) return;
                        const nowIso = new Date().toISOString();
                        const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                        const effSettings =
                          resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                          createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                        const existing = resultPublications.find((p) => p.id === pubId);
                        const nextRec: ResultPublicationRecord = existing
                          ? { ...existing, status: 'scheduled', scheduledPublishAt: scheduledIso, updatedAt: nowIso }
                          : {
                              id: pubId,
                              schoolId: schoolAdminOwnSchool.id,
                              examId: ex.id,
                              examTitleBn: ex.titleBn,
                              examTitleEn: ex.titleEn,
                              className: ex.className,
                              academicYear: ex.academicYear ?? String(new Date().getFullYear()),
                              status: 'scheduled',
                              scheduledPublishAt: scheduledIso,
                              currentVersion: 0,
                              versions: [],
                              updatedAt: nowIso,
                            };
                        setResultPublications((prev) => [...prev.filter((p) => p.id !== pubId), nextRec]);
                        void syncResultPublicationToFirestore(nextRec, {
                          publicPortalEnabled: effSettings.publicPortalEnabled,
                          showMeritList: effSettings.showMeritList,
                        }).then((res) => {
                          if (!res.ok) {
                            showToast(b(`শিডিউল ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Schedule cloud sync failed: ${res.error ?? ''}`, lang));
                          }
                        });
                      }}
                      onPublishResult={(examId, revisionReason) => {
                        const ex = schoolAdminExams.find((e) => e.id === examId);
                        if (!ex) return;
                        const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                        const existing = resultPublications.find((p) => p.id === pubId);
                        const effSettings =
                          resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                          createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                        const built = createPublishedResultVersion({
                          existing,
                          school: schoolAdminOwnSchool,
                          exam: ex,
                          settings: effSettings,
                          actorName: schoolAdminOwnSchool.headTeacher || 'School Admin',
                          actorRole: 'school_admin',
                          revisionReason,
                        });
                        if (!built.ok || !built.record || !built.version) {
                          showToast(b(built.errorBn || 'প্রকাশ ব্যর্থ হয়েছে', built.errorEn || 'Publication failed', lang));
                          return;
                        }
                        const nextRec = built.record;
                        const nextVer = built.version;
                        setResultPublications((prev) => [...prev.filter((p) => p.id !== pubId), nextRec]);
                        handleToggleExamStatus(examId, 'published', revisionReason || 'Published via Result Control Center');
                        if (effSettings.publishAnnouncement) {
                          const announce = buildResultAnnouncementPayloads({
                            school: schoolAdminOwnSchool,
                            exam: ex,
                            publication: nextRec,
                            settings: effSettings,
                            actorName: schoolAdminOwnSchool.headTeacher || 'School Admin',
                            baseUrl: typeof window !== 'undefined' ? window.location.origin : '',
                          });
                          setNotices((prev) => [announce.notice, ...prev]);
                          setNotifications((prev) => [...announce.notifications, ...prev]);
                          void syncNoticeToFirestore(announce.notice);
                        }
                        setResultAuditLogs((prev) => [
                          {
                            id: `raud-pub-${Date.now()}`,
                            schoolId: schoolAdminOwnSchool.id,
                            examId: ex.id,
                            className: ex.className,
                            subjectEn: 'ALL',
                            actorName: schoolAdminOwnSchool.headTeacher || 'School Admin',
                            actorRole: 'school_admin',
                            action: 'published',
                            timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
                            note: `Published v${nextRec.currentVersion} (${nextRec.currentVerificationId}): ${revisionReason || 'Initial publication'}`,
                          },
                          ...prev,
                        ]);
                        void syncResultPublicationToFirestore(nextRec, {
                          publicPortalEnabled: effSettings.publicPortalEnabled,
                          showMeritList: effSettings.showMeritList,
                        }).then(async (pubRes) => {
                          if (!pubRes.ok) {
                            showToast(b(`Firestore প্রকাশ সিঙ্ক ব্যর্থ: ${pubRes.error ?? ''}`, `Firestore publish sync failed: ${pubRes.error ?? ''}`, lang));
                            return;
                          }
                          const verRes = await syncResultVersionToFirestore(
                            pubId,
                            schoolAdminOwnSchool.id,
                            ex.id,
                            {
                              versionNumber: nextVer.versionNumber,
                              verificationId: nextVer.verificationId,
                              status: nextVer.status === 'republished' ? 'republished' : 'published',
                              revisionReason: nextVer.revisionReason,
                              publishedBy: nextVer.publishedBy,
                              publishedAt: nextVer.publishedAt,
                              changedCount: nextVer.changedCount,
                              entries: nextVer.entries as unknown as Array<Record<string, unknown>>,
                            }
                          );
                          if (!verRes.ok) {
                            showToast(b(`ভার্সন আর্কাইভ সিঙ্ক ব্যর্থ: ${verRes.error ?? ''}`, `Version archive sync failed: ${verRes.error ?? ''}`, lang));
                          }
                        });
                        pushPublicSnapshot(ex, nextRec, effSettings);
                      }}
                      onUnpublishResult={(examId, reason) => {
                        const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                        const nowIso = new Date().toISOString();
                        const effSettings =
                          resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                          createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                        const target = resultPublications.find((p) => p.id === pubId);
                        if (target) {
                          const updated: ResultPublicationRecord = {
                            ...target,
                            status: 'unpublished',
                            unpublishedAt: nowIso,
                            unpublishedBy: schoolAdminOwnSchool.headTeacher || 'School Admin',
                            updatedAt: nowIso,
                          };
                          setResultPublications((prev) => prev.map((p) => (p.id === pubId ? updated : p)));
                          void syncResultPublicationToFirestore(updated, {
                            publicPortalEnabled: false,
                            showMeritList: effSettings.showMeritList,
                          }).then((res) => {
                            if (!res.ok) {
                              showToast(b(`প্রত্যাহার ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Unpublish cloud sync failed: ${res.error ?? ''}`, lang));
                            }
                          });
                        }
                        void authorizedApiFetch(`/api/public-results/${encodeURIComponent(pubId)}`, {
                          method: 'DELETE',
                        }).catch(() => {});
                        handleToggleExamStatus(examId, 'held', reason || 'Unpublished from Result Control Center');
                      }}
                      onOpenPublicPortal={() => {
                        setVerifyResultQueryId('');
                        setPublicResultPortalOpen(true);
                      }}
                    />
                  );
                  return renderControl('lifecycle');
                })() : undefined
              }
              renderResultPublicationPanel={
                schoolAdminOwnSchool
                  ? (initialSubTab: ControlSubTab) => (
                      <ResultPublicationControlCenter
                        initialSubTab={initialSubTab}
                        lang={lang}
                        school={schoolAdminOwnSchool}
                        exams={schoolAdminExams}
                        students={schoolAdminStudents}
                        publications={resultPublications.filter((p) => p.schoolId === schoolAdminOwnSchool.id)}
                        settings={
                          resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                          createDefaultResultPublicationSettings(schoolAdminOwnSchool.id)
                        }
                        resultAuditLogs={resultAuditLogs.filter((l) => l.schoolId === schoolAdminOwnSchool.id)}
                        gradingRules={gradingRules}
                        actorName={schoolAdminOwnSchool.headTeacher || 'School Admin'}
                        onRequestLoadVersions={(pubId) => {
                          void fetchResultVersionsFromFirestore(pubId).then((res) => {
                            if (!res.ok || res.versions.length === 0) return;
                            setResultPublications((prev) =>
                              prev.map((p) => {
                                if (p.id !== pubId) return p;
                                const existingNums = new Set(p.versions.map((v) => v.versionNumber));
                                const hydrated: ResultVersionSnapshot[] = res.versions
                                  .filter((rv) => !existingNums.has(rv.versionNumber))
                                  .map((rv) => ({
                                    versionNumber: rv.versionNumber,
                                    verificationId: rv.verificationId,
                                    status: rv.status,
                                    publishedAt: rv.publishedAt,
                                    publishedBy: rv.publishedBy,
                                    publishedByRole: 'school_admin' as Role,
                                    revisionReason: rv.revisionReason,
                                    entries: rv.entries as unknown as ResultMarkSnapshotEntry[],
                                    settingsSnapshot: {
                                      showMeritList: true,
                                      publishStatistics: true,
                                      publicPortalEnabled: true,
                                      showSubjectPosition: true,
                                      headTeacherLabelBn: 'প্রধান শিক্ষক',
                                      headTeacherLabelEn: 'Head Teacher',
                                      classTeacherLabelBn: 'শ্রেণিশিক্ষক',
                                      classTeacherLabelEn: 'Class Teacher',
                                    },
                                    changedCount: rv.changedCount,
                                  }));
                                if (hydrated.length === 0) return p;
                                const merged = [...p.versions, ...hydrated].sort(
                                  (a, b) => a.versionNumber - b.versionNumber
                                );
                                return { ...p, versions: merged };
                              })
                            );
                          });
                        }}
                        onUpdateSettings={(next) => {
                          const prevSettings =
                            resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                            createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                          setResultSettingsBySchool((prev) => ({ ...prev, [schoolAdminOwnSchool.id]: next }));
                          const portalChanged = prevSettings.publicPortalEnabled !== next.publicPortalEnabled;
                          const meritChanged = prevSettings.showMeritList !== next.showMeritList;
                          if (portalChanged || meritChanged) {
                            const publishedForSchool = resultPublications.filter(
                              (p) =>
                                p.schoolId === schoolAdminOwnSchool.id &&
                                (p.status === 'published' || p.status === 'republished')
                            );
                            publishedForSchool.forEach((pub) => {
                              void syncResultPublicationToFirestore(pub, {
                                publicPortalEnabled: next.publicPortalEnabled,
                                showMeritList: next.showMeritList,
                              }).then((res) => {
                                if (!res.ok) {
                                  showToast(b(`সেটিংস ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Settings cloud sync failed: ${res.error ?? ''}`, lang));
                                }
                              });
                              if (!next.publicPortalEnabled) {
                                void authorizedApiFetch(`/api/public-results/${encodeURIComponent(pub.id)}`, {
                                  method: 'DELETE',
                                }).catch(() => {});
                                return;
                              }
                              const ex = schoolAdminExams.find((e) => e.id === pub.examId);
                              if (!ex) return;
                              const examStudentIds = Array.from(new Set(ex.entries.map((e) => e.studentId)));
                              const publicRecords = examStudentIds
                                .map((sid) => {
                                  const stu = schoolAdminStudents.find((s) => s.id === sid);
                                  if (!stu) return null;
                                  const ms = buildStudentDigitalMarksheet({
                                    school: schoolAdminOwnSchool,
                                    exam: ex,
                                    student: stu,
                                    allStudents: schoolAdminStudents,
                                    publication: pub,
                                    settings: next,
                                    gradingRules,
                                    originUrl: typeof window !== 'undefined' ? window.location.origin : '',
                                  });
                                  if (!ms) return null;
                                  return {
                                    verificationId: ms.verificationId,
                                    studentNameBn: ms.studentNameBn,
                                    studentNameEn: ms.studentNameEn,
                                    className: ms.className,
                                    section: ms.section,
                                    roll: ms.roll,
                                    subjects: ms.subjects.map((sub) => ({
                                      subjectEn: sub.subjectEn,
                                      subjectBn: sub.subjectBn,
                                      obtained: sub.obtained,
                                      fullMarks: sub.fullMarks,
                                      passMarks: sub.passMarks,
                                      letterGrade: sub.letterGrade,
                                      gpa: sub.gpa,
                                      passed: sub.passed,
                                      absent: sub.absent,
                                      markStatus: sub.markStatus,
                                      written: sub.written,
                                      mcq: sub.mcq,
                                      oral: sub.oral,
                                      continuous: sub.continuous,
                                    })),
                                    totalObtained: ms.totalObtained,
                                    totalFull: ms.totalFull,
                                    percentage: ms.percentage,
                                    gpa: ms.gpa,
                                    letterGrade: ms.letterGrade,
                                    passed: ms.passed,
                                    anyAbsent: ms.anyAbsent,
                                    position: ms.position,
                                  };
                                })
                                .filter((item): item is NonNullable<typeof item> => Boolean(item));
                              void authorizedApiFetch('/api/public-results/sync', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  publicationId: pub.id,
                                  schoolId: schoolAdminOwnSchool.id,
                                  schoolCode: schoolAdminOwnSchool.code,
                                  schoolNameBn: schoolAdminOwnSchool.nameBn,
                                  schoolNameEn: schoolAdminOwnSchool.nameEn,
                                  schoolLogoUrl: schoolAdminOwnSchool.logoUrl,
                                  schoolAddress: schoolAdminOwnSchool.fullAddress,
                                  schoolEiin: schoolAdminOwnSchool.eiin,
                                  examId: ex.id,
                                  examTitleBn: ex.titleBn,
                                  examTitleEn: ex.titleEn,
                                  academicYear: pub.academicYear,
                                  className: ex.className,
                                  versionNumber: pub.currentVersion,
                                  publishedAt: pub.publishedAt,
                                  showMeritList: next.showMeritList,
                                  headTeacherLabelBn: next.headTeacherLabelBn,
                                  headTeacherLabelEn: next.headTeacherLabelEn,
                                  classTeacherLabelBn: next.classTeacherLabelBn,
                                  classTeacherLabelEn: next.classTeacherLabelEn,
                                  publicPortalEnabled: true,
                                  status: pub.status === 'republished' ? 'republished' : 'published',
                                  records: publicRecords,
                                }),
                              }).catch(() => {});
                            });
                          }
                        }}
                        onApproveResult={(examId) => {
                          const ex = schoolAdminExams.find((e) => e.id === examId);
                          if (!ex) return;
                          const nowIso = new Date().toISOString();
                          const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                          const effSettings =
                            resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                            createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                          const existing = resultPublications.find((p) => p.id === pubId);
                          const nextRec: ResultPublicationRecord = existing
                            ? { ...existing, status: 'approved', approvedAt: nowIso, approvedBy: schoolAdminOwnSchool.headTeacher || 'School Admin', updatedAt: nowIso }
                            : {
                                id: pubId,
                                schoolId: schoolAdminOwnSchool.id,
                                examId: ex.id,
                                examTitleBn: ex.titleBn,
                                examTitleEn: ex.titleEn,
                                className: ex.className,
                                academicYear: ex.academicYear ?? String(new Date().getFullYear()),
                                status: 'approved',
                                approvedAt: nowIso,
                                approvedBy: schoolAdminOwnSchool.headTeacher || 'School Admin',
                                currentVersion: 0,
                                versions: [],
                                updatedAt: nowIso,
                              };
                          setResultPublications((prev) => [...prev.filter((p) => p.id !== pubId), nextRec]);
                          void syncResultPublicationToFirestore(nextRec, {
                            publicPortalEnabled: effSettings.publicPortalEnabled,
                            showMeritList: effSettings.showMeritList,
                          }).then((res) => {
                            if (!res.ok) {
                              showToast(b(`ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Cloud sync failed: ${res.error ?? ''}`, lang));
                            }
                          });
                        }}
                        onSchedulePublish={(examId, scheduledIso) => {
                          const ex = schoolAdminExams.find((e) => e.id === examId);
                          if (!ex) return;
                          const nowIso = new Date().toISOString();
                          const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                          const effSettings =
                            resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                            createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                          const existing = resultPublications.find((p) => p.id === pubId);
                          const nextRec: ResultPublicationRecord = existing
                            ? { ...existing, status: 'scheduled', scheduledPublishAt: scheduledIso, updatedAt: nowIso }
                            : {
                                id: pubId,
                                schoolId: schoolAdminOwnSchool.id,
                                examId: ex.id,
                                examTitleBn: ex.titleBn,
                                examTitleEn: ex.titleEn,
                                className: ex.className,
                                academicYear: ex.academicYear ?? String(new Date().getFullYear()),
                                status: 'scheduled',
                                scheduledPublishAt: scheduledIso,
                                currentVersion: 0,
                                versions: [],
                                updatedAt: nowIso,
                              };
                          setResultPublications((prev) => [...prev.filter((p) => p.id !== pubId), nextRec]);
                          void syncResultPublicationToFirestore(nextRec, {
                            publicPortalEnabled: effSettings.publicPortalEnabled,
                            showMeritList: effSettings.showMeritList,
                          }).then((res) => {
                            if (!res.ok) {
                              showToast(b(`শিডিউল ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Schedule cloud sync failed: ${res.error ?? ''}`, lang));
                            }
                          });
                        }}
                        onPublishResult={(examId, revisionReason) => {
                          const ex = schoolAdminExams.find((e) => e.id === examId);
                          if (!ex) return;
                          const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                          const existing = resultPublications.find((p) => p.id === pubId);
                          const effSettings =
                            resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                            createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                          const built = createPublishedResultVersion({
                            existing,
                            school: schoolAdminOwnSchool,
                            exam: ex,
                            settings: effSettings,
                            actorName: schoolAdminOwnSchool.headTeacher || 'School Admin',
                            actorRole: 'school_admin',
                            revisionReason,
                          });
                          if (!built.ok || !built.record || !built.version) {
                            showToast(b(built.errorBn || 'প্রকাশ ব্যর্থ হয়েছে', built.errorEn || 'Publication failed', lang));
                            return;
                          }
                          const nextRec = built.record;
                          const nextVer = built.version;
                          setResultPublications((prev) => [...prev.filter((p) => p.id !== pubId), nextRec]);
                          handleToggleExamStatus(examId, 'published', revisionReason || 'Published via Result Control Center');
                          if (effSettings.publishAnnouncement) {
                            const announce = buildResultAnnouncementPayloads({
                              school: schoolAdminOwnSchool,
                              exam: ex,
                              publication: nextRec,
                              settings: effSettings,
                              actorName: schoolAdminOwnSchool.headTeacher || 'School Admin',
                              baseUrl: typeof window !== 'undefined' ? window.location.origin : '',
                            });
                            setNotices((prev) => [announce.notice, ...prev]);
                            setNotifications((prev) => [...announce.notifications, ...prev]);
                            void syncNoticeToFirestore(announce.notice);
                          }
                          setResultAuditLogs((prev) => [
                            {
                              id: `raud-pub-${Date.now()}`,
                              schoolId: schoolAdminOwnSchool.id,
                              examId: ex.id,
                              className: ex.className,
                              subjectEn: 'ALL',
                              actorName: schoolAdminOwnSchool.headTeacher || 'School Admin',
                              actorRole: 'school_admin',
                              action: 'published',
                              timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
                              note: `Published v${nextRec.currentVersion} (${nextRec.currentVerificationId}): ${revisionReason || 'Initial publication'}`,
                            },
                            ...prev,
                          ]);
                          void syncResultPublicationToFirestore(nextRec, {
                            publicPortalEnabled: effSettings.publicPortalEnabled,
                            showMeritList: effSettings.showMeritList,
                          }).then(async (pubRes) => {
                            if (!pubRes.ok) {
                              showToast(b(`Firestore প্রকাশ সিঙ্ক ব্যর্থ: ${pubRes.error ?? ''}`, `Firestore publish sync failed: ${pubRes.error ?? ''}`, lang));
                              return;
                            }
                            const verRes = await syncResultVersionToFirestore(
                              pubId,
                              schoolAdminOwnSchool.id,
                              ex.id,
                              {
                                versionNumber: nextVer.versionNumber,
                                verificationId: nextVer.verificationId,
                                status: nextVer.status === 'republished' ? 'republished' : 'published',
                                revisionReason: nextVer.revisionReason,
                                publishedBy: nextVer.publishedBy,
                                publishedAt: nextVer.publishedAt,
                                changedCount: nextVer.changedCount,
                                entries: nextVer.entries as unknown as Array<Record<string, unknown>>,
                              }
                            );
                            if (!verRes.ok) {
                              showToast(b(`ভার্সন আর্কাইভ সিঙ্ক ব্যর্থ: ${verRes.error ?? ''}`, `Version archive sync failed: ${verRes.error ?? ''}`, lang));
                            }
                          });
                          if (!effSettings.publicPortalEnabled) {
                            void authorizedApiFetch(`/api/public-results/${encodeURIComponent(pubId)}`, {
                              method: 'DELETE',
                            }).catch(() => {});
                          } else {
                            const examStudentIds = Array.from(new Set(ex.entries.map((e) => e.studentId)));
                            const publicRecords = examStudentIds
                              .map((sid) => {
                                const stu = schoolAdminStudents.find((s) => s.id === sid);
                                if (!stu) return null;
                                const ms = buildStudentDigitalMarksheet({
                                  school: schoolAdminOwnSchool,
                                  exam: ex,
                                  student: stu,
                                  allStudents: schoolAdminStudents,
                                  publication: nextRec,
                                  settings: effSettings,
                                  gradingRules,
                                  originUrl: typeof window !== 'undefined' ? window.location.origin : '',
                                });
                                if (!ms) return null;
                                return {
                                  verificationId: ms.verificationId,
                                  studentNameBn: ms.studentNameBn,
                                  studentNameEn: ms.studentNameEn,
                                  className: ms.className,
                                  section: ms.section,
                                  roll: ms.roll,
                                  subjects: ms.subjects.map((sub) => ({
                                    subjectEn: sub.subjectEn,
                                    subjectBn: sub.subjectBn,
                                    obtained: sub.obtained,
                                    fullMarks: sub.fullMarks,
                                    passMarks: sub.passMarks,
                                    letterGrade: sub.letterGrade,
                                    gpa: sub.gpa,
                                    passed: sub.passed,
                                    absent: sub.absent,
                                    markStatus: sub.markStatus,
                                    written: sub.written,
                                    mcq: sub.mcq,
                                    oral: sub.oral,
                                    continuous: sub.continuous,
                                  })),
                                  totalObtained: ms.totalObtained,
                                  totalFull: ms.totalFull,
                                  percentage: ms.percentage,
                                  gpa: ms.gpa,
                                  letterGrade: ms.letterGrade,
                                  passed: ms.passed,
                                  anyAbsent: ms.anyAbsent,
                                  position: ms.position,
                                };
                              })
                              .filter((item): item is NonNullable<typeof item> => Boolean(item));
                            void authorizedApiFetch('/api/public-results/sync', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                publicationId: pubId,
                                schoolId: schoolAdminOwnSchool.id,
                                schoolCode: schoolAdminOwnSchool.code,
                                schoolNameBn: schoolAdminOwnSchool.nameBn,
                                schoolNameEn: schoolAdminOwnSchool.nameEn,
                                schoolLogoUrl: schoolAdminOwnSchool.logoUrl,
                                schoolAddress: schoolAdminOwnSchool.fullAddress,
                                schoolEiin: schoolAdminOwnSchool.eiin,
                                examId: ex.id,
                                examTitleBn: ex.titleBn,
                                examTitleEn: ex.titleEn,
                                academicYear: nextRec.academicYear,
                                className: ex.className,
                                versionNumber: nextRec.currentVersion,
                                publishedAt: nextRec.publishedAt,
                                showMeritList: effSettings.showMeritList,
                                headTeacherLabelBn: effSettings.headTeacherLabelBn,
                                headTeacherLabelEn: effSettings.headTeacherLabelEn,
                                classTeacherLabelBn: effSettings.classTeacherLabelBn,
                                classTeacherLabelEn: effSettings.classTeacherLabelEn,
                                publicPortalEnabled: true,
                                status: nextRec.status === 'republished' ? 'republished' : 'published',
                                records: publicRecords,
                              }),
                            })
                              .then((resp) => {
                                if (!resp.ok) {
                                  showToast(b('পাবলিক রেজাল্ট সার্ভার সিঙ্ক সম্পন্ন হয়নি।', 'Public result server sync did not succeed.', lang));
                                }
                              })
                              .catch(() => {
                                showToast(b('পাবলিক রেজাল্ট সার্ভারে সংযোগ করা যায়নি।', 'Could not reach public result server.', lang));
                              });
                          }
                        }}
                        onUnpublishResult={(examId, reason) => {
                          const pubId = buildResultPublicationId(schoolAdminOwnSchool.id, examId);
                          const nowIso = new Date().toISOString();
                          const effSettings =
                            resultSettingsBySchool[schoolAdminOwnSchool.id] ??
                            createDefaultResultPublicationSettings(schoolAdminOwnSchool.id);
                          const target = resultPublications.find((p) => p.id === pubId);
                          if (target) {
                            const updated: ResultPublicationRecord = {
                              ...target,
                              status: 'unpublished',
                              unpublishedAt: nowIso,
                              unpublishedBy: schoolAdminOwnSchool.headTeacher || 'School Admin',
                              updatedAt: nowIso,
                            };
                            setResultPublications((prev) => prev.map((p) => (p.id === pubId ? updated : p)));
                            void syncResultPublicationToFirestore(updated, {
                              publicPortalEnabled: false,
                              showMeritList: effSettings.showMeritList,
                            }).then((res) => {
                              if (!res.ok) {
                                showToast(b(`প্রত্যাহার ক্লাউড সিঙ্ক ব্যর্থ: ${res.error ?? ''}`, `Unpublish cloud sync failed: ${res.error ?? ''}`, lang));
                              }
                            });
                          }
                          void authorizedApiFetch(`/api/public-results/${encodeURIComponent(pubId)}`, {
                            method: 'DELETE',
                          }).catch(() => {});
                          handleToggleExamStatus(examId, 'held', reason || 'Unpublished from Result Control Center');
                        }}
                        onOpenPublicPortal={() => {
                          setVerifyResultQueryId('');
                          setPublicResultPortalOpen(true);
                        }}
                      />
                    )
                  : undefined
              }
              onAddNotice={(n) => {
                const prevNotices = notices;
                setNotices((prev) => [n, ...prev]);
                void persistMutation({
                  collection: 'notices',
                  action: 'upsert',
                  item: n as unknown as Record<string, unknown>,
                  schoolId: n.schoolId,
                  firestoreSync: () => syncNoticeToFirestore(n),
                  successToast: b('নোটিশ ও SMS পাঠানো হয়েছে।', 'Notice & SMS dispatched.', lang),
                  onRollback: () => setNotices(prevNotices),
                });
              }}
              onPromoteAllEligible={() => {
                showToast(b('যোগ্য শিক্ষার্থীদের শ্রেণি উন্নয়ন সম্পন্ন হয়েছে।', 'Eligible students promoted.', lang));
              }}
              onApproveTeacher={(teacherId) =>
                handleUpdateTeacherStatus(teacherId, 'active', 'স্কুল অ্যাডমিন কর্তৃক যোগদান অনুমোদিত', 'school_admin')
              }
              onUpdateTeacherStatus={(teacherId, status, reason) =>
                handleUpdateTeacherStatus(teacherId, status, reason, 'school_admin')
              }
              onTransferTeacher={(teacherId, targetSchoolId, reason) =>
                handleTransferTeacher(teacherId, targetSchoolId, reason, 'school_admin')
              }
              onDeleteTeacher={(teacherId, reason) =>
                handleDeleteTeacher(teacherId, reason, 'school_admin')
              }
              registeredParents={registeredParents}
              onUpdateParentStatus={(pid, st, reason) =>
                handleUpdateParentStatus(pid, st, reason, 'school_admin')
              }
              onEditParent={(pid, patch) => handleEditParentInfo(pid, patch, 'school_admin')}
              onVisitParentDashboard={(par) => handleVisitParentDashboard(par, 'school_admin')}
              leaveRequests={leaveRequests}
              messages={messages}
              onUpdateLeaveStatus={(leaveId, nextStatus) => {
                const existing = leaveRequests.find((l) => l.id === leaveId);
                if (!existing) return;
                const updated: LeaveRequestItem = {
                  ...existing,
                  status: nextStatus,
                  updatedAt: new Date().toISOString(),
                };
                setLeaveRequests((prev) => prev.map((l) => (l.id === leaveId ? updated : l)));
                const scopeSchoolId = updated.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
                void persistMutation({
                  collection: 'leaveRequests',
                  action: 'upsert',
                  item: {
                    ...(updated as unknown as Record<string, unknown>),
                    leaveStatusOnly: true,
                  },
                  schoolId: scopeSchoolId,
                  firestoreSync: () => syncStudentLeaveStatusToFirestore(leaveId, nextStatus),
                  successToast: b(
                    nextStatus === 'approved' ? 'ছুটির আবেদন অনুমোদিত হয়েছে।' : 'ছুটির আবেদন প্রত্যাখ্যান করা হয়েছে।',
                    nextStatus === 'approved' ? 'Leave request approved.' : 'Leave request rejected.',
                    lang
                  ),
                  onRollback: () =>
                    setLeaveRequests((prev) => prev.map((l) => (l.id === leaveId ? existing : l))),
                });
              }}
              onReplyGuardianMessage={(studentId, text) => {
                const cleanText = text.trim();
                if (!cleanText) return;
                const stu = students.find((s) => s.id === studentId);
                const scopeSchoolId = stu?.schoolId ?? schoolAdminOwnSchool?.id ?? 'global';
                const schoolObj = schools.find((s) => s.id === scopeSchoolId);
                const newMsg: TeacherMessageItem = {
                  id: `msg-${Date.now()}`,
                  schoolId: scopeSchoolId,
                  studentId,
                  sender: 'teacher',
                  senderName: `${schoolObj?.headTeacher || 'School Admin'} (Admin)`,
                  text: cleanText,
                  time: 'এইমাত্র',
                  createdAt: new Date().toISOString(),
                };
                setMessages((prev) => [...prev, newMsg]);
                void persistMutation({
                  collection: 'messages',
                  action: 'upsert',
                  item: newMsg as unknown as Record<string, unknown>,
                  schoolId: scopeSchoolId,
                  firestoreSync: () => syncGuardianMessageToFirestore(newMsg, scopeSchoolId),
                  successToast: b('অভিভাবকের কাছে উত্তর পাঠানো হয়েছে।', 'Reply sent to guardian.', lang),
                  onRollback: () =>
                    setMessages((prev) => prev.filter((m) => m.id !== newMsg.id)),
                });
              }}
              onRequestReactivation={handleRequestReactivation}
              onVerifyStudent={(id, note) => handleVerifyStudent(id, note, 'verified')}
              onReissueStudentId={(id) => {
                handleReissueStudentId(id);
              }}
              assignments={assignments}
              academicYears={academicYears}
              onCreateAcademicYear={handleCreateAcademicYear}
              onSelectCurrentAcademicYear={handleSelectCurrentAcademicYear}
              onAddTermToYear={handleAddTermToYear}
              calendarEvents={calendarEvents}
              onAddCalendarEvent={handleAddCalendarEvent}
              classSections={classSections}
              onAddClassSection={handleAddClassSection}
              onUpdateClassSection={handleUpdateClassSection}
              onDeleteClassSection={handleDeleteClassSection}
              subjects={academicSubjects}
              onAddSubject={handleAddSubject}
              onUpdateSubject={handleUpdateAcademicSubject}
              onDeleteSubject={handleDeleteAcademicSubject}
              teacherAssignments={teacherAssignments}
              onSaveTeacherAssignment={handleSaveTeacherAssignment}
              onReplaceAssignedTeacher={handleReplaceAssignedTeacher}
              onCreateRoutineSlot={handleCreateRoutineSlot}
              onAssignSubstituteTeacher={handleAssignSubstituteTeacher}
              classworks={classworks}
              onCreateClasswork={handleCreateClasswork}
              onUpdateClassworkStudentStatus={handleUpdateClassworkStudentStatus}
              curriculumUnits={curriculumUnits}
              lessonPlans={lessonPlans}
              onAddLessonPlan={handleAddLessonPlan}
              studyMaterials={studyMaterials}
              classTests={classTests}
              questionBank={questionBank}
              examSchedules={examSchedules}
              gradingRules={gradingRules}
              onUpdateGradingRule={handleUpdateGradingRule}
              extraItems={extraAcademicItems}
              dailyLessons={dailyLessons}
              substitutePermissions={substitutePermissions}
              subjectSubmissions={subjectSubmissions}
              resultAuditLogs={resultAuditLogs}
              onReviewSubstitutePermission={handleReviewSubstitutePermission}
              onCancelClassSlot={(slotId, reason, remarks) =>
                handleCancelClassSlot(slotId, reason, remarks, true)
              }
              onRestoreClassSlot={handleRestoreClassSlot}
              onSendDelayedTeacherAlert={handleSendDelayedTeacherAlert}
              onTogglePublishResult={handleTogglePublishResult}
              externalAcademicModule={externalAcademicModule}
              favoriteModules={favoriteModules}
              onToggleFavorite={handleToggleFavoriteModule}
              recentModules={recentModules}
              onRecordRecent={handleRecordRecentModule}
              attendanceHistory={attendanceHistory}
              onRecordAutoScan={handleRecordAutoScan}
              onManualAttendanceMark={handleManualAttendanceMark}
              onNotifyAllAbsentGuardians={handleNotifyAllAbsentGuardians}
              notificationPreferences={notificationPreferences}
              lastLoginIso={lastLoginIso}
              onUpdateNotificationPreferences={setNotificationPreferences}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onTogglePinNotification={handleTogglePinNotification}
              onNavigateFromNotification={handleNavigateFromNotification}
              onResetLastVisitIso={handleResetLastVisitIso}
              onCreateNoticeStructured={handleCreateNoticeStructured}
              onEditNotice={handleEditNotice}
              onTransitionNoticeStatus={handleTransitionNoticeStatus}
              onMarkNoticeRead={handleMarkNoticeRead}
              onCreateLocalExam={handleCreateLocalExam}
              masterRoutines={masterRoutines}
              onUpdateMasterRoutines={handleUpdateMasterRoutines}
              teacherSchoolAssignments={teacherSchoolAssignments}
              onReviewTeacherJoinApplication={handleReviewTeacherJoinApplication}
              onToggleTeacherAssignmentStatus={handleToggleTeacherAssignmentStatus}
              officialDocuments={officialDocuments}
              documentTemplates={documentTemplates}
              onUpdateOfficialDocuments={handlePersistOfficialDocuments}
              examRoutines={examRoutines}
              onUpdateExamRoutines={handlePersistExamRoutines}
              maxNoticeImages={maxNoticeImages}
              onUpdateMaxNoticeImages={setMaxNoticeImages}
              onUpdateNoticeImages={handleUpdateNoticeImages}
              rtdbSyncTick={rtdbSyncTick}
              settingsCenterElement={settingsCenterElement}
              onFinalizeExam={handleFinalizeExam}
              onPublishExam={handlePublishExam}
              dailyOps={dailyOpsList}
              holidays={holidayPlans}
              teacherLeaves={teacherLeaves}
              onChangeDailyOps={handleChangeDailyOpsList}
              onChangeHolidays={handleChangeHolidayPlansList}
              onChangeTeacherLeaves={handleChangeTeacherLeavesList}
              schoolSetup={
                schoolAdminOwnSchool
                  ? schoolSetupConfigs[schoolAdminOwnSchool.id] ??
                    createEmptySchoolSetupConfig(schoolAdminOwnSchool.id)
                  : createEmptySchoolSetupConfig('')
              }
              masterFramework={masterSubjectFramework}
              schoolSubjects={schoolSubjects}
              lockConfigs={subjectLockConfigs}
              teacherPermission={
                schoolAdminOwnSchool ? teacherSubjectPermissions[schoolAdminOwnSchool.id] : undefined
              }
              onSaveSchoolSetup={handleSaveSchoolSetupConfig}
              onChangeSchoolSubjects={handleChangeSchoolSubjectsList}
              onChangeLockConfigs={handleChangeLockConfigsList}
              onChangeTeacherPermission={handleChangeTeacherSubjectPermission}
              promotionHistory={promotionHistory}
              onCommitPromotionOrRelease={handleCommitPromotionOrRelease}
              onRecordEntryExitScan={handleRecordEntryExitScan}
              helpCenterElement={helpCenterElement}
              onShowToast={showToast}
              onAccountDirectoryChanged={handleAccountDirectoryChanged}
              studentEnrollments={studentEnrollments}
              teacherAssignmentHistory={teacherAssignmentHistory}
              benefitPrograms={benefitPrograms}
              beneficiaryRecords={beneficiaryRecords}
              benefitDistributions={benefitDistributions}
              onOpenAdmissionModal={(prefill) => {
                setAdmissionActorRole('school_admin');
                setAdmissionModalPrefill(prefill);
                setTeacherStudentAdmissionOpen(true);
              }}
              onUpdateStudentAndEnrollments={handleUpdateStudentAndEnrollments}
              onPromoteStudentsFromClass={handlePromoteStudentsFromClass}
              onSaveClassSectionRecord={handleSaveClassSectionFull}
              onSaveTeacherAssignmentFull={handleSaveTeacherAssignmentFull}
              onDeleteTeacherSubjectAssignment={handleDeleteTeacherSubjectAssignment}
              onSaveSchoolSubjectRecord={handleSaveSchoolSubjectRecord}
              onArchiveSchoolSubjectRecord={handleArchiveSchoolSubjectRecord}
              onSaveRoutineSlotRecord={handleSaveRoutineSlotRecord}
              onDeleteRoutineSlotRecord={handleDeleteRoutineSlotRecord}
              onMarkClassAttendanceBatch={handleMarkClassAttendanceBatch}
              onCreateClassExamRecord={handleCreateClassExamRecord}
              onUpdateClassExamRecord={handleUpdateClassExamRecord}
              onPublishDailyLessonRecord={handlePublishDailyLessonFull}
              onAddClassLessonPlanRecord={handleAddClassLessonPlanFull}
              onUpdateLessonPlanStatusRecord={handleUpdateLessonPlanStatusFull}
              onSaveBenefitProgram={handleSaveBenefitProgramRecord}
              onSaveBeneficiaryRecord={handleSaveBeneficiaryRecordItem}
              onRecordBenefitDistribution={handleRecordBenefitDistributionSafe}
            />
          )}

          {protectedRole === 'teacher' && (
            <TeacherAcademicWorkspace
              activeTab={protectedTab}
              onSelectTab={setActiveTab}
              lang={lang}
              teacher={activeTeacherRecord}
              allTeachers={
                authenticatedSession?.role === 'teacher'
                  ? activeTeacherRecord
                    ? [activeTeacherRecord]
                    : []
                  : teachers
              }
              onSwitchTeacher={
                authenticatedSession?.role === 'teacher'
                  ? undefined
                  : (id) => {
                      setActiveTeacherPortalId(id);
                      const firstApproved = teacherSchoolAssignments.find(
                        (a) => a.teacherId === id && a.approvalStatus === 'approved' && a.employmentStatus === 'Active'
                      );
                      if (firstApproved) setActiveTeacherSchoolId(firstApproved.schoolId);
                    }
              }
              notifications={notifications}
              routineSlots={teacherRoutineSlots}
              students={teacherScopedStudents}
              registeredParents={registeredParents}
              kioskScans={kioskScans}
              exams={teacherExams}
              assignments={assignments}
              teacherAssignments={teacherAssignments}
              teacherAttendance={teacherAttendance}
              onTeacherCheckInOut={handleTeacherCheckInOut}
              lessonPlans={lessonPlans}
              classworks={classworks}
              onCreateClasswork={handleCreateClasswork}
              onUpdateClassworkStudentStatus={handleUpdateClassworkStudentStatus}
              gradingRules={gradingRules}
              onStartClassSession={handleStartClassSession}
              onUpdateSessionDetails={handleUpdateSessionDetails}
              onCompleteClass={(slotId, lessonTopic, homeworkText) =>
                handleUpdateRoutineSlot(slotId, { status: 'completed', lessonTopic, homeworkText }, true)
              }
              onRequestSubstitute={(slotId, reason) => {
                handleUpdateRoutineSlot(slotId, {
                  status: 'sub_requested',
                  substituteTeacher: `${activeTeacherRecord?.nameBn ?? 'Teacher'} (${reason})`,
                  substituteReason: reason,
                });
                showToast(b('বিকল্প শিক্ষকের অনুরোধ প্রধান শিক্ষকের কাছে পাঠানো হয়েছে।', 'Substitute request sent.', lang));
              }}
              onUpdateAssignedMark={handleUpdateExamMark}
              dailyLessons={dailyLessons}
              substitutePermissions={substitutePermissions}
              subjectSubmissions={subjectSubmissions}
              onGrantSubstitutePermission={handleGrantSubstitutePermission}
              onRevokeSubstitutePermission={(permissionId) =>
                handleReviewSubstitutePermission(permissionId, 'revoke')
              }
              onCancelClassSlot={(slotId, reason, remarks) =>
                handleCancelClassSlot(slotId, reason, remarks, false)
              }
              onPublishDailyLesson={handlePublishDailyLesson}
              onSubmitSubjectMarks={handleSubmitSubjectMarks}
              onRequestResultCorrection={handleRequestResultCorrection}
              notices={notices}
              attendanceHistory={attendanceHistory}
              onRecordAutoScan={handleRecordAutoScan}
              onManualAttendanceMark={handleManualAttendanceMark}
              onNotifyAllAbsentGuardians={handleNotifyAllAbsentGuardians}
              notificationPreferences={notificationPreferences}
              lastLoginIso={lastLoginIso}
              onUpdateNotificationPreferences={setNotificationPreferences}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onTogglePinNotification={handleTogglePinNotification}
              onNavigateFromNotification={handleNavigateFromNotification}
              onResetLastVisitIso={handleResetLastVisitIso}
              onCreateNoticeStructured={handleCreateNoticeStructured}
              onEditNotice={handleEditNotice}
              onTransitionNoticeStatus={handleTransitionNoticeStatus}
              onMarkNoticeRead={handleMarkNoticeRead}
              leaveRequests={leaveRequests}
              messages={messages}
              onUpdateLeaveStatus={(leaveId, nextStatus) => {
                const existing = leaveRequests.find((l) => l.id === leaveId);
                if (!existing) return;
                const updated: LeaveRequestItem = {
                  ...existing,
                  status: nextStatus,
                  updatedAt: new Date().toISOString(),
                };
                setLeaveRequests((prev) => prev.map((l) => (l.id === leaveId ? updated : l)));
                const scopeSchoolId = updated.schoolId ?? teacherActiveSchool?.id ?? 'global';
                void persistMutation({
                  collection: 'leaveRequests',
                  action: 'upsert',
                  item: {
                    ...(updated as unknown as Record<string, unknown>),
                    leaveStatusOnly: true,
                  },
                  schoolId: scopeSchoolId,
                  firestoreSync: () => syncStudentLeaveStatusToFirestore(leaveId, nextStatus),
                  successToast: b(
                    nextStatus === 'approved' ? 'ছুটির আবেদন অনুমোদিত হয়েছে।' : 'ছুটির আবেদন প্রত্যাখ্যান করা হয়েছে।',
                    nextStatus === 'approved' ? 'Leave request approved.' : 'Leave request rejected.',
                    lang
                  ),
                  onRollback: () =>
                    setLeaveRequests((prev) => prev.map((l) => (l.id === leaveId ? existing : l))),
                });
              }}
              onReplyGuardianMessage={(studentId, text) => {
                const cleanText = text.trim();
                if (!cleanText) return;
                const stu = students.find((s) => s.id === studentId);
                const scopeSchoolId = stu?.schoolId ?? teacherActiveSchool?.id ?? 'global';
                const newMsg: TeacherMessageItem = {
                  id: `msg-${Date.now()}`,
                  schoolId: scopeSchoolId,
                  studentId,
                  sender: 'teacher',
                  senderName: `${activeTeacherRecord?.nameBn || 'Class Teacher'} (Teacher)`,
                  text: cleanText,
                  time: 'এইমাত্র',
                  createdAt: new Date().toISOString(),
                };
                setMessages((prev) => [...prev, newMsg]);
                void persistMutation({
                  collection: 'messages',
                  action: 'upsert',
                  item: newMsg as unknown as Record<string, unknown>,
                  schoolId: scopeSchoolId,
                  firestoreSync: () => syncGuardianMessageToFirestore(newMsg, scopeSchoolId),
                  successToast: b('অভিভাবকের কাছে উত্তর পাঠানো হয়েছে।', 'Reply sent to guardian.', lang),
                  onRollback: () =>
                    setMessages((prev) => prev.filter((m) => m.id !== newMsg.id)),
                });
              }}
              onCreateLocalExam={handleCreateLocalExam}
              masterRoutines={masterRoutines}
              schools={schools}
              activeSchool={teacherActiveSchool}
              schoolAssignments={teacherSchoolAssignments}
              activeAssignment={teacherWorkspaceContext.activeAssignment}
              approvedSchoolAssignments={teacherWorkspaceContext.approvedSchools}
              onSwitchSchool={(sid) => {
                setActiveTeacherSchoolId(sid);
                showToast(b('সক্রিয় বিদ্যালয় পরিবর্তন করা হয়েছে।', 'Active school switched.', lang));
              }}
              onApplyJoinSchool={handleApplyJoinSchool}
              onLeaveSchool={(assignmentId) =>
                handleToggleTeacherAssignmentStatus(assignmentId, 'Inactive')
              }
              onUpdatePartB={handleUpdateTeacherPartB}
              onOpenAddStudent6Part={() => {
                setAdmissionActorRole('teacher');
                setTeacherStudentAdmissionOpen(true);
              }}
              officialDocuments={officialDocuments}
              documentTemplates={documentTemplates}
              onUpdateOfficialDocuments={handlePersistOfficialDocuments}
              examRoutines={examRoutines}
              maxNoticeImages={maxNoticeImages}
              onUpdateNoticeImages={handleUpdateNoticeImages}
              onOpenPhotoEditor={() => openProfilePhotoEditorForRole('teacher')}
              rtdbSyncTick={rtdbSyncTick}
              settingsCenterElement={settingsCenterElement}
              subjects={academicSubjects}
              dailyOps={dailyOpsList}
              holidays={holidayPlans}
              teacherLeaves={teacherLeaves}
              onChangeDailyOps={handleChangeDailyOpsList}
              onChangeHolidays={handleChangeHolidayPlansList}
              onChangeTeacherLeaves={handleChangeTeacherLeavesList}
              schoolSetup={
                teacherScopedSchoolId
                  ? schoolSetupConfigs[teacherScopedSchoolId] ??
                    createEmptySchoolSetupConfig(teacherScopedSchoolId)
                  : undefined
              }
              masterFramework={masterSubjectFramework}
              schoolSubjects={schoolSubjects}
              lockConfigs={subjectLockConfigs}
              teacherPermission={
                teacherScopedSchoolId ? teacherSubjectPermissions[teacherScopedSchoolId] : undefined
              }
              onSaveSchoolSetup={handleSaveSchoolSetupConfig}
              onChangeSchoolSubjects={handleChangeSchoolSubjectsList}
              onChangeLockConfigs={handleChangeLockConfigsList}
              onChangeTeacherPermission={handleChangeTeacherSubjectPermission}
              promotionHistory={promotionHistory}
              onCommitPromotionOrRelease={handleCommitPromotionOrRelease}
              onRecordEntryExitScan={handleRecordEntryExitScan}
              helpCenterElement={helpCenterElement}
              academicYears={academicYears}
              studentEnrollments={studentEnrollments}
              teacherAssignmentHistory={teacherAssignmentHistory}
              classSections={classSections}
              benefitPrograms={benefitPrograms}
              beneficiaryRecords={beneficiaryRecords}
              benefitDistributions={benefitDistributions}
              onOpenAdmissionModal={(prefill) => {
                setAdmissionActorRole('teacher');
                setAdmissionModalPrefill(prefill);
                setTeacherStudentAdmissionOpen(true);
              }}
              onUpdateStudentAndEnrollments={handleUpdateStudentAndEnrollments}
              onMarkClassAttendanceBatch={handleMarkClassAttendanceBatch}
              onCreateClassExamRecord={handleCreateClassExamRecord}
              onUpdateClassExamRecord={handleUpdateClassExamRecord}
              onPublishDailyLessonRecord={handlePublishDailyLessonFull}
              onAddClassLessonPlanRecord={handleAddClassLessonPlanFull}
              onUpdateLessonPlanStatusRecord={handleUpdateLessonPlanStatusFull}
              onCreateNoticeRecord={(n) => {
                const prevNotices = notices;
                setNotices((prev) => [n, ...prev]);
                void persistMutation({
                  collection: 'notices',
                  action: 'upsert',
                  item: n as unknown as Record<string, unknown>,
                  schoolId: n.schoolId,
                  firestoreSync: () => syncNoticeToFirestore(n),
                  successToast: b('শ্রেণি নোটিশ পাঠানো হয়েছে।', 'Class notice published.', lang),
                  onRollback: () => setNotices(prevNotices),
                });
              }}
            />
          )}

          {protectedRole === 'guardian' && (
            <GuardianViews
              activeTab={protectedTab}
              onSelectTab={setActiveTab}
              lang={lang}
              child={activeGuardianChild}
              allChildren={guardianChildren}
              onSelectChild={(id) => setSelectedChildId(id)}
              guardianName={activeParentRecord?.name || guardianProfile.displayName || 'Parent'}
              guardianUsername={activeParentRecord?.username}
              guardianUniqueId={activeParentRecord?.uniqueIdCode}
              assignments={assignments}
              onToggleAssignmentSubmit={(asgId) => {
                const existing = assignments.find((a) => a.id === asgId);
                if (!existing) return;
                const nextStatus: 'pending' | 'submitted' =
                  existing.status === 'submitted' ? 'pending' : 'submitted';
                const updated: AssignmentItem = { ...existing, status: nextStatus };
                setAssignments((prev) => prev.map((a) => (a.id === asgId ? updated : a)));
                const scopeSchoolId = updated.schoolId ?? activeGuardianChild?.schoolId ?? 'global';
                void persistMutation({
                  collection: 'assignments',
                  action: 'upsert',
                  item: {
                    ...(updated as unknown as Record<string, unknown>),
                    homeworkStatusOnly: true,
                  },
                  schoolId: scopeSchoolId,
                  firestoreSync: () => syncHomeworkStatusToFirestore(updated.id, nextStatus),
                  successToast: b(
                    nextStatus === 'submitted'
                      ? 'বাড়ির কাজ সম্পন্ন হিসেবে সংরক্ষিত হয়েছে।'
                      : 'বাড়ির কাজ পুনরায় অপেক্ষমাণ রাখা হয়েছে।',
                    nextStatus === 'submitted'
                      ? 'Homework marked done & saved.'
                      : 'Homework marked pending.',
                    lang
                  ),
                  onRollback: () =>
                    setAssignments((prev) => prev.map((a) => (a.id === asgId ? existing : a))),
                });
              }}
              routineSlots={guardianRoutineSlots}
              exams={guardianExams}
              fees={fees}
              notices={notices}
              parentResultPortalElement={
                <ParentResultPortalPanel
                  lang={lang}
                  linkedChildren={guardianChildren}
                  activeChildId={activeGuardianChild?.id ?? ''}
                  onSelectChild={(id) => setSelectedChildId(id)}
                  allStudents={students}
                  schools={schools}
                  exams={exams}
                  publications={resultPublications}
                  settingsBySchool={resultSettingsBySchool}
                  gradingRules={gradingRules}
                />
              }
              leaveRequests={leaveRequests}
              onSubmitLeaveRequest={(req) => {
                const scopeSchoolId = activeGuardianChild?.schoolId ?? 'global';
                const newLeave: LeaveRequestItem = {
                  ...req,
                  id: `lv-${Date.now()}`,
                  schoolId: scopeSchoolId,
                  status: 'pending',
                  createdAt: new Date().toISOString(),
                };
                setLeaveRequests((prev) => [newLeave, ...prev]);
                void persistMutation({
                  collection: 'leaveRequests',
                  action: 'upsert',
                  item: newLeave as unknown as Record<string, unknown>,
                  schoolId: scopeSchoolId,
                  firestoreSync: () => syncStudentLeaveRequestToFirestore(newLeave, scopeSchoolId),
                  successToast: b(
                    'ছুটির আবেদন ক্লাউড ডাটাবেজে সংরক্ষিত ও শ্রেণি শিক্ষকের কাছে পাঠানো হয়েছে।',
                    'Leave request saved & sent to class teacher.',
                    lang
                  ),
                  onRollback: () =>
                    setLeaveRequests((prev) => prev.filter((item) => item.id !== newLeave.id)),
                });
              }}
              messages={messages}
              onSendMessage={(text) => {
                if (!activeGuardianChild) return;
                const cleanText = text.trim();
                if (!cleanText) return;
                const scopeSchoolId = activeGuardianChild.schoolId ?? 'global';
                const newMsg: TeacherMessageItem = {
                  id: `msg-${Date.now()}`,
                  schoolId: scopeSchoolId,
                  studentId: activeGuardianChild.id,
                  sender: 'guardian',
                  senderName: `${activeParentRecord?.name || guardianProfile.displayName || 'Parent'} (Parent)`,
                  text: cleanText,
                  time: 'এইমাত্র',
                  createdAt: new Date().toISOString(),
                };
                setMessages((prev) => [...prev, newMsg]);
                void persistMutation({
                  collection: 'messages',
                  action: 'upsert',
                  item: newMsg as unknown as Record<string, unknown>,
                  schoolId: scopeSchoolId,
                  firestoreSync: () => syncGuardianMessageToFirestore(newMsg, scopeSchoolId),
                  successToast: b(
                    'বার্তাটি ক্লাউড ডাটাবেজে সংরক্ষিত ও শিক্ষকের কাছে পাঠানো হয়েছে।',
                    'Message saved & sent to teacher.',
                    lang
                  ),
                  onRollback: () =>
                    setMessages((prev) => prev.filter((item) => item.id !== newMsg.id)),
                });
              }}
              onLinkChildByCode={handleLinkChildByCode}
              school={
                activeGuardianChild
                  ? schools.find((s) => s.id === activeGuardianChild.schoolId) ?? schools[0]
                  : schools[0]
              }
              schoolDailyOps={dailyOpsList}
              holidayPlans={holidayPlans}
              classworks={classworks}
              curriculumUnits={curriculumUnits}
              studyMaterials={studyMaterials}
              gradingRules={gradingRules}
              dailyLessons={dailyLessons}
              notifications={notifications}
              notificationPreferences={notificationPreferences}
              lastLoginIso={lastLoginIso}
              attendanceHistory={attendanceHistory}
              onUpdateNotificationPreferences={setNotificationPreferences}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onTogglePinNotification={handleTogglePinNotification}
              onNavigateFromNotification={handleNavigateFromNotification}
              onResetLastVisitIso={handleResetLastVisitIso}
              onMarkNoticeRead={handleMarkNoticeRead}
              masterRoutines={masterRoutines}
              examRoutines={examRoutines}
              officialDocuments={officialDocuments}
              documentTemplates={documentTemplates}
              teachers={teachers}
              guardianPhotoUrl={resolveGenderAwareAvatar({
                photoUrl: activeParentRecord?.photoUrl ?? guardianPhotoUrl,
                gender: activeParentRecord?.gender,
                role: 'guardian',
              })}
              onOpenPhotoEditor={() => openProfilePhotoEditorForRole('guardian')}
              rtdbSyncTick={rtdbSyncTick}
              settingsCenterElement={settingsCenterElement}
              helpCenterElement={helpCenterElement}
              teacherAssignments={teacherAssignments}
              schoolSubjects={schoolSubjects}
              academicSubjects={academicSubjects}
            />
          )}
                  </Suspense>
        </main>
      </div>

      <BottomNavBar
        role={protectedRole}
        activeTab={protectedTab}
        lang={lang}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setCentralNavVersion((v) => v + 1);
        }}
        unreadAlertsCount={notifications.filter((n) => !n.read && n.roleTarget === protectedRole).length}
        showUpdateBadge={appUpdate.updateAvailable}
      />
        </>
      ) : !welcomeSplashDone ? (
        <WelcomeSplash
          lang={lang}
          autoAdvanceMs={1100}
          onContinue={() => {
            setWelcomeSplashDone(true);
            try {
              window.sessionStorage.setItem('psms_welcome_seen', '1');
            } catch {
              // ignore storage restriction
            }
          }}
        />
      ) : (
        <PortalLandingHub
          open={true}
          lang={lang}
          theme={theme}
          schools={schools}
          teachers={teachers}
          students={students}
          requests={requests}
          onToggleLang={handleToggleLangPersistent}
          onToggleTheme={handleToggleThemePersistent}
          onOpenPublicResultPortal={() => {
            setVerifyResultQueryId('');
            setPublicResultPortalOpen(true);
          }}
          onUnifiedLoginSubmit={handleUnifiedLoginSubmit}
          onChangePasswordSubmit={handleChangePasswordSubmit}
          onForgotPasswordSubmit={handleForgotPasswordSubmit}
          onActivateLegacyAccount={async ({ identifier, email, password }) => {
            const cleanId = identifier.trim().toLowerCase();
            const cleanEmail = email.trim().toLowerCase();
            if (!cleanEmail || !cleanEmail.includes('@') || password.length < 6) {
              return {
                ok: false,
                message: b(
                  'বৈধ Gmail এবং অন্তত ৬ অক্ষরের পাসওয়ার্ড দিন।',
                  'Enter a valid Gmail and a password of at least 6 characters.',
                  lang
                ),
              };
            }

            const matchedSchool = schools.find(
              (s) =>
                (cleanId &&
                  (s.code.toLowerCase() === cleanId ||
                    s.id.toLowerCase() === cleanId ||
                    s.adminUsername.toLowerCase() === cleanId ||
                    (s.email || '').trim().toLowerCase() === cleanId)) ||
                (s.email || '').trim().toLowerCase() === cleanEmail
            );
            const matchedTeacher = teachers.find(
              (t) =>
                (cleanId &&
                  (t.teacherCode.toLowerCase() === cleanId ||
                    t.id.toLowerCase() === cleanId ||
                    (t.username || '').trim().toLowerCase() === cleanId ||
                    (t.email || '').trim().toLowerCase() === cleanId)) ||
                (t.email || '').trim().toLowerCase() === cleanEmail
            );
            const matchedParent = registeredParents.find(
              (p) =>
                (cleanId &&
                  (p.uniqueIdCode.toLowerCase() === cleanId ||
                    p.id.toLowerCase() === cleanId ||
                    p.username.toLowerCase() === cleanId ||
                    p.mobile.toLowerCase() === cleanId ||
                    (p.email || '').trim().toLowerCase() === cleanId)) ||
                (p.email || '').trim().toLowerCase() === cleanEmail
            );

            const targetMeta = matchedSchool
              ? {
                  requestedRole: 'school_admin' as const,
                  displayName: matchedSchool.headTeacher || matchedSchool.nameEn || matchedSchool.nameBn,
                  phone: matchedSchool.mobile,
                  username: matchedSchool.adminUsername,
                  uniqueIdCode: matchedSchool.code,
                  schoolId: matchedSchool.id,
                  approved: matchedSchool.status === 'active' || matchedSchool.status === 'approved',
                }
              : matchedTeacher
                ? {
                    requestedRole: 'teacher' as const,
                    displayName: matchedTeacher.nameEn || matchedTeacher.nameBn,
                    phone: matchedTeacher.mobile,
                    username: matchedTeacher.username || matchedTeacher.teacherCode,
                    uniqueIdCode: matchedTeacher.teacherCode,
                    schoolId: matchedTeacher.schoolId,
                    teacherId: matchedTeacher.id,
                    approved: matchedTeacher.status === 'active',
                  }
                : matchedParent
                  ? {
                      requestedRole: 'guardian' as const,
                      displayName: matchedParent.name,
                      phone: matchedParent.mobile,
                      username: matchedParent.username,
                      uniqueIdCode: matchedParent.uniqueIdCode,
                      parentId: matchedParent.id,
                      approved: matchedParent.verificationStatus === 'verified',
                    }
                  : null;

            const effectiveMeta = targetMeta ?? {
              requestedRole: 'teacher' as const,
              displayName: cleanEmail.split('@')[0] || 'Portal User',
              phone: undefined,
              username: cleanId || undefined,
              uniqueIdCode: undefined,
              schoolId: undefined,
              teacherId: undefined,
              parentId: undefined,
              approved: false,
            };

            const actRes = await activateLegacyPortalAccount({
              email: cleanEmail,
              password,
              displayName: effectiveMeta.displayName,
              requestedRole: effectiveMeta.requestedRole,
              phone: effectiveMeta.phone,
              username: effectiveMeta.username,
              uniqueIdCode: effectiveMeta.uniqueIdCode,
              schoolId: effectiveMeta.schoolId,
              teacherId: effectiveMeta.teacherId,
              parentId: effectiveMeta.parentId,
              entityApprovedAlready: effectiveMeta.approved,
            });
            if (!actRes.ok || !actRes.uid) {
              return {
                ok: false,
                message: mapFirebaseAuthErrorMessage(
                  { code: actRes.errorCode, message: actRes.errorMessage },
                  lang
                ),
              };
            }

            if (actRes.idToken) {
              await fetch(resolveApiUrl('/api/portal/activate-legacy'), {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${actRes.idToken}`,
                },
                body: JSON.stringify({ identifier: identifier.trim(), email: cleanEmail }),
              }).catch(() => null);
            }

            if (matchedSchool) {
              const linkedSchool: SchoolRecord = {
                ...matchedSchool,
                ownerUid: actRes.uid,
                email: matchedSchool.email || cleanEmail,
              };
              setSchools((prev) =>
                prev.map((s) => (s.id === matchedSchool.id ? linkedSchool : s))
              );
              syncSchoolAndNotifyFailure(linkedSchool);
            } else if (matchedTeacher) {
              const linkedTeacher: TeacherRecord = {
                ...matchedTeacher,
                ownerUid: actRes.uid,
                email: matchedTeacher.email || cleanEmail,
              };
              setTeachers((prev) =>
                prev.map((t) => (t.id === matchedTeacher.id ? linkedTeacher : t))
              );
              void persistMutation({
                collection: 'teachers',
                action: 'upsert',
                item: linkedTeacher as unknown as Record<string, unknown>,
                schoolId: linkedTeacher.schoolId,
                firestoreSync: () => syncTeacherToFirestore(linkedTeacher),
              });
            } else if (matchedParent) {
              const linkedParent: ParentAccountRecord = {
                ...matchedParent,
                ownerUid: actRes.uid,
                email: matchedParent.email || cleanEmail,
              };
              const linkedChild = students.find((st) => linkedParent.linkedChildIds.includes(st.id));
              setRegisteredParents((prev) =>
                prev.map((p) => (p.id === matchedParent.id ? linkedParent : p))
              );
              void persistMutation({
                collection: 'parents',
                action: 'upsert',
                item: linkedParent as unknown as Record<string, unknown>,
                schoolId: linkedChild?.schoolId || 'global',
                firestoreSync: () => syncParentToFirestore(linkedParent, linkedChild?.schoolId),
              });
            }

            if (actRes.alreadyVerified) {
              return {
                ok: true,
                message: b(
                  `অ্যাকাউন্ট Firebase Auth-এ যুক্ত হয়েছে (UID: ${actRes.uid.slice(0, 8)}…) এবং Gmail যাচাইকৃত। অ্যাডমিন অনুমোদনের পর সরাসরি Gmail ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।`,
                  `Account linked to Firebase Auth (UID: ${actRes.uid.slice(0, 8)}…) with verified Gmail. Once Admin approves, sign in with your Gmail & password.`,
                  lang
                ),
              };
            }
            if (actRes.verificationEmailSent) {
              return {
                ok: true,
                message: b(
                  `Firebase Auth তৈরি হয়েছে এবং ${cleanEmail}-এ Gmail ভেরিফিকেশন লিংক পাঠানো হয়েছে। ইনবক্স/Spam থেকে লিংকে ক্লিক করে যাচাই করুন।`,
                  `Firebase Auth account linked and verification link sent to ${cleanEmail}. Check your Inbox/Spam folder.`,
                  lang
                ),
              };
            }
            return {
              ok: true,
              message: b(
                `Firebase Auth তৈরি হয়েছে, তবে ইমেইল পাঠাতে সমস্যা হয়েছে (${actRes.verificationErrorMessage || 'Auth config'})। "Verify" ট্যাব থেকে পুনরায় চেষ্টা করুন।`,
                `Firebase Auth linked, but sending verification email failed (${actRes.verificationErrorMessage || 'Auth config'}). Retry from Verify tab.`,
                lang
              ),
            };
          }}
          onOpenSchoolRegistration={() => setSchoolRegModal({ open: true, mode: 'ONLINE' })}
          onOpenTeacherRegistration={() => setPublicTeacherRegOpen(true)}
          onOpenParentRegistration={() => setParentRegModalOpen(true)}
          onOpenStatusTracker={() => setStatusTrackerOpen(true)}
          onOpenContactAdmin={() => setContactAdminModalOpen(true)}
          onOpenAppDownloadAndShare={() => setAppDownloadShareModalOpen(true)}
          onGoogleSignIn={handleGoogleSignIn}
          onOpenEmailAuth={(initialTab = 'signin') => {
            setEmailAuthPrefill('');
            setEmailAuthInitialTab(initialTab);
            setEmailAuthModalOpen(true);
          }}
          googleSigningIn={googleSigningIn}
          authNotice={authNotice}
          authError={authError}
        />
      )}

      <FirebaseEmailAuthModal
        open={emailAuthModalOpen}
        lang={lang}
        initialTab={emailAuthInitialTab}
        initialEmail={emailAuthPrefill}
        onClose={() => setEmailAuthModalOpen(false)}
        onLifecycleRecoveryGate={(gate) => setLifecycleGate(gate)}
        onAuthSuccess={(session) => {
          persistPortalSession(session);
          applyVerifiedSession(session);
          setAuthError(null);
          setAuthNotice(null);
          void recordFirebaseAuditEvent({
            role: session.role,
            what: 'Firebase Email/Password Auth Verified',
            targetName: session.email || session.displayName,
            schoolId: session.schoolId,
          });
          showToast(
            b(
              'ভেরিফায়েড অ্যাকাউন্ট দিয়ে নিরাপদ লগইন সম্পন্ন হয়েছে।',
              'Signed in via verified account.',
              lang
            )
          );
        }}
        onPendingApprovalNotice={(verifiedEmail) => {
          setAuthStatus('unauthenticated');
          setAuthNotice(
            b(
              `${verifiedEmail} ইমেইল যাচাই হয়েছে। অনুমোদিত ড্যাশবোর্ডে প্রবেশ করতে নিচের পোর্টাল আইডি-পাসওয়ার্ড ব্যবহার করুন অথবা অ্যাডমিনের অনুমোদনের জন্য অপেক্ষা করুন।`,
              `${verifiedEmail} verified. Please sign in with your portal credentials below or wait for Central Admin role assignment.`,
              lang
            )
          );
        }}
      />

      {/* Modals */}
      <ActionConfirmModal state={confirmState} lang={lang} onClose={() => setConfirmState(null)} />

      {!isProtectedBlocked && (
        <>
          <StudentProfileModal
            student={activeInspectedStudent}
            actorRole={protectedRole ?? role}
            school={schools.find((s) => s.id === activeInspectedStudent?.schoolId)}
            lang={lang}
            onClose={() => setInspectedStudent(null)}
            onPromoteStudent={(stId) => {
              const targetStu = students.find((s) => s.id === stId);
              if (!targetStu) return;
              const updatedStu: StudentRecord = {
                ...targetStu,
                admissionHistory: [...(targetStu.admissionHistory ?? []), '২০২৭: পরবর্তী শ্রেণিতে উন্নীত (Promoted)'],
              };
              setStudents((prev) => prev.map((s) => (s.id === stId ? updatedStu : s)));
              setInspectedStudent(null);
              void persistMutation({
                collection: 'students',
                action: 'upsert',
                item: updatedStu as unknown as Record<string, unknown>,
                schoolId: updatedStu.schoolId,
                firestoreSync: () => syncStudentToFirestore(updatedStu),
                successToast: b('শিক্ষার্থী পরবর্তী শ্রেণিতে উন্নীত হয়েছে।', 'Student promoted.', lang),
                onRollback: () => setStudents((prev) => prev.map((s) => (s.id === stId ? targetStu : s))),
              });
            }}
            onIssueTransferLetter={handleIssueTransferLetter}
            onIssueDigitalIdCard={handleReissueStudentId}
            onEditStudentPhoto={openStudentPhotoEditor}
          />

          {schoolAdminOwnSchool && (
            <AddStudentModal
              open={addStudentOpen}
              lang={lang}
              schoolId={schoolAdminOwnSchool.id}
              schoolNameBn={schoolAdminOwnSchool.nameBn}
              schoolSetup={schoolSetupConfigs[schoolAdminOwnSchool.id]}
              allowedClasses={
                resolveSchoolActiveAdmissionStructure(
                  schoolAdminOwnSchool,
                  schoolSetupConfigs[schoolAdminOwnSchool.id]
                ).classes
              }
              existingStudents={students}
              nextSerial={students.length + 50}
              onClose={() => setAddStudentOpen(false)}
              onAddStudent={handleAddStudent}
            />
          )}

          {(admissionActorRole === 'teacher'
            ? teacherActiveSchool ?? schoolAdminOwnSchool
            : admissionActorRole === 'central_admin'
              ? schoolAdminOwnSchool ?? schools[0]
              : schoolAdminOwnSchool) && (
            <TeacherStudentAdmissionModal
              open={teacherStudentAdmissionOpen}
              lang={lang}
              school={
                (admissionActorRole === 'teacher'
                  ? teacherActiveSchool ?? schoolAdminOwnSchool
                  : admissionActorRole === 'central_admin'
                    ? schoolAdminOwnSchool ?? schools[0]
                    : schoolAdminOwnSchool)!
              }
              schools={schools}
              allowSchoolSelection={admissionActorRole === 'central_admin'}
              schoolSetup={
                schoolSetupConfigs[
                  (admissionActorRole === 'teacher'
                    ? teacherActiveSchool ?? schoolAdminOwnSchool
                    : admissionActorRole === 'central_admin'
                      ? schoolAdminOwnSchool ?? schools[0]
                      : schoolAdminOwnSchool)!.id
                ]
              }
              schoolSetupConfigs={schoolSetupConfigs}
              students={students}
              admittedByTeacherId={
                admissionActorRole === 'teacher' ? activeTeacherRecord?.id : undefined
              }
              admittedByTeacherName={
                admissionActorRole === 'teacher'
                  ? activeTeacherRecord?.nameBn ?? 'Teacher'
                  : admissionActorRole === 'central_admin'
                    ? sanitizeActorDisplayForRole(CENTRAL_ADMIN_CREDENTIALS.displayNameBn, 'school_admin')
                    : schoolAdminOwnSchool?.headTeacher ?? 'School Admin'
              }
              autoActivate={admissionActorRole !== 'teacher'}
              locationDb={locationDb}
              postcodes={locationPostcodes}
              initialClassName={admissionModalPrefill?.className}
              initialSection={admissionModalPrefill?.section}
              initialAcademicYear={admissionModalPrefill?.academicYear}
              onClose={() => {
                setTeacherStudentAdmissionOpen(false);
                setAdmissionModalPrefill(null);
              }}
              onStudentAdmitted={handleAddStudent}
            />
          )}
        </>
      )}

      <SchoolRegistrationModal
        open={schoolRegModal.open}
        mode={schoolRegModal.mode}
        lang={lang}
        locationDb={locationDb}
        postcodes={locationPostcodes}
        existingSchools={schools}
        onClose={() => setSchoolRegModal((p) => ({ ...p, open: false }))}
        onRegisterSchool={handleRegisterSchool}
      />

      {!isProtectedBlocked && (
        <AddAdminModal
          open={addAdminOpen}
          lang={lang}
          onClose={() => setAddAdminOpen(false)}
          onAddAdmin={async (adm, password) => {
            const res = createSubordinateAdmin(adminAccounts, activeCentralAdmin, {
              name: adm.name,
              username: adm.username,
              email: adm.email,
              mobile: adm.mobile,
              accessLevel: adm.accessLevel,
              permissions: adm.permissions ?? ['schools', 'verification'],
            });
            if (!res.ok || !res.created) {
              const errMsg = b(res.errorBn ?? 'অ্যাডমিন যোগ করা যায়নি।', res.errorEn ?? 'Could not add admin.', lang);
              showToast(errMsg);
              return { ok: false, error: errMsg };
            }
            let provisionedUid: string | undefined;
            if (password) {
              const prov = await provisionSubAdminInFirebaseAndFirestore({
                email: adm.email,
                password,
                displayName: adm.name,
                phone: adm.mobile,
                username: adm.username,
                accessLevel: adm.accessLevel,
              });
              if (!prov.ok) {
                const errMsg = mapFirebaseAuthErrorMessage(
                  { code: prov.errorCode, message: prov.errorMessage },
                  lang
                );
                showToast(errMsg);
                return { ok: false, error: errMsg };
              }
              provisionedUid = prov.uid;
            }
            const createdAdmin: AdminAccount = provisionedUid
              ? { ...res.created, id: provisionedUid }
              : res.created;
            const prevAdmins = adminAccounts;
            const nextAccounts = res.accounts.map((a) =>
              a.id === res.created!.id ? createdAdmin : a
            );
            setAdminAccounts(nextAccounts);
            void persistMutation({
              collection: 'adminAccounts',
              action: 'upsert',
              item: createdAdmin as unknown as Record<string, unknown>,
              successToast: b('নতুন Sub-Admin আমন্ত্রণ পাঠানো ও ডাটাবেজে সংরক্ষিত হয়েছে।', 'New Subordinate Admin added and provisioned in Firebase.', lang),
              onRollback: () => setAdminAccounts(prevAdmins),
            });
            appendAuditLog({
              who: `${CENTRAL_ADMIN_CREDENTIALS.displayNameBn} (Central Admin)`,
              role: 'central_admin',
              what: 'নতুন Sub-Admin যুক্ত',
              targetName: `${createdAdmin.name} (${createdAdmin.username})`,
              requestId: createdAdmin.id,
              oldValue: 'Uninvited',
              newValue: createdAdmin.accessLevel,
            });
            return { ok: true };
          }}
        />
      )}

      <AppDownloadAndShareModal
        open={appDownloadShareModalOpen}
        lang={lang}
        onClose={() => setAppDownloadShareModalOpen(false)}
      />

      <ContactAdminModal
        open={contactAdminModalOpen}
        lang={lang}
        role={landingHubOpen ? 'guest' : role}
        defaultSenderName={
          landingHubOpen
            ? ''
            : role === 'school_admin'
              ? schoolAdminOwnSchool?.headTeacher ?? 'School Admin'
              : role === 'teacher'
                ? activeTeacherRecord?.nameBn ?? 'Teacher'
                : role === 'guardian'
                  ? activeParentRecord?.name || guardianProfile.displayName || 'Parent'
                  : 'Central Support'
        }
        schoolId={
          role === 'school_admin'
            ? schoolAdminOwnSchool?.id
            : role === 'teacher'
              ? teacherScopedSchoolId
              : role === 'guardian'
                ? activeGuardianChild?.schoolId
                : undefined
        }
        onClose={() => setContactAdminModalOpen(false)}
        onNavigateToNotices={() => {
          if (authStatus === 'authenticated' && authenticatedSession) {
            setActiveTab('notices');
          } else {
            setContactAdminModalOpen(false);
            showToast(b('নোটিশ দেখতে অনুগ্রহ করে লগইন করুন।', 'Please sign in to view notices.', lang));
          }
        }}
        onSubmitMessage={handleSubmitContactAdminMessage}
      />

      <ApplicationStatusTrackerModal
        open={statusTrackerOpen}
        lang={lang}
        schools={schools}
        requests={requests}
        onClose={() => setStatusTrackerOpen(false)}
        onViewSchoolInWorkspace={(schoolId) => {
          if (!canAccessRoleDashboard(authenticatedSession, 'central_admin')) {
            setStatusTrackerOpen(false);
            setLoginPresetMode('super_admin');
            setLoginModalOpen(true);
            showToast(
              b(
                'স্কুল ওয়ার্কস্পেস দেখতে কেন্দ্রীয় অ্যাডমিন হিসেবে লগইন করুন।',
                'Sign in as Central Admin to inspect school workspace.',
                lang
              )
            );
            return;
          }
          setRole('central_admin');
          setActiveTab('schools');
          setActiveSchoolAdminSchoolId(schoolId);
          setCentralNavVersion((v) => v + 1);
        }}
      />

      <NewTeacherRegistrationModal
        open={publicTeacherRegOpen}
        schools={schools}
        existingTeachers={teachers}
        lang={lang}
        locationDb={locationDb}
        postcodes={locationPostcodes}
        onClose={() => setPublicTeacherRegOpen(false)}
        onRegister={(newTeacher, password) => handleRegisterTeacher(newTeacher, password)}
      />

      <LoginModal
        open={loginModalOpen}
        lang={lang}
        students={students}
        schools={schools}
        teachers={teachers}
        registeredParents={registeredParents}
        passwordOverrides={portalPasswordOverrides}
        initialMode={loginPresetMode}
        onClose={() => setLoginModalOpen(false)}
        onOpenTeacherRegistration={() => setPublicTeacherRegOpen(true)}
        onOpenParentRegistration={() => setParentRegModalOpen(true)}
        onGoogleSignIn={handleGoogleSignIn}
        googleSigningIn={googleSigningIn}
        onSuperAdminFirebaseSignIn={handleSuperAdminFirebaseSignIn}
        onSuperAdminRecheckVerification={handleSuperAdminRecheckVerification}
        onSuperAdminResendVerification={handleSuperAdminResendVerification}
        onOpenFirebaseRecovery={(prefillEmail) => {
          setEmailAuthPrefill(prefillEmail || BOOT_ADMIN_EMAIL);
          setEmailAuthInitialTab('recovery');
          setEmailAuthModalOpen(true);
        }}
        onUnifiedLoginSubmit={handleUnifiedLoginSubmit}
        onLoginSuccess={(targetRole, studentId, schoolId, extra) => {
          if (extra?.linkedStudentIds && extra.linkedStudentIds.length > 0) {
            setLinkedChildIds(extra.linkedStudentIds);
          }
          const resolvedStudentId = studentId ?? extra?.linkedStudentIds?.[0];
          const resolvedTeacherId = extra?.teacherId;
          const resolvedParentId = extra?.parentId;
          if (resolvedParentId) {
            setActiveParentId(resolvedParentId);
          }
          if (resolvedStudentId && targetRole === 'guardian') {
            setSelectedChildId(resolvedStudentId);
          }
          if (targetRole === 'teacher' && resolvedTeacherId) {
            setActiveTeacherPortalId(resolvedTeacherId);
            if (schoolId) setActiveTeacherSchoolId(schoolId);
          }
          if (targetRole === 'school_admin' && schoolId) {
            setActiveSchoolAdminSchoolId(schoolId);
            setAuthenticatedSchoolLockId(schoolId);
          } else if (targetRole === 'central_admin') {
            setAuthenticatedSchoolLockId(null);
          }

          const matchedParent = resolvedParentId
            ? registeredParents.find((p) => p.id === resolvedParentId)
            : undefined;
          const displayName =
            targetRole === 'central_admin'
              ? CENTRAL_ADMIN_CREDENTIALS.displayNameEn
              : targetRole === 'school_admin'
                ? schools.find((s) => s.id === schoolId)?.headTeacher || 'School Admin'
                : targetRole === 'teacher'
                  ? teachers.find((t) => t.id === resolvedTeacherId)?.nameEn || 'Teacher'
                  : matchedParent?.name || 'Parent';

          const nextSession: AuthenticatedSession = {
            uid:
              resolvedParentId ||
              resolvedTeacherId ||
              resolvedStudentId ||
              schoolId ||
              extra?.guardianMobile ||
              `portal-${targetRole}`,
            role: targetRole === 'student' ? 'guardian' : targetRole,
            displayName,
            provider: 'institutional_portal',
            schoolId,
            teacherId: resolvedTeacherId,
            parentId: resolvedParentId,
            studentId: resolvedStudentId,
            guardianMobile: extra?.guardianMobile,
            signedInAtIso: new Date().toISOString(),
          };
          persistPortalSession(nextSession);
          applyVerifiedSession(nextSession);
          showToast(b('পোর্টালে সফলভাবে প্রবেশ করেছেন।', 'Signed in to portal.', lang));
        }}
      />

      <ParentRegistrationModal
        open={parentRegModalOpen}
        onClose={() => setParentRegModalOpen(false)}
        lang={lang}
        schools={schools}
        teachers={teachers}
        admins={authenticatedSession?.role === 'central_admin' ? adminAccounts : []}
        students={students}
        existingParents={registeredParents}
        locationDb={locationDb}
        postcodes={locationPostcodes}
        onRegistered={async (parent, updatedStudents, _autoLogin, rawPassword): Promise<PortalRegistrationOutcome> => {
          const prevParents = registeredParents;
          const prevStudents = students;
          const firstLinked = updatedStudents.find((s) => parent.linkedChildIds.includes(s.id));
          const reqId = `REQ-PAR-${parent.id}`;
          const cleanEmail = (parent.email || '').trim().toLowerCase();
          let assignedOwnerUid = parent.ownerUid;
          let verificationEmailSent: boolean | undefined;
          let verificationErrorMessage: string | undefined;
          let firebaseSaved = false;

          if (parent.email && rawPassword && rawPassword.length >= 6) {
            const atomicRes = await registerPortalAccountAtomic({
              email: parent.email,
              password: rawPassword,
              displayName: parent.name,
              phone: parent.mobile,
              username: parent.username,
              uniqueIdCode: parent.uniqueIdCode,
              requestedRole: 'guardian',
              schoolId: firstLinked?.schoolId || 'global',
              parentId: parent.id,
              entityCollection: 'parents',
              entityDocId: parent.id,
              entityPayload: buildFirestoreParentPayload(
                { ...parent, verificationStatus: 'pending' },
                'pending',
                firstLinked?.schoolId
              ) as unknown as Record<string, unknown>,
              applicationId: reqId,
              applicationPayload: {
                applicationType: 'guardian',
                schoolId: firstLinked?.schoolId || 'global',
                applicantName: parent.name,
                targetEntityId: parent.id,
                details: `${parent.name} (${parent.mobile} • ${parent.email})`,
              },
            });
            if (!atomicRes.ok) {
              const errMsg = mapFirebaseAuthErrorMessage(
                { code: atomicRes.errorCode, message: atomicRes.errorMessage },
                lang
              );
              showToast(errMsg);
              return { ok: false, error: errMsg };
            }
            assignedOwnerUid = atomicRes.uid;
            verificationEmailSent = atomicRes.verificationEmailSent;
            verificationErrorMessage = atomicRes.verificationErrorMessage;
            firebaseSaved = true;
          }

          const pendingParent: ParentAccountRecord = {
            ...parent,
            verificationStatus: 'pending',
            ...(assignedOwnerUid ? { ownerUid: assignedOwnerUid } : {}),
          };

          const buildParentApprovalReq = (saved: ParentAccountRecord): ApprovalRequest => ({
            id: reqId,
            type: 'guardian',
            typeLabelBn: 'নতুন অভিভাবক (Parent) অনুমোদন',
            typeLabelEn: 'New Parent Registration',
            applicantName: saved.name,
            schoolName: firstLinked?.schoolNameBn ?? 'অভিভাবক নিবন্ধন',
            schoolId: firstLinked?.schoolId ?? 'global',
            targetEntityId: saved.id,
            submittedAt: saved.createdAt || new Date().toISOString().slice(0, 10),
            verificationStatus: 'pending',
            status: 'pending',
            priority: 'normal',
            details: `${saved.name} (${saved.mobile}${saved.email ? ` • ${saved.email}` : ''})`,
          });

          setRegisteredParents((prev) => [pendingParent, ...prev]);
          setStudents(updatedStudents);
          setRtdbSyncStatus('syncing');
          setRtdbSyncTick((v) => v + 1);
          try {
            const resp = await authorizedApiFetch('/api/portal/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ entityType: 'guardian', payload: pendingParent }),
            });
            const data = (await resp.json().catch(() => ({}))) as {
              ok?: boolean;
              entity?: ParentAccountRecord;
              portalToken?: string;
              errorBn?: string;
              errorEn?: string;
            };
            if (!resp.ok || !data.ok) {
              if (firebaseSaved && resp.status !== 409) {
                const parentReq = buildParentApprovalReq(pendingParent);
                setRequests((prev) =>
                  prev.some((r) => r.id === parentReq.id) ? prev : [parentReq, ...prev]
                );
                setRtdbSyncStatus('synced');
                setRtdbSyncTick((v) => v + 1);
                showToast(
                  b(
                    'Parent অ্যাকাউন্ট সরাসরি Firebase-এ সংরক্ষিত হয়েছে। Gmail যাচাই ও অ্যাডমিন অনুমোদনের পর লগইন করা যাবে।',
                    'Parent account saved to Firebase. Verify Gmail and await Admin approval before signing in.',
                    lang
                  )
                );
                return {
                  ok: true,
                  verificationEmailSent,
                  verificationErrorMessage,
                  verificationEmail: cleanEmail || undefined,
                };
              }
              setRegisteredParents(prevParents);
              setStudents(prevStudents);
              setRtdbSyncStatus('error');
              setRtdbSyncTick((v) => v + 1);
              const errMsg = b(
                data.errorBn ?? 'অভিভাবক নিবন্ধন সার্ভারে সংরক্ষণ করা যায়নি।',
                data.errorEn ?? 'Parent registration failed on server.',
                lang
              );
              showToast(errMsg);
              return { ok: false, error: errMsg };
            }
            const savedParent = data.entity ? { ...pendingParent, ...data.entity } : pendingParent;
            setRegisteredParents((prev) => prev.map((p) => (p.id === parent.id ? savedParent : p)));
            if (savedParent.verificationStatus !== 'verified') {
              const parentReq = buildParentApprovalReq(savedParent);
              setRequests((prev) =>
                prev.some((r) => r.id === parentReq.id) ? prev : [parentReq, ...prev]
              );
            }
            persistArrayDelta({
              collection: 'students',
              prevList: prevStudents,
              nextList: updatedStudents,
              firestoreSyncItem: (st) => syncStudentToFirestore(st),
            });
            if (auth.currentUser?.emailVerified) {
              await syncParentToFirestore(savedParent);
            }
            setRtdbSyncStatus('synced');
            setRtdbSyncTick((v) => v + 1);
            showToast(
              b(
                'Parent অ্যাকাউন্ট নিবন্ধন ডাটাবেজে সংরক্ষিত হয়েছে। ইমেইল যাচাই ও অ্যাডমিন অনুমোদনের পর লগইন করা যাবে।',
                'Parent account saved. Verify your email and await Admin approval before signing in.',
                lang
              )
            );
            return {
              ok: true,
              verificationEmailSent,
              verificationErrorMessage,
              verificationEmail: cleanEmail || undefined,
            };
          } catch {
            if (firebaseSaved) {
              const parentReq = buildParentApprovalReq(pendingParent);
              setRequests((prev) =>
                prev.some((r) => r.id === parentReq.id) ? prev : [parentReq, ...prev]
              );
              setRtdbSyncStatus('synced');
              setRtdbSyncTick((v) => v + 1);
              showToast(
                b(
                  'Parent অ্যাকাউন্ট সরাসরি Firebase Auth ও Firestore-এ সংরক্ষিত হয়েছে।',
                  'Parent account saved directly to Firebase Auth & Firestore.',
                  lang
                )
              );
              return {
                ok: true,
                verificationEmailSent,
                verificationErrorMessage,
                verificationEmail: cleanEmail || undefined,
              };
            }
            setRegisteredParents(prevParents);
            setStudents(prevStudents);
            setRtdbSyncStatus('error');
            setRtdbSyncTick((v) => v + 1);
            const errMsg = b(
              'ইন্টারনেট বা সার্ভার সংযোগ না থাকায় নিবন্ধন সম্পন্ন হয়নি।',
              'Unable to reach server to complete registration.',
              lang
            );
            showToast(errMsg);
            return { ok: false, error: errMsg };
          }
        }}
      />

      {!isProtectedBlocked && canAccessAccountProfileUniqueIdManager(protectedRole) && currentUserProfileRecord && (
        <UserProfileManagerModal
          open={userProfileModalOpen}
          onClose={() => setUserProfileModalOpen(false)}
          lang={lang}
          currentRole={protectedRole as Role}
          currentProfile={currentUserProfileRecord}
          admins={adminAccounts}
          schools={schools}
          teachers={teachers}
          parents={registeredParents}
          students={students}
          extraProfiles={extraUserProfiles}
          onSaveProfile={handleSaveUserProfile}
        />
      )}

      {!isProtectedBlocked && (
        <>
          {schoolAdminOwnSchool && (
            <CoverGalleryModal
              isOpen={coverGalleryOpen}
              currentCoverUrl={schoolAdminOwnSchool.coverImageUrl}
              schoolNameBn={schoolAdminOwnSchool.nameBn}
              onSelectCover={(url) => handleUpdateSchoolCover(schoolAdminOwnSchool.id, url)}
              onOpenCustomCrop={() => {
                setCoverGalleryOpen(false);
                openBannerCropEditor(schoolAdminOwnSchool);
              }}
              onResetDefault={() =>
                handleUpdateSchoolCover(schoolAdminOwnSchool.id, RECOMMENDED_SCHOOL_COVERS[0].url)
              }
              onClose={() => setCoverGalleryOpen(false)}
            />
          )}

          {cropModalState && (
            <ImageCropModal
              isOpen={cropModalState.open}
              mode={cropModalState.mode}
              titleBn={cropModalState.titleBn}
              currentImageUrl={cropModalState.currentUrl}
              onSave={handleSaveCroppedImage}
              onRemove={handleRemovePhoto}
              onClose={() => setCropModalState(null)}
            />
          )}
        </>
      )}

      {!isProtectedBlocked && authenticatedSession && protectedRole && onboardingProgress && (
        <>
          <FirstLoginWelcomeModal
            open={welcomeGuideOpen && !tourActive}
            userName={authenticatedSession.displayName}
            role={protectedRole}
            lang={lang}
            hideFutureIntroduction={onboardingProgress.hideFutureIntroduction}
            onToggleHideFuture={(nextHide) =>
              persistOnboardingState(setHideFutureIntroduction(onboardingProgress, nextHide))
            }
            onStartTutorial={() => {
              const started = resumeTutorial({
                ...onboardingProgress,
                tutorialSkipped: false,
              });
              persistOnboardingState(started);
              setWelcomeGuideOpen(false);
              setTourActive(true);
            }}
            onSkipTutorial={() => {
              const skipped = skipTutorial(
                onboardingProgress,
                onboardingProgress.hideFutureIntroduction
              );
              persistOnboardingState(skipped);
              setWelcomeGuideOpen(false);
            }}
          />

          <InteractiveGuidedTourOverlay
            open={tourActive}
            role={protectedRole}
            lang={lang}
            currentStepIndex={onboardingProgress.currentTutorialStep}
            onSelectTab={(targetTab) => {
              setActiveTab(targetTab);
              setCentralNavVersion((v) => v + 1);
            }}
            onNext={() => {
              const next = advanceTutorialStep(onboardingProgress);
              persistOnboardingState(next);
              if (next.onboardingCompleted) {
                setTourActive(false);
                showToast(
                  b(
                    'অভিনন্দন! ড্যাশবোর্ড টিউটোরিয়াল সম্পন্ন হয়েছে।',
                    'Tutorial completed! You can replay anytime in Settings -> Help Center.',
                    lang
                  )
                );
              }
            }}
            onPrev={() => {
              const prev = previousTutorialStep(onboardingProgress);
              persistOnboardingState(prev);
            }}
            onSkip={() => {
              const skipped = skipTutorial(onboardingProgress, false);
              persistOnboardingState(skipped);
              setTourActive(false);
            }}
            onFinish={() => {
              const done = completeTutorial(onboardingProgress);
              persistOnboardingState(done);
              setTourActive(false);
              showToast(
                b(
                  'অভিনন্দন! গাইডেড টিউটোরিয়াল সম্পন্ন হয়েছে।',
                  'Guided tutorial completed! Replay anytime from Help Center.',
                  lang
                )
              );
            }}
          />
        </>
      )}

      <AccountRecoveryLifecycleModal
        gate={lifecycleGate}
        portalCredentials={pendingPortalRecoveryCreds}
        lang={lang}
        onRecovered={async ({ portalToken }) => {
          const creds = pendingPortalRecoveryCreds;
          setLifecycleGate(null);
          setPendingPortalRecoveryCreds(null);
          if (portalToken && creds) {
            savePortalApiToken(portalToken);
            await handleUnifiedLoginSubmit(creds.identifier, creds.password);
            return;
          }
          if (auth.currentUser) {
            const resolved = await resolveAndSyncFirebaseUser(auth.currentUser);
            if (resolved.session) {
              persistPortalSession(resolved.session);
              applyVerifiedSession(resolved.session);
              showToast(
                b(
                  'আপনার অ্যাকাউন্ট সফলভাবে পুনরায় সক্রিয় হয়েছে।',
                  'Your account has been restored successfully.',
                  lang
                )
              );
            }
          }
        }}
        onCloseSignOut={() => {
          setLifecycleGate(null);
          setPendingPortalRecoveryCreds(null);
          clearPortalApiToken();
          clearStoredPortalSession();
          void signOutFirebase().catch(() => {});
        }}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-5 right-4 md:right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-lg flex items-center gap-2"
        >
          <GraduationCap className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
      <OfflineIndicator
        lang={lang}
        isOffline={isOffline}
        pendingUploadsCount={pendingSyncCount}
      />
      {protectedRole && (
        <GlobalQuickSearchModal
          open={quickSearchOpen}
          onClose={() => setQuickSearchOpen(false)}
          lang={lang}
          role={protectedRole}
          students={
            protectedRole === 'central_admin'
              ? students
              : protectedRole === 'school_admin'
                ? schoolAdminStudents
                : protectedRole === 'teacher'
                  ? teacherScopedStudents
                  : guardianChildren
          }
          teachers={
            protectedRole === 'central_admin'
              ? teachers
              : protectedRole === 'school_admin'
                ? schoolAdminTeachers
                : activeTeacherRecord
                  ? [activeTeacherRecord]
                  : []
          }
          fees={
            protectedRole === 'central_admin'
              ? fees
              : protectedRole === 'school_admin'
                ? schoolAdminFees
                : protectedRole === 'guardian'
                  ? fees.filter((f) => guardianChildren.some((c) => c.id === f.studentId))
                  : []
          }
          notices={notices}
          onNavigateTab={(tab) => {
            setActiveTab(tab);
            setCentralNavVersion((v) => v + 1);
          }}
        />
      )}
      <PublicResultVerificationPortal
        open={publicResultPortalOpen}
        onClose={() => setPublicResultPortalOpen(false)}
        lang={lang}
        initialVerificationId={verifyResultQueryId}
        schools={schools}
        exams={exams}
        students={students}
        publications={resultPublications}
        settingsBySchool={resultSettingsBySchool}
        gradingRules={gradingRules}
      />
      <PublicDocumentVerificationModal
        open={publicDocPortalOpen}
        onClose={() => setPublicDocPortalOpen(false)}
        lang={lang}
        initialSerial={verifyDocSerial}
        localDocuments={officialDocuments}
      />
    </div>
  );
}

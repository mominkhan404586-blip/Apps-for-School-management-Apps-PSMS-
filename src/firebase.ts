import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  inMemoryPersistence,
  linkWithPhoneNumber,
  multiFactor,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updatePhoneNumber,
  updateProfile,
  verifyBeforeUpdateEmail,
  type ActionCodeSettings,
  type ConfirmationResult,
  type MultiFactorInfo,
  type User,
} from 'firebase/auth';
import {
  doc as firestoreDoc,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  memoryLocalCache,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import {
  get as rtdbGet,
  getDatabase,
  goOnline,
  onDisconnect,
  onValue,
  push,
  ref as rtdbRef,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
  update as rtdbUpdate,
} from 'firebase/database';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import {
  BOOT_ADMIN_EMAIL,
  buildCloudBackupPayload,
  resolveGoogleUserRole,
  type AuthenticatedSession,
  type CloudBackupSnapshotInput,
} from './utils/authGuard';
import { resolveApiUrl } from './utils/deploymentConfig';
import {
  evaluateAppCheckConfig,
  isAccountLoginBlocked,
  reconcileApprovedPortalEntity,
  sanitizeFirestoreId,
  type AppCheckConfigEvaluation,
  type ReconciledPortalEntityResult,
} from './utils/firebaseDataSync';
import {
  RTDB_DATABASE_URL,
  applyRealtimeUserToSession,
  normalizeRtdbUserRecord,
  validateRealtimeUserAccountUpdate,
  type RealtimeSessionSyncOutcome,
  type RealtimeSyncTestProbe,
  type RealtimeUserAccountInput,
  type RealtimeUserAccountRecord,
  type RealtimeUserChangeLog,
  type RealtimeValidationResult,
} from './utils/realtimeDatabaseSync';
import {
  recordDiagnosticEvent,
  recordFirestoreLatency,
  updateFirebaseRuntimeMetadata,
} from './utils/firebaseEnterpriseEngine';
import {
  buildScopedUserPatchForApproval,
  classifyRtdbSyncWarning,
} from './utils/approvalSyncHelper';
import type { Role } from './types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

const configuredDbId =
  typeof firebaseConfig.firestoreDatabaseId === 'string'
    ? firebaseConfig.firestoreDatabaseId.trim()
    : '';

const configuredRtdbUrl =
  typeof (firebaseConfig as { databaseURL?: string }).databaseURL === 'string' &&
  (firebaseConfig as { databaseURL?: string }).databaseURL?.trim()
    ? (firebaseConfig as { databaseURL?: string }).databaseURL!.trim()
    : RTDB_DATABASE_URL;

let firestorePersistenceMode:
  | 'persistent_multi_tab'
  | 'persistent_single_tab'
  | 'memory_fallback' = 'memory_fallback';

function createFirestoreInstance(): Firestore {
  const dbIdArg = configuredDbId && configuredDbId !== '(default)' ? configuredDbId : undefined;
  // Use memoryLocalCache() in the Firestore SDK to avoid the upstream Firebase JS SDK 13.4.0
  // multi-tab IndexedDbTargetCache bug (`isCorePipeline` of null -> fatal `b815` assertion lockout,
  // firebase/firebase-js-sdk#10466). Durable offline persistence and queued auto-sync are handled
  // reliably by PSMS's own IndexedDB offline-first engine (src/utils/offlineFirstEngine.ts).
  try {
    firestorePersistenceMode = 'memory_fallback';
    return dbIdArg
      ? initializeFirestore(app, { localCache: memoryLocalCache() }, dbIdArg)
      : initializeFirestore(app, { localCache: memoryLocalCache() });
  } catch {
    firestorePersistenceMode = 'memory_fallback';
    return dbIdArg ? getFirestore(app, dbIdArg) : getFirestore(app);
  }
}

export const db: Firestore = createFirestoreInstance();

export function getFirestorePersistenceStatus():
  | 'persistent_multi_tab'
  | 'persistent_single_tab'
  | 'memory_fallback' {
  return firestorePersistenceMode;
}

if (typeof window !== 'undefined') {
  updateFirebaseRuntimeMetadata({
    firestorePersistenceMode,
    billingPlan: 'spark_free',
  });
  const handleFirestoreInternalCrash = (rawMessage: string) => {
    const isPipelineAssertion =
      rawMessage.includes('isCorePipeline') ||
      (rawMessage.includes('INTERNAL ASSERTION FAILED') && rawMessage.includes('b815'));
    if (!isPipelineAssertion) return;
    recordDiagnosticEvent({
      category: 'connection',
      severity: 'error',
      code: 'FIRESTORE_INTERNAL_ASSERTION',
      message: rawMessage.slice(0, 300),
    });
  };
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason ?? '');
    handleFirestoreInternalCrash(msg);
  });
}

export const rtdb = getDatabase(app, configuredRtdbUrl);

const configuredStorageBucket =
  typeof (firebaseConfig as { storageBucket?: string }).storageBucket === 'string'
    ? (firebaseConfig as { storageBucket?: string }).storageBucket!.trim()
    : '';

export const storage: FirebaseStorage | null = (() => {
  if (!configuredStorageBucket) return null;
  try {
    return getStorage(app, `gs://${configuredStorageBucket.replace(/^gs:\/\//, '')}`);
  } catch {
    try {
      return getStorage(app);
    } catch {
      return null;
    }
  }
})();

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isNativeCapacitorEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  return Boolean(
    win.Capacitor?.isNativePlatform?.() ||
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'ionic:'
  );
}

const envRecord = (
  import.meta as unknown as { env?: Record<string, string | undefined> }
).env;
const configuredRecaptchaSiteKey =
  envRecord?.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim() ||
  (typeof (firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey === 'string'
    ? (firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey!.trim()
    : '');
const configuredDebugToken = envRecord?.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN?.trim() || '';
const configuredAppCheckProvider: 'enterprise' | 'v3' =
  envRecord?.VITE_FIREBASE_APP_CHECK_PROVIDER?.trim().toLowerCase() === 'v3'
    ? 'v3'
    : 'enterprise';

let appCheckInstance: AppCheck | null = null;
if (typeof window !== 'undefined') {
  if (configuredDebugToken) {
    (window as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      configuredDebugToken === 'true' ? true : configuredDebugToken;
  }
  if (configuredRecaptchaSiteKey.length >= 10) {
    try {
      const provider =
        configuredAppCheckProvider === 'v3'
          ? new ReCaptchaV3Provider(configuredRecaptchaSiteKey)
          : new ReCaptchaEnterpriseProvider(configuredRecaptchaSiteKey);
      appCheckInstance = initializeAppCheck(app, {
        provider,
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // Non-blocking in local/preview environments
    }
  }
}

export function getFirebaseAppCheckStatus(): AppCheckConfigEvaluation & { initialized: boolean } {
  const evalResult = evaluateAppCheckConfig(
    configuredRecaptchaSiteKey,
    configuredDebugToken,
    configuredAppCheckProvider
  );
  const initialized = Boolean(appCheckInstance);
  if (typeof window !== 'undefined') {
    updateFirebaseRuntimeMetadata({ appCheckInitialized: initialized });
  }
  return {
    ...evalResult,
    initialized,
  };
}

export function getActiveFirebaseProjectInfo(): {
  projectId: string;
  databaseId: string;
  databaseURL: string;
  storageBucket: string;
  mediaCollection: string;
  billingPlan: string;
  appCheckConfigured: boolean;
} {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: configuredDbId || '(default)',
    databaseURL: configuredRtdbUrl,
    storageBucket: configuredStorageBucket,
    mediaCollection: 'media_assets (Hybrid: Firebase Storage + External URL)',
    billingPlan: 'Spark Free Plan ($0 / External URL Always Active)',
    appCheckConfigured: evaluateAppCheckConfig(configuredRecaptchaSiteKey, configuredDebugToken).configured,
  };
}

if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback to default persistence in restricted storage environments
  });
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  const message = errInfo.error;
  const category =
    operationType === OperationType.GET || operationType === OperationType.LIST
      ? 'firestore_read'
      : 'firestore_write';
  recordDiagnosticEvent({
    category,
    severity: 'error',
    code: message.toLowerCase().includes('permission')
      ? 'PERMISSION_DENIED'
      : message.toLowerCase().includes('offline')
        ? 'CLIENT_OFFLINE'
        : 'FIRESTORE_ERROR',
    message,
    path: path ?? undefined,
  });
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface FirestoreProbeResult {
  ok: boolean;
  latencyMs: number;
  status: 'connected' | 'degraded' | 'offline';
  errorMessage?: string;
  checkedAtIso: string;
}

export async function runLiveFirestoreHealthProbe(): Promise<FirestoreProbeResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const checkedAtIso = new Date().toISOString();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );
    const status = latencyMs > 3500 ? 'degraded' : 'connected';
    recordFirestoreLatency(latencyMs, 'read');
    updateFirebaseRuntimeMetadata({
      firebaseConnectionStatus: 'connected',
      firestoreConnectionStatus: status,
      firestorePersistenceMode,
      appCheckInitialized: Boolean(appCheckInstance),
      lastProbeAt: checkedAtIso,
    });
    return { ok: true, latencyMs, status, checkedAtIso };
  } catch (error) {
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );
    const rawMsg = error instanceof Error ? error.message : String(error);
    const lower = rawMsg.toLowerCase();
    // Permission denied on test/connection still proves server reachability; network/offline does not
    if (lower.includes('permission') && !lower.includes('offline')) {
      recordFirestoreLatency(latencyMs, 'read');
      updateFirebaseRuntimeMetadata({
        firebaseConnectionStatus: 'connected',
        firestoreConnectionStatus: 'connected',
        lastProbeAt: checkedAtIso,
      });
      return { ok: true, latencyMs, status: 'connected', checkedAtIso };
    }
    recordDiagnosticEvent({
      category: 'connection',
      severity: 'error',
      code: lower.includes('offline') ? 'CLIENT_OFFLINE' : 'FIRESTORE_PROBE_FAILED',
      message: rawMsg,
      path: 'test/connection',
      latencyMs,
    });
    updateFirebaseRuntimeMetadata({
      firebaseConnectionStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'degraded',
      firestoreConnectionStatus: 'offline',
      lastProbeAt: checkedAtIso,
    });
    if (lower.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return { ok: false, latencyMs, status: 'offline', errorMessage: rawMsg, checkedAtIso };
  }
}

async function testConnection(): Promise<void> {
  if (typeof window === 'undefined') return;
  await runLiveFirestoreHealthProbe();
}

void testConnection();

export interface FirestoreUserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  fatherName?: string;
  motherName?: string;
  dob?: string;
  gender?: 'Male' | 'Female' | 'Other';
  presentAddress?: string;
  permanentAddress?: string;
  emergencyContact?: string;
  photoUrl?: string;
  role: Role | 'pending';
  requestedRole?: Role;
  username?: string;
  uniqueIdCode?: string;
  registrationDate?: string;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  studentId?: string;
  status: 'active' | 'pending' | 'suspended' | 'rejected' | 'deactivated';
  accountLifecycleStatus?:
    | 'active'
    | 'temporarily_deactivated'
    | 'deletion_requested'
    | 'pending_deletion'
    | 'deletion_cancelled'
    | 'permanently_deleted';
  deletionRequestedAt?: string;
  deletionScheduledAt?: string;
  deletionCancelledAt?: string;
  sessionEpoch?: number;
  mobileVerified?: boolean;
  twoFactorEnabled?: boolean;
  isActive?: boolean;
}

export interface FirebaseLifecycleGateInfo {
  status:
    | 'temporarily_deactivated'
    | 'deletion_requested'
    | 'pending_deletion'
    | 'permanently_deleted';
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  schoolId?: string;
  provider: 'firebase_google' | 'firebase_email';
  deletionRequestedAt?: string;
  deletionScheduledAt?: string;
}

export async function signInWithFirebaseGoogle(): Promise<User | null> {
  if (isNativeCapacitorEnvironment()) {
    await signInWithRedirect(auth, googleProvider);
    return null;
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function checkFirebaseRedirectResult(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch {
    return null;
  }
}

export function getVerificationActionCodeSettings(): ActionCodeSettings {
  const canUseWindowOrigin =
    typeof window !== 'undefined' &&
    typeof window.location?.origin === 'string' &&
    /^https?:\/\//i.test(window.location.origin);
  const url = canUseWindowOrigin
    ? `${window.location.origin}/`
    : 'https://school-management-apk.web.app/';
  return {
    url,
    handleCodeInApp: false,
  };
}

export async function sendEmailVerificationSafely(user: User): Promise<{
  sent: boolean;
  errorCode?: string;
  errorMessage?: string;
}> {
  try {
    await sendEmailVerification(user, getVerificationActionCodeSettings());
    return { sent: true };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : '';
    if (
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/missing-continue-uri'
    ) {
      try {
        await sendEmailVerification(user);
        return { sent: true };
      } catch (fallbackErr) {
        const fbCode =
          typeof fallbackErr === 'object' && fallbackErr !== null && 'code' in fallbackErr
            ? String((fallbackErr as { code?: string }).code ?? '')
            : 'EMAIL_VERIFICATION_FAILED';
        const fbMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        return { sent: false, errorCode: fbCode, errorMessage: fbMsg };
      }
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
      sent: false,
      errorCode: code || 'EMAIL_VERIFICATION_FAILED',
      errorMessage: msg,
    };
  }
}

export async function provisionFirebaseAuthAccount(
  email: string,
  password: string,
  displayName?: string
): Promise<{
  ok: boolean;
  uid?: string;
  verificationEmailSent?: boolean;
  verificationErrorCode?: string;
  verificationErrorMessage?: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password || password.length < 6) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      errorMessage: 'Valid email and at least 6-character password required.',
    };
  }
  try {
    const secondaryApp =
      getApps().find((candidate) => candidate.name === 'psms-provisioner') ||
      initializeApp(firebaseConfig, 'psms-provisioner');
    const secondaryAuth = getAuth(secondaryApp);
    await setPersistence(secondaryAuth, inMemoryPersistence).catch(() => {});
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    if (displayName?.trim()) {
      await updateProfile(cred.user, {
        displayName: displayName.trim().slice(0, 120),
      }).catch(() => {});
    }
    const verification = await sendEmailVerificationSafely(cred.user);
    const createdUid = cred.user.uid;
    await signOut(secondaryAuth).catch(() => {});
    return {
      ok: true,
      uid: createdUid,
      verificationEmailSent: verification.sent,
      verificationErrorCode: verification.errorCode,
      verificationErrorMessage: verification.errorMessage,
    };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : 'PROVISION_FAILED';
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorCode: code, errorMessage: msg };
  }
}

export async function signInWithFirebaseEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export interface AtomicPortalRegistrationInput {
  email: string;
  password: string;
  displayName: string;
  phone?: string;
  username?: string;
  uniqueIdCode?: string;
  requestedRole: 'school_admin' | 'teacher' | 'guardian';
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  entityCollection?: 'schools' | 'teachers' | 'parents';
  entityDocId?: string;
  entityPayload?: Record<string, unknown>;
  applicationId?: string;
  applicationPayload?: Record<string, unknown>;
}

export async function registerPortalAccountAtomic(
  input: AtomicPortalRegistrationInput
): Promise<{
  ok: boolean;
  uid?: string;
  verificationEmailSent?: boolean;
  verificationErrorCode?: string;
  verificationErrorMessage?: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim().slice(0, 120) || 'Portal User';
  if (!cleanEmail || !cleanEmail.includes('@') || !input.password || input.password.length < 6) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      errorMessage: 'Valid email address and password (min 6 chars) are required.',
    };
  }
  if ((input.requestedRole as string) === 'central_admin') {
    return {
      ok: false,
      errorCode: 'ADMIN_SIGNUP_FORBIDDEN',
      errorMessage: 'Public Admin account registration is permanently disabled.',
    };
  }

  const regApp =
    getApps().find((candidate) => candidate.name === 'psms-registrar') ||
    initializeApp(firebaseConfig, 'psms-registrar');
  const regAuth = getAuth(regApp);
  await setPersistence(regAuth, inMemoryPersistence).catch(() => {});
  const regDb =
    configuredDbId && configuredDbId !== '(default)'
      ? getFirestore(regApp, configuredDbId)
      : getFirestore(regApp);

  let createdUser: User | null = null;
  const createdRefs: Array<ReturnType<typeof doc>> = [];

  try {
    const cred = await createUserWithEmailAndPassword(regAuth, cleanEmail, input.password);
    createdUser = cred.user;
    if (cleanName) {
      await updateProfile(createdUser, { displayName: cleanName }).catch(() => {});
    }

    const uid = createdUser.uid;
    const todayIso = new Date().toISOString().slice(0, 10);

    const userRef = doc(regDb, 'users', uid);
    const userPayload: Record<string, unknown> = {
      uid,
      email: cleanEmail,
      displayName: cleanName,
      role: 'pending',
      requestedRole: input.requestedRole,
      status: 'pending',
      isActive: false,
      registrationDate: todayIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.phone?.trim()) userPayload.phone = input.phone.trim().slice(0, 24);
    if (input.username?.trim()) userPayload.username = input.username.trim().slice(0, 80);
    if (input.uniqueIdCode?.trim()) userPayload.uniqueIdCode = input.uniqueIdCode.trim().slice(0, 64);
    if (input.schoolId?.trim()) userPayload.schoolId = sanitizeFirestoreId(input.schoolId, 'SCH').slice(0, 64);
    if (input.teacherId?.trim()) userPayload.teacherId = sanitizeFirestoreId(input.teacherId, 'TCH').slice(0, 64);
    if (input.parentId?.trim()) userPayload.parentId = sanitizeFirestoreId(input.parentId, 'PAR').slice(0, 64);

    await setDoc(userRef, userPayload);
    createdRefs.push(userRef);

    if (input.entityCollection && input.entityDocId && input.entityPayload) {
      const cleanEntityId = sanitizeFirestoreId(input.entityDocId, 'ENT').slice(0, 64);
      const entityRef = doc(regDb, input.entityCollection, cleanEntityId);
      const forcedEntityPayload: Record<string, unknown> = {
        ...input.entityPayload,
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      delete forcedEntityPayload.createdByUid;
      if (input.entityCollection === 'parents') {
        forcedEntityPayload.parentId = cleanEntityId;
        forcedEntityPayload.verificationStatus = 'pending';
      } else if (input.entityCollection === 'schools') {
        forcedEntityPayload.schoolId = cleanEntityId;
        forcedEntityPayload.status = 'pending';
      } else if (input.entityCollection === 'teachers') {
        forcedEntityPayload.teacherId = cleanEntityId;
        forcedEntityPayload.status = 'pending';
        forcedEntityPayload.isActive = false;
      }
      await setDoc(entityRef, forcedEntityPayload);
      createdRefs.push(entityRef);
    }

    if (input.applicationId && input.applicationPayload) {
      const cleanAppId = sanitizeFirestoreId(input.applicationId, 'APP').slice(0, 64);
      const appRef = doc(regDb, 'applications', cleanAppId);
      const rawApp = input.applicationPayload;
      const safeApplicantName =
        (typeof rawApp.applicantName === 'string' && rawApp.applicantName.trim().slice(0, 120)) ||
        cleanName;
      const safeDetails =
        (typeof rawApp.details === 'string' && rawApp.details.trim().slice(0, 600)) ||
        'Portal registration submitted';
      const safeAppSchoolId = sanitizeFirestoreId(
        typeof rawApp.schoolId === 'string' && rawApp.schoolId.trim()
          ? rawApp.schoolId
          : input.schoolId || 'global',
        'global'
      ).slice(0, 64);
      const safeTargetEntityId = sanitizeFirestoreId(
        typeof rawApp.targetEntityId === 'string' && rawApp.targetEntityId.trim()
          ? rawApp.targetEntityId
          : input.entityDocId || cleanAppId,
        cleanAppId
      ).slice(0, 64);

      await setDoc(appRef, {
        ...rawApp,
        applicationId: cleanAppId,
        applicantUid: uid,
        requestedRole: input.requestedRole,
        schoolId: safeAppSchoolId,
        applicantName: safeApplicantName,
        targetEntityId: safeTargetEntityId,
        details: safeDetails,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdRefs.push(appRef);
    }

    const verification = await sendEmailVerificationSafely(createdUser);
    await signOut(regAuth).catch(() => {});
    return {
      ok: true,
      uid,
      verificationEmailSent: verification.sent,
      verificationErrorCode: verification.errorCode,
      verificationErrorMessage: verification.errorMessage,
    };
  } catch (err) {
    for (const ref of [...createdRefs].reverse()) {
      await deleteDoc(ref).catch(() => {});
    }
    if (createdUser) {
      await createdUser.delete().catch(() => {});
    }
    await signOut(regAuth).catch(() => {});
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : 'REGISTRATION_FAILED';
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorCode: code, errorMessage: msg };
  }
}

export async function resendVerificationWithCredentials(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  sent: boolean;
  alreadyVerified?: boolean;
  uid?: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@') || !password) {
    return {
      ok: false,
      sent: false,
      errorCode: 'INVALID_INPUT',
      errorMessage: 'Valid email and password are required to resend verification.',
    };
  }
  const regApp =
    getApps().find((candidate) => candidate.name === 'psms-registrar') ||
    initializeApp(firebaseConfig, 'psms-registrar');
  const regAuth = getAuth(regApp);
  await setPersistence(regAuth, inMemoryPersistence).catch(() => {});

  try {
    const cred = await signInWithEmailAndPassword(regAuth, cleanEmail, password);
    await cred.user.reload().catch(() => {});
    if (cred.user.emailVerified) {
      const uid = cred.user.uid;
      await signOut(regAuth).catch(() => {});
      return { ok: true, sent: false, alreadyVerified: true, uid };
    }
    const verification = await sendEmailVerificationSafely(cred.user);
    const uid = cred.user.uid;
    await signOut(regAuth).catch(() => {});
    return {
      ok: verification.sent,
      sent: verification.sent,
      alreadyVerified: false,
      uid,
      errorCode: verification.errorCode,
      errorMessage: verification.errorMessage,
    };
  } catch (err) {
    await signOut(regAuth).catch(() => {});
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : 'RESEND_FAILED';
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, sent: false, errorCode: code, errorMessage: msg };
  }
}

export async function activateLegacyPortalAccount(input: {
  email: string;
  password: string;
  displayName: string;
  requestedRole: 'school_admin' | 'teacher' | 'guardian';
  phone?: string;
  username?: string;
  uniqueIdCode?: string;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  entityApprovedAlready?: boolean;
}): Promise<{
  ok: boolean;
  uid?: string;
  idToken?: string;
  alreadyExisted?: boolean;
  alreadyVerified?: boolean;
  verificationEmailSent?: boolean;
  verificationErrorCode?: string;
  verificationErrorMessage?: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim().slice(0, 120) || 'Portal User';
  if (!cleanEmail || !cleanEmail.includes('@') || !input.password || input.password.length < 6) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      errorMessage: 'Valid Gmail/Email and at least 6-character password are required.',
    };
  }
  if ((input.requestedRole as string) === 'central_admin') {
    return {
      ok: false,
      errorCode: 'ADMIN_SIGNUP_FORBIDDEN',
      errorMessage: 'Admin accounts cannot be activated through public portal activation.',
    };
  }

  const regApp =
    getApps().find((candidate) => candidate.name === 'psms-registrar') ||
    initializeApp(firebaseConfig, 'psms-registrar');
  const regAuth = getAuth(regApp);
  await setPersistence(regAuth, inMemoryPersistence).catch(() => {});
  const regDb =
    configuredDbId && configuredDbId !== '(default)'
      ? getFirestore(regApp, configuredDbId)
      : getFirestore(regApp);

  let targetUser: User | null = null;
  let alreadyExisted = false;

  try {
    try {
      const cred = await createUserWithEmailAndPassword(regAuth, cleanEmail, input.password);
      targetUser = cred.user;
    } catch (createErr) {
      const code =
        typeof createErr === 'object' && createErr !== null && 'code' in createErr
          ? String((createErr as { code?: string }).code ?? '')
          : '';
      if (code === 'auth/email-already-in-use') {
        const signInCred = await signInWithEmailAndPassword(regAuth, cleanEmail, input.password);
        targetUser = signInCred.user;
        alreadyExisted = true;
      } else {
        throw createErr;
      }
    }

    if (cleanName && !targetUser.displayName) {
      await updateProfile(targetUser, { displayName: cleanName }).catch(() => {});
    }

    const uid = targetUser.uid;
    const userRef = doc(regDb, 'users', uid);
    const existingProfileSnap = await getDoc(userRef).catch(() => null);
    if (!existingProfileSnap || !existingProfileSnap.exists()) {
      const userPayload: Record<string, unknown> = {
        uid,
        email: cleanEmail,
        displayName: cleanName,
        role: 'pending',
        requestedRole: input.requestedRole,
        status: 'pending',
        isActive: false,
        registrationDate: new Date().toISOString().slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.phone?.trim()) userPayload.phone = input.phone.trim().slice(0, 24);
      if (input.username?.trim()) userPayload.username = input.username.trim().slice(0, 80);
      if (input.uniqueIdCode?.trim()) userPayload.uniqueIdCode = input.uniqueIdCode.trim().slice(0, 64);
      if (input.schoolId?.trim()) userPayload.schoolId = sanitizeFirestoreId(input.schoolId, 'SCH').slice(0, 64);
      if (input.teacherId?.trim()) userPayload.teacherId = sanitizeFirestoreId(input.teacherId, 'TCH').slice(0, 64);
      if (input.parentId?.trim()) userPayload.parentId = sanitizeFirestoreId(input.parentId, 'PAR').slice(0, 64);
      await setDoc(userRef, userPayload);
    }

    await targetUser.reload().catch(() => {});
    let verificationEmailSent = false;
    let verificationErrorCode: string | undefined;
    let verificationErrorMessage: string | undefined;
    if (!targetUser.emailVerified) {
      const res = await sendEmailVerificationSafely(targetUser);
      verificationEmailSent = res.sent;
      verificationErrorCode = res.errorCode;
      verificationErrorMessage = res.errorMessage;
    }

    const alreadyVerified = Boolean(targetUser.emailVerified);
    const idToken = await targetUser.getIdToken().catch(() => undefined);
    await signOut(regAuth).catch(() => {});
    return {
      ok: true,
      uid,
      idToken,
      alreadyExisted,
      alreadyVerified,
      verificationEmailSent,
      verificationErrorCode,
      verificationErrorMessage,
    };
  } catch (err) {
    await signOut(regAuth).catch(() => {});
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : 'LEGACY_ACTIVATION_FAILED';
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorCode: code, errorMessage: msg };
  }
}

export async function provisionSubAdminInFirebaseAndFirestore(input: {
  email: string;
  password: string;
  displayName: string;
  phone?: string;
  username?: string;
  accessLevel: string;
}): Promise<{
  ok: boolean;
  uid?: string;
  verificationEmailSent?: boolean;
  verificationErrorCode?: string;
  verificationErrorMessage?: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const actor = auth.currentUser;
  if (
    !actor ||
    !actor.emailVerified ||
    (actor.email ?? '').trim().toLowerCase() !== BOOT_ADMIN_EMAIL.toLowerCase()
  ) {
    return {
      ok: false,
      errorCode: 'UNAUTHORIZED_ADMIN_PROVISIONING',
      errorMessage: 'Only verified Super Central Admin can provision Sub-Admin accounts.',
    };
  }

  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim().slice(0, 120) || 'Sub-Admin';
  if (!cleanEmail || !cleanEmail.includes('@') || !input.password || input.password.length < 6) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      errorMessage: 'Valid Gmail/Email and at least 6-character password are required.',
    };
  }

  const secondaryApp =
    getApps().find((candidate) => candidate.name === 'psms-provisioner') ||
    initializeApp(firebaseConfig, 'psms-provisioner');
  const secondaryAuth = getAuth(secondaryApp);
  await setPersistence(secondaryAuth, inMemoryPersistence).catch(() => {});

  let createdUser: User | null = null;
  const createdAdminRefs: Array<ReturnType<typeof doc>> = [];

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, input.password);
    createdUser = cred.user;
    if (cleanName) {
      await updateProfile(createdUser, { displayName: cleanName }).catch(() => {});
    }
    const createdUid = createdUser.uid;
    const todayIso = new Date().toISOString().slice(0, 10);

    const adminRef = doc(db, 'admins', createdUid);
    await setDoc(adminRef, {
      uid: createdUid,
      email: cleanEmail,
      displayName: cleanName,
      accessLevel: input.accessLevel || 'Regional Reviewer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdAdminRefs.push(adminRef);

    const userRef = doc(db, 'users', createdUid);
    await setDoc(userRef, {
      uid: createdUid,
      email: cleanEmail,
      displayName: cleanName,
      ...(input.phone?.trim() ? { phone: input.phone.trim().slice(0, 24) } : {}),
      ...(input.username?.trim() ? { username: input.username.trim().slice(0, 80) } : {}),
      role: 'central_admin',
      status: 'active',
      isActive: true,
      registrationDate: todayIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdAdminRefs.push(userRef);

    const verification = await sendEmailVerificationSafely(createdUser);
    await signOut(secondaryAuth).catch(() => {});
    return {
      ok: true,
      uid: createdUid,
      verificationEmailSent: verification.sent,
      verificationErrorCode: verification.errorCode,
      verificationErrorMessage: verification.errorMessage,
    };
  } catch (err) {
    for (const ref of [...createdAdminRefs].reverse()) {
      await deleteDoc(ref).catch(() => {});
    }
    if (createdUser) {
      await createdUser.delete().catch(() => {});
    }
    await signOut(secondaryAuth).catch(() => {});
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : 'SUBADMIN_PROVISION_FAILED';
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorCode: code, errorMessage: msg };
  }
}

export async function registerWithFirebaseEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim().slice(0, 120) || 'Portal User';
  const result = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  try {
    if (cleanName) {
      await updateProfile(result.user, { displayName: cleanName });
    }
    await setDoc(doc(db, 'users', result.user.uid), {
      uid: result.user.uid,
      email: cleanEmail,
      displayName: cleanName,
      role: 'pending',
      requestedRole: 'guardian',
      status: 'pending',
      isActive: false,
      registrationDate: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await sendEmailVerificationSafely(result.user);
    return result.user;
  } catch (err) {
    await deleteDoc(doc(db, 'users', result.user.uid)).catch(() => {});
    await result.user.delete().catch(() => {});
    await signOut(auth).catch(() => {});
    throw err;
  }
}

export async function resendFirebaseVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No active Firebase user to verify.');
  }
  const outcome = await sendEmailVerificationSafely(auth.currentUser);
  if (!outcome.sent) {
    const err = new Error(outcome.errorMessage || 'Failed to send verification email.');
    (err as Error & { code?: string }).code = outcome.errorCode;
    throw err;
  }
}

export async function reloadCurrentFirebaseUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function changeFirebaseUserPassword(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const cleanEmail = email.trim();
  const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, currentPassword);
  const credential = EmailAuthProvider.credential(cleanEmail, currentPassword);
  await reauthenticateWithCredential(userCredential.user, credential);
  await updatePassword(userCredential.user, newPassword);
  await signOut(auth);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken(forceRefresh);
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await signOut(auth);
  }
}

const rtdbSyncedSignatures = new Map<string, string>();

export async function resolveAndSyncFirebaseUser(
  firebaseUser: User
): Promise<{
  session: AuthenticatedSession | null;
  pendingRoleSelection: boolean;
  pendingApproval?: boolean;
  unverifiedEmail?: boolean;
  blockedReasonBn?: string;
  blockedReasonEn?: string;
  lifecycleGate?: FirebaseLifecycleGateInfo;
}> {
  if (!firebaseUser.emailVerified) {
    return {
      session: null,
      pendingRoleSelection: false,
      unverifiedEmail: true,
    };
  }

  const userPath = `users/${firebaseUser.uid}`;
  let existingData: FirestoreUserProfile | null = null;
  let hasAdminDoc = false;
  let lifecycleDoc: Record<string, unknown> | null = null;

  try {
    const [userSnap, adminSnap, lcSnap] = await Promise.all([
      getDoc(doc(db, 'users', firebaseUser.uid)),
      getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null),
      getDoc(doc(db, 'user_account_lifecycle', firebaseUser.uid)).catch(() => null),
    ]);
    if (userSnap.exists()) {
      existingData = userSnap.data() as FirestoreUserProfile;
    }
    if (adminSnap && adminSnap.exists()) {
      hasAdminDoc = true;
    }
    if (lcSnap && lcSnap.exists()) {
      lifecycleDoc = lcSnap.data() as Record<string, unknown>;
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (!msg.toLowerCase().includes('offline') && !msg.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  }

  const isAdminEmail =
    firebaseUser.emailVerified &&
    (firebaseUser.email ?? '').trim().toLowerCase() === BOOT_ADMIN_EMAIL.toLowerCase();

  let reconciled: ReconciledPortalEntityResult | null = null;
  const existingStatusLower = String(existingData?.status ?? '').trim().toLowerCase();
  const isHardBlockedExisting =
    existingData &&
    (existingStatusLower === 'suspended' ||
      existingStatusLower === 'rejected' ||
      existingStatusLower === 'deactivated' ||
      existingStatusLower === 'archived');

  if (!isAdminEmail && isHardBlockedExisting && existingData) {
    const blockCheck = isAccountLoginBlocked(existingData);
    if (blockCheck.blocked) {
      return {
        session: null,
        pendingRoleSelection: false,
        pendingApproval: false,
        blockedReasonBn: blockCheck.reasonBn,
        blockedReasonEn: blockCheck.reasonEn,
      };
    }
  }

  let resolvedRole = resolveGoogleUserRole(
    firebaseUser.email,
    firebaseUser.emailVerified,
    existingData?.role ?? null,
    hasAdminDoc
  );

  // If users/{uid} is missing, pending, or lacks a concrete role for a verified user,
  // reconcile live approval status from Firestore schools/teachers/parents and server API.
  const needsEntityReconciliation =
    !isAdminEmail &&
    firebaseUser.emailVerified &&
    (!existingData ||
      !resolvedRole ||
      existingData.status !== 'active' ||
      existingData.isActive === false);

  if (needsEntityReconciliation) {
    const rawEmail = (firebaseUser.email ?? '').trim();
    const cleanEmailLower = rawEmail.toLowerCase();
    const emailVariants = Array.from(new Set([cleanEmailLower, rawEmail].filter(Boolean)));

    const queryByOwnerOrEmail = async (colName: 'schools' | 'teachers' | 'parents') => {
      const results: Array<Record<string, unknown>> = [];
      const seen = new Set<string>();
      const pushDocs = (snap: Awaited<ReturnType<typeof getDocs>> | null) => {
        if (!snap) return;
        for (const d of snap.docs) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          results.push({ ...(d.data() as Record<string, unknown>), _docId: d.id });
        }
      };

      const queries: Array<Promise<Awaited<ReturnType<typeof getDocs>> | null>> = [
        getDocs(query(collection(db, colName), where('ownerUid', '==', firebaseUser.uid), limit(5))).catch(() => null),
        ...emailVariants.map((em) =>
          getDocs(query(collection(db, colName), where('email', '==', em), limit(5))).catch(() => null)
        ),
      ];
      const snaps = await Promise.all(queries);
      snaps.forEach(pushDocs);
      return results;
    };

    const [fsSchools, fsTeachers, fsParents] = await Promise.all([
      queryByOwnerOrEmail('schools'),
      queryByOwnerOrEmail('teachers'),
      queryByOwnerOrEmail('parents'),
    ]);

    reconciled = reconcileApprovedPortalEntity({
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      existingUserProfile: existingData,
      schools: fsSchools,
      teachers: fsTeachers,
      parents: fsParents,
    });

    if (!reconciled.matched || reconciled.blocked) {
      try {
        const idToken = await firebaseUser.getIdToken();
        const srvResp = await fetch(resolveApiUrl('/api/portal/reconcile-firebase-user'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          signal: AbortSignal.timeout(4000),
        });
        if (srvResp.ok) {
          const srvJson = (await srvResp.json().catch(() => null)) as
            | (ReconciledPortalEntityResult & { ok?: boolean })
            | null;
          if (srvJson && srvJson.matched && (!srvJson.blocked || !reconciled.matched)) {
            reconciled = srvJson;
          }
        }
      } catch {
        // Offline / APK without server access relies on Firestore query results above
      }
    }

    if (reconciled.matched && reconciled.blocked) {
      return {
        session: null,
        pendingRoleSelection: false,
        pendingApproval: Boolean(reconciled.pendingApproval),
        blockedReasonBn: reconciled.blockedReasonBn,
        blockedReasonEn: reconciled.blockedReasonEn,
      };
    }

    if (reconciled.matched && !reconciled.blocked && reconciled.role) {
      resolvedRole = reconciled.role;
    } else if (existingData) {
      const blockCheck = isAccountLoginBlocked(existingData);
      if (blockCheck.blocked) {
        return {
          session: null,
          pendingRoleSelection: false,
          pendingApproval:
            existingData.status === 'pending' || String(existingData.status) === 'under_review',
          blockedReasonBn: blockCheck.reasonBn,
          blockedReasonEn: blockCheck.reasonEn,
        };
      }
    }
  }

  let firestoreProfileActive = Boolean(
    isAdminEmail ||
      (existingData &&
        existingData.status === 'active' &&
        existingData.isActive !== false &&
        existingData.role &&
        existingData.role !== 'pending')
  );
  let userDocActivationFailed = false;

  if (isAdminEmail) {
    const safeEmail = firebaseUser.email ?? BOOT_ADMIN_EMAIL;
    const displayName = firebaseUser.displayName?.trim() || 'Super Central Admin';

    if (!hasAdminDoc) {
      try {
        await setDoc(doc(db, 'admins', firebaseUser.uid), {
          uid: firebaseUser.uid,
          email: safeEmail,
          displayName,
          accessLevel: 'Super Central Admin',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.toLowerCase().includes('offline')) {
          handleFirestoreError(error, OperationType.WRITE, `admins/${firebaseUser.uid}`);
        }
      }
    }

    if (!existingData) {
      try {
        await setDoc(doc(db, 'users', firebaseUser.uid), {
          uid: firebaseUser.uid,
          email: safeEmail,
          displayName,
          role: 'central_admin',
          status: 'active',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.toLowerCase().includes('offline')) {
          handleFirestoreError(error, OperationType.WRITE, userPath);
        }
      }
    } else if (
      existingData.role !== 'central_admin' ||
      existingData.status !== 'active' ||
      existingData.isActive !== true
    ) {
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          role: 'central_admin',
          status: 'active',
          isActive: true,
          updatedAt: serverTimestamp(),
        });
        existingData = {
          ...existingData,
          role: 'central_admin',
          status: 'active',
          isActive: true,
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.toLowerCase().includes('offline')) {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
      }
    }
  } else if (!existingData && firebaseUser.emailVerified && firebaseUser.email) {
    const canAutoActivateReconciled = Boolean(
      !hasAdminDoc &&
        reconciled?.matched &&
        !reconciled.blocked &&
        reconciled.role &&
        String(reconciled.role) !== 'pending' &&
        reconciled.role !== 'central_admin'
    );
    const activeRole: FirestoreUserProfile['role'] = hasAdminDoc
      ? 'central_admin'
      : canAutoActivateReconciled && reconciled?.role
        ? reconciled.role
        : 'pending';
    const nextStatus: FirestoreUserProfile['status'] =
      hasAdminDoc || canAutoActivateReconciled ? 'active' : 'pending';
    const nextIsActive = hasAdminDoc || canAutoActivateReconciled;
    const baseProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: (
        reconciled?.displayName ||
        firebaseUser.displayName?.trim() ||
        'Portal User'
      ).slice(0, 120),
      ...(reconciled?.schoolId ? { schoolId: reconciled.schoolId } : {}),
      ...(reconciled?.teacherId ? { teacherId: reconciled.teacherId } : {}),
      ...(reconciled?.parentId ? { parentId: reconciled.parentId } : {}),
    };
    try {
      await setDoc(doc(db, 'users', firebaseUser.uid), {
        ...baseProfile,
        role: activeRole,
        status: nextStatus,
        isActive: nextIsActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      existingData = {
        ...baseProfile,
        role: activeRole,
        status: nextStatus,
        isActive: nextIsActive,
      };
      firestoreProfileActive = nextStatus === 'active' && activeRole !== 'pending';
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isNetworkMiss =
        msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable');
      if (canAutoActivateReconciled) {
        if (!isNetworkMiss) {
          userDocActivationFailed = true;
          console.error('Firestore users/{uid} auto-activation denied:', msg);
        }
        try {
          await setDoc(doc(db, 'users', firebaseUser.uid), {
            ...baseProfile,
            role: 'pending',
            status: 'pending',
            isActive: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          existingData = {
            ...baseProfile,
            role: 'pending',
            status: 'pending',
            isActive: false,
          };
        } catch (fallbackErr) {
          const fallbackMsg =
            fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
          if (
            !fallbackMsg.toLowerCase().includes('offline') &&
            !fallbackMsg.toLowerCase().includes('permission')
          ) {
            handleFirestoreError(fallbackErr, OperationType.WRITE, userPath);
          }
        }
      } else if (!isNetworkMiss && !msg.toLowerCase().includes('permission')) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }
    }
  } else if (existingData && firebaseUser.emailVerified && firebaseUser.email) {
    const canPromoteReconciled = Boolean(
      reconciled?.matched &&
        !reconciled.blocked &&
        reconciled.role &&
        String(reconciled.role) !== 'pending' &&
        reconciled.role !== 'central_admin' &&
        (existingData.role !== reconciled.role ||
          existingData.status !== 'active' ||
          existingData.isActive === false ||
          (reconciled.schoolId && existingData.schoolId !== reconciled.schoolId) ||
          (reconciled.teacherId && existingData.teacherId !== reconciled.teacherId) ||
          (reconciled.parentId && existingData.parentId !== reconciled.parentId))
    );
    if (canPromoteReconciled && reconciled?.role) {
      const promoPatch: Partial<FirestoreUserProfile> = {
        role: reconciled.role,
        status: 'active',
        isActive: true,
        ...(reconciled.schoolId ? { schoolId: reconciled.schoolId } : {}),
        ...(reconciled.teacherId ? { teacherId: reconciled.teacherId } : {}),
        ...(reconciled.parentId ? { parentId: reconciled.parentId } : {}),
      };
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          ...promoPatch,
          updatedAt: serverTimestamp(),
        });
        existingData = { ...existingData, ...promoPatch };
        firestoreProfileActive = true;
      } catch (promoErr) {
        const promoMsg = promoErr instanceof Error ? promoErr.message : String(promoErr);
        const isNetworkMiss =
          promoMsg.toLowerCase().includes('offline') || promoMsg.toLowerCase().includes('unavailable');
        if (!isNetworkMiss) {
          userDocActivationFailed = true;
          console.error('Firestore users/{uid} promotion denied:', promoMsg);
        }
      }
    }
    if (existingData.email !== firebaseUser.email) {
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          email: firebaseUser.email,
          updatedAt: serverTimestamp(),
        });
        existingData = { ...existingData, email: firebaseUser.email };
      } catch {
        // Non-blocking if pending/inactive or rules disallow
      }
    }
  }

  const effectiveDisplayName =
    reconciled?.matched && !reconciled.blocked && reconciled.displayName
      ? reconciled.displayName
      : existingData?.displayName || firebaseUser.displayName?.trim() || 'PSMS User';
  let effectiveSchoolId =
    reconciled?.matched && !reconciled.blocked && reconciled.schoolId
      ? reconciled.schoolId
      : existingData?.schoolId;
  if (!effectiveSchoolId && resolvedRole === 'guardian' && firebaseUser.emailVerified) {
    try {
      const linkedStudentsSnap = await getDocs(
        query(collection(db, 'students'), where('guardianUid', '==', firebaseUser.uid), limit(1))
      );
      const firstStudent = linkedStudentsSnap.docs[0]?.data() as Record<string, unknown> | undefined;
      if (typeof firstStudent?.schoolId === 'string' && firstStudent.schoolId.trim()) {
        effectiveSchoolId = firstStudent.schoolId.trim();
        if (existingData?.status === 'active') {
          await updateDoc(doc(db, 'users', firebaseUser.uid), {
            schoolId: effectiveSchoolId,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    } catch {
      // Optional guardian school lookup
    }
  }
  const effectiveTeacherId =
    reconciled?.matched && !reconciled.blocked && reconciled.teacherId
      ? reconciled.teacherId
      : existingData?.teacherId;
  const effectiveParentId =
    reconciled?.matched && !reconciled.blocked && reconciled.parentId
      ? reconciled.parentId
      : existingData?.parentId;
  const effectiveStudentId =
    reconciled?.matched && !reconciled.blocked && reconciled.studentId
      ? reconciled.studentId
      : existingData?.studentId;
  let effectiveLinkedStudentIds: string[] = [];
  if (effectiveStudentId) {
    effectiveLinkedStudentIds.push(effectiveStudentId);
  }
  if (resolvedRole === 'guardian' && effectiveParentId && firebaseUser.emailVerified) {
    try {
      const parentSnap = await getDoc(doc(db, 'parents', effectiveParentId));
      const pData = parentSnap.exists() ? (parentSnap.data() as Record<string, unknown>) : null;
      if (pData && Array.isArray(pData.linkedChildIds)) {
        pData.linkedChildIds.forEach((cid) => {
          const cleanCid = typeof cid === 'string' ? cid.trim() : '';
          if (cleanCid && !effectiveLinkedStudentIds.includes(cleanCid)) {
            effectiveLinkedStudentIds.push(cleanCid);
          }
        });
      }
    } catch {
      // Optional parent doc read
    }
  }
  effectiveLinkedStudentIds = effectiveLinkedStudentIds.slice(0, 20);
  const resolvedPrimaryStudentId = effectiveStudentId || effectiveLinkedStudentIds[0];
  const isReconciledActive = Boolean(reconciled?.matched && !reconciled.blocked && reconciled.role);

  if (isAdminEmail && firebaseUser.email) {
    const adminDisplayName = firebaseUser.displayName?.trim() || 'Super Central Admin';
    const adminSig = JSON.stringify([firebaseUser.uid, firebaseUser.email, adminDisplayName]);
    if (rtdbSyncedSignatures.get(`admin:${firebaseUser.uid}`) !== adminSig) {
      try {
        await rtdbUpdate(rtdbRef(rtdb, `admins/${firebaseUser.uid}`), {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: adminDisplayName,
          accessLevel: 'Super Central Admin',
          createdAt: rtdbServerTimestamp(),
          updatedAt: rtdbServerTimestamp(),
        });
        rtdbSyncedSignatures.set(`admin:${firebaseUser.uid}`, adminSig);
      } catch (rtdbAdminErr) {
        const msg = rtdbAdminErr instanceof Error ? rtdbAdminErr.message : String(rtdbAdminErr);
        const classified = classifyRtdbSyncWarning(msg);
        recordDiagnosticEvent({
          category: 'firestore_write',
          severity: 'warning',
          code: `RTDB_${classified.code}`,
          message: `admins/${firebaseUser.uid}: ${msg}`,
          path: `admins/${firebaseUser.uid}`,
        });
        console.warn(`[PSMS] RTDB admin node sync warning (admins/${firebaseUser.uid}):`, classified.en);
      }
    }
  }

  if (resolvedRole && existingData?.status !== 'suspended' && firebaseUser.email) {
    const resolvedStatus = isReconciledActive ? 'active' : existingData?.status ?? 'active';
    const resolvedActive = isReconciledActive
      ? true
      : existingData
        ? existingData.isActive !== false && existingData.status === 'active'
        : true;
    const rtdbLinkedMap =
      effectiveLinkedStudentIds.length > 0
        ? Object.fromEntries(effectiveLinkedStudentIds.map((id) => [id, true]))
        : undefined;
    const userSig = JSON.stringify([
      firebaseUser.uid,
      firebaseUser.email,
      effectiveDisplayName,
      resolvedRole,
      resolvedStatus,
      resolvedActive,
      effectiveSchoolId ?? '',
      effectiveTeacherId ?? '',
      effectiveParentId ?? '',
      resolvedPrimaryStudentId ?? '',
      effectiveLinkedStudentIds.join(','),
    ]);
    if (rtdbSyncedSignatures.get(`user:${firebaseUser.uid}`) !== userSig) {
      try {
        await rtdbUpdate(rtdbRef(rtdb, `users/${firebaseUser.uid}`), {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: effectiveDisplayName,
          role: resolvedRole,
          status: resolvedStatus,
          isActive: resolvedActive,
          ...(effectiveSchoolId ? { schoolId: effectiveSchoolId } : {}),
          ...(effectiveTeacherId ? { teacherId: effectiveTeacherId } : {}),
          ...(effectiveParentId ? { parentId: effectiveParentId } : {}),
          ...(resolvedPrimaryStudentId ? { studentId: resolvedPrimaryStudentId } : {}),
          ...(rtdbLinkedMap ? { linkedStudentIds: rtdbLinkedMap } : {}),
          updatedByUid: firebaseUser.uid,
          updatedAt: rtdbServerTimestamp(),
        });
        rtdbSyncedSignatures.set(`user:${firebaseUser.uid}`, userSig);
      } catch (rtdbUserErr) {
        const msg = rtdbUserErr instanceof Error ? rtdbUserErr.message : String(rtdbUserErr);
        const classified = classifyRtdbSyncWarning(msg);
        recordDiagnosticEvent({
          category: 'firestore_write',
          severity: 'warning',
          code: `RTDB_${classified.code}`,
          message: `users/${firebaseUser.uid}: ${msg}`,
          path: `users/${firebaseUser.uid}`,
        });
        console.warn(`[PSMS] RTDB user profile sync warning (users/${firebaseUser.uid}):`, classified.en);
      }
    }
  }

  if (
    !resolvedRole ||
    (!isAdminEmail && userDocActivationFailed && !firestoreProfileActive) ||
    (!isReconciledActive && existingData && existingData.status !== 'active' && !isAdminEmail)
  ) {
    return {
      session: null,
      pendingRoleSelection: true,
      pendingApproval: true,
      blockedReasonBn:
        userDocActivationFailed
          ? 'আপনার Firestore অ্যাকাউন্ট প্রোফাইল এখনো সক্রিয় হয়নি। অনুগ্রহ করে অ্যাডমিনকে আপনার বিদ্যালয়/অ্যাকাউন্ট রেকর্ডটি পুনরায় সেভ ও অনুমোদন করতে বলুন।'
          : 'আপনার ইমেইল যাচাই হয়েছে। অ্যাকাউন্টটি অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।',
      blockedReasonEn:
        userDocActivationFailed
          ? 'Your Firestore user profile could not be activated yet. Please ask Central Admin to save/re-approve your institutional record in cloud sync and try again.'
          : 'Your email is verified. Your account is pending Admin approval before dashboard access.',
    };
  }

  const isGoogle = firebaseUser.providerData?.some((p) => p.providerId === 'google.com');

  const rawLifecycleStatus = String(
    lifecycleDoc?.status ?? existingData?.accountLifecycleStatus ?? 'active'
  );
  const scheduledDeletionIso =
    typeof (lifecycleDoc?.deletionScheduledAt ?? existingData?.deletionScheduledAt) === 'string'
      ? String(lifecycleDoc?.deletionScheduledAt ?? existingData?.deletionScheduledAt)
      : undefined;
  const requestedDeletionIso =
    typeof (lifecycleDoc?.deletionRequestedAt ?? existingData?.deletionRequestedAt) === 'string'
      ? String(lifecycleDoc?.deletionRequestedAt ?? existingData?.deletionRequestedAt)
      : undefined;

  if (
    rawLifecycleStatus === 'temporarily_deactivated' ||
    rawLifecycleStatus === 'deletion_requested' ||
    rawLifecycleStatus === 'pending_deletion' ||
    rawLifecycleStatus === 'permanently_deleted'
  ) {
    const graceExpired =
      (rawLifecycleStatus === 'deletion_requested' || rawLifecycleStatus === 'pending_deletion') &&
      Boolean(scheduledDeletionIso) &&
      Date.now() >= new Date(scheduledDeletionIso!).getTime();

    if (rawLifecycleStatus === 'permanently_deleted' || graceExpired) {
      return {
        session: null,
        pendingRoleSelection: false,
        blockedReasonBn:
          'আপনার অ্যাকাউন্টটির স্থায়ীভাবে মুছে ফেলার ৩০ দিনের সময়সীমা শেষ হয়ে গেছে। নতুন করে অ্যাকাউন্ট তৈরি করতে হবে।',
        blockedReasonEn:
          'This account has passed its 30-day permanent deletion window and can no longer be restored.',
        lifecycleGate: {
          status: 'permanently_deleted',
          uid: firebaseUser.uid,
          email: firebaseUser.email ?? existingData?.email ?? '',
          displayName: effectiveDisplayName,
          role: resolvedRole,
          schoolId: effectiveSchoolId,
          provider: isGoogle ? 'firebase_google' : 'firebase_email',
          deletionRequestedAt: requestedDeletionIso,
          deletionScheduledAt: scheduledDeletionIso,
        },
      };
    }

    return {
      session: null,
      pendingRoleSelection: false,
      lifecycleGate: {
        status: rawLifecycleStatus,
        uid: firebaseUser.uid,
        email: firebaseUser.email ?? existingData?.email ?? '',
        displayName: effectiveDisplayName,
        role: resolvedRole,
        schoolId: effectiveSchoolId,
        provider: isGoogle ? 'firebase_google' : 'firebase_email',
        deletionRequestedAt: requestedDeletionIso,
        deletionScheduledAt: scheduledDeletionIso,
      },
    };
  }

  return {
    pendingRoleSelection: false,
    session: {
      uid: firebaseUser.uid,
      role: resolvedRole,
      displayName: effectiveDisplayName,
      email: firebaseUser.email ?? existingData?.email,
      phone: typeof existingData?.phone === 'string' && existingData.phone.trim() ? existingData.phone.trim() : undefined,
      provider: isGoogle ? 'firebase_google' : 'firebase_email',
      schoolId: effectiveSchoolId,
      teacherId: effectiveTeacherId,
      parentId: effectiveParentId,
      studentId: resolvedPrimaryStudentId,
      ...(effectiveLinkedStudentIds.length > 0 ? { linkedStudentIds: effectiveLinkedStudentIds } : {}),
      signedInAtIso: new Date().toISOString(),
    },
  };
}

export async function recordFirebaseAuditEvent(payload: {
  role: Role;
  what: string;
  targetName: string;
  schoolId?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = 'audit_logs';
  try {
    await addDoc(collection(db, path), {
      createdByUid: user.uid,
      role: payload.role,
      what: payload.what.slice(0, 240),
      targetName: payload.targetName.slice(0, 240),
      ...(payload.schoolId ? { schoolId: payload.schoolId.slice(0, 64) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (!msg.toLowerCase().includes('offline')) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function saveCloudAppBackup(
  input: Omit<CloudBackupSnapshotInput, 'ownerUid' | 'email' | 'displayName'>
): Promise<{ ok: boolean; savedAtIso: string; path: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new Error('Firebase verified account sign-in is required to save Cloud Backup.');
  }
  const path = `cloud_backups/${user.uid}`;
  const safePayload = buildCloudBackupPayload({
    ...input,
    ownerUid: user.uid,
    email: user.email,
    displayName: user.displayName || 'PSMS User',
  });

  try {
    const existingSnap = await getDoc(doc(db, 'cloud_backups', user.uid));
    const existingData = existingSnap.exists() ? existingSnap.data() : null;
    await setDoc(doc(db, 'cloud_backups', user.uid), {
      ...safePayload,
      createdAt: existingData?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ok: true,
      savedAtIso: new Date().toISOString(),
      path,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudAppBackup(): Promise<(CloudBackupSnapshotInput & { updatedAtLabel: string }) | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Firebase verified account sign-in is required to restore Cloud Backup.');
  }
  const path = `cloud_backups/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'cloud_backups', user.uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as CloudBackupSnapshotInput & {
      updatedAt?: { toDate?: () => Date };
    };
    const updatedDate = raw.updatedAt?.toDate ? raw.updatedAt.toDate() : new Date();
    return {
      ...raw,
      updatedAtLabel: updatedDate.toISOString().replace('T', ' ').slice(0, 16),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeRtdbConnectionStatus(
  onStatus: (connected: boolean) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const connRef = rtdbRef(rtdb, '.info/connected');
  return onValue(
    connRef,
    (snapshot) => {
      onStatus(Boolean(snapshot.val()));
    },
    () => {
      onStatus(false);
    }
  );
}

/**
 * Tracks real-time online/offline presence under `presence/{uid}` using RTDB `onDisconnect`.
 * Matches `database.rules.json` validation (`online: boolean`, `lastSeen: serverTimestamp()`).
 */
export function startRtdbPresenceTracking(uid: string): () => void {
  if (typeof window === 'undefined') return () => {};
  const cleanUid = uid.trim();
  if (!cleanUid) return () => {};
  const userStatusRef = rtdbRef(rtdb, `presence/${cleanUid}`);
  const connRef = rtdbRef(rtdb, '.info/connected');
  let active = true;

  const unsubscribe = onValue(
    connRef,
    (snapshot) => {
      if (!active || snapshot.val() !== true) return;
      if (!auth.currentUser || auth.currentUser.uid !== cleanUid || !auth.currentUser.emailVerified) return;
      try {
        void onDisconnect(userStatusRef).set({
          online: false,
          lastSeen: rtdbServerTimestamp(),
        }).catch(() => {});
        void rtdbSet(userStatusRef, {
          online: true,
          lastSeen: rtdbServerTimestamp(),
        }).catch(() => {});
      } catch {
        // Ignore transient RTDB presence permission/network errors
      }
    },
    () => {
      // Ignore connection listener error
    }
  );

  return () => {
    active = false;
    unsubscribe();
    if (auth.currentUser && auth.currentUser.uid === cleanUid && auth.currentUser.emailVerified) {
      void rtdbSet(userStatusRef, {
        online: false,
        lastSeen: rtdbServerTimestamp(),
      }).catch(() => {});
    }
  };
}

export function subscribeRealtimeUserAccount(
  uid: string,
  onData: (
    record: RealtimeUserAccountRecord | null,
    meta?: { changedFields: string[]; receivedAtIso: string }
  ) => void,
  onError?: (errMsg: string) => void
): () => void {
  const cleanUid = uid.trim();
  if (!cleanUid) return () => {};
  const userRef = rtdbRef(rtdb, `users/${cleanUid}`);
  let prevRecord: RealtimeUserAccountRecord | null = null;
  return onValue(
    userRef,
    (snapshot) => {
      const val = snapshot.val() as Record<string, unknown> | null;
      const next = normalizeRtdbUserRecord(cleanUid, val);
      const changedFields: string[] = [];
      if (next && prevRecord) {
        (['displayName', 'email', 'phone', 'role', 'status', 'schoolId', 'teacherId', 'studentId'] as const).forEach(
          (k) => {
            if (prevRecord?.[k] !== next[k]) {
              changedFields.push(k);
            }
          }
        );
      }
      prevRecord = next;
      onData(next, { changedFields, receivedAtIso: new Date().toISOString() });
    },
    (error) => {
      onError?.(error instanceof Error ? error.message : String(error));
    }
  );
}

export { applyRealtimeUserToSession, type RealtimeSessionSyncOutcome };

export function subscribeRealtimeAllUsers(
  onData: (records: RealtimeUserAccountRecord[]) => void,
  onError?: (errMsg: string) => void
): () => void {
  const usersRef = rtdbRef(rtdb, 'users');
  return onValue(
    usersRef,
    (snapshot) => {
      const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
      if (!raw || typeof raw !== 'object') {
        onData([]);
        return;
      }
      const list = Object.entries(raw)
        .map(([uid, item]) => normalizeRtdbUserRecord(uid, item))
        .filter((item): item is RealtimeUserAccountRecord => item !== null)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      onData(list);
    },
    (error) => {
      onError?.(error instanceof Error ? error.message : String(error));
    }
  );
}

export function subscribeRealtimeUserChangeLogs(
  uid: string,
  onData: (logs: RealtimeUserChangeLog[]) => void,
  onError?: (errMsg: string) => void
): () => void {
  if (!uid.trim()) return () => {};
  const logsRef = rtdbRef(rtdb, `user_change_logs/${uid.trim()}`);
  return onValue(
    logsRef,
    (snapshot) => {
      const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
      if (!raw || typeof raw !== 'object') {
        onData([]);
        return;
      }
      const list: RealtimeUserChangeLog[] = Object.entries(raw)
        .map(([id, item]) => ({
          id,
          uid: typeof item.uid === 'string' ? item.uid : uid,
          changedByUid: typeof item.changedByUid === 'string' ? item.changedByUid : uid,
          field: typeof item.field === 'string' ? item.field : 'profile',
          oldValue: typeof item.oldValue === 'string' ? item.oldValue : '',
          newValue: typeof item.newValue === 'string' ? item.newValue : '',
          validationStatus: item.validationStatus === 'invalid' ? ('invalid' as const) : ('valid' as const),
          updatedAt:
            typeof item.updatedAt === 'number' || typeof item.updatedAt === 'string'
              ? item.updatedAt
              : Date.now(),
        }))
        .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
        .slice(0, 20);
      onData(list);
    },
    (error) => {
      onError?.(error instanceof Error ? error.message : String(error));
    }
  );
}

export interface UpdateRealtimeUserAccountResult {
  ok: boolean;
  validation: RealtimeValidationResult;
  errorCode?: 'VALIDATION_ERROR' | 'AUTH_REQUIRED' | 'PERMISSION_DENIED' | 'WRITE_FAILED';
  errorMessage?: string;
}

export async function getRealtimeUserAccount(
  uid: string
): Promise<RealtimeUserAccountRecord | null> {
  const cleanUid = uid.trim();
  if (!cleanUid) return null;
  try {
    const snap = await rtdbGet(rtdbRef(rtdb, `users/${cleanUid}`));
    if (!snap.exists()) return null;
    return normalizeRtdbUserRecord(cleanUid, snap.val() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function updateRealtimeUserAccount(
  targetUid: string,
  current: Partial<RealtimeUserAccountRecord>,
  next: RealtimeUserAccountInput
): Promise<UpdateRealtimeUserAccountResult> {
  const currentUser = auth.currentUser;
  const cleanTargetUid = targetUid.trim() || currentUser?.uid || '';

  let existingRtdb: RealtimeUserAccountRecord | null = null;
  if (cleanTargetUid && currentUser?.emailVerified) {
    existingRtdb = await getRealtimeUserAccount(cleanTargetUid);
  }

  const effectiveCurrent: Partial<RealtimeUserAccountRecord> = {
    ...existingRtdb,
    ...current,
    ...(existingRtdb?.schoolId !== undefined && current.schoolId === undefined
      ? { schoolId: existingRtdb.schoolId }
      : {}),
    ...(existingRtdb?.teacherId !== undefined && current.teacherId === undefined
      ? { teacherId: existingRtdb.teacherId }
      : {}),
    ...(existingRtdb?.studentId !== undefined && current.studentId === undefined
      ? { studentId: existingRtdb.studentId }
      : {}),
  };

  const validation = validateRealtimeUserAccountUpdate(effectiveCurrent, next);
  if (!validation.valid) {
    return {
      ok: false,
      validation,
      errorCode: 'VALIDATION_ERROR',
      errorMessage: 'Validation failed: one or more fields contain invalid values.',
    };
  }

  if (!currentUser || !currentUser.emailVerified) {
    return {
      ok: false,
      validation,
      errorCode: 'AUTH_REQUIRED',
      errorMessage: 'Verified Firebase Authentication sign-in is required to sync Realtime Database.',
    };
  }

  const { normalized } = validation;
  const resolvedSchoolId =
    next.schoolId !== undefined ? next.schoolId.trim().slice(0, 64) : (effectiveCurrent.schoolId ?? '').slice(0, 64);
  const resolvedTeacherId =
    next.teacherId !== undefined ? next.teacherId.trim().slice(0, 64) : (effectiveCurrent.teacherId ?? '').slice(0, 64);
  const resolvedStudentId =
    next.studentId !== undefined ? next.studentId.trim().slice(0, 64) : (effectiveCurrent.studentId ?? '').slice(0, 64);

  const rtdbPayload: Record<string, unknown> = {
    uid: cleanTargetUid,
    email: normalized.email,
    displayName: normalized.displayName,
    phone: normalized.phone,
    recoveryEmail: normalized.recoveryEmail,
    recoveryPhone: normalized.recoveryPhone,
    role: normalized.role,
    status: normalized.status,
    isActive: normalized.status === 'active',
    updatedByUid: currentUser.uid,
    updatedAt: rtdbServerTimestamp(),
  };
  if (resolvedSchoolId || existingRtdb?.schoolId !== undefined) {
    rtdbPayload.schoolId = resolvedSchoolId;
  }
  if (resolvedTeacherId || existingRtdb?.teacherId !== undefined) {
    rtdbPayload.teacherId = resolvedTeacherId;
  }
  if (resolvedStudentId || existingRtdb?.studentId !== undefined) {
    rtdbPayload.studentId = resolvedStudentId;
  }

  try {
    await rtdbUpdate(rtdbRef(rtdb, `users/${cleanTargetUid}`), rtdbPayload);

    const changedDiffs = validation.fieldDiffs.filter((d) => d.changed);
    for (const diff of changedDiffs) {
      const logNode = push(rtdbRef(rtdb, `user_change_logs/${cleanTargetUid}`));
      await rtdbSet(logNode, {
        uid: cleanTargetUid,
        changedByUid: currentUser.uid,
        field: diff.field,
        oldValue: diff.oldValue.slice(0, 300),
        newValue: diff.newValue.slice(0, 300),
        validationStatus: diff.valid ? 'valid' : 'invalid',
        updatedAt: rtdbServerTimestamp(),
      });
    }

    if (cleanTargetUid === currentUser.uid && normalized.displayName !== (currentUser.displayName ?? '')) {
      await updateProfile(currentUser, { displayName: normalized.displayName }).catch(() => {});
    }

    const isBootAdmin =
      (currentUser.email ?? '').trim().toLowerCase() === BOOT_ADMIN_EMAIL.toLowerCase();

    if (cleanTargetUid === currentUser.uid && !isBootAdmin) {
      await updateDoc(firestoreDoc(db, 'users', cleanTargetUid), {
        displayName: normalized.displayName,
        phone: normalized.phone,
        updatedAt: serverTimestamp(),
      }).catch((fsErr) => {
        const msg = fsErr instanceof Error ? fsErr.message : String(fsErr);
        recordDiagnosticEvent({
          category: 'firestore_write',
          severity: 'warning',
          code: 'USER_PROFILE_MIRROR_FAILED',
          message: `users/${cleanTargetUid}: ${msg}`,
          path: `users/${cleanTargetUid}`,
        });
        console.warn(`[PSMS] Firestore self-profile update warning (users/${cleanTargetUid}):`, msg);
      });
    } else if (!isBootAdmin) {
      const scopedPatch = buildScopedUserPatchForApproval({
        actorRole: 'school_admin',
        isBootAdmin: false,
        targetUid: cleanTargetUid,
        email: normalized.email,
        displayName: normalized.displayName,
        assignedRole: normalized.role,
        status: normalized.status,
        isActive: normalized.status === 'active',
        schoolId: resolvedSchoolId || undefined,
        teacherId: resolvedTeacherId || undefined,
      });
      await updateDoc(firestoreDoc(db, 'users', cleanTargetUid), {
        ...scopedPatch.fields,
        updatedAt: serverTimestamp(),
      }).catch((fsErr) => {
        const msg = fsErr instanceof Error ? fsErr.message : String(fsErr);
        recordDiagnosticEvent({
          category: 'firestore_write',
          severity: 'warning',
          code: 'USER_PROFILE_MIRROR_FAILED',
          message: `users/${cleanTargetUid}: ${msg}`,
          path: `users/${cleanTargetUid}`,
        });
        console.warn(`[PSMS] Firestore scoped user update warning (users/${cleanTargetUid}):`, msg);
      });
    } else {
      await setDoc(
        doc(db, 'users', cleanTargetUid),
        {
          uid: cleanTargetUid,
          email: normalized.email,
          displayName: normalized.displayName,
          ...(normalized.phone ? { phone: normalized.phone } : {}),
          role: normalized.role,
          status: normalized.status,
          isActive: normalized.status === 'active',
          ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
          ...(resolvedTeacherId ? { teacherId: resolvedTeacherId } : {}),
          ...(resolvedStudentId ? { studentId: resolvedStudentId } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch((fsErr) => {
        const msg = fsErr instanceof Error ? fsErr.message : String(fsErr);
        recordDiagnosticEvent({
          category: 'firestore_write',
          severity: 'warning',
          code: 'USER_PROFILE_MIRROR_FAILED',
          message: `users/${cleanTargetUid}: ${msg}`,
          path: `users/${cleanTargetUid}`,
        });
        console.warn(`[PSMS] Firestore user mirror update warning (users/${cleanTargetUid}):`, msg);
      });
    }

    return { ok: true, validation };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isPermDenied = rawMsg.toLowerCase().includes('permission_denied') || rawMsg.toLowerCase().includes('permission denied');
    return {
      ok: false,
      validation,
      errorCode: isPermDenied ? 'PERMISSION_DENIED' : 'WRITE_FAILED',
      errorMessage: rawMsg,
    };
  }
}

export async function sendRealtimeSyncTestProbe(message: string): Promise<{
  ok: boolean;
  probe?: RealtimeSyncTestProbe;
  errorCode?: 'AUTH_REQUIRED' | 'PERMISSION_DENIED' | 'WRITE_FAILED';
  errorMessage?: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'AUTH_REQUIRED',
      errorMessage: 'Verified Firebase Auth sign-in is required to write live RTDB sync test probes.',
    };
  }

  const probeId = `PROBE-${Date.now().toString(36).toUpperCase()}`;
  const cleanMessage = (message || 'Live RTDB Sync Check').trim().slice(0, 240);
  const clientSentAtMs = Date.now();
  const payload: RealtimeSyncTestProbe = {
    probeId,
    actorUid: user.uid,
    actorEmail: user.email || '',
    message: cleanMessage,
    clientSentAtMs,
  };

  try {
    await rtdbSet(rtdbRef(rtdb, `rtdb_sync_tests/${user.uid}`), {
      ...payload,
      serverAckAt: rtdbServerTimestamp(),
    });
    return { ok: true, probe: payload };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isPermDenied =
      rawMsg.toLowerCase().includes('permission_denied') ||
      rawMsg.toLowerCase().includes('permission denied');
    return {
      ok: false,
      errorCode: isPermDenied ? 'PERMISSION_DENIED' : 'WRITE_FAILED',
      errorMessage: rawMsg,
    };
  }
}

export function subscribeRealtimeSyncTestProbe(
  uid: string,
  onProbe: (probe: RealtimeSyncTestProbe | null) => void,
  onError?: (errMsg: string) => void
): () => void {
  const cleanUid = uid.trim();
  if (!cleanUid) return () => {};
  return onValue(
    rtdbRef(rtdb, `rtdb_sync_tests/${cleanUid}`),
    (snapshot) => {
      const raw = snapshot.val() as Record<string, unknown> | null;
      if (!raw || typeof raw !== 'object' || typeof raw.probeId !== 'string') {
        onProbe(null);
        return;
      }
      onProbe({
        probeId: raw.probeId,
        actorUid: typeof raw.actorUid === 'string' ? raw.actorUid : cleanUid,
        actorEmail: typeof raw.actorEmail === 'string' ? raw.actorEmail : '',
        message: typeof raw.message === 'string' ? raw.message : '',
        clientSentAtMs: typeof raw.clientSentAtMs === 'number' ? raw.clientSentAtMs : Date.now(),
        serverAckAt:
          typeof raw.serverAckAt === 'number' || typeof raw.serverAckAt === 'string'
            ? raw.serverAckAt
            : undefined,
      });
    },
    (error) => {
      onError?.(error instanceof Error ? error.message : String(error));
    }
  );
}

export interface RtdbAccountSnapshotRecord {
  uid: string;
  role: string;
  displayName: string;
  email: string;
  schoolId?: string;
  language: 'bn' | 'en';
  themePreference: 'light' | 'dark' | 'system';
  settingsJson?: string;
  updatedAt: number | string;
}

export async function saveRtdbAccountSnapshot(input: {
  role: Role;
  displayName: string;
  email?: string;
  schoolId?: string;
  language: 'bn' | 'en';
  themePreference: 'light' | 'dark' | 'system';
  settingsJson?: string;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorMessage: 'Verified Firebase sign-in required.' };
  }
  try {
    await rtdbSet(rtdbRef(rtdb, `account_snapshots/${user.uid}`), {
      uid: user.uid,
      role: input.role,
      displayName: (input.displayName || user.displayName || 'PSMS User').slice(0, 120),
      email: (input.email || user.email || '').slice(0, 254),
      ...(input.schoolId ? { schoolId: input.schoolId.slice(0, 64) } : {}),
      language: input.language,
      themePreference: input.themePreference,
      ...(input.settingsJson ? { settingsJson: input.settingsJson.slice(0, 19500) } : {}),
      updatedAt: rtdbServerTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, errorMessage: err instanceof Error ? err.message : String(err) };
  }
}

export async function loadRtdbAccountSnapshot(uid?: string): Promise<RtdbAccountSnapshotRecord | null> {
  const targetUid = uid?.trim() || auth.currentUser?.uid;
  if (!targetUid) return null;
  try {
    const snap = await rtdbGet(rtdbRef(rtdb, `account_snapshots/${targetUid}`));
    if (!snap.exists()) return null;
    const raw = snap.val() as Record<string, unknown>;
    return {
      uid: targetUid,
      role: typeof raw.role === 'string' ? raw.role : 'pending',
      displayName: typeof raw.displayName === 'string' ? raw.displayName : 'PSMS User',
      email: typeof raw.email === 'string' ? raw.email : '',
      schoolId: typeof raw.schoolId === 'string' ? raw.schoolId : undefined,
      language: raw.language === 'en' ? 'en' : 'bn',
      themePreference:
        raw.themePreference === 'dark' || raw.themePreference === 'system'
          ? raw.themePreference
          : 'light',
      settingsJson: typeof raw.settingsJson === 'string' ? raw.settingsJson : undefined,
      updatedAt:
        typeof raw.updatedAt === 'number' || typeof raw.updatedAt === 'string'
          ? raw.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function syncOwnFirebaseProfile(patch: {
  displayName: string;
  phone?: string;
  fatherName?: string;
  motherName?: string;
  dob?: string;
  gender?: 'Male' | 'Female' | 'Other';
  presentAddress?: string;
  permanentAddress?: string;
  emergencyContact?: string;
  photoUrl?: string;
}): Promise<{
  ok: boolean;
  syncedCloud: boolean;
  rtdbOk: boolean;
  errorCode?: 'NOT_AUTHENTICATED' | 'PERMISSION_DENIED' | 'WRITE_FAILED';
  errorMessage?: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      syncedCloud: false,
      rtdbOk: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in is required.',
    };
  }
  const cleanName = patch.displayName.trim().slice(0, 120);
  const cleanPhone = (patch.phone ?? '').trim().slice(0, 24);
  if (!cleanName) {
    return {
      ok: false,
      syncedCloud: false,
      rtdbOk: false,
      errorCode: 'WRITE_FAILED',
      errorMessage: 'Display name is required.',
    };
  }

  const rawPhoto = (patch.photoUrl ?? '').trim();
  const isHttpPhoto = /^https?:\/\//i.test(rawPhoto);
  const safeCompactPhoto =
    rawPhoto.length > 0 && (isHttpPhoto || rawPhoto.length <= 2048) ? rawPhoto.slice(0, 2048) : undefined;

  await updateProfile(user, {
    displayName: cleanName,
    ...(safeCompactPhoto && isHttpPhoto ? { photoURL: safeCompactPhoto } : {}),
  }).catch(() => {});

  const safeUpdate: Record<string, unknown> = {
    displayName: cleanName,
    phone: cleanPhone,
    updatedAt: serverTimestamp(),
  };
  if (patch.fatherName !== undefined) safeUpdate.fatherName = patch.fatherName.trim().slice(0, 120);
  if (patch.motherName !== undefined) safeUpdate.motherName = patch.motherName.trim().slice(0, 120);
  if (patch.dob !== undefined) safeUpdate.dob = patch.dob.trim().slice(0, 24);
  if (patch.gender !== undefined) safeUpdate.gender = patch.gender;
  if (patch.presentAddress !== undefined) safeUpdate.presentAddress = patch.presentAddress.trim().slice(0, 240);
  if (patch.permanentAddress !== undefined) safeUpdate.permanentAddress = patch.permanentAddress.trim().slice(0, 240);
  if (patch.emergencyContact !== undefined) safeUpdate.emergencyContact = patch.emergencyContact.trim().slice(0, 64);
  if (safeCompactPhoto) {
    safeUpdate.photoUrl = safeCompactPhoto;
  }

  let fsErrorCode: 'PERMISSION_DENIED' | 'WRITE_FAILED' | undefined;
  let fsErrorMessage: string | undefined;
  const fsOk = await updateDoc(doc(db, 'users', user.uid), safeUpdate)
    .then(() => true)
    .catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      fsErrorCode = msg.toLowerCase().includes('permission') ? 'PERMISSION_DENIED' : 'WRITE_FAILED';
      fsErrorMessage = msg;
      console.error('Firestore profile sync failed:', msg);
      return false;
    });

  const existingRtdb = await getRealtimeUserAccount(user.uid);
  let rtdbErrorCode: 'PERMISSION_DENIED' | 'WRITE_FAILED' | undefined;
  let rtdbErrorMessage: string | undefined;
  let rtdbOk = true;
  if (existingRtdb) {
    rtdbOk = await rtdbUpdate(rtdbRef(rtdb, `users/${user.uid}`), {
      uid: user.uid,
      email: existingRtdb.email || user.email || '',
      displayName: cleanName,
      phone: cleanPhone,
      recoveryPhone: cleanPhone,
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    })
      .then(() => true)
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        rtdbErrorCode = msg.toLowerCase().includes('permission') ? 'PERMISSION_DENIED' : 'WRITE_FAILED';
        rtdbErrorMessage = msg;
        return false;
      });
  }

  if (!fsOk) {
    return {
      ok: false,
      syncedCloud: false,
      rtdbOk,
      errorCode: fsErrorCode ?? 'WRITE_FAILED',
      errorMessage: fsErrorMessage,
    };
  }
  return {
    ok: true,
    syncedCloud: true,
    rtdbOk,
    ...(rtdbOk ? {} : { errorCode: rtdbErrorCode, errorMessage: rtdbErrorMessage }),
  };
}

export async function reauthenticateCurrentFirebaseUser(
  currentPassword?: string
): Promise<{ ok: boolean; errorBn?: string; errorEn?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      errorBn: 'বর্তমান Firebase সেশন সক্রিয় নেই।',
      errorEn: 'No active Firebase authentication session found.',
    };
  }
  const hasPasswordProvider = user.providerData?.some((p) => p.providerId === 'password');
  const hasGoogleProvider = user.providerData?.some((p) => p.providerId === 'google.com');

  try {
    if (hasPasswordProvider && user.email) {
      if (!currentPassword || !currentPassword.trim()) {
        return {
          ok: false,
          errorBn: 'নিরাপত্তা যাচাইয়ের জন্য বর্তমান পাসওয়ার্ড লিখুন।',
          errorEn: 'Enter your current password to verify identity.',
        };
      }
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
      return { ok: true };
    }
    if (hasGoogleProvider) {
      await reauthenticateWithPopup(user, googleProvider);
      return { ok: true };
    }
    return {
      ok: false,
      errorBn: 'পুনরায় যাচাই সমর্থিত নয়; পুনরায় লগইন করুন।',
      errorEn: 'Re-authentication required; please sign in again.',
    };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      return {
        ok: false,
        errorBn: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়।',
        errorEn: 'The current password you entered is incorrect.',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        ok: false,
        errorBn: 'অতিরিক্ত চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।',
        errorEn: 'Too many attempts. Please wait a moment and try again.',
      };
    }
    if (code === 'auth/popup-closed-by-user') {
      return {
        ok: false,
        errorBn: 'Google যাচাই পপ-আপ বাতিল করা হয়েছে।',
        errorEn: 'Google verification popup was closed.',
      };
    }
    return {
      ok: false,
      errorBn: err instanceof Error ? err.message : 'পরিচয় যাচাই করা যায়নি।',
      errorEn: err instanceof Error ? err.message : 'Identity verification failed.',
    };
  }
}

export async function updateFirebasePasswordSafely(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; errorBn?: string; errorEn?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      errorBn: 'Firebase পাসওয়ার্ড পরিবর্তন করতে ইমেইল-পাসওয়ার্ড সেশন প্রয়োজন।',
      errorEn: 'An active email/password Firebase session is required.',
    };
  }
  const reauth = await reauthenticateCurrentFirebaseUser(currentPassword);
  if (!reauth.ok) return reauth;
  try {
    await updatePassword(user, newPassword);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errorBn: `পাসওয়ার্ড আপডেট ব্যর্থ হয়েছে: ${msg}`,
      errorEn: `Password update failed: ${msg}`,
    };
  }
}

export async function requestFirebaseEmailChangeSafely(
  newEmail: string,
  currentPassword?: string
): Promise<{ ok: boolean; errorBn?: string; errorEn?: string }> {
  const user = auth.currentUser;
  const cleanNewEmail = newEmail.trim().toLowerCase();
  if (!user) {
    return {
      ok: false,
      errorBn: 'ইমেইল পরিবর্তনের জন্য সক্রিয় Firebase লগইন প্রয়োজন।',
      errorEn: 'Active Firebase sign-in is required to update email.',
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanNewEmail)) {
    return {
      ok: false,
      errorBn: 'সঠিক নতুন ইমেইল ঠিকানা দিন।',
      errorEn: 'Provide a valid new email address.',
    };
  }
  const reauth = await reauthenticateCurrentFirebaseUser(currentPassword);
  if (!reauth.ok) return reauth;
  try {
    await verifyBeforeUpdateEmail(user, cleanNewEmail, getVerificationActionCodeSettings());
    return { ok: true };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : '';
    if (code === 'auth/email-already-in-use') {
      return {
        ok: false,
        errorBn: 'এই ইমেইলটি ইতিমধ্যে অন্য একটি অ্যাকাউন্টে ব্যবহৃত হচ্ছে।',
        errorEn: 'This email is already in use by another account.',
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        ok: false,
        errorBn: 'Firebase Console-এ verifyBeforeUpdateEmail বা ইমেইল পরিবর্তন সক্রিয় করতে হবে।',
        errorEn: 'Email change verification must be enabled in Firebase Authentication settings.',
      };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorBn: msg, errorEn: msg };
  }
}

export async function refreshCurrentFirebaseEmailAndSync(): Promise<{
  ok: boolean;
  email?: string;
  emailVerified?: boolean;
  errorBn?: string;
  errorEn?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      errorBn: 'সক্রিয় Firebase লগইন পাওয়া যায়নি।',
      errorEn: 'No active Firebase session found.',
    };
  }
  try {
    await user.reload();
    const reloaded = auth.currentUser;
    if (!reloaded) return { ok: false };
    if (reloaded.emailVerified && reloaded.email) {
      await updateDoc(doc(db, 'users', reloaded.uid), {
        email: reloaded.email,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      await rtdbUpdate(rtdbRef(rtdb, `users/${reloaded.uid}`), {
        email: reloaded.email,
        updatedByUid: reloaded.uid,
        updatedAt: rtdbServerTimestamp(),
      }).catch(() => {});
    }
    return {
      ok: true,
      email: reloaded.email ?? undefined,
      emailVerified: Boolean(reloaded.emailVerified),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorBn: msg, errorEn: msg };
  }
}

export function normalizeBdPhoneToE164(phoneRaw: string): string | null {
  const digits = phoneRaw.replace(/[^\d+]/g, '');
  if (/^\+8801[3-9]\d{8}$/.test(digits)) return digits;
  if (/^8801[3-9]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^01[3-9]\d{8}$/.test(digits)) return `+88${digits}`;
  if (/^\+[1-9]\d{7,14}$/.test(digits)) return digits;
  return null;
}

export async function sendFirebasePhoneOtpVerification(
  containerOrId: string | HTMLElement,
  phoneRaw: string
): Promise<{
  ok: boolean;
  confirmationResult?: ConfirmationResult;
  e164Phone?: string;
  errorBn?: string;
  errorEn?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      errorBn: 'Firebase SMS OTP যাচাইয়ের জন্য সক্রিয় লগইন প্রয়োজন।',
      errorEn: 'Active Firebase sign-in is required for SMS OTP verification.',
    };
  }
  const e164 = normalizeBdPhoneToE164(phoneRaw);
  if (!e164) {
    return {
      ok: false,
      errorBn: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX বা +88017XXXXXXXX)।',
      errorEn: 'Enter a valid mobile number (e.g., 017XXXXXXXX or +88017XXXXXXXX).',
    };
  }
  let verifier: RecaptchaVerifier | null = null;
  try {
    verifier = new RecaptchaVerifier(auth, containerOrId, { size: 'invisible' });
    const confirmationResult = await linkWithPhoneNumber(user, e164, verifier);
    return { ok: true, confirmationResult, e164Phone: e164 };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : '';
    if (code === 'auth/provider-already-linked' && verifier) {
      try {
        const confirmationResult = await signInWithPhoneNumber(auth, e164, verifier);
        return { ok: true, confirmationResult, e164Phone: e164 };
      } catch (innerErr) {
        const msg = innerErr instanceof Error ? innerErr.message : String(innerErr);
        return { ok: false, errorBn: msg, errorEn: msg };
      }
    }
    if (
      code === 'auth/billing-not-enabled' ||
      code === 'auth/operation-not-allowed' ||
      code === 'auth/quota-exceeded'
    ) {
      return {
        ok: false,
        errorBn:
          'Firebase Console-এ Phone Authentication (SMS OTP) সক্রিয়/বিলিং কনফিগার করা নেই। ভুয়া OTP ব্যবহার করা হয় না—অনুগ্রহ করে Firebase Console থেকে Phone provider সক্রিয় করুন।',
        errorEn:
          'Firebase Phone Authentication (SMS OTP) is not enabled or requires SMS quota in Firebase Console. Configure Phone provider to send live OTP.',
      };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorBn: msg, errorEn: msg };
  } finally {
    try {
      verifier?.clear();
    } catch {
      // ignore cleanup error
    }
  }
}

export async function confirmFirebasePhoneOtpVerification(
  confirmationResult: ConfirmationResult,
  otpCode: string,
  e164Phone: string
): Promise<{ ok: boolean; errorBn?: string; errorEn?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      errorBn: 'সক্রিয় ব্যবহারকারী পাওয়া যায়নি।',
      errorEn: 'No signed-in Firebase user.',
    };
  }
  try {
    await confirmationResult.confirm(otpCode.trim());
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : '';
    if (code === 'auth/invalid-verification-code') {
      return {
        ok: false,
        errorBn: 'প্রদত্ত ৬ সংখ্যার OTP কোডটি সঠিক নয়।',
        errorEn: 'The verification OTP code is invalid.',
      };
    }
    if (code === 'auth/credential-already-in-use') {
      try {
        const cred = PhoneAuthProvider.credential(confirmationResult.verificationId, otpCode.trim());
        await updatePhoneNumber(user, cred);
      } catch (innerErr) {
        const msg = innerErr instanceof Error ? innerErr.message : String(innerErr);
        return { ok: false, errorBn: msg, errorEn: msg };
      }
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, errorBn: msg, errorEn: msg };
    }
  }

  await updateDoc(doc(db, 'users', user.uid), {
    phone: e164Phone,
    mobileVerified: true,
    updatedAt: serverTimestamp(),
  }).catch(() => {});
  return { ok: true };
}

export function getFirebaseEnrolledMfaFactors(): MultiFactorInfo[] {
  const user = auth.currentUser;
  if (!user) return [];
  try {
    return multiFactor(user).enrolledFactors ?? [];
  } catch {
    return [];
  }
}

export async function startFirebasePhoneMfaEnrollment(
  phoneRaw: string,
  containerOrId: string | HTMLElement
): Promise<{ ok: boolean; verificationId?: string; errorBn?: string; errorEn?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      errorBn: '2FA চালু করতে সক্রিয় Firebase লগইন প্রয়োজন।',
      errorEn: 'Active Firebase sign-in is required to enroll 2FA.',
    };
  }
  const e164 = normalizeBdPhoneToE164(phoneRaw);
  if (!e164) {
    return {
      ok: false,
      errorBn: 'সঠিক মোবাইল নম্বর দিন।',
      errorEn: 'Enter a valid mobile number.',
    };
  }
  let verifier: RecaptchaVerifier | null = null;
  try {
    verifier = new RecaptchaVerifier(auth, containerOrId, { size: 'invisible' });
    const session = await multiFactor(user).getSession();
    const provider = new PhoneAuthProvider(auth);
    const verificationId = await provider.verifyPhoneNumber({ phoneNumber: e164, session }, verifier);
    return { ok: true, verificationId };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code ?? '')
        : '';
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/unsupported-first-factor' ||
      code === 'auth/billing-not-enabled'
    ) {
      return {
        ok: false,
        errorBn:
          'Firebase Multi-Factor Authentication (SMS 2FA) চালু করতে Firebase Console-এ Identity Platform / SMS MFA সক্রিয় করতে হবে।',
        errorEn:
          'Firebase SMS 2FA requires Identity Platform / Multi-Factor Authentication to be enabled in Firebase Console.',
      };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorBn: msg, errorEn: msg };
  } finally {
    try {
      verifier?.clear();
    } catch {
      // ignore cleanup error
    }
  }
}

export async function finishFirebasePhoneMfaEnrollment(
  verificationId: string,
  otpCode: string,
  displayName = 'Primary Mobile'
): Promise<{ ok: boolean; errorBn?: string; errorEn?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, errorBn: 'লগইন সেশন নেই।', errorEn: 'Not signed in.' };
  }
  try {
    const cred = PhoneAuthProvider.credential(verificationId, otpCode.trim());
    const assertion = PhoneMultiFactorGenerator.assertion(cred);
    await multiFactor(user).enroll(assertion, displayName);
    await updateDoc(doc(db, 'users', user.uid), {
      twoFactorEnabled: true,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorBn: msg, errorEn: msg };
  }
}

export async function unenrollFirebaseMfaFactor(
  factorUid: string
): Promise<{ ok: boolean; errorBn?: string; errorEn?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, errorBn: 'লগইন সেশন নেই।', errorEn: 'Not signed in.' };
  }
  try {
    await multiFactor(user).unenroll(factorUid);
    const remaining = multiFactor(user).enrolledFactors ?? [];
    await updateDoc(doc(db, 'users', user.uid), {
      twoFactorEnabled: remaining.length > 0,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorBn: msg, errorEn: msg };
  }
}

export interface RtdbSchoolProfilePatch {
  schoolId: string;
  nameBn?: string;
  nameEn?: string;
  headTeacher?: string;
  email?: string;
  mobile?: string;
  eiin?: string;
  fullAddress?: string;
  status?: string;
}

export interface RtdbTeacherPatch {
  teacherId: string;
  schoolId: string;
  nameBn?: string;
  nameEn?: string;
  email?: string;
  mobile?: string;
  designation?: string;
  status?: string;
}

export interface RtdbStudentPatch {
  studentId: string;
  schoolId: string;
  nameBn?: string;
  nameEn?: string;
  className?: string;
  section?: string;
  roll?: number | string;
  guardianMobile?: string;
  status?: string;
}

export function reconnectRtdbClient(): void {
  try {
    goOnline(rtdb);
  } catch {
    // Non-fatal
  }
}

export function subscribeRtdbSchoolScope(
  schoolId: string,
  callbacks: {
    onProfile?: (patch: RtdbSchoolProfilePatch) => void;
    onTeachers?: (list: RtdbTeacherPatch[]) => void;
    onStudents?: (list: RtdbStudentPatch[]) => void;
    onError?: (err: string) => void;
  },
  options?: {
    role?: Role;
    studentId?: string;
    linkedStudentIds?: string[];
  }
): () => void {
  const cleanSchoolId = schoolId.trim();
  if (!cleanSchoolId) return () => {};
  const role = options?.role;
  const isStaffOrAdmin =
    !role || role === 'central_admin' || role === 'school_admin' || role === 'teacher';

  const unsubs: Array<() => void> = [];

  unsubs.push(
    onValue(
      rtdbRef(rtdb, `schools/${cleanSchoolId}/profile`),
      (snapshot) => {
        const raw = snapshot.val() as Record<string, unknown> | null;
        if (!raw || typeof raw !== 'object') return;
        callbacks.onProfile?.({
          schoolId: cleanSchoolId,
          nameBn: typeof raw.nameBn === 'string' ? raw.nameBn : undefined,
          nameEn: typeof raw.nameEn === 'string' ? raw.nameEn : undefined,
          headTeacher: typeof raw.headTeacher === 'string' ? raw.headTeacher : undefined,
          email: typeof raw.email === 'string' ? raw.email : undefined,
          mobile: typeof raw.mobile === 'string' ? raw.mobile : undefined,
          eiin: typeof raw.eiin === 'string' ? raw.eiin : undefined,
          fullAddress: typeof raw.fullAddress === 'string' ? raw.fullAddress : undefined,
          status: typeof raw.status === 'string' ? raw.status : undefined,
        });
      },
      (err) => callbacks.onError?.(`schools/${cleanSchoolId}/profile: ${err instanceof Error ? err.message : String(err)}`)
    )
  );

  if (isStaffOrAdmin) {
    unsubs.push(
      onValue(
        rtdbRef(rtdb, `schools/${cleanSchoolId}/teachers`),
        (snapshot) => {
          const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
          if (!raw || typeof raw !== 'object') return;
          const list: RtdbTeacherPatch[] = Object.entries(raw).map(([tid, item]) => ({
            teacherId: typeof item.teacherId === 'string' ? item.teacherId : tid,
            schoolId: cleanSchoolId,
            nameBn: typeof item.nameBn === 'string' ? item.nameBn : undefined,
            nameEn: typeof item.nameEn === 'string' ? item.nameEn : undefined,
            email: typeof item.email === 'string' ? item.email : undefined,
            mobile: typeof item.mobile === 'string' ? item.mobile : undefined,
            designation: typeof item.designation === 'string' ? item.designation : undefined,
            status: typeof item.status === 'string' ? item.status : undefined,
          }));
          callbacks.onTeachers?.(list);
        },
        (err) => callbacks.onError?.(`schools/${cleanSchoolId}/teachers: ${err instanceof Error ? err.message : String(err)}`)
      )
    );

    unsubs.push(
      onValue(
        rtdbRef(rtdb, `schools/${cleanSchoolId}/students`),
        (snapshot) => {
          const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
          if (!raw || typeof raw !== 'object') return;
          const list: RtdbStudentPatch[] = Object.entries(raw).map(([sid, item]) => ({
            studentId: typeof item.studentId === 'string' ? item.studentId : sid,
            schoolId: cleanSchoolId,
            nameBn: typeof item.nameBn === 'string' ? item.nameBn : undefined,
            nameEn: typeof item.nameEn === 'string' ? item.nameEn : undefined,
            className: typeof item.className === 'string' ? item.className : undefined,
            section: typeof item.section === 'string' ? item.section : undefined,
            roll: typeof item.roll === 'number' || typeof item.roll === 'string' ? item.roll : undefined,
            guardianMobile: typeof item.guardianMobile === 'string' ? item.guardianMobile : undefined,
            status: typeof item.status === 'string' ? item.status : undefined,
          }));
          callbacks.onStudents?.(list);
        },
        (err) => callbacks.onError?.(`schools/${cleanSchoolId}/students: ${err instanceof Error ? err.message : String(err)}`)
      )
    );
  } else if (role === 'guardian') {
    const childIds = Array.from(
      new Set(
        [options?.studentId, ...(options?.linkedStudentIds ?? [])]
          .map((id) => (typeof id === 'string' ? id.trim() : ''))
          .filter(Boolean)
      )
    );
    const childSnapshotMap = new Map<string, RtdbStudentPatch>();
    childIds.forEach((childId) => {
      unsubs.push(
        onValue(
          rtdbRef(rtdb, `schools/${cleanSchoolId}/students/${childId}`),
          (snapshot) => {
            const raw = snapshot.val() as Record<string, unknown> | null;
            if (!raw || typeof raw !== 'object') return;
            childSnapshotMap.set(childId, {
              studentId: typeof raw.studentId === 'string' ? raw.studentId : childId,
              schoolId: cleanSchoolId,
              nameBn: typeof raw.nameBn === 'string' ? raw.nameBn : undefined,
              nameEn: typeof raw.nameEn === 'string' ? raw.nameEn : undefined,
              className: typeof raw.className === 'string' ? raw.className : undefined,
              section: typeof raw.section === 'string' ? raw.section : undefined,
              roll: typeof raw.roll === 'number' || typeof raw.roll === 'string' ? raw.roll : undefined,
              guardianMobile: typeof raw.guardianMobile === 'string' ? raw.guardianMobile : undefined,
              status: typeof raw.status === 'string' ? raw.status : undefined,
            });
            callbacks.onStudents?.(Array.from(childSnapshotMap.values()));
          },
          (err) => callbacks.onError?.(`schools/${cleanSchoolId}/students/${childId}: ${err instanceof Error ? err.message : String(err)}`)
        )
      );
    });
  }

  return () => {
    unsubs.forEach((fn) => fn());
  };
}


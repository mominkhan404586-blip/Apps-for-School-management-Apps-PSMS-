import crypto from 'node:crypto';

export const BOOT_CENTRAL_ADMIN_EMAIL = 'mominkhan404586@gmail.com';

export interface VerifiedFirebaseCaller {
  authenticated: true;
  uid: string;
  email: string;
  emailVerified: boolean;
  isCentralAdmin: boolean;
  role: 'central_admin' | 'school_admin' | 'teacher' | 'guardian' | 'authenticated_user';
  schoolId?: string;
}

export interface PortalTokenPayload {
  uid: string;
  role: 'central_admin' | 'school_admin' | 'teacher' | 'guardian';
  displayName: string;
  email?: string;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  guardianMobile?: string;
  linkedStudentIds?: string[];
  sessionEpoch?: number;
  iat: number;
  exp: number;
}

export interface VerifiedCaller extends VerifiedFirebaseCaller {
  authKind: 'firebase' | 'portal_token';
  teacherId?: string;
  parentId?: string;
  guardianMobile?: string;
  linkedStudentIds?: string[];
  displayName?: string;
  sessionEpoch?: number;
}

export interface ResolvedFirestoreIdentity {
  role: VerifiedFirebaseCaller['role'];
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  studentId?: string;
  linkedStudentIds?: string[];
}

export interface DbCallerEnrichment {
  role?: 'school_admin' | 'teacher' | 'guardian';
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  guardianMobile?: string;
  linkedStudentIds?: string[];
}

export function mergeFirebaseAndDbCallerIdentity(
  resolved: ResolvedFirestoreIdentity,
  dbMatch: DbCallerEnrichment
): {
  role: VerifiedCaller['role'];
  isCentralAdmin: boolean;
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  guardianMobile?: string;
  linkedStudentIds?: string[];
} {
  const finalRole: VerifiedCaller['role'] =
    resolved.role !== 'authenticated_user'
      ? resolved.role
      : dbMatch.role ?? 'authenticated_user';
  const cleanResolvedSchool =
    resolved.schoolId && resolved.schoolId.toLowerCase() !== 'global'
      ? resolved.schoolId
      : undefined;
  const mergedLinkedStudentIds =
    resolved.linkedStudentIds && resolved.linkedStudentIds.length > 0
      ? resolved.linkedStudentIds
      : dbMatch.linkedStudentIds && dbMatch.linkedStudentIds.length > 0
        ? dbMatch.linkedStudentIds
        : resolved.studentId
          ? [resolved.studentId]
          : undefined;
  return {
    role: finalRole,
    isCentralAdmin: finalRole === 'central_admin',
    schoolId: cleanResolvedSchool ?? dbMatch.schoolId ?? resolved.schoolId,
    teacherId:
      finalRole === 'teacher'
        ? resolved.teacherId ?? (dbMatch.role === 'teacher' ? dbMatch.teacherId : undefined)
        : resolved.teacherId,
    parentId:
      finalRole === 'guardian'
        ? resolved.parentId ?? (dbMatch.role === 'guardian' ? dbMatch.parentId : undefined)
        : resolved.parentId,
    guardianMobile: finalRole === 'guardian' ? dbMatch.guardianMobile : undefined,
    linkedStudentIds: finalRole === 'guardian' ? mergedLinkedStudentIds : undefined,
  };
}

let ephemeralProcessSecret: string | null = null;

export function getEphemeralProcessSigningSecret(): string {
  const fromEnv = process.env.PORTAL_TOKEN_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  if (!ephemeralProcessSecret) {
    ephemeralProcessSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralProcessSecret;
}

export function signPortalBearerToken(
  claims: Omit<PortalTokenPayload, 'iat' | 'exp'> & { ttlMs?: number },
  signingSecret?: string
): string {
  const secret = signingSecret?.trim() || getEphemeralProcessSigningSecret();
  const now = Date.now();
  const ttlMs = Math.max(60_000, Math.min(30 * 24 * 60 * 60 * 1000, claims.ttlMs ?? 7 * 24 * 60 * 60 * 1000));
  const payload: PortalTokenPayload = {
    uid: claims.uid,
    role: claims.role,
    displayName: claims.displayName,
    ...(claims.email ? { email: claims.email } : {}),
    ...(claims.schoolId ? { schoolId: claims.schoolId } : {}),
    ...(claims.teacherId ? { teacherId: claims.teacherId } : {}),
    ...(claims.parentId ? { parentId: claims.parentId } : {}),
    ...(claims.guardianMobile ? { guardianMobile: claims.guardianMobile } : {}),
    ...(Array.isArray(claims.linkedStudentIds) ? { linkedStudentIds: claims.linkedStudentIds } : {}),
    ...(typeof claims.sessionEpoch === 'number' ? { sessionEpoch: claims.sessionEpoch } : {}),
    iat: now,
    exp: now + ttlMs,
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(bodyB64)
    .digest('base64url');
  return `psms1.${bodyB64}.${sigB64}`;
}

export function verifyPortalBearerToken(
  token: string,
  signingSecret?: string,
  nowMs = Date.now()
): PortalTokenPayload | null {
  if (!token || typeof token !== 'string' || !token.startsWith('psms1.')) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;

  const secret = signingSecret?.trim() || getEphemeralProcessSigningSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(bodyB64)
    .digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(bodyB64, 'base64url').toString('utf8')
    ) as Partial<PortalTokenPayload>;
    if (
      !decoded ||
      typeof decoded.uid !== 'string' ||
      !decoded.uid ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= nowMs
    ) {
      return null;
    }
    if (
      decoded.role !== 'central_admin' &&
      decoded.role !== 'school_admin' &&
      decoded.role !== 'teacher' &&
      decoded.role !== 'guardian'
    ) {
      return null;
    }
    return decoded as PortalTokenPayload;
  } catch {
    return null;
  }
}

export function isCentralAdminEmail(
  email: string | null | undefined,
  bootAdminEmail = BOOT_CENTRAL_ADMIN_EMAIL
): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === bootAdminEmail.trim().toLowerCase();
}

export function extractBearerToken(
  authorizationHeader: string | undefined,
  fallbackBodyToken?: unknown
): string {
  if (typeof authorizationHeader === 'string') {
    const match = authorizationHeader.match(/^bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();
    if (token) return token;
  }
  if (typeof fallbackBodyToken === 'string' && fallbackBodyToken.trim()) {
    return fallbackBodyToken.trim();
  }
  return '';
}

export function resolveAllowedCorsOrigin(
  originHeader: string | undefined,
  hostHeader?: string | undefined,
  extraAllowedUrls: string[] = []
): string | null {
  if (!originHeader || typeof originHeader !== 'string') return null;
  const trimmed = originHeader.trim();
  if (!trimmed || trimmed === 'null') return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  const hostname = parsed.hostname.toLowerCase();

  // Exact Capacitor / Ionic native WebView local origins
  if (
    (protocol === 'capacitor:' && hostname === 'localhost') ||
    (protocol === 'ionic:' && hostname === 'localhost')
  ) {
    return `${protocol}//${parsed.host}`;
  }

  // Loopback dev / emulator / Capacitor HTTPS bridge
  if (
    (protocol === 'http:' || protocol === 'https:') &&
    (hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '10.0.2.2' ||
      hostname === '[::1]' ||
      hostname === '::1')
  ) {
    return `${protocol}//${parsed.host}`;
  }

  if (protocol !== 'https:') {
    return null;
  }

  // Verified HTTPS hosting suffixes for Cloud Run, Firebase Hosting, GitHub Pages & official domain
  if (
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.web.app') ||
    hostname.endsWith('.firebaseapp.com') ||
    hostname.endsWith('.github.io') ||
    hostname === 'psms.gov.bd' ||
    hostname.endsWith('.psms.gov.bd')
  ) {
    return `${protocol}//${parsed.host}`;
  }

  // Same host as current request (reverse proxy / custom domain)
  if (hostHeader) {
    const cleanHost = hostHeader.split(',')[0]?.trim().toLowerCase();
    if (cleanHost && parsed.host.toLowerCase() === cleanHost) {
      return `${protocol}//${parsed.host}`;
    }
  }

  // Explicit configured production URLs
  for (const candidate of extraAllowedUrls) {
    if (!candidate) continue;
    try {
      const candidateUrl = new URL(candidate);
      if (candidateUrl.origin.toLowerCase() === parsed.origin.toLowerCase()) {
        return parsed.origin;
      }
    } catch {
      // ignore invalid config url
    }
  }

  return null;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function createSlidingWindowRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
}) {
  const buckets = new Map<string, number[]>();

  return {
    check(key: string, nowMs = Date.now()): RateLimitResult {
      const normalizedKey = (key || 'anonymous').slice(0, 160);
      const cutoff = nowMs - options.windowMs;
      const existing = (buckets.get(normalizedKey) ?? []).filter((ts) => ts > cutoff);

      if (existing.length >= options.maxRequests) {
        const oldest = existing[0] ?? nowMs;
        const retryAfterMs = Math.max(1000, oldest + options.windowMs - nowMs);
        buckets.set(normalizedKey, existing);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      existing.push(nowMs);
      buckets.set(normalizedKey, existing);
      if (buckets.size > 2000) {
        for (const [k, list] of buckets.entries()) {
          const fresh = list.filter((ts) => ts > cutoff);
          if (fresh.length === 0) buckets.delete(k);
          else buckets.set(k, fresh);
        }
      }

      return {
        allowed: true,
        remaining: Math.max(0, options.maxRequests - existing.length),
        retryAfterSeconds: 0,
      };
    },
  };
}

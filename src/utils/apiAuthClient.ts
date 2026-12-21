import { auth, getFirebaseIdToken } from '../firebase';
import { isStaticHostedWithoutBackend, resolveApiUrl } from './deploymentConfig';

export const PORTAL_API_TOKEN_STORAGE_KEY = 'psms_portal_api_token_v1';

export function savePortalApiToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (token && token.trim()) {
      window.localStorage.setItem(PORTAL_API_TOKEN_STORAGE_KEY, token.trim());
    } else {
      window.localStorage.removeItem(PORTAL_API_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage errors
  }
}

export function loadPortalApiToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PORTAL_API_TOKEN_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function clearPortalApiToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PORTAL_API_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const getStoredPortalBearerToken = loadPortalApiToken;
export const clearStoredPortalBearerToken = clearPortalApiToken;

export async function hasVerifiedFirebaseAuthSession(): Promise<boolean> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return false;
  }
  const token = await getFirebaseIdToken(false).catch(() => null);
  return Boolean(token);
}

export async function hasActiveApiAuthSession(): Promise<boolean> {
  if (await hasVerifiedFirebaseAuthSession()) {
    return true;
  }
  return Boolean(loadPortalApiToken());
}

export async function getVerifiedFirebaseBearerHeader(): Promise<Record<string, string>> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return {};
  }
  const token = await getFirebaseIdToken(false).catch(() => null);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function authorizedApiFetch(
  apiPath: string,
  init: RequestInit = {}
): Promise<Response> {
  const resolvedUrl = resolveApiUrl(apiPath);
  if (isStaticHostedWithoutBackend() && resolvedUrl.startsWith('/api/')) {
    return new Response(
      JSON.stringify({ ok: false, error: 'STATIC_HOST_NO_BACKEND' }),
      {
        status: 503,
        statusText: 'Static host has no Express backend',
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
  const headers = new Headers(init.headers ?? {});
  const hasExplicitAuth = headers.has('Authorization');
  let usedPortalToken = false;
  if (!hasExplicitAuth) {
    const firebaseToken =
      auth.currentUser && auth.currentUser.emailVerified
        ? await getFirebaseIdToken(false).catch(() => null)
        : null;
    const portalToken = firebaseToken ? null : loadPortalApiToken();
    const token = firebaseToken || portalToken;
    usedPortalToken = Boolean(!firebaseToken && portalToken);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  const firstResp = await fetch(resolvedUrl, {
    ...init,
    headers,
  });
  if (
    firstResp.status === 401 &&
    !hasExplicitAuth &&
    auth.currentUser &&
    (auth.currentUser.emailVerified || usedPortalToken)
  ) {
    const refreshedToken = await getFirebaseIdToken(true).catch(() => null);
    if (refreshedToken) {
      const retryHeaders = new Headers(init.headers ?? {});
      retryHeaders.set('Authorization', `Bearer ${refreshedToken}`);
      return fetch(resolvedUrl, {
        ...init,
        headers: retryHeaders,
      });
    }
  }
  return firstResp;
}

import { auth, getFirebaseIdToken } from '../firebase';
import { resolveApiUrl } from './deploymentConfig';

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
  const headers = new Headers(init.headers ?? {});
  if (!headers.has('Authorization')) {
    const firebaseToken =
      auth.currentUser && auth.currentUser.emailVerified
        ? await getFirebaseIdToken(false).catch(() => null)
        : null;
    const token = firebaseToken || loadPortalApiToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  return fetch(resolveApiUrl(apiPath), {
    ...init,
    headers,
  });
}

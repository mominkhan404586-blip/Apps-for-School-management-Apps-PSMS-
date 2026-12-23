import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ANDROID_APP_VERSION, isStaticHostedWithoutBackend } from '../utils/deploymentConfig';
import {
  evaluateUpdateAvailability,
  normalizeAppVersionManifest,
  persistLocalAppUpdateState,
  readLocalAppUpdateState,
  type AppUpdateStatus,
  type AppVersionManifest,
  type LocalAppUpdateState,
} from '../utils/appUpdateEngine';

declare const __PSMS_APP_VERSION__: string | undefined;
declare const __PSMS_BUILD_ID__: string | undefined;
declare const __PSMS_BUILT_AT_ISO__: string | undefined;

function getBuildDefaults() {
  const version =
    typeof __PSMS_APP_VERSION__ === 'string' && __PSMS_APP_VERSION__.trim()
      ? __PSMS_APP_VERSION__.trim()
      : ANDROID_APP_VERSION;
  const builtAtIso =
    typeof __PSMS_BUILT_AT_ISO__ === 'string' && !Number.isNaN(Date.parse(__PSMS_BUILT_AT_ISO__))
      ? __PSMS_BUILT_AT_ISO__
      : new Date().toISOString();
  const buildId =
    typeof __PSMS_BUILD_ID__ === 'string' && __PSMS_BUILD_ID__.trim()
      ? __PSMS_BUILD_ID__.trim()
      : `${version}-dev`;
  return { version, buildId, builtAtIso };
}

export interface AppUpdateController {
  installedVersion: string;
  installedBuildId: string;
  lastUpdatedAtIso: string;
  lastCheckedAtIso: string | null;
  remoteManifest: AppVersionManifest | null;
  updateAvailable: boolean;
  updateReason: 'sw_waiting' | 'new_version' | 'new_build' | 'none';
  versionHigher: boolean;
  swWaiting: boolean;
  isCapacitorNative: boolean;
  isStandalonePwa: boolean;
  status: AppUpdateStatus;
  errorText: string | null;
  checkForUpdates: () => Promise<void>;
  applyUpdateNow: () => Promise<void>;
}

const CHECK_INTERVAL_MS = 30 * 60 * 1000;

export function useAppUpdate(): AppUpdateController {
  const defaults = useMemo(() => getBuildDefaults(), []);
  const [localState, setLocalState] = useState<LocalAppUpdateState>(() =>
    readLocalAppUpdateState(defaults)
  );
  const [remoteManifest, setRemoteManifest] = useState<AppVersionManifest | null>(null);
  const [swWaiting, setSwWaiting] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean((window as unknown as { __PSMS_SW_UPDATE_READY__?: boolean }).__PSMS_SW_UPDATE_READY__);
  });
  const [status, setStatus] = useState<AppUpdateStatus>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);
  const checkingRef = useRef(false);

  const isCapacitorNative = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
  }, []);

  const isStandalonePwa = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  }, []);

  const checkForUpdates = useCallback(async () => {
    if (checkingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      return;
    }
    checkingRef.current = true;
    setStatus('checking');
    setErrorText(null);

    try {
      // Ask the browser's Service Worker to check for a newer worker script
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !isCapacitorNative) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update();
            if (reg.waiting) {
              setSwWaiting(true);
            }
          }
        } catch {
          // ignore SW update check errors (e.g. dev mode without SW)
        }
      }

      const bust = Date.now();
      const basePrefix =
        typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
          ? import.meta.env.BASE_URL
          : '/';
      const candidateUrls = isStaticHostedWithoutBackend()
        ? [`${basePrefix}version.json?t=${bust}`]
        : [`${basePrefix}version.json?t=${bust}`, `/api/app/version?t=${bust}`];

      let fetchedManifest: AppVersionManifest | null = null;
      for (const url of candidateUrls) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const json = await res.json();
          const parsed = normalizeAppVersionManifest(json);
          if (parsed) {
            fetchedManifest = parsed;
            break;
          }
        } catch {
          // try next candidate
        }
      }

      const checkedAtIso = new Date().toISOString();
      setLocalState((prev) => {
        const next: LocalAppUpdateState = { ...prev, lastCheckedAtIso: checkedAtIso };
        persistLocalAppUpdateState(next);
        return next;
      });

      if (fetchedManifest) {
        setRemoteManifest(fetchedManifest);
      }
      setStatus('idle');
    } catch {
      setStatus('error');
      setErrorText('Update check failed');
    } finally {
      checkingRef.current = false;
    }
  }, [isCapacitorNative]);

  useEffect(() => {
    const onSwUpdateReady = () => setSwWaiting(true);
    window.addEventListener('psms:sw-update-available', onSwUpdateReady);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    };
    const onOnline = () => void checkForUpdates();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    const initialTimer = window.setTimeout(() => {
      void checkForUpdates();
    }, 1500);
    const intervalId = window.setInterval(() => {
      void checkForUpdates();
    }, CHECK_INTERVAL_MS);

    return () => {
      window.removeEventListener('psms:sw-update-available', onSwUpdateReady);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdates]);

  const evaluation = useMemo(
    () =>
      evaluateUpdateAvailability({
        installedVersion: localState.installedVersion,
        installedBuildId: localState.installedBuildId,
        remoteManifest,
        swWaiting,
      }),
    [localState.installedVersion, localState.installedBuildId, remoteManifest, swWaiting]
  );

  const effectiveStatus: AppUpdateStatus =
    status === 'updating' || status === 'checking' || status === 'offline' || status === 'error'
      ? status
      : evaluation.updateAvailable
        ? 'update_available'
        : 'up_to_date';

  const applyUpdateNow = useCallback(async () => {
    setStatus('updating');
    setErrorText(null);

    try {
      // Preserve all localStorage / sessionStorage / IndexedDB user data!
      // Only record the updated timestamp and clear obsolete static HTTP asset caches.
      const nextState: LocalAppUpdateState = {
        installedVersion: remoteManifest?.version || localState.installedVersion,
        installedBuildId: remoteManifest?.buildId || localState.installedBuildId,
        lastUpdatedAtIso: new Date().toISOString(),
        lastCheckedAtIso: new Date().toISOString(),
        dismissedBuildId: null,
      };
      persistLocalAppUpdateState(nextState);
      setLocalState(nextState);

      const w = window as unknown as {
        __PSMS_APPLY_SW_UPDATE__?: () => Promise<void>;
      };

      if (!isCapacitorNative && typeof w.__PSMS_APPLY_SW_UPDATE__ === 'function') {
        await w.__PSMS_APPLY_SW_UPDATE__();
      } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !isCapacitorNative) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg?.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          } else {
            await reg?.update();
          }
        } catch {
          // continue to safe reload
        }
      }

      if ('caches' in window && !isCapacitorNative) {
        try {
          const keys = await window.caches.keys();
          await Promise.all(
            keys
              .filter((k) => !k.includes('bd-locations'))
              .map((k) => window.caches.delete(k).catch(() => false))
          );
        } catch {
          // ignore cache delete failures
        }
      }

      // Trigger in-place reload so the newest app bundle takes over without uninstalling
      window.setTimeout(() => {
        window.location.reload();
      }, 250);
    } catch {
      setStatus('error');
      setErrorText('Update failed');
    }
  }, [isCapacitorNative, localState.installedBuildId, localState.installedVersion, remoteManifest]);

  return {
    installedVersion: localState.installedVersion,
    installedBuildId: localState.installedBuildId,
    lastUpdatedAtIso: localState.lastUpdatedAtIso,
    lastCheckedAtIso: localState.lastCheckedAtIso,
    remoteManifest,
    updateAvailable: evaluation.updateAvailable,
    updateReason: evaluation.reason,
    versionHigher: evaluation.versionHigher,
    swWaiting,
    isCapacitorNative,
    isStandalonePwa,
    status: effectiveStatus,
    errorText,
    checkForUpdates,
    applyUpdateNow,
  };
}

export interface AppVersionManifest {
  version: string;
  buildId: string;
  releasedAtIso: string;
  titleBn: string;
  titleEn: string;
  notesBn: string[];
  notesEn: string[];
  apkUrl?: string;
  mandatory?: boolean;
}

export interface LocalAppUpdateState {
  installedVersion: string;
  installedBuildId: string;
  lastUpdatedAtIso: string;
  lastCheckedAtIso: string | null;
  dismissedBuildId: string | null;
}

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'update_available'
  | 'updating'
  | 'offline'
  | 'error';

export const APP_UPDATE_STORAGE_KEY = 'psms_app_update_state_v1';

export function sanitizeReleaseNotes(value: unknown, maxItems = 5): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 180))
    .slice(0, maxItems);
}

export function normalizeAppVersionManifest(raw: unknown): AppVersionManifest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim().slice(0, 40) : '';
  const buildId = typeof obj.buildId === 'string' ? obj.buildId.trim().slice(0, 80) : '';
  const releasedAtIso =
    typeof obj.releasedAtIso === 'string' && !Number.isNaN(Date.parse(obj.releasedAtIso))
      ? obj.releasedAtIso.trim().slice(0, 40)
      : '';
  if (!version || !buildId || !releasedAtIso) return null;

  const rawApk = typeof obj.apkUrl === 'string' ? obj.apkUrl.trim() : '';
  const apkUrl = /^https:\/\//i.test(rawApk) ? rawApk.slice(0, 300) : undefined;

  return {
    version,
    buildId,
    releasedAtIso,
    titleBn:
      typeof obj.titleBn === 'string' && obj.titleBn.trim()
        ? obj.titleBn.trim().slice(0, 120)
        : `PSMS নতুন আপডেট (${version})`,
    titleEn:
      typeof obj.titleEn === 'string' && obj.titleEn.trim()
        ? obj.titleEn.trim().slice(0, 120)
        : `PSMS Update (${version})`,
    notesBn: sanitizeReleaseNotes(obj.notesBn),
    notesEn: sanitizeReleaseNotes(obj.notesEn),
    apkUrl,
    mandatory: Boolean(obj.mandatory),
  };
}

/**
 * Compares dotted numeric version strings (e.g. "2026.1.1" vs "2026.1.2").
 * Returns 1 if `latest` > `current`, -1 if `latest` < `current`, 0 if equal.
 */
export function compareAppVersions(current: string, latest: string): -1 | 0 | 1 {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split(/[^0-9]+/)
      .filter(Boolean)
      .map((n) => Number(n));

  const a = parse(current);
  const b = parse(latest);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const ai = a[i] ?? 0;
    const bi = b[i] ?? 0;
    if (bi > ai) return 1;
    if (bi < ai) return -1;
  }
  return 0;
}

export function evaluateUpdateAvailability(input: {
  installedVersion: string;
  installedBuildId: string;
  remoteManifest: AppVersionManifest | null;
  swWaiting: boolean;
}): {
  updateAvailable: boolean;
  reason: 'sw_waiting' | 'new_version' | 'new_build' | 'none';
  versionHigher: boolean;
} {
  const { installedVersion, installedBuildId, remoteManifest, swWaiting } = input;
  if (remoteManifest) {
    const cmp = compareAppVersions(installedVersion, remoteManifest.version);
    if (cmp === 1) {
      return { updateAvailable: true, reason: 'new_version', versionHigher: true };
    }
    if (
      cmp === 0 &&
      installedBuildId &&
      remoteManifest.buildId &&
      remoteManifest.buildId !== installedBuildId &&
      Date.parse(remoteManifest.releasedAtIso) > 0
    ) {
      return { updateAvailable: true, reason: 'new_build', versionHigher: false };
    }
  }
  if (swWaiting) {
    return { updateAvailable: true, reason: 'sw_waiting', versionHigher: false };
  }
  return { updateAvailable: false, reason: 'none', versionHigher: false };
}

export function formatUpdateTimestamp(iso: string | null | undefined, lang: 'bn' | 'en'): string {
  if (!iso) return lang === 'bn' ? 'অজানা' : 'Unknown';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return lang === 'bn' ? 'অজানা' : 'Unknown';
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(parsed));
  } catch {
    return new Date(parsed).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function readLocalAppUpdateState(defaults: {
  version: string;
  buildId: string;
  builtAtIso: string;
}): LocalAppUpdateState {
  const fallback: LocalAppUpdateState = {
    installedVersion: defaults.version,
    installedBuildId: defaults.buildId,
    lastUpdatedAtIso: defaults.builtAtIso,
    lastCheckedAtIso: null,
    dismissedBuildId: null,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(APP_UPDATE_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(APP_UPDATE_STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<LocalAppUpdateState>;
    const savedBuild = typeof parsed.installedBuildId === 'string' ? parsed.installedBuildId : '';
    const savedVersion = typeof parsed.installedVersion === 'string' ? parsed.installedVersion : '';
    // If the currently running bundle is newer than what was recorded, mark it as updated right now!
    if (savedBuild && savedBuild !== defaults.buildId) {
      const updated: LocalAppUpdateState = {
        installedVersion: defaults.version,
        installedBuildId: defaults.buildId,
        lastUpdatedAtIso: new Date().toISOString(),
        lastCheckedAtIso:
          typeof parsed.lastCheckedAtIso === 'string' ? parsed.lastCheckedAtIso : null,
        dismissedBuildId: null,
      };
      window.localStorage.setItem(APP_UPDATE_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    }
    return {
      installedVersion: savedVersion || defaults.version,
      installedBuildId: savedBuild || defaults.buildId,
      lastUpdatedAtIso:
        typeof parsed.lastUpdatedAtIso === 'string' &&
        !Number.isNaN(Date.parse(parsed.lastUpdatedAtIso))
          ? parsed.lastUpdatedAtIso
          : defaults.builtAtIso,
      lastCheckedAtIso:
        typeof parsed.lastCheckedAtIso === 'string' ? parsed.lastCheckedAtIso : null,
      dismissedBuildId:
        typeof parsed.dismissedBuildId === 'string' ? parsed.dismissedBuildId : null,
    };
  } catch {
    return fallback;
  }
}

export function persistLocalAppUpdateState(state: LocalAppUpdateState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_UPDATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors gracefully
  }
}

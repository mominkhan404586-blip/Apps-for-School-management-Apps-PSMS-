export interface GithubApkReleaseInfo {
  tagName: string;
  version: string;
  apkUrl: string;
  releasePageUrl: string;
  publishedAt?: string;
  hasUpdate: boolean;
  checkedAtMs: number;
}

const DEFAULT_CACHE_KEY = 'psms_github_apk_release_cache_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours — protects free GitHub API rate limit

export function normalizeVersionParts(raw: string): number[] {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split(/[-+]/)[0];
  if (!cleaned) return [];
  return cleaned
    .split('.')
    .map((part) => {
      const n = Number.parseInt(part.replace(/[^\d]/g, ''), 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
}

/**
 * Returns >0 if `latest` is newer than `current`, 0 if equal, <0 if older.
 */
export function compareVersionTags(current: string, latest: string): number {
  const a = normalizeVersionParts(current);
  const b = normalizeVersionParts(latest);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (bv > av) return 1;
    if (bv < av) return -1;
  }
  return 0;
}

export function extractApkDownloadUrlFromRelease(payload: {
  html_url?: string;
  assets?: Array<{ name?: string; browser_download_url?: string }>;
}): string {
  const apkAsset = (payload.assets ?? []).find(
    (a) =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a.browser_download_url === 'string' &&
      a.browser_download_url.startsWith('https://')
  );
  return apkAsset?.browser_download_url || payload.html_url || '';
}

function readCachedRelease(cacheKey: string, nowMs: number): GithubApkReleaseInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GithubApkReleaseInfo>;
    if (!parsed.version || typeof parsed.checkedAtMs !== 'number') return null;
    if (nowMs - parsed.checkedAtMs > CACHE_TTL_MS) return null;
    return parsed as GithubApkReleaseInfo;
  } catch {
    return null;
  }
}

function writeCachedRelease(cacheKey: string, info: GithubApkReleaseInfo): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(info));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Checks public GitHub Releases API (100% free, zero API keys, 6-hour client cache).
 */
export async function checkLatestGithubApkRelease(
  repoSlug: string,
  currentVersion: string,
  options?: { forceRefresh?: boolean; cacheKey?: string; nowMs?: number }
): Promise<GithubApkReleaseInfo | null> {
  const cleanSlug = repoSlug.trim().replace(/^\/+|\/+$/g, '');
  if (!cleanSlug || !cleanSlug.includes('/')) return null;

  const nowMs = options?.nowMs ?? Date.now();
  const cacheKey = options?.cacheKey ?? `${DEFAULT_CACHE_KEY}:${cleanSlug}`;

  if (!options?.forceRefresh) {
    const cached = readCachedRelease(cacheKey, nowMs);
    if (cached) {
      return {
        ...cached,
        hasUpdate: compareVersionTags(currentVersion, cached.version) > 0,
      };
    }
  }

  try {
    const resp = await fetch(`https://api.github.com/repos/${cleanSlug}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      tag_name?: string;
      html_url?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const tagName = String(data.tag_name || '').trim();
    if (!tagName) return null;
    const version = tagName.replace(/^v/i, '');
    const info: GithubApkReleaseInfo = {
      tagName,
      version,
      apkUrl: extractApkDownloadUrlFromRelease(data),
      releasePageUrl: String(data.html_url || ''),
      publishedAt: data.published_at,
      hasUpdate: compareVersionTags(currentVersion, version) > 0,
      checkedAtMs: nowMs,
    };
    writeCachedRelease(cacheKey, info);
    return info;
  } catch {
    return null;
  }
}

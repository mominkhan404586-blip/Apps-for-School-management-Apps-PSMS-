export const PWA_INSTALL_BANNER_DISMISSED_KEY = 'psms_pwa_install_banner_dismissed_v1';

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isInstallBannerDismissed(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(PWA_INSTALL_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInstallBanner(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PWA_INSTALL_BANNER_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function resetInstallBannerOnLogout(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(PWA_INSTALL_BANNER_DISMISSED_KEY);
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function shouldShowInstallBanner(input: {
  isAuthenticated: boolean;
  isInstalled: boolean;
  isCapacitorNative: boolean;
  dismissed: boolean;
}): boolean {
  return (
    input.isAuthenticated &&
    !input.isInstalled &&
    !input.isCapacitorNative &&
    !input.dismissed
  );
}

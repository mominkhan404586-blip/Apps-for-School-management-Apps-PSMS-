import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PWA_INSTALL_BANNER_DISMISSED_KEY,
  dismissInstallBanner,
  isInstallBannerDismissed,
  resetInstallBannerOnLogout,
  shouldShowInstallBanner,
} from './installBannerState.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('install banner stays hidden before login and when already installed', () => {
  assert.equal(
    shouldShowInstallBanner({
      isAuthenticated: false,
      isInstalled: false,
      isCapacitorNative: false,
      dismissed: false,
    }),
    false
  );
  assert.equal(
    shouldShowInstallBanner({
      isAuthenticated: true,
      isInstalled: true,
      isCapacitorNative: false,
      dismissed: false,
    }),
    false
  );
  assert.equal(
    shouldShowInstallBanner({
      isAuthenticated: true,
      isInstalled: false,
      isCapacitorNative: true,
      dismissed: false,
    }),
    false
  );
});

test('install banner shows once after login, stays hidden after dismiss, and reappears after logout', () => {
  const storage = createMemoryStorage();

  // First login
  assert.equal(isInstallBannerDismissed(storage), false);
  assert.equal(
    shouldShowInstallBanner({
      isAuthenticated: true,
      isInstalled: false,
      isCapacitorNative: false,
      dismissed: isInstallBannerDismissed(storage),
    }),
    true
  );

  // User clicks dismiss
  dismissInstallBanner(storage);
  assert.equal(storage.getItem(PWA_INSTALL_BANNER_DISMISSED_KEY), '1');
  assert.equal(isInstallBannerDismissed(storage), true);
  assert.equal(
    shouldShowInstallBanner({
      isAuthenticated: true,
      isInstalled: false,
      isCapacitorNative: false,
      dismissed: isInstallBannerDismissed(storage),
    }),
    false
  );

  // User logs out and logs back in
  resetInstallBannerOnLogout(storage);
  assert.equal(isInstallBannerDismissed(storage), false);
  assert.equal(
    shouldShowInstallBanner({
      isAuthenticated: true,
      isInstalled: false,
      isCapacitorNative: false,
      dismissed: isInstallBannerDismissed(storage),
    }),
    true
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_APP_PACKAGE_ID,
  VERIFIED_GITHUB_APK_RELEASE_URL,
  VERIFIED_GITHUB_REPO_URL,
  VERIFIED_PUBLISHED_WEB_APP_URL,
  WEB_HOSTING_PROJECT_SLUG,
  buildAppShareMessage,
  buildSocialShareUrls,
  createDefaultDeploymentLinksRecord,
  createEmptyDeploymentLinksRecord,
  detectDeploymentEnvironment,
  detectRuntimeEnvironment,
  isAuthGatedPreviewHost,
  isExternalAuthGatedPreviewUrl,
  isPlaceholderOrFakeUrl,
  isRetiredDeploymentUrl,
  isStaticHostedWithoutBackend,
  resolveAndroidApkDownloadUrl,
  resolveApiUrl,
  resolveDeploymentLinksState,
  resolveLiveWebAppUrl,
  validateDeploymentUrl,
} from './deploymentConfig';

test('unconfigured deployment state shows exact Not Published / Not Available / Not Connected statuses with zero fake URLs', () => {
  const empty = createEmptyDeploymentLinksRecord();
  const state = resolveDeploymentLinksState(empty, {});

  assert.equal(state.projectSlug, WEB_HOSTING_PROJECT_SLUG);
  assert.equal(state.packageId, ANDROID_APP_PACKAGE_ID);

  assert.equal(state.webApp.published, false);
  assert.equal(state.webApp.url, '');
  assert.equal(state.webApp.statusEn, 'Web App Not Published');

  assert.equal(state.androidApk.available, false);
  assert.equal(state.androidApk.url, '');
  assert.equal(state.androidApk.statusEn, 'APK Not Available');

  assert.equal(state.githubRepo.connected, false);
  assert.equal(state.githubRepo.url, '');
  assert.equal(state.githubRepo.statusEn, 'GitHub Repository Not Connected');
});

test('placeholder, fake, or retired URLs are rejected and never treated as active', () => {
  assert.equal(isPlaceholderOrFakeUrl(''), true);
  assert.equal(isPlaceholderOrFakeUrl('MY_APP_URL'), true);
  assert.equal(isPlaceholderOrFakeUrl('https://example.com/app.apk'), true);

  assert.equal(isRetiredDeploymentUrl('https://school-management-nexus-bd.pages.dev'), true);
  assert.equal(isRetiredDeploymentUrl('https://github.com/mominkhan404586-blip/School-Management-System'), true);
  assert.equal(isRetiredDeploymentUrl('https://school-management-system-sms-798667902569.asia-southeast1.run.app'), true);
  assert.equal(VERIFIED_PUBLISHED_WEB_APP_URL, 'https://ais-pre-4w57xuvknnfzbbvhv73pty-549117009752.asia-east1.run.app');
  assert.equal(isRetiredDeploymentUrl(VERIFIED_GITHUB_REPO_URL), false);
  assert.equal(isRetiredDeploymentUrl(VERIFIED_PUBLISHED_WEB_APP_URL), false);

  const webInvalid = validateDeploymentUrl('https://example.com', 'web');
  assert.equal(webInvalid.valid, false);

  const jsInvalid = validateDeploymentUrl('javascript:alert(1)', 'web');
  assert.equal(jsInvalid.valid, false);

  const ghInvalid = validateDeploymentUrl('https://gitlab.com/org/repo', 'github');
  assert.equal(ghInvalid.valid, false);

  const state = resolveDeploymentLinksState(
    {
      webAppUrl: 'https://school-management-nexus-bd.pages.dev',
      androidApkUrl: 'https://example.com/psms.apk',
      githubRepoUrl: 'https://github.com/mominkhan404586-blip/School-Management-System',
    },
    {
      webAppUrl: VERIFIED_PUBLISHED_WEB_APP_URL,
      githubRepoUrl: VERIFIED_GITHUB_REPO_URL,
    }
  );
  assert.equal(state.webApp.url, VERIFIED_PUBLISHED_WEB_APP_URL);
  assert.equal(state.androidApk.available, false);
  assert.equal(state.githubRepo.url, VERIFIED_GITHUB_REPO_URL);
});

test('real https deployment URLs resolve cleanly and enable published/available/connected statuses', () => {
  const state = resolveDeploymentLinksState(
    {
      webAppUrl: `${VERIFIED_PUBLISHED_WEB_APP_URL}/`,
      androidApkUrl: `${VERIFIED_GITHUB_APK_RELEASE_URL}`,
      githubRepoUrl: `${VERIFIED_GITHUB_REPO_URL}/`,
      apiBaseUrl: `${VERIFIED_PUBLISHED_WEB_APP_URL}/`,
    },
    {}
  );

  assert.equal(state.webApp.published, true);
  assert.equal(state.webApp.url, VERIFIED_PUBLISHED_WEB_APP_URL);
  assert.equal(state.webApp.statusEn, 'Live / Published');

  assert.equal(state.androidApk.available, true);
  assert.equal(state.androidApk.url, VERIFIED_GITHUB_APK_RELEASE_URL);
  assert.equal(state.androidApk.statusEn, 'APK Available');

  assert.equal(state.githubRepo.connected, true);
  assert.equal(state.githubRepo.url, VERIFIED_GITHUB_REPO_URL);
  assert.equal(state.githubRepo.statusEn, 'Connected');

  assert.equal(state.apiBaseUrl, VERIFIED_PUBLISHED_WEB_APP_URL);
});

test('resolveApiUrl keeps relative /api paths for same-origin web and prefixes configured backend origin for Android APK', () => {
  assert.equal(resolveApiUrl('/api/health', ''), '/api/health');
  assert.equal(resolveApiUrl('api/settings', ''), '/api/settings');
  assert.equal(resolveApiUrl('/api/deployment'), '/api/deployment');
  assert.equal(
    resolveApiUrl('/api/settings', `${VERIFIED_PUBLISHED_WEB_APP_URL}/`),
    `${VERIFIED_PUBLISHED_WEB_APP_URL}/api/settings`
  );
  assert.equal(isStaticHostedWithoutBackend('mominkhan404586-blip.github.io', ''), true);
  assert.equal(
    isStaticHostedWithoutBackend('mominkhan404586-blip.github.io', VERIFIED_PUBLISHED_WEB_APP_URL),
    true
  );
  assert.equal(isStaticHostedWithoutBackend('localhost', ''), false);
  assert.equal(
    isStaticHostedWithoutBackend('ais-pre-4w57xuvknnfzbbvhv73pty-549117009752.asia-east1.run.app', ''),
    false
  );
});

test('createDefaultDeploymentLinksRecord exposes verified Cloud Run Web App + new GitHub repo + verified GitHub APK release URL', () => {
  const defaults = createDefaultDeploymentLinksRecord();
  const state = resolveDeploymentLinksState(defaults, {});

  assert.equal(state.webApp.published, true);
  assert.equal(state.webApp.url, VERIFIED_PUBLISHED_WEB_APP_URL);
  assert.equal(state.webApp.statusEn, 'Live / Published');
  assert.equal(state.apiBaseUrl, VERIFIED_PUBLISHED_WEB_APP_URL);

  assert.equal(state.androidApk.available, true);
  assert.equal(state.androidApk.url, VERIFIED_GITHUB_APK_RELEASE_URL);
  assert.equal(state.androidApk.statusEn, 'APK Available');

  assert.equal(state.githubRepo.connected, true);
  assert.equal(state.githubRepo.url, VERIFIED_GITHUB_REPO_URL);
  assert.equal(state.githubRepo.statusEn, 'Connected');

  assert.equal(
    resolveAndroidApkDownloadUrl('', { androidApkUrl: VERIFIED_GITHUB_APK_RELEASE_URL }),
    VERIFIED_GITHUB_APK_RELEASE_URL
  );
});

test('detectRuntimeEnvironment & detectDeploymentEnvironment automatically distinguish production vs development by build mode', () => {
  assert.equal(
    detectRuntimeEnvironment({ isDevBuild: true, isProdBuild: false, buildMode: 'development', hostname: 'localhost' }),
    'development'
  );
  assert.equal(
    detectRuntimeEnvironment({ isDevBuild: false, isProdBuild: true, buildMode: 'production', hostname: 'localhost' }),
    'production'
  );
  assert.equal(
    detectRuntimeEnvironment({ isDevBuild: true, hostname: 'ais-pre-xyz.asia-east1.run.app' }),
    'production'
  );
  assert.equal(
    detectRuntimeEnvironment({ isDevBuild: true, hostname: 'localhost', isCapacitorNative: true }),
    'production'
  );

  const prodProfile = detectDeploymentEnvironment(
    { isProdBuild: true, buildMode: 'production', hostname: 'ais-pre-4w57xuvknnfzbbvhv73pty-549117009752.asia-east1.run.app' },
    { androidApkUrl: VERIFIED_GITHUB_APK_RELEASE_URL }
  );
  assert.equal(prodProfile.isProduction, true);
  assert.equal(prodProfile.showDevicePreviewControls, false);

  const devProfile = detectDeploymentEnvironment(
    { isDevBuild: true, isProdBuild: false, buildMode: 'development', hostname: 'localhost' },
    { androidApkUrl: VERIFIED_GITHUB_APK_RELEASE_URL }
  );
  assert.equal(devProfile.isDevelopment, true);
  assert.equal(devProfile.showDevicePreviewControls, true);
});

test('buildAppShareMessage & buildSocialShareUrls include both Web Browsing and APK Download links cleanly', () => {
  assert.equal(resolveLiveWebAppUrl('', {}), VERIFIED_PUBLISHED_WEB_APP_URL);
  assert.equal(resolveAndroidApkDownloadUrl('', {}), VERIFIED_GITHUB_APK_RELEASE_URL);
  const bnMsg = buildAppShareMessage(VERIFIED_PUBLISHED_WEB_APP_URL, VERIFIED_GITHUB_APK_RELEASE_URL, 'bn');
  assert.ok(bnMsg.includes(VERIFIED_PUBLISHED_WEB_APP_URL));
  assert.ok(bnMsg.includes(VERIFIED_GITHUB_APK_RELEASE_URL));

  const links = buildSocialShareUrls(VERIFIED_PUBLISHED_WEB_APP_URL, VERIFIED_GITHUB_APK_RELEASE_URL, 'en');
  assert.ok(links.whatsappUrl.startsWith('https://wa.me/?text='));
  assert.ok(links.telegramUrl.startsWith('https://t.me/share/url?url='));
  assert.ok(links.facebookUrl.startsWith('https://www.facebook.com/sharer/sharer.php?u='));
  assert.ok(links.emailUrl.startsWith('mailto:?subject='));
  assert.ok(decodeURIComponent(links.whatsappUrl).includes(VERIFIED_GITHUB_APK_RELEASE_URL));
});

test('isAuthGatedPreviewHost and isExternalAuthGatedPreviewUrl block cross-origin AI Studio preview hosts without blocking same-origin or real custom backends', () => {
  assert.equal(isAuthGatedPreviewHost('ais-pre-4w57xuvknnfzbbvhv73pty-549117009752.asia-east1.run.app'), true);
  assert.equal(isAuthGatedPreviewHost('https://ais-dev-abc123.asia-east1.run.app/api/health'), true);
  assert.equal(isAuthGatedPreviewHost('https://my-psms-backend.asia-southeast1.run.app/api/health'), false);

  assert.equal(
    isExternalAuthGatedPreviewUrl(
      `${VERIFIED_PUBLISHED_WEB_APP_URL}/api/data/mutate`,
      'https://localhost'
    ),
    true
  );
  assert.equal(
    isExternalAuthGatedPreviewUrl(
      `${VERIFIED_PUBLISHED_WEB_APP_URL}/api/data/mutate`,
      VERIFIED_PUBLISHED_WEB_APP_URL
    ),
    false
  );
  assert.equal(
    isExternalAuthGatedPreviewUrl(
      'https://my-psms-backend.asia-southeast1.run.app/api/data/mutate',
      'https://localhost'
    ),
    false
  );
  assert.equal(
    isExternalAuthGatedPreviewUrl('/api/data/mutate', 'https://localhost'),
    false
  );
});


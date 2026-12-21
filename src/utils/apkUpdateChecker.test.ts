import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareVersionTags,
  extractApkDownloadUrlFromRelease,
} from './apkUpdateChecker';

test('compareVersionTags handles v prefixes, patch versions, and build suffixes', () => {
  assert.equal(compareVersionTags('2026.1.0', '2026.1.1'), 1);
  assert.equal(compareVersionTags('2026.1.0', 'v2026.2.0'), 1);
  assert.equal(compareVersionTags('2026.1.0', 'v2026.1.0-build32'), 0);
  assert.equal(compareVersionTags('2026.2.0', '2026.1.9'), -1);
});

test('extractApkDownloadUrlFromRelease picks the .apk asset download URL over html_url', () => {
  const url = extractApkDownloadUrlFromRelease({
    html_url: 'https://github.com/org/repo/releases/tag/v2026.1.1',
    assets: [
      { name: 'checksums.txt', browser_download_url: 'https://github.com/org/repo/releases/download/v2026.1.1/checksums.txt' },
      { name: 'psms-android.apk', browser_download_url: 'https://github.com/org/repo/releases/download/v2026.1.1/psms-android.apk' },
    ],
  });
  assert.equal(url, 'https://github.com/org/repo/releases/download/v2026.1.1/psms-android.apk');
});

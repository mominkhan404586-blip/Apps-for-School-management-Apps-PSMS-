import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareAppVersions,
  evaluateUpdateAvailability,
  formatUpdateTimestamp,
  normalizeAppVersionManifest,
  sanitizeReleaseNotes,
} from './appUpdateEngine';

test('compareAppVersions compares dotted version numbers accurately', () => {
  assert.equal(compareAppVersions('2026.1.1', '2026.1.2'), 1);
  assert.equal(compareAppVersions('2026.1.10', '2026.1.2'), -1);
  assert.equal(compareAppVersions('v2026.1.1', '2026.1.1'), 0);
  assert.equal(compareAppVersions('2026.1', '2026.1.1'), 1);
  assert.equal(compareAppVersions('2026.2.0', '2026.1.9'), -1);
});

test('normalizeAppVersionManifest validates fields and blocks non-https APK URLs', () => {
  assert.equal(normalizeAppVersionManifest(null), null);
  assert.equal(normalizeAppVersionManifest({ version: '1.0.0' }), null);

  const valid = normalizeAppVersionManifest({
    version: '2026.1.2',
    buildId: 'build-abc',
    releasedAtIso: '2026-12-22T16:00:00.000Z',
    titleBn: 'নতুন আপডেট',
    titleEn: 'New Update',
    notesBn: ['বাগ ফিক্স', '', 'গতি বৃদ্ধি'],
    notesEn: ['Bug fixes', 'Faster load'],
    apkUrl: 'javascript:alert(1)',
  });
  assert.ok(valid);
  assert.equal(valid.version, '2026.1.2');
  assert.equal(valid.apkUrl, undefined);
  assert.deepEqual(valid.notesBn, ['বাগ ফিক্স', 'গতি বৃদ্ধি']);

  const withHttpsApk = normalizeAppVersionManifest({
    version: '2026.1.2',
    buildId: 'build-xyz',
    releasedAtIso: '2026-12-22T16:00:00.000Z',
    apkUrl: 'https://github.com/example/releases/latest/download/psms-android.apk',
  });
  assert.equal(
    withHttpsApk?.apkUrl,
    'https://github.com/example/releases/latest/download/psms-android.apk'
  );
});

test('evaluateUpdateAvailability detects new version, new build, and waiting service worker', () => {
  const baseManifest = {
    version: '2026.1.1',
    buildId: 'b-1',
    releasedAtIso: '2026-12-22T16:00:00.000Z',
    titleBn: 't',
    titleEn: 't',
    notesBn: [],
    notesEn: [],
  };

  assert.deepEqual(
    evaluateUpdateAvailability({
      installedVersion: '2026.1.1',
      installedBuildId: 'b-1',
      remoteManifest: baseManifest,
      swWaiting: false,
    }),
    { updateAvailable: false, reason: 'none', versionHigher: false }
  );

  assert.deepEqual(
    evaluateUpdateAvailability({
      installedVersion: '2026.1.1',
      installedBuildId: 'b-1',
      remoteManifest: { ...baseManifest, version: '2026.1.2', buildId: 'b-2' },
      swWaiting: false,
    }),
    { updateAvailable: true, reason: 'new_version', versionHigher: true }
  );

  assert.deepEqual(
    evaluateUpdateAvailability({
      installedVersion: '2026.1.1',
      installedBuildId: 'b-1',
      remoteManifest: { ...baseManifest, buildId: 'b-2' },
      swWaiting: false,
    }),
    { updateAvailable: true, reason: 'new_build', versionHigher: false }
  );

  assert.deepEqual(
    evaluateUpdateAvailability({
      installedVersion: '2026.1.1',
      installedBuildId: 'b-1',
      remoteManifest: baseManifest,
      swWaiting: true,
    }),
    { updateAvailable: true, reason: 'sw_waiting', versionHigher: false }
  );
});

test('sanitizeReleaseNotes and formatUpdateTimestamp handle invalid inputs safely', () => {
  assert.deepEqual(sanitizeReleaseNotes([' ok ', 42, '', 'two'], 2), ['ok', 'two']);
  assert.equal(formatUpdateTimestamp('not-a-date', 'en'), 'Unknown');
  assert.equal(formatUpdateTimestamp(null, 'bn'), 'অজানা');
  assert.ok(formatUpdateTimestamp('2026-12-22T16:00:00.000Z', 'en').includes('2026'));
});

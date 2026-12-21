import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLocalAlertPayload, shouldDispatchLocalAlert } from './localNotificationEngine';

test('shouldDispatchLocalAlert deduplicates, ignores read items, and enforces permission + opt-in', () => {
  const seen = new Set<string>(['n-old']);
  assert.equal(
    shouldDispatchLocalAlert({
      notification: { id: 'n-new', read: false },
      seenIds: seen,
      permission: 'granted',
      enabled: true,
    }),
    true
  );
  assert.equal(
    shouldDispatchLocalAlert({
      notification: { id: 'n-old', read: false },
      seenIds: seen,
      permission: 'granted',
      enabled: true,
    }),
    false
  );
  assert.equal(
    shouldDispatchLocalAlert({
      notification: { id: 'n-new', read: true },
      seenIds: seen,
      permission: 'granted',
      enabled: true,
    }),
    false
  );
  assert.equal(
    shouldDispatchLocalAlert({
      notification: { id: 'n-new', read: false },
      seenIds: seen,
      permission: 'denied',
      enabled: true,
    }),
    false
  );
  assert.equal(
    shouldDispatchLocalAlert({
      notification: { id: 'n-new', read: false },
      seenIds: seen,
      permission: 'granted',
      enabled: false,
    }),
    false
  );
});

test('buildLocalAlertPayload produces clean localized title, body, and dedup tag', () => {
  const bn = buildLocalAlertPayload(
    {
      id: 'nt-1',
      titleBn: 'অনুপস্থিতি বার্তা',
      titleEn: 'Absence Alert',
      messageBn: 'রাহিম আজ অনুপস্থিত।',
      messageEn: 'Rahim is absent today.',
    },
    'bn'
  );
  assert.equal(bn.title, 'অনুপস্থিতি বার্তা');
  assert.equal(bn.body, 'রাহিম আজ অনুপস্থিত।');
  assert.equal(bn.tag, 'psms-alert-nt-1');

  const en = buildLocalAlertPayload(
    {
      id: 'nt-1',
      titleBn: 'অনুপস্থিতি বার্তা',
      titleEn: 'Absence Alert',
      messageBn: 'রাহিম আজ অনুপস্থিত।',
      messageEn: 'Rahim is absent today.',
    },
    'en'
  );
  assert.equal(en.title, 'Absence Alert');
  assert.equal(en.body, 'Rahim is absent today.');
});

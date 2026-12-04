import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  BOOT_CENTRAL_ADMIN_EMAIL,
  createSlidingWindowRateLimiter,
  extractBearerToken,
  isCentralAdminEmail,
  resolveAllowedCorsOrigin,
} from './serverSecurity';
import {
  checkLoginThrottle,
  clearLoginThrottle,
  hashPortalSecret,
  isDefaultFactoryPortalPassword,
  isSaltedPortalSecretHash,
  recordFailedLoginAttempt,
  resetAllLoginThrottlesForTest,
  sha256Hex,
  verifyPortalSecret,
} from './portalCrypto';
import { authenticateSchoolAccount } from './adminAndTeacherIdentityEngine';
import {
  DOMAIN_STATE_STORAGE_KEY,
  savePersistedDomainState,
} from './localDomainPersistence';
import { INITIAL_SCHOOLS } from './testFixtures';

test('resolveAllowedCorsOrigin restricts cross-origin requests strictly to trusted origins', () => {
  const configuredUrl = 'https://ais-pre-4w57xuvknnfzbbvhv73pty-549117009752.asia-east1.run.app';

  assert.equal(resolveAllowedCorsOrigin('https://evil.example', 'localhost:3000', [configuredUrl]), null);
  assert.equal(resolveAllowedCorsOrigin('http://attacker.local:8080', 'localhost:3000', [configuredUrl]), null);
  assert.equal(resolveAllowedCorsOrigin('null', 'localhost:3000', [configuredUrl]), null);

  assert.equal(resolveAllowedCorsOrigin('capacitor://localhost', undefined, [configuredUrl]), 'capacitor://localhost');
  assert.equal(resolveAllowedCorsOrigin('ionic://localhost', undefined, [configuredUrl]), 'ionic://localhost');
  assert.equal(resolveAllowedCorsOrigin('http://localhost:3000', 'localhost:3000', [configuredUrl]), 'http://localhost:3000');
  assert.equal(
    resolveAllowedCorsOrigin(configuredUrl, undefined, [configuredUrl]),
    configuredUrl
  );
  assert.equal(
    resolveAllowedCorsOrigin('https://mominkhan404586-blip.github.io', undefined, [configuredUrl]),
    'https://mominkhan404586-blip.github.io'
  );
});

test('extractBearerToken and isCentralAdminEmail validate credentials cleanly', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('bearer token_123'), 'token_123');
  assert.equal(extractBearerToken('Basic xyz'), '');
  assert.equal(extractBearerToken(undefined), '');

  assert.equal(isCentralAdminEmail(BOOT_CENTRAL_ADMIN_EMAIL.toUpperCase()), true);
  assert.equal(isCentralAdminEmail('other@school.edu.bd'), false);
});

test('createSlidingWindowRateLimiter enforces request limit within window', () => {
  const limiter = createSlidingWindowRateLimiter({ maxRequests: 3, windowMs: 60_000 });
  const t0 = 1_000_000;
  assert.equal(limiter.check('1.2.3.4', t0).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 10).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 20).allowed, true);

  const blocked = limiter.check('1.2.3.4', t0 + 30);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  assert.equal(limiter.check('5.6.7.8', t0 + 30).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 61_000).allowed, true);
});

test('sha256Hex matches Node crypto SHA-256 on ASCII and Bengali Unicode inputs', () => {
  const samples = ['', 'school@123', 'Primary School Management System (প্রাথমিক বিদ্যালয়)'];
  for (const text of samples) {
    const expected = createHash('sha256').update(text, 'utf8').digest('hex');
    assert.equal(sha256Hex(text), expected);
  }
});

test('hashPortalSecret and verifyPortalSecret produce verifiable unique salted hashes', () => {
  const hashA = hashPortalSecret('StrongPass#2026');
  const hashB = hashPortalSecret('StrongPass#2026');
  assert.notEqual(hashA, hashB);
  assert.equal(isSaltedPortalSecretHash(hashA), true);
  assert.equal(hashPortalSecret(hashA), hashA);

  assert.equal(verifyPortalSecret('StrongPass#2026', hashA), true);
  assert.equal(verifyPortalSecret('WrongPass', hashA), false);
  assert.equal(verifyPortalSecret('legacyPlain', 'legacyPlain'), true);
  assert.equal(isDefaultFactoryPortalPassword('school@123'), true);
  assert.equal(isDefaultFactoryPortalPassword('MyCustom#991'), false);
});

test('authenticateSchoolAccount rejects hardcoded admin123 backdoor', () => {
  const firstSchool = INITIAL_SCHOOLS[0];
  assert.ok(firstSchool);
  const backdoorAttempt = authenticateSchoolAccount(
    INITIAL_SCHOOLS,
    firstSchool.code,
    'admin123'
  );
  assert.equal(backdoorAttempt.ok, false);

  const validAttempt = authenticateSchoolAccount(
    INITIAL_SCHOOLS,
    firstSchool.code,
    firstSchool.loginPassword || 'school@123'
  );
  assert.equal(validAttempt.ok, true);
});

test('progressive login throttle pauses after 5 failures and resets on success', () => {
  resetAllLoginThrottlesForTest();
  const baseMs = 5_000_000;
  for (let i = 0; i < 4; i += 1) {
    const res = recordFailedLoginAttempt('SCH-2026-00015', baseMs + i * 1000);
    assert.equal(res.allowed, true);
  }
  const locked = recordFailedLoginAttempt('SCH-2026-00015', baseMs + 5000);
  assert.equal(locked.allowed, false);
  assert.ok(locked.remainingSeconds >= 25);

  const stillLocked = checkLoginThrottle('sch-2026-00015', baseMs + 10_000);
  assert.equal(stillLocked.allowed, false);

  clearLoginThrottle('SCH-2026-00015');
  assert.equal(checkLoginThrottle('SCH-2026-00015', baseMs + 10_000).allowed, true);
});

test('savePersistedDomainState hashes school and parent secrets before persistence', () => {
  const store = new Map<string, string>();
  const mockStorage: Pick<Storage, 'setItem'> = {
    setItem(k, v) {
      store.set(k, v);
    },
  };

  const ok = savePersistedDomainState(
    {
      version: 2,
      schools: [
        {
          ...INITIAL_SCHOOLS[0],
          loginPassword: 'PlainSecretPassword1!',
        },
      ],
      parents: [
        {
          id: 'par-test',
          name: 'Test Parent',
          username: 'parent_test',
          uniqueIdCode: 'PAR-TEST-1',
          mobile: '01700001122',
          gender: 'Male',
          password: 'ParentSecretPassword2!',
          linkedChildIds: [],
          verificationStatus: 'pending',
          createdAt: '2026-12-01',
        },
      ],
    },
    mockStorage
  );
  assert.equal(ok, true);
  const raw = store.get(DOMAIN_STATE_STORAGE_KEY) || '';
  assert.equal(raw.includes('PlainSecretPassword1!'), false);
  assert.equal(raw.includes('ParentSecretPassword2!'), false);

  const parsed = JSON.parse(raw) as {
    schools: { loginPassword?: string }[];
    parents: { password?: string }[];
  };
  assert.equal(isSaltedPortalSecretHash(parsed.schools[0]?.loginPassword), true);
  assert.equal(isSaltedPortalSecretHash(parsed.parents[0]?.password), true);
  assert.equal(verifyPortalSecret('PlainSecretPassword1!', parsed.schools[0]?.loginPassword), true);
  assert.equal(verifyPortalSecret('ParentSecretPassword2!', parsed.parents[0]?.password), true);
});

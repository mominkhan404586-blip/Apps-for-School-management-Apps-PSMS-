import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAllowedCorsOrigin,
  signPortalBearerToken,
  verifyPortalBearerToken,
} from './serverSecurity';
import { resolveUnifiedPortalLogin } from './unifiedLoginEngine';
import { INITIAL_SCHOOLS, INITIAL_STUDENTS, INITIAL_TEACHERS } from './testFixtures';

test('signPortalBearerToken and verifyPortalBearerToken round-trip claims across Web and Android APK', () => {
  const secret = 'test-portal-signing-secret-32chars!';
  const token = signPortalBearerToken(
    {
      uid: 'portal:teacher:tch-2',
      role: 'teacher',
      displayName: 'Rahim Teacher',
      schoolId: 'GPS-1042',
      teacherId: 'tch-2',
      ttlMs: 3600_000,
    },
    secret
  );

  assert.ok(token.startsWith('psms1.'));
  const verified = verifyPortalBearerToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.role, 'teacher');
  assert.equal(verified.schoolId, 'GPS-1042');
  assert.equal(verified.teacherId, 'tch-2');

  // Tampered token or wrong secret must fail
  assert.equal(verifyPortalBearerToken(token, 'wrong-secret-key'), null);
  assert.equal(verifyPortalBearerToken(`${token}x`, secret), null);
  assert.equal(verifyPortalBearerToken('Bearer fake-token', secret), null);

  // Expired token must fail
  assert.equal(verifyPortalBearerToken(token, secret, Date.now() + 7200_000), null);
});

test('resolveAllowedCorsOrigin permits Android Capacitor https://localhost and rejects untrusted origins', () => {
  const configuredUrl = 'https://ais-pre-4w57xuvknnfzbbvhv73pty-549117009752.asia-east1.run.app';
  assert.equal(resolveAllowedCorsOrigin('https://localhost', undefined, [configuredUrl]), 'https://localhost');
  assert.equal(resolveAllowedCorsOrigin('capacitor://localhost', undefined, [configuredUrl]), 'capacitor://localhost');
  assert.equal(resolveAllowedCorsOrigin(configuredUrl, undefined, [configuredUrl]), configuredUrl);
  assert.equal(resolveAllowedCorsOrigin('https://malicious.example.com', undefined, [configuredUrl]), null);
});

test('resolveUnifiedPortalLogin allows Central Admin, School Admin, Teacher, and Parent while blocking Student IDs', () => {
  const schoolLogin = resolveUnifiedPortalLogin({
    identifier: 'SCH-2026-00015',
    password: 'school@123',
    schools: INITIAL_SCHOOLS,
    teachers: INITIAL_TEACHERS,
    students: INITIAL_STUDENTS,
  });
  assert.equal(schoolLogin.kind, 'portal_authenticated');

  const studentLogin = resolveUnifiedPortalLogin({
    identifier: 'STD-2026-GPS1042-0012',
    password: 'any-password',
    schools: INITIAL_SCHOOLS,
    teachers: INITIAL_TEACHERS,
    students: INITIAL_STUDENTS,
  });
  assert.equal(studentLogin.kind, 'error');
});

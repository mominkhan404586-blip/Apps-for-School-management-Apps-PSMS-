const PORTAL_SECRET_HASH_PREFIX = 'psms-sha256-v1:';
const THROTTLE_WINDOW_MS = 10 * 60 * 1000;

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLenHi = Math.floor((bytes.length * 8) / 0x100000000);
  const bitLenLo = (bytes.length * 8) >>> 0;

  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

function generateSaltHex(byteCount = 8): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function isSaltedPortalSecretHash(value: string | undefined | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed.startsWith(PORTAL_SECRET_HASH_PREFIX)) return false;
  const parts = trimmed.slice(PORTAL_SECRET_HASH_PREFIX.length).split(':');
  return (
    parts.length === 2 &&
    /^[0-9a-f]{8,64}$/i.test(parts[0]) &&
    /^[0-9a-f]{64}$/i.test(parts[1])
  );
}

export function hashPortalSecret(plainSecret: string): string {
  const clean = plainSecret.trim();
  if (!clean) return '';
  if (isSaltedPortalSecretHash(clean)) return clean;
  const salt = generateSaltHex(8);
  const digest = sha256Hex(`${salt}:${clean}`);
  return `${PORTAL_SECRET_HASH_PREFIX}${salt}:${digest}`;
}

export function verifyPortalSecret(
  candidatePlain: string,
  storedSecretOrHash: string | undefined | null
): boolean {
  const candidate = candidatePlain.trim();
  const stored = (storedSecretOrHash ?? '').trim();
  if (!candidate || !stored) return false;

  if (isSaltedPortalSecretHash(stored)) {
    const rest = stored.slice(PORTAL_SECRET_HASH_PREFIX.length);
    const sepIndex = rest.indexOf(':');
    const salt = rest.slice(0, sepIndex);
    const expectedDigest = rest.slice(sepIndex + 1);
    const actualDigest = sha256Hex(`${salt}:${candidate}`);
    return constantTimeEqual(actualDigest, expectedDigest);
  }

  return constantTimeEqual(candidate, stored);
}

const DEFAULT_FACTORY_PASSWORDS = new Set([
  'school@123',
  'teacher@123',
  'parent@123',
]);

export function isDefaultFactoryPortalPassword(plainPassword: string): boolean {
  return DEFAULT_FACTORY_PASSWORDS.has(plainPassword.trim());
}

export interface LoginThrottleStatus {
  allowed: boolean;
  remainingSeconds: number;
  attempts: number;
  errorBn?: string;
  errorEn?: string;
}

interface ThrottleRecord {
  failures: number[];
  lockedUntilMs: number;
}

const loginThrottleStore = new Map<string, ThrottleRecord>();

export function normalizeThrottleKey(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  return clean || '_anonymous_';
}

export function checkLoginThrottle(
  identifier: string,
  nowMs = Date.now()
): LoginThrottleStatus {
  const key = normalizeThrottleKey(identifier);
  const record = loginThrottleStore.get(key);
  if (!record) {
    return { allowed: true, remainingSeconds: 0, attempts: 0 };
  }

  const recent = record.failures.filter((ts) => nowMs - ts <= THROTTLE_WINDOW_MS);
  record.failures = recent;

  if (record.lockedUntilMs > nowMs) {
    const remainingSeconds = Math.max(1, Math.ceil((record.lockedUntilMs - nowMs) / 1000));
    return {
      allowed: false,
      remainingSeconds,
      attempts: recent.length,
      errorBn: `একাধিকবার ভুল পাসওয়ার্ড দেওয়ায় নিরাপত্তার জন্য লগইন ${remainingSeconds} সেকেন্ডের জন্য সাময়িকভাবে স্থগিত করা হয়েছে।`,
      errorEn: `Too many failed attempts. Login temporarily paused for ${remainingSeconds} seconds.`,
    };
  }

  if (recent.length === 0) {
    loginThrottleStore.delete(key);
  }

  return { allowed: true, remainingSeconds: 0, attempts: recent.length };
}

export function recordFailedLoginAttempt(
  identifier: string,
  nowMs = Date.now()
): LoginThrottleStatus {
  const key = normalizeThrottleKey(identifier);
  const current = loginThrottleStore.get(key) ?? { failures: [], lockedUntilMs: 0 };
  const recent = current.failures.filter((ts) => nowMs - ts <= THROTTLE_WINDOW_MS);
  recent.push(nowMs);

  let lockedUntilMs = current.lockedUntilMs;
  if (recent.length >= 8) {
    lockedUntilMs = Math.max(lockedUntilMs, nowMs + 120 * 1000);
  } else if (recent.length >= 5) {
    lockedUntilMs = Math.max(lockedUntilMs, nowMs + 30 * 1000);
  }

  loginThrottleStore.set(key, { failures: recent, lockedUntilMs });
  return checkLoginThrottle(identifier, nowMs);
}

export function clearLoginThrottle(identifier: string): void {
  const key = normalizeThrottleKey(identifier);
  loginThrottleStore.delete(key);
}

export function resetAllLoginThrottlesForTest(): void {
  loginThrottleStore.clear();
}

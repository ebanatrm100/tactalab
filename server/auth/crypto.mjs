import crypto from 'node:crypto';

const SALT_BYTES = 16;
const KEY_BYTES = 64;
export const MIN_PASSWORD_LENGTH = 8;
export const SESSION_COOKIE_NAME = 'tactalab_session';

export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error('password-too-short');
  }
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const hash = crypto.scryptSync(password, salt, KEY_BYTES).toString('hex');
  return { hash, salt, algorithm: 'scrypt' };
}

export function verifyPassword(password, storedHash, storedSalt) {
  try {
    if (
      typeof password !== 'string' ||
      typeof storedHash !== 'string' ||
      typeof storedSalt !== 'string' ||
      !storedHash ||
      !storedSalt
    ) {
      return false;
    }
    const expected = Buffer.from(storedHash, 'hex');
    if (expected.length === 0) return false;
    const derived = crypto.scryptSync(password, storedSalt, expected.length);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token ?? '')).digest('hex');
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of String(cookieHeader).split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (!key) continue;
    let value = part.slice(separator + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

export function serializeSessionCookie(token, options = {}) {
  const {
    name = SESSION_COOKIE_NAME,
    path = '/',
    sameSite = 'Lax',
    isSecure = false,
    maxAgeSeconds = 12 * 60 * 60,
    expires,
  } = options;
  const parts = [
    `${name}=${encodeURIComponent(token ?? '')}`,
    'HttpOnly',
    `Path=${path}`,
    `SameSite=${sameSite}`,
  ];
  if (maxAgeSeconds !== undefined && maxAgeSeconds !== null) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`);
  }
  if (expires) parts.push(`Expires=${new Date(expires).toUTCString()}`);
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function serializeClearSessionCookie(options = {}) {
  return serializeSessionCookie('', {
    ...options,
    maxAgeSeconds: 0,
    expires: 0,
  });
}

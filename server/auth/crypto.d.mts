export const MIN_PASSWORD_LENGTH: number;
export const SESSION_COOKIE_NAME: string;

export interface HashedPassword {
  hash: string;
  salt: string;
  algorithm: 'scrypt';
}

export interface SessionCookieOptions {
  name?: string;
  path?: string;
  sameSite?: string;
  isSecure?: boolean;
  maxAgeSeconds?: number;
  expires?: number | string | Date;
}

export function hashPassword(password: string): HashedPassword;
export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean;
export function generateToken(bytes?: number): string;
export function hashToken(token: string): string;
export function parseCookies(cookieHeader?: string): Record<string, string>;
export function serializeSessionCookie(token: string, options?: SessionCookieOptions): string;
export function serializeClearSessionCookie(options?: SessionCookieOptions): string;

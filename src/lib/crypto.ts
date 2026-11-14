import type { EncryptedPayload } from '../types';
import { idbGet, idbPut } from './idb';

/**
 * Encryption at rest for disability data.
 *
 * A non-extractable AES-GCM 256 key is generated on first run and kept in
 * IndexedDB. It can be used by this origin but never exported, so the raw key
 * cannot be read out of localStorage/devtools storage dumps. Sensitive student
 * fields are stored only as AES-GCM ciphertext.
 *
 * Login credentials use PBKDF2-SHA256 (150k iterations) with a per-user salt.
 * Web Crypto is required: on an insecure origin the app refuses to store
 * private profiles rather than writing them in clear text.
 */

const VAULT_KEY_ID = 'vault-key';

export class CryptoUnavailableError extends Error {
  constructor() {
    super('Encryption needs a secure context (https:// or localhost).');
    this.name = 'CryptoUnavailableError';
  }
}

export function cryptoAvailable(): boolean {
  return typeof crypto !== 'undefined' && !!crypto.subtle;
}

function toB64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i += 1) binary += String.fromCharCode(arr[i]);
  return btoa(binary);
}

function fromB64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function loadVaultKey(): Promise<CryptoKey> {
  const existing = await idbGet<{ key: string; value: CryptoKey }>('keys', VAULT_KEY_ID);
  if (existing?.value) return existing.value;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  // Structured-clone of a non-extractable CryptoKey is supported by IndexedDB.
  await idbPut('keys', { key: VAULT_KEY_ID, value: key });
  return key;
}

export async function encryptJson(value: unknown): Promise<EncryptedPayload> {
  if (!cryptoAvailable()) throw new CryptoUnavailableError();
  const key = await loadVaultKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return { v: 1, iv: toB64(iv), data: toB64(cipher) };
}

export async function decryptJson<T>(payload: EncryptedPayload): Promise<T> {
  if (!cryptoAvailable()) throw new CryptoUnavailableError();
  if (!payload?.data) throw new Error('No encrypted payload');
  const key = await loadVaultKey();
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(payload.iv) as BufferSource },
    key,
    fromB64(payload.data) as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

export function randomSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return toB64(bytes);
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  if (!cryptoAvailable()) throw new CryptoUnavailableError();
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password) as BufferSource,
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromB64(salt) as BufferSource, iterations: 150_000, hash: 'SHA-256' },
    material,
    256,
  );
  return toB64(bits);
}

export async function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string,
): Promise<boolean> {
  const actual = await hashPassword(password, salt);
  if (actual.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i += 1) {
    diff |= actual.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function randomId(prefix = 'id'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}-${Date.now().toString(36)}-${hex}`;
}

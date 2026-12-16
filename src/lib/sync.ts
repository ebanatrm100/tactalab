import type { OutboxItem } from '../types';

const TOKEN = (import.meta.env.VITE_SYNC_TOKEN as string | undefined) ?? '';

export interface SyncResponse {
  ok: boolean;
  accepted: number;
  serverTime: number;
  storedRecords?: number;
}

export class SyncUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncUnavailableError';
  }
}

/**
 * Pushes the local outbox to the sync API. The payload contains only what the
 * device already stores — learner disability details stay AES-GCM encrypted.
 */
async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
    return Array.from(new Uint8Array(signature))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

export async function pushOutbox(items: OutboxItem[], deviceId: string): Promise<SyncResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new SyncUnavailableError('offline');
  }
  const body = JSON.stringify({ deviceId, items });
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (TOKEN) {
    headers['x-sync-token'] = TOKEN;
    const signature = await hmacSha256Hex(TOKEN, body);
    if (signature) headers['x-sync-signature'] = `sha256=${signature}`;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch('/api/sync', {
      method: 'POST',
      headers,
      body,
      credentials: 'include',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new SyncUnavailableError(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as SyncResponse;
    if (!data.ok) throw new SyncUnavailableError('server-rejected');
    return data;
  } catch (error) {
    if (error instanceof SyncUnavailableError) throw error;
    throw new SyncUnavailableError(error instanceof Error ? error.message : 'network-error');
  } finally {
    clearTimeout(timeout);
  }
}

/** Stable per-device identifier used by the sync API. */
export function getDeviceId(): string {
  const key = 'tactalab.device-id';
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created = `dev-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, created);
    return created;
  } catch {
    return 'dev-unknown';
  }
}

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  OFFLINE_SESSION_KEY,
  OFFLINE_SESSION_TTL_MS,
  clearOfflineSession,
  loadValidOfflineSession,
  saveOfflineSession,
} from './authClient';

class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const NOW = 1_700_000_000_000;

describe('offline session cache', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();
  });

  afterEach(() => {
    delete (globalThis as unknown as { localStorage?: MemoryStorage }).localStorage;
  });

  it('saves and loads a session within the 24 hour TTL', () => {
    const saved = saveOfflineSession(
      { id: 'u-1', name: 'Alice', email: 'alice@school.rw', role: 'teacher' },
      NOW,
    );
    expect(saved.cachedAt).toBe(NOW);
    expect(saved.offlineExpiresAt).toBe(NOW + OFFLINE_SESSION_TTL_MS);
    expect(saved.offlineExpiresAt - saved.cachedAt).toBe(24 * 60 * 60 * 1000);

    const raw = (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.getItem(
      OFFLINE_SESSION_KEY,
    );
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw as string);
    expect(Object.keys(parsed).sort()).toEqual(['cachedAt', 'offlineExpiresAt', 'user']);

    const loaded = loadValidOfflineSession(NOW + 23 * 60 * 60 * 1000);
    expect(loaded?.user.id).toBe('u-1');
    expect(loaded?.user.role).toBe('teacher');
    expect(loaded?.cachedAt).toBe(NOW);
    expect(loaded?.offlineExpiresAt).toBe(NOW + OFFLINE_SESSION_TTL_MS);
  });

  it('purges an expired session and returns null', () => {
    saveOfflineSession({ id: 'u-1', name: 'Alice', role: 'teacher' }, NOW);
    expect(loadValidOfflineSession(NOW + OFFLINE_SESSION_TTL_MS + 1)).toBeNull();
    expect(
      (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.getItem(
        OFFLINE_SESSION_KEY,
      ),
    ).toBeNull();

    const manuallyExpired = {
      user: { id: 'u-2', name: 'Bob', role: 'student' },
      cachedAt: NOW - 24 * 60 * 60 * 1000 - 1000,
      offlineExpiresAt: NOW - 1,
    };
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.setItem(
      OFFLINE_SESSION_KEY,
      JSON.stringify(manuallyExpired),
    );
    expect(loadValidOfflineSession(NOW)).toBeNull();
    expect(
      (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.getItem(
        OFFLINE_SESSION_KEY,
      ),
    ).toBeNull();
  });

  it('never persists password or credential fields', () => {
    saveOfflineSession(
      {
        id: 'u-1',
        name: 'Alice',
        email: 'alice@school.rw',
        role: 'director',
        password: 'PlainPassword1!',
        passwordHash: 'hash-value',
        passwordSalt: 'salt-value',
        salt: 'legacy-salt',
        token: 'raw-session-token',
        sessionToken: 'raw-session-token',
      },
      NOW,
    );

    const raw = (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.getItem(
      OFFLINE_SESSION_KEY,
    ) as string;
    expect(raw).not.toContain('PlainPassword1!');
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('passwordSalt');
    expect(raw).not.toContain('hash-value');
    expect(raw).not.toContain('salt-value');
    expect(raw).not.toContain('raw-session-token');

    const parsed = JSON.parse(raw);
    expect(parsed.user.password).toBeUndefined();
    expect(parsed.user.passwordHash).toBeUndefined();
    expect(parsed.user.passwordSalt).toBeUndefined();
    expect(parsed.user.id).toBe('u-1');
    expect(parsed.user.role).toBe('director');
  });

  it('clears the cached session and ignores invalid stored data', () => {
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.setItem(
      OFFLINE_SESSION_KEY,
      '{bad json',
    );
    expect(loadValidOfflineSession(NOW)).toBeNull();
    expect(
      (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.getItem(
        OFFLINE_SESSION_KEY,
      ),
    ).toBeNull();

    saveOfflineSession({ id: 'u-1', name: 'Alice', role: 'teacher' }, NOW);
    clearOfflineSession();
    expect(loadValidOfflineSession(NOW + 1000)).toBeNull();
  });

  it('strips unsafe fields from stored user data when loading', () => {
    const stored = {
      user: {
        id: 'u-1',
        name: 'Alice',
        role: 'teacher',
        password: 'secret',
        passwordHash: 'hash',
        passwordSalt: 'salt',
      },
      cachedAt: NOW,
      offlineExpiresAt: NOW + OFFLINE_SESSION_TTL_MS,
    };
    (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.setItem(
      OFFLINE_SESSION_KEY,
      JSON.stringify(stored),
    );
    const loaded = loadValidOfflineSession(NOW + 1000);
    expect(loaded?.user.id).toBe('u-1');
    expect(loaded?.user.password).toBeUndefined();
    expect(loaded?.user.passwordHash).toBeUndefined();
    expect(loaded?.user.passwordSalt).toBeUndefined();
  });
});

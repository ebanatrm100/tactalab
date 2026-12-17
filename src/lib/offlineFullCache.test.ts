import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  clearUserWorkspaceCache,
  loadWorkspaceSnapshot,
  saveWorkspaceSnapshot,
  workspaceCacheKey,
} from './offlineWorkspaceCache';

class MemoryStorage {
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

  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null;
  }

  get length(): number {
    return this.data.size;
  }
}

describe('offline full cache', () => {
  beforeAll(() => {
    execSync('npm run build', { stdio: 'pipe', timeout: 300000 });
  }, 300000);

  it('generates a versioned precache manifest containing index.html and lazy chunks', () => {
    const first = readFileSync('dist/sw.js', 'utf8');
    expect(first).toMatch(/const CACHE_NAME = ["']tactalab-shell-[a-f0-9]+["'];/);
    expect(first).toContain('/index.html');
    expect(first).toMatch(/\/assets\/[^'"\s]+\.js/);
    expect(first).toContain("/api/");
    expect(first).toContain("request.mode === 'navigate'");

    execSync('node scripts/generate-sw-manifest.mjs', { stdio: 'pipe', timeout: 120000 });
    const second = readFileSync('dist/sw.js', 'utf8');
    const firstVersion = first.match(/tactalab-shell-[a-f0-9]+/)?.[0];
    const secondVersion = second.match(/tactalab-shell-[a-f0-9]+/)?.[0];
    expect(secondVersion).toBe(firstVersion);
  });

  describe('workspace cache isolation', () => {
    beforeEach(() => {
      (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();
    });

    afterEach(() => {
      delete (globalThis as unknown as { localStorage?: MemoryStorage }).localStorage;
    });

    it('isolates snapshots by userId and purges only the requested user', async () => {
      await saveWorkspaceSnapshot('user-a', 'workspace', { value: 'alpha' });
      await saveWorkspaceSnapshot('user-b', 'workspace', { value: 'beta' });

      expect(await loadWorkspaceSnapshot('user-a', 'workspace')).toEqual({ value: 'alpha' });
      expect(await loadWorkspaceSnapshot('user-b', 'workspace')).toEqual({ value: 'beta' });
      expect(workspaceCacheKey('user-a', 'workspace')).toContain('offline-ws:user-a:workspace');

      await clearUserWorkspaceCache('user-a');

      expect(await loadWorkspaceSnapshot('user-a', 'workspace')).toBeUndefined();
      expect(await loadWorkspaceSnapshot('user-b', 'workspace')).toEqual({ value: 'beta' });
    });
  });
});

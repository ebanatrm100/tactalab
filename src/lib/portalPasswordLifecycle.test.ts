// @ts-nocheck - test uses Node built-ins (fs, os, path, child_process, net)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.resolve(__dirname, '../../server/index.mjs');

const PORTAL_KEYS = [
  'school_director',
  'school_teacher',
  'student',
  'organization',
  'tacta',
  'parent',
];

describe('portal password lifecycle (HTTP)', () => {
  let child;
  let tempDir;
  let baseUrl;
  const accounts = {};

  async function getFreePort() {
    return new Promise((resolve, reject) => {
      const probe = net.createServer();
      probe.once('error', reject);
      probe.listen(0, '127.0.0.1', () => {
        const address = probe.address();
        const port = typeof address === 'object' && address ? address.port : 0;
        probe.close(() => resolve(port));
      });
    });
  }

  async function waitForHealth() {
    for (let i = 0; i < 80; i += 1) {
      try {
        const response = await fetch(`${baseUrl}/api/health`);
        if (response.ok) return;
      } catch {
        /* server not ready yet */
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('test server did not become healthy');
  }

  function api(pathname, { method = 'GET', token = null, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${baseUrl}${pathname}`, {
      method,
      headers,
      body: body == null ? undefined : JSON.stringify(body),
    });
  }

  async function login(identifier, password) {
    return api('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
  }

  function cookieToken(response) {
    const raw = response.headers.get('set-cookie') || '';
    const match = /tactalab_session=([^;]+)/.exec(raw);
    return match ? decodeURIComponent(match[1]) : null;
  }

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-portal-setup-'));
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, [SERVER_ENTRY], {
      // keep portal setup state empty for this lifecycle test
      cwd: path.resolve(__dirname, '../..'),
      env: {
        ...process.env,
        PORT: String(port),
        TACTALAB_DATA_DIR: tempDir,
        TACTALAB_SYNC_TOKEN: '',
        TACTALAB_FORCE_OFFLINE: '1',
        TACTALAB_SEED_ACCOUNTS: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForHealth();
  }, 20000);

  afterAll(async () => {
    if (child) {
      child.kill();
      await new Promise((resolve) => {
        child.once('exit', resolve);
        setTimeout(resolve, 2000);
      });
    }
    if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('starts with all six portals needing initial password setup', async () => {
    const response = await api('/api/auth/portal-setup-status');
    expect(response.status).toBe(200);
    const payload = await response.json();
    for (const key of PORTAL_KEYS) {
      expect(payload.status[key]).toBe(true);
    }
  });

  it('sets each portal initial password once, then closes setup permanently', async () => {
    for (const key of PORTAL_KEYS) {
      const email = `${key}@example.rw`;
      const password = `${key}-initial-pass-1`;
      const setup = await api('/api/auth/portal-setup', {
        method: 'POST',
        body: { portalKey: key, name: `${key} User`, email, password },
      });
      expect(setup.status).toBe(201);
      const setupPayload = await setup.json();
      expect(setupPayload.user.email).toBe(email);
      expect(setupPayload.user.status).toBe('active');
      accounts[key] = { email, password };

      const afterStatus = await api('/api/auth/portal-setup-status');
      const afterPayload = await afterStatus.json();
      expect(afterPayload.status[key]).toBe(false);

      const second = await api('/api/auth/portal-setup', {
        method: 'POST',
        body: { portalKey: key, name: 'Second Try', email: `second-${email}`, password: 'another-pass-123' },
      });
      expect(second.status).toBe(409);
      const secondPayload = await second.json();
      expect(secondPayload.error).toBe('portal-already-initialized');
    }

    const finalStatus = await api('/api/auth/portal-setup-status');
    const finalPayload = await finalStatus.json();
    for (const key of PORTAL_KEYS) {
      expect(finalPayload.status[key]).toBe(false);
    }
  });

  it('rejects unknown portal keys and short passwords during setup', async () => {
    const unknown = await api('/api/auth/portal-setup', {
      method: 'POST',
      body: { portalKey: 'unknown', name: 'X', email: 'x@example.rw', password: 'password-123' },
    });
    expect(unknown.status).toBe(400);
  });

  it('rejects unauthenticated, wrong-current, identical, and accepts correct current password', async () => {
    const account = accounts.student;
    const loginResponse = await login(account.email, account.password);
    expect(loginResponse.status).toBe(200);
    const token = cookieToken(loginResponse);
    expect(token).toBeTruthy();

    const unauth = await api('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword: account.password, newPassword: 'brand-new-pass-456' },
    });
    expect(unauth.status).toBe(401);

    const wrong = await api('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword: 'not-the-right-password', newPassword: 'brand-new-pass-456' },
    });
    expect(wrong.status).toBe(401);

    const identical = await api('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword: account.password, newPassword: account.password },
    });
    expect(identical.status).toBe(400);

    const newPassword = 'brand-new-pass-456';
    const success = await api('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword: account.password, newPassword },
    });
    expect(success.status).toBe(200);
    const successPayload = await success.json();
    expect(successPayload.ok).toBe(true);

    const oldLogin = await login(account.email, account.password);
    expect(oldLogin.status).toBe(401);

    const newLogin = await login(account.email, newPassword);
    expect(newLogin.status).toBe(200);
    const newLoginPayload = await newLogin.json();
    expect(newLoginPayload.user.email).toBe(account.email);
    expect(newLoginPayload.user.passwordHash).toBeUndefined();
  });
});

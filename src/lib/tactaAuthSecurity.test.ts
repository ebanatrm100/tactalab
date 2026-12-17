// @ts-nocheck - test uses Node built-ins (fs, os, path, child_process, net)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
// @ts-ignore - plain ESM server module
import { hashPassword, hashToken } from '../../server/auth/crypto.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.resolve(__dirname, '../../server/index.mjs');

function getFreePort() {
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

async function waitForHealth(baseUrl) {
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

function extractCookie(response) {
  const raw = response.headers.get('set-cookie') || '';
  const match = /tactalab_session=([^;]+)/.exec(raw);
  return match ? `tactalab_session=${match[1]}` : null;
}

async function api(baseUrl, pathname, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (options.cookie) headers.Cookie = options.cookie;
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { response, data };
}

describe('TACTA auth and security lifecycle', () => {
  let child;
  let tempDir;
  let baseUrl;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-tactasec-'));
    const now = Date.now();
    const passwordHash = hashPassword('DevPass1!');

    const users = [
      {
        id: 'u-dev-admin',
        name: 'Dev Admin',
        email: 'devadmin@tacta.test',
        role: 'developer',
        portal: 'tacta',
        developerRole: 'platform_admin',
        developerTitle: 'Platform Admin',
        developerDomain: 'Admin',
        capabilities: ['platform_admin'],
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u-dev-frontend',
        name: 'Dev Frontend',
        email: 'devfrontend@tacta.test',
        role: 'developer',
        portal: 'tacta',
        developerRole: 'frontend_eng',
        developerTitle: 'Frontend',
        developerDomain: 'Frontend',
        capabilities: [],
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u-dev-pending',
        name: 'Pending Dev',
        email: 'pending@tacta.test',
        role: 'developer',
        portal: 'tacta',
        developerRole: 'frontend_eng',
        developerTitle: 'Frontend',
        developerDomain: 'Frontend',
        capabilities: [],
        status: 'pending_individual_setup',
        passwordHash: null,
        passwordSalt: null,
        passwordAlgorithm: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u-teacher',
        name: 'Teacher One',
        email: 'teacher@school.test',
        role: 'teacher',
        portal: 'school',
        schoolId: 'school-a',
        schoolCode: 'SCH-A',
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u-director',
        name: 'Director One',
        email: 'director@school.test',
        role: 'director',
        portal: 'school',
        schoolId: 'school-a',
        schoolCode: 'SCH-A',
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u-student',
        name: 'Student One',
        email: 'student@school.test',
        role: 'student',
        portal: 'student',
        schoolId: 'school-a',
        studentId: 'stu-1',
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u-parent',
        name: 'Parent One',
        email: 'parent@school.test',
        role: 'parent',
        portal: 'parent',
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'u-org',
        name: 'Org Admin',
        email: 'org@org.test',
        role: 'org_admin',
        portal: 'organization',
        organizationId: 'org-a',
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
        createdAt: now,
        updatedAt: now,
      },
    ];

    const seedDb = {
      lessons: {},
      students: {},
      progress: {},
      outbox: [],
      users,
      sessions: [],
      authTokens: [],
      media: {},
      languagePacks: {},
      ussdSessions: [],
      auditLogs: [],
      feedback: [],
      schoolClasses: [],
      organizations: [],
      schools: [],
    };
    await fs.writeFile(path.join(tempDir, 'tactalab-db.json'), JSON.stringify(seedDb, null, 2), 'utf8');

    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, [SERVER_ENTRY], {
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
    await waitForHealth(baseUrl);
  }, 30000);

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

  it('authenticates a valid developer and returns a safe user', async () => {
    const { response, data } = await api(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: 'devadmin@tacta.test', password: 'DevPass1!', portal: 'tacta' },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
    expect(data.user.id).toBe('u-dev-admin');
    expect(data.user.passwordHash).toBeUndefined();
    expect(data.user.passwordSalt).toBeUndefined();
  });

  it('returns identical generic 401 responses for wrong password and unknown email', async () => {
    const wrongPassword = await api(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: 'devadmin@tacta.test', password: 'WrongPass1!', portal: 'tacta' },
    });
    const unknownEmail = await api(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: 'nobody@tacta.test', password: 'DevPass1!', portal: 'tacta' },
    });
    expect(wrongPassword.response.status).toBe(401);
    expect(unknownEmail.response.status).toBe(401);
    expect(wrongPassword.data.message).toBe('Invalid credentials');
    expect(unknownEmail.data.message).toBe('Invalid credentials');
  });

  it('triggers rate limiting after repeated failed logins', async () => {
    const ipHeaders = { 'x-forwarded-for': '203.0.113.9' };
    for (let i = 0; i < 5; i += 1) {
      await api(baseUrl, '/api/auth/login', {
        method: 'POST',
        headers: ipHeaders,
        body: { identifier: 'ratelimit@tacta.test', password: 'WrongPass1!', portal: 'tacta' },
      });
    }
    const locked = await api(baseUrl, '/api/auth/login', {
      method: 'POST',
      headers: ipHeaders,
      body: { identifier: 'ratelimit@tacta.test', password: 'WrongPass1!', portal: 'tacta' },
    });
    expect(locked.response.status).toBe(429);
  });

  it('persists sessions across refresh and revokes on logout', async () => {
    const login = await api(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: 'devadmin@tacta.test', password: 'DevPass1!', portal: 'tacta' },
    });
    const cookie = extractCookie(login.response);
    expect(cookie).toBeTruthy();

    const session = await api(baseUrl, '/api/auth/session', { cookie });
    expect(session.response.status).toBe(200);
    expect(session.data.authenticated).toBe(true);

    const logout = await api(baseUrl, '/api/auth/logout', { method: 'POST', cookie, body: {} });
    expect(logout.response.status).toBe(200);

    const afterSession = await api(baseUrl, '/api/auth/session', { cookie });
    expect(afterSession.response.status).toBe(401);

    const afterOverview = await api(baseUrl, '/api/tacta/overview', { cookie });
    expect(afterOverview.response.status).toBe(401);
  });

  it('protects TACTA endpoints for unauthenticated and non-developer roles', async () => {
    for (const pathname of ['/api/tacta/overview', '/api/tacta/team', '/api/tacta/audit-logs', '/api/db/export']) {
      const unauth = await api(baseUrl, pathname);
      expect(unauth.response.status).toBe(401);
    }

    const roles = [
      { email: 'teacher@school.test', password: 'DevPass1!', portal: 'school' },
    ];
    for (const role of roles) {
      const login = await api(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { identifier: role.email, password: role.password, portal: role.portal },
      });
      const cookie = extractCookie(login.response);
      const overview = await api(baseUrl, '/api/tacta/overview', { cookie });
      expect(overview.response.status).toBe(403);
    }
  });

  it('denies non-platform-admin developers from provisioning', async () => {
    const login = await api(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: 'devfrontend@tacta.test', password: 'DevPass1!', portal: 'tacta' },
    });
    const cookie = extractCookie(login.response);
    const provision = await api(baseUrl, '/api/tacta/developers/provision', {
      method: 'POST',
      cookie,
      body: { name: 'New Dev', email: 'newdev@tacta.test', developerRole: 'frontend_eng' },
    });
    expect(provision.response.status).toBe(403);
  });

  it('does not leak sensitive fields from the public pending endpoint', async () => {
    const { response, data } = await api(baseUrl, '/api/tacta/developers/pending');
    expect(response.status).toBe(200);
    expect(Array.isArray(data.developers)).toBe(true);
    for (const dev of data.developers) {
      expect(dev.passwordHash).toBeUndefined();
      expect(dev.passwordSalt).toBeUndefined();
    }
  });

  it('rejects re-activation of already-active developers', async () => {
    const result = await api(baseUrl, '/api/tacta/developers/setup-password', {
      method: 'POST',
      body: { developerId: 'u-dev-admin', password: 'AnotherPass1!' },
    });
    expect(result.response.status).toBe(409);
  });

  it('rejects invalid activation tokens without disclosing emails', async () => {
    const result = await api(baseUrl, '/api/auth/activate', {
      method: 'POST',
      body: { token: 'invalid-token', password: 'AnotherPass1!' },
    });
    expect(result.response.status).toBe(400);
    expect(String(result.data.message)).not.toContain('@');
  });
});

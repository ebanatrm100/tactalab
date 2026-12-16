// @ts-nocheck - test uses Node built-ins (fs, os, path, child_process, net)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
// @ts-ignore - plain ESM server module
import { hashToken } from '../../server/auth/crypto.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.resolve(__dirname, '../../server/index.mjs');

const SECRET_ENV_SYNC = 'sync-secret-should-not-leak';
const SECRET_ENV_HF = 'hf-secret-should-not-leak';
const PASSWORD_HASH = 'HASH_VALUE_SUPER_SECRET';
const PASSWORD_SALT = 'SALT_VALUE_SUPER_SECRET';
const STUDENT_PII = 'Secret Learner Name';
const STUDENT_SECOND_PII = 'Another Private Learner';

const USERS = {
  devAdmin: {
    id: 'u-dev-admin',
    name: 'Dev Admin',
    email: 'admin@tacta.example',
    role: 'developer',
    portal: 'tacta',
    developerRole: 'platform_admin',
    capabilities: ['platform_admin'],
    status: 'active',
  },
  devFrontend: {
    id: 'u-dev-frontend',
    name: 'Dev Frontend',
    email: 'frontend@tacta.example',
    role: 'developer',
    portal: 'tacta',
    developerRole: 'frontend_eng',
    status: 'active',
  },
  director: {
    id: 'u-director',
    name: 'Director One',
    email: 'director@school.example',
    role: 'director',
    portal: 'school',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    status: 'active',
  },
  teacher: {
    id: 'u-teacher',
    name: 'Teacher One',
    email: 'teacher@school.example',
    role: 'teacher',
    portal: 'school',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    status: 'active',
  },
  student: {
    id: 'u-student',
    name: 'Student Account',
    email: 'student@school.example',
    role: 'student',
    portal: 'student',
    schoolId: 'school-a',
    studentId: 'student-1',
    status: 'active',
  },
  parent: {
    id: 'u-parent',
    name: 'Parent One',
    email: 'parent@school.example',
    role: 'parent',
    portal: 'parent',
    schoolId: 'school-a',
    status: 'active',
  },
  orgAdmin: {
    id: 'u-org-admin',
    name: 'Org Admin',
    email: 'admin@org.example',
    role: 'org_admin',
    portal: 'organization',
    organizationId: 'org-a',
    status: 'active',
  },
};

function buildSeed(now) {
  return {
    lessons: {
      'lesson-1': { id: 'lesson-1', title: 'Lesson one', schoolId: 'school-a', published: true },
      'lesson-2': { id: 'lesson-2', title: 'Lesson two', schoolId: 'school-a', published: true },
    },
    students: {
      'student-1': { id: 'student-1', name: STUDENT_PII, schoolId: 'school-a' },
      'student-2': { id: 'student-2', name: STUDENT_SECOND_PII, schoolId: 'school-a' },
    },
    progress: {},
    outbox: [],
    users: Object.values(USERS).map((user) => ({
      ...user,
      passwordHash: PASSWORD_HASH,
      passwordSalt: PASSWORD_SALT,
      passwordAlgorithm: 'scrypt',
      createdAt: now - 10_000,
    })),
    sessions: Object.keys(USERS).map((key) => ({
      id: `sess-${key}`,
      tokenHash: hashToken(`tacta-token-${key}`),
      userId: USERS[key].id,
      createdAt: new Date(now - 1000).toISOString(),
      expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
      revokedAt: null,
    })),
    authTokens: [],
    media: {},
    languagePacks: {},
    ussdSessions: [],
    auditLogs: [
      {
        id: 'audit-seed-1',
        action: 'AUTH_LOGIN_SUCCESS',
        actorId: USERS.devAdmin.id,
        actorName: USERS.devAdmin.name,
        role: 'developer',
        entityType: 'auth',
        entityId: USERS.devAdmin.id,
        detail: 'portal:tacta',
        ip: '127.0.0.1',
        portal: 'tacta',
        at: now - 2000,
      },
      {
        id: 'audit-seed-2',
        action: 'AUTH_LOGIN_FAILED',
        actorId: null,
        actorName: null,
        role: null,
        entityType: 'auth',
        entityId: null,
        detail: 'Authorization: Bearer secret-token-abc123 password=topsecret',
        ip: '127.0.0.1',
        portal: 'tacta',
        at: now - 1000,
      },
    ],
    feedback: [],
    schoolClasses: [],
    portalInitialized: {},
    parentChildLinks: [],
    organizations: [
      {
        id: 'org-a',
        name: 'Example Org',
        category: 'inclusive_education_org',
        verificationStatus: 'verified',
        approvedProgrammes: [],
        linkedSchoolIds: ['school-a'],
        createdAt: now - 5000,
      },
    ],
  };
}

describe('TACTA developer workspace (HTTP)', () => {
  let child;
  let tempDir;
  let baseUrl;
  const tokens = {};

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

  async function readServerDb() {
    const raw = await fs.readFile(path.join(tempDir, 'tactalab-db.json'), 'utf8');
    return JSON.parse(raw);
  }

  function api(pathname, { method = 'GET', user = null, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (user) headers.Authorization = `Bearer ${tokens[user]}`;
    return fetch(`${baseUrl}${pathname}`, {
      method,
      headers,
      body: body == null ? undefined : JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-tacta-'));
    const now = Date.now();
    for (const key of Object.keys(USERS)) tokens[key] = `tacta-token-${key}`;
    await fs.writeFile(
      path.join(tempDir, 'tactalab-db.json'),
      JSON.stringify(buildSeed(now), null, 2),
      'utf8',
    );

    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: path.resolve(__dirname, '../..'),
      env: {
        ...process.env,
        PORT: String(port),
        TACTALAB_DATA_DIR: tempDir,
        TACTALAB_SYNC_TOKEN: SECRET_ENV_SYNC,
        HF_TOKEN: SECRET_ENV_HF,
        TACTALAB_FORCE_OFFLINE: '1',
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

  it('denies non-developer roles access to every /api/tacta endpoint', async () => {
    expect((await api('/api/tacta/overview')).status).toBe(401);
    expect((await api('/api/tacta/team')).status).toBe(401);
    expect((await api('/api/tacta/audit-logs')).status).toBe(401);
    expect(
      (
        await api('/api/tacta/developers/provision', {
          method: 'POST',
          body: { name: 'Nope', email: 'nope@tacta.example', developerRole: 'frontend_eng' },
        })
      ).status,
    ).toBe(401);

    for (const key of ['director', 'teacher', 'student', 'parent', 'orgAdmin']) {
      expect((await api('/api/tacta/overview', { user: key })).status, key).toBe(403);
      expect((await api('/api/tacta/team', { user: key })).status, key).toBe(403);
      expect((await api('/api/tacta/audit-logs', { user: key })).status, key).toBe(403);
      const provision = await api('/api/tacta/developers/provision', {
        method: 'POST',
        user: key,
        body: { name: 'Blocked Dev', email: `blocked-${key}@tacta.example`, developerRole: 'frontend_eng' },
      });
      expect(provision.status, key).toBe(403);
      const update = await api('/api/tacta/developers/update', {
        method: 'POST',
        user: key,
        body: { developerId: USERS.devFrontend.id, status: 'suspended' },
      });
      expect(update.status, key).toBe(403);
    }

    const db = await readServerDb();
    expect(db.users.some((user) => String(user.email).includes('blocked-'))).toBe(false);
  });

  it('returns real runtime diagnostics without secrets, env values, hashes, or student PII', async () => {
    const response = await api('/api/tacta/overview', { user: 'devAdmin' });
    expect(response.status).toBe(200);
    const rawText = await response.text();

    for (const forbidden of [
      SECRET_ENV_SYNC,
      SECRET_ENV_HF,
      PASSWORD_HASH,
      PASSWORD_SALT,
      'passwordHash',
      'passwordSalt',
      'tokenHash',
      STUDENT_PII,
      STUDENT_SECOND_PII,
      'DATABASE_URL',
      'HF_TOKEN',
      'process.env',
    ]) {
      expect(rawText).not.toContain(forbidden);
    }

    const data = JSON.parse(rawText);
    expect(data.ok).toBe(true);
    expect(data.service).toBe('tactalab-api');
    expect(data.nodeVersion).toBe(process.version);
    expect(typeof data.uptimeSeconds).toBe('number');
    expect(data.storageMode).toBe('json-file');
    expect(['production', 'development']).toContain(data.environment);
    expect(data.counts).toMatchObject({
      users: Object.keys(USERS).length,
      activeSessions: Object.keys(USERS).length,
      schools: 1,
      organizations: 1,
      lessons: 2,
      students: 2,
    });
    expect(typeof data.counts.auditLogs).toBe('number');
    expect(data.securityStatus).toEqual({
      serverSessions: true,
      csrfProtection: true,
      rateLimiting: true,
      tenantIsolation: true,
    });
  });

  it('lists the developer team with no secrets and redacts the audit logs', async () => {
    const teamResponse = await api('/api/tacta/team', { user: 'devAdmin' });
    expect(teamResponse.status).toBe(200);
    const teamText = await teamResponse.text();
    for (const forbidden of [
      SECRET_ENV_SYNC,
      SECRET_ENV_HF,
      PASSWORD_HASH,
      PASSWORD_SALT,
      'passwordHash',
      'passwordSalt',
      'tokenHash',
      STUDENT_PII,
      STUDENT_SECOND_PII,
    ]) {
      expect(teamText).not.toContain(forbidden);
    }
    const team = JSON.parse(teamText);
    expect(team.maxAccounts).toBe(5);
    expect(team.remainingSlots).toBe(3);
    expect(team.developers.map((dev) => dev.id).sort()).toEqual([
      'u-dev-admin',
      'u-dev-frontend',
    ]);
    expect(team.developers.find((dev) => dev.id === 'u-dev-admin').developerRole).toBe(
      'platform_admin',
    );
    expect(team.developers.find((dev) => dev.id === 'u-dev-admin').lastLoginAt).toBeTruthy();

    const logsResponse = await api('/api/tacta/audit-logs', { user: 'devAdmin' });
    expect(logsResponse.status).toBe(200);
    const logsText = await logsResponse.text();
    expect(logsText).not.toContain('secret-token-abc123');
    expect(logsText).not.toContain('topsecret');
    const logsData = JSON.parse(logsText);
    expect(logsData.ok).toBe(true);
    expect(logsData.limit).toBe(100);
    expect(logsData.logs.length).toBeGreaterThanOrEqual(2);
    expect(logsData.logs.length).toBeLessThanOrEqual(100);
    // Newest first.
    expect(logsData.logs[0].id).toBe('audit-seed-2');
    expect(logsData.logs[0].detail).toContain('[redacted]');
    expect(logsData.logs[0].status).toBe('failed');
    for (const log of logsData.logs) {
      expect(log.ip).toBeUndefined();
    }
  });

  it('lets a non-platform developer read diagnostics but denies provisioning and updates', async () => {
    expect((await api('/api/tacta/overview', { user: 'devFrontend' })).status).toBe(200);
    expect((await api('/api/tacta/team', { user: 'devFrontend' })).status).toBe(200);
    expect((await api('/api/tacta/audit-logs', { user: 'devFrontend' })).status).toBe(200);

    const provision = await api('/api/tacta/developers/provision', {
      method: 'POST',
      user: 'devFrontend',
      body: { name: 'Blocked New Dev', email: 'blocked-new@tacta.example', developerRole: 'frontend_eng' },
    });
    expect(provision.status).toBe(403);
    expect((await provision.json()).error).toBe('platform-admin-required');

    const update = await api('/api/tacta/developers/update', {
      method: 'POST',
      user: 'devFrontend',
      body: { developerId: USERS.devFrontend.id, developerRole: 'platform_admin' },
    });
    expect(update.status).toBe(403);
    expect((await update.json()).error).toBe('platform-admin-required');

    const db = await readServerDb();
    expect(db.users.some((user) => user.email === 'blocked-new@tacta.example')).toBe(false);
  });

  it('provisions up to 5 developer accounts and rejects the 6th with 409', async () => {
    const attempts = [
      { name: 'Dev Backend', email: 'backend@tacta.example', developerRole: 'backend_eng' },
      { name: 'Dev Infra', email: 'infra@tacta.example', developerRole: 'infra_deploy' },
      { name: 'Dev QA', email: 'qa@tacta.example', developerRole: 'qa_accessibility' },
    ];
    for (const body of attempts) {
      const response = await api('/api/tacta/developers/provision', {
        method: 'POST',
        user: 'devAdmin',
        body,
      });
      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.developer.role).toBeUndefined();
      expect(data.developer.email).toBe(body.email);
      expect(data.developer.developerRole).toBe(body.developerRole);
      expect(data.developer.status).toBe('pending_activation');
      expect(data.developer.passwordHash).toBeUndefined();
      expect(data.developer.passwordSalt).toBeUndefined();
      expect(typeof data.activationToken).toBe('string');
      expect(data.activationToken.length).toBeGreaterThan(10);
      expect(typeof data.expiresAt).toBe('string');
      expect(data.maxAccounts).toBe(5);
    }

    const sixth = await api('/api/tacta/developers/provision', {
      method: 'POST',
      user: 'devAdmin',
      body: { name: 'Dev Extra', email: 'extra@tacta.example', developerRole: 'frontend_eng' },
    });
    expect(sixth.status).toBe(409);
    expect((await sixth.json()).error).toBe('developer-limit-reached');

    const team = await (await api('/api/tacta/team', { user: 'devAdmin' })).json();
    expect(team.developers.length).toBe(5);
    expect(team.remainingSlots).toBe(0);

    const db = await readServerDb();
    expect(db.users.some((user) => user.email === 'extra@tacta.example')).toBe(false);
    const provisioned = db.users.find((user) => user.email === 'backend@tacta.example');
    expect(provisioned.role).toBe('developer');
    expect(provisioned.portal).toBe('tacta');
    expect(provisioned.developerRole).toBe('backend_eng');
    expect(provisioned.status).toBe('pending_activation');
    const audit = db.auditLogs.find((entry) => entry.action === 'TACTA_DEVELOPER_PROVISIONED');
    expect(audit).toBeTruthy();
    expect(audit.actorId).toBe('u-dev-admin');
    expect(audit.detail).not.toContain('backend@tacta.example');
  });

  it('allows platform_admin updates but blocks self-suspension and removing the last admin', async () => {
    const changeRole = await api('/api/tacta/developers/update', {
      method: 'POST',
      user: 'devAdmin',
      body: { developerId: 'u-dev-frontend', developerRole: 'backend_eng' },
    });
    expect(changeRole.status).toBe(200);
    const changeRoleData = await changeRole.json();
    expect(changeRoleData.developer.developerRole).toBe('backend_eng');

    const suspend = await api('/api/tacta/developers/update', {
      method: 'POST',
      user: 'devAdmin',
      body: { developerId: 'u-dev-frontend', status: 'suspended' },
    });
    expect(suspend.status).toBe(200);
    expect((await suspend.json()).developer.status).toBe('suspended');

    const selfSuspend = await api('/api/tacta/developers/update', {
      method: 'POST',
      user: 'devAdmin',
      body: { developerId: 'u-dev-admin', status: 'suspended' },
    });
    expect(selfSuspend.status).toBe(400);
    expect((await selfSuspend.json()).error).toBe('cannot-suspend-self');

    const demoteSelf = await api('/api/tacta/developers/update', {
      method: 'POST',
      user: 'devAdmin',
      body: { developerId: 'u-dev-admin', developerRole: 'frontend_eng' },
    });
    expect(demoteSelf.status).toBe(400);
    expect((await demoteSelf.json()).error).toBe('last-platform-admin');

    const db = await readServerDb();
    const updated = db.users.find((user) => user.id === 'u-dev-frontend');
    expect(updated.developerRole).toBe('backend_eng');
    expect(updated.status).toBe('suspended');
    expect(
      db.auditLogs.some(
        (entry) => entry.action === 'TACTA_DEVELOPER_UPDATED' && entry.actorId === 'u-dev-admin',
      ),
    ).toBe(true);
  });
});

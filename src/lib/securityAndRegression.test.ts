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
// @ts-ignore
import { textToBraille } from './braille';
// @ts-ignore
import { toEasyRead } from './adapt';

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

describe('Phase 13 security, privacy and regression', () => {
  // ---------- Cross-Portal Security Matrix ----------
  describe('cross-portal security matrix (HTTP)', () => {
    let child;
    let tempDir;
    let baseUrl;
    const tokens = {};

    const users = {
      director: {
        id: 'u-director', name: 'Director', email: 'director@school.rw', role: 'director',
        portal: 'school', schoolId: 'school-a', schoolCode: 'RW-SCH-A', status: 'active',
      },
      teacher: {
        id: 'u-teacher', name: 'Teacher', email: 'teacher@school.rw', role: 'teacher',
        portal: 'school', schoolId: 'school-a', schoolCode: 'RW-SCH-A', status: 'active',
      },
      student: {
        id: 'u-student', name: 'Student', email: 'student@school.rw', role: 'student',
        portal: 'student', schoolId: 'school-a', studentId: 'student-1', status: 'active',
      },
      parent: {
        id: 'u-parent', name: 'Parent', email: 'parent@school.rw', role: 'parent',
        portal: 'parent', schoolId: 'school-a', linkedStudentIds: ['student-1'], status: 'active',
      },
      org_admin: {
        id: 'u-orgadmin', name: 'Org Admin', email: 'admin@org.rw', role: 'org_admin',
        portal: 'organization', organizationId: 'org-a', status: 'active',
      },
      developer: {
        id: 'u-developer', name: 'Developer', email: 'dev@tacta.rw', role: 'developer',
        portal: 'tacta', platformAdmin: true, capabilities: ['platform_admin'], status: 'active',
      },
    };

    beforeAll(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-phase13-matrix-'));
      const now = Date.now();
      const sessions = Object.keys(users).map((key) => {
        const token = `matrix-token-${key}`;
        tokens[key] = token;
        return {
          id: `sess-${key}`,
          tokenHash: hashToken(token),
          userId: users[key].id,
          createdAt: new Date(now - 1000).toISOString(),
          expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
          revokedAt: null,
        };
      });
      const seedDb = {
        lessons: {},
        students: { 'student-1': { id: 'student-1', name: 'Student One', schoolId: 'school-a' } },
        progress: {},
        outbox: [],
        users: Object.values(users).map((u) => ({ ...u, passwordHash: null, passwordSalt: null })),
        sessions,
        authTokens: [],
        media: {},
        languagePacks: {},
        ussdSessions: [],
        auditLogs: [],
        feedback: [],
        schoolClasses: [],
        organizations: [{ id: 'org-a', name: 'Org A', verificationStatus: 'verified', linkedSchoolIds: ['school-a'], approvedProgrammes: [] }],
      };
      await fs.writeFile(path.join(tempDir, 'tactalab-db.json'), JSON.stringify(seedDb, null, 2), 'utf8');

      const port = await getFreePort();
      baseUrl = `http://127.0.0.1:${port}`;
      child = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: path.resolve(__dirname, '../..'),
        env: { ...process.env, PORT: String(port), TACTALAB_DATA_DIR: tempDir, TACTALAB_SYNC_TOKEN: '', TACTALAB_FORCE_OFFLINE: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      await waitForHealth(baseUrl);
    }, 20000);

    afterAll(async () => {
      if (child) {
        child.kill();
        await new Promise((resolve) => { child.once('exit', resolve); setTimeout(resolve, 2000); });
      }
      if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
    });

    function api(pathname, userKey) {
      const headers = { 'Content-Type': 'application/json' };
      if (userKey) headers.Authorization = `Bearer ${tokens[userKey]}`;
      return fetch(`${baseUrl}${pathname}`, { method: 'GET', headers });
    }

    const allowed = {
      '/api/school/overview': ['director', 'teacher'],
      '/api/student/me': ['student'],
      '/api/parent/children': ['parent'],
      '/api/organizations/overview': ['org_admin'],
      '/api/tacta/overview': ['developer'],
      '/api/db/export': ['director', 'developer'],
    };

    it('blocks each role from other portals restricted endpoints with 403', async () => {
      for (const userKey of Object.keys(users)) {
        for (const endpoint of Object.keys(allowed)) {
          const res = await api(endpoint, userKey);
          const isAllowed = allowed[endpoint].includes(userKey);
          if (isAllowed) {
            expect(res.status, `${userKey} ${endpoint}`).not.toBe(403);
          } else {
            expect(res.status, `${userKey} ${endpoint}`).toBe(403);
          }
        }
      }
    });
  });

  // ---------- Privacy correction & erasure lifecycle ----------
  describe('privacy correction and erasure lifecycle (HTTP)', () => {
    let child;
    let tempDir;
    let baseUrl;
    const tokens = {};

    beforeAll(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-phase13-privacy-'));
      const now = Date.now();
      const targetId = 'u-target';
      const directorAId = 'u-dir-a';
      const directorBId = 'u-dir-b';
      const passwordHash = hashPassword('OldPass1!');
      const users = [
        { id: directorAId, name: 'Director A', email: 'dira@school.rw', role: 'director', portal: 'school', schoolId: 'school-a', schoolCode: 'RW-SCH-A', status: 'active', passwordHash: passwordHash.hash, passwordSalt: passwordHash.salt, passwordAlgorithm: passwordHash.algorithm },
        { id: directorBId, name: 'Director B', email: 'dirb@school.rw', role: 'director', portal: 'school', schoolId: 'school-b', schoolCode: 'RW-SCH-B', status: 'active', passwordHash: passwordHash.hash, passwordSalt: passwordHash.salt, passwordAlgorithm: passwordHash.algorithm },
        { id: targetId, name: 'Target User', email: 'target@school.rw', role: 'student', portal: 'student', schoolId: 'school-a', studentId: 'student-1', status: 'active', passwordHash: passwordHash.hash, passwordSalt: passwordHash.salt, passwordAlgorithm: passwordHash.algorithm },
      ];
      const sessions = [
        { id: 'sess-target', tokenHash: hashToken('tok-target'), userId: targetId, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null },
        { id: 'sess-dira', tokenHash: hashToken('tok-dira'), userId: directorAId, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null },
        { id: 'sess-dirb', tokenHash: hashToken('tok-dirb'), userId: directorBId, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null },
      ];
      tokens.target = 'tok-target';
      tokens.dira = 'tok-dira';
      tokens.dirb = 'tok-dirb';
      const seedDb = {
        lessons: {}, students: { 'student-1': { id: 'student-1', name: 'Student One', schoolId: 'school-a' } },
        progress: {}, outbox: [], users, sessions, authTokens: [], media: {}, languagePacks: {},
        ussdSessions: [], auditLogs: [], feedback: [], schoolClasses: [], organizations: [],
      };
      await fs.writeFile(path.join(tempDir, 'tactalab-db.json'), JSON.stringify(seedDb, null, 2), 'utf8');

      const port = await getFreePort();
      baseUrl = `http://127.0.0.1:${port}`;
      child = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: path.resolve(__dirname, '../..'),
        env: { ...process.env, PORT: String(port), TACTALAB_DATA_DIR: tempDir, TACTALAB_SYNC_TOKEN: '', TACTALAB_FORCE_OFFLINE: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      await waitForHealth(baseUrl);
    }, 20000);

    afterAll(async () => {
      if (child) {
        child.kill();
        await new Promise((resolve) => { child.once('exit', resolve); setTimeout(resolve, 2000); });
      }
      if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
    });

    function api(pathname, token, method = 'POST', body) {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      return fetch(`${baseUrl}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    }

    it('allows self profile correction and denies cross-school director', async () => {
      const ok = await api('/api/privacy/correct-profile', tokens.target, 'POST', {
        targetUserId: 'u-target', name: 'Corrected Name', email: 'corrected@school.rw',
      });
      expect(ok.status).toBe(200);
      const data = await ok.json();
      expect(data.user.name).toBe('Corrected Name');
      expect(data.user.email).toBe('corrected@school.rw');

      const denied = await api('/api/privacy/correct-profile', tokens.dirb, 'POST', {
        targetUserId: 'u-target', name: 'Hacked', email: 'hacked@school.rw',
      });
      expect(denied.status).toBe(403);
    });

    it('erases account, revokes sessions, and prevents old login', async () => {
      const erase = await api('/api/privacy/erase-account', tokens.target, 'POST', { targetUserId: 'u-target' });
      expect(erase.status).toBe(200);
      const erased = await erase.json();
      expect(erased.user.name).toBe('[Erased User]');
      expect(erased.user.status).toBe('erased');

      // session revoked -> 401
      const session = await fetch(`${baseUrl}/api/auth/session`, {
        method: 'GET', headers: { Authorization: `Bearer ${tokens.target}` },
      });
      expect(session.status).toBe(401);

      // old credentials no longer work
      const login = await api('/api/auth/login', null, 'POST', {
        identifier: 'target@school.rw', password: 'OldPass1!', portal: 'student',
      });
      // login endpoint returns 401 on failure
      expect(login.status).toBe(401);
    });
  });

  // ---------- HSTS conditional ----------
  describe('HSTS header conditional (HTTP)', () => {
    let child;
    let tempDir;
    let baseUrl;

    beforeAll(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-phase13-hsts-'));
      const seedDb = { lessons: {}, students: {}, progress: {}, outbox: [], users: {}, sessions: [], authTokens: [], media: {}, languagePacks: {}, ussdSessions: [], auditLogs: [], feedback: [] };
      await fs.writeFile(path.join(tempDir, 'tactalab-db.json'), JSON.stringify(seedDb, null, 2), 'utf8');
      const port = await getFreePort();
      baseUrl = `http://127.0.0.1:${port}`;
      child = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: path.resolve(__dirname, '../..'),
        env: { ...process.env, PORT: String(port), TACTALAB_DATA_DIR: tempDir, TACTALAB_SYNC_TOKEN: '', TACTALAB_FORCE_OFFLINE: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      await waitForHealth(baseUrl);
    }, 20000);

    afterAll(async () => {
      if (child) {
        child.kill();
        await new Promise((resolve) => { child.once('exit', resolve); setTimeout(resolve, 2000); });
      }
      if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
    });

    it('omits HSTS on plain HTTP and sets it when X-Forwarded-Proto is https', async () => {
      const plain = await fetch(`${baseUrl}/api/health`);
      expect(plain.headers.get('strict-transport-security')).toBeNull();

      const forwarded = await fetch(`${baseUrl}/api/health`, {
        headers: { 'X-Forwarded-Proto': 'https' },
      });
      expect(forwarded.headers.get('strict-transport-security')).toBe('max-age=31536000; includeSubDomains');
    });
  });

  // ---------- Accessibility engine regression ----------
  describe('accessibility engine regression', () => {
    it('toBraille produces valid braille output', () => {
      const out = textToBraille('Hello');
      expect(typeof out).toBe('string');
      expect(out.length).toBeGreaterThan(0);
    });

    it('toEasyRead produces valid chunks', () => {
      const chunks = toEasyRead('This is a simple sentence. Another sentence follows.', 'en');
      expect(Array.isArray(chunks)).toBe(true);
      expect(chunks.length).toBeGreaterThan(0);
    });
  });
});
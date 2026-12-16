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
// @ts-ignore - plain ESM server module
import {
  AuthorizationError,
  PERMISSIONS,
  assertOrganizationAccess,
  assertParentChildAccess,
  assertSchoolAccess,
  hasPermission,
  validateAndScopeSyncItems,
} from '../../server/auth/authorize.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.resolve(__dirname, '../../server/index.mjs');

const directorA = {
  id: 'u-director-a',
  name: 'Director A',
  email: 'director@school-a.rw',
  role: 'director',
  portal: 'school',
  schoolId: 'school-a',
  schoolCode: 'RW-SCH-A',
  status: 'active',
};
const teacherA = {
  id: 'u-teacher-a',
  name: 'Teacher A',
  email: 'teacher@school-a.rw',
  role: 'teacher',
  portal: 'school',
  schoolId: 'school-a',
  schoolCode: 'RW-SCH-A',
  status: 'active',
};
const teacherB = {
  id: 'u-teacher-b',
  name: 'Teacher B',
  email: 'teacher@school-b.rw',
  role: 'teacher',
  portal: 'school',
  schoolId: 'school-b',
  schoolCode: 'RW-SCH-B',
  status: 'active',
};
const student1 = {
  id: 'u-student-1',
  name: 'Student One',
  email: 'student1@school-a.rw',
  role: 'student',
  portal: 'student',
  schoolId: 'school-a',
  studentId: 'student-1',
  status: 'active',
};
const student2 = {
  id: 'u-student-2',
  name: 'Student Two',
  email: 'student2@school-a.rw',
  role: 'student',
  portal: 'student',
  schoolId: 'school-a',
  studentId: 'student-2',
  status: 'active',
};
const parent1 = {
  id: 'u-parent-1',
  name: 'Parent One',
  email: 'parent1@school-a.rw',
  role: 'parent',
  portal: 'parent',
  schoolId: 'school-a',
  linkedStudentIds: ['student-1'],
  status: 'active',
};
const orgAdminA = {
  id: 'u-org-admin-a',
  name: 'Org Admin A',
  email: 'admin@org-a.rw',
  username: 'orgadmina',
  role: 'org_admin',
  portal: 'organization',
  organizationId: 'org-a',
  status: 'active',
};
const developer = {
  id: 'u-developer',
  name: 'Developer',
  email: 'dev@tacta.rw',
  role: 'developer',
  portal: 'tacta',
  platformAdmin: true,
  status: 'active',
};
const developerNoCap = {
  id: 'u-developer-no-cap',
  name: 'Developer No Cap',
  email: 'dev2@tacta.rw',
  role: 'developer',
  portal: 'tacta',
  status: 'active',
};

const USERS = {
  directorA,
  teacherA,
  teacherB,
  student1,
  student2,
  parent1,
  orgAdminA,
  developer,
  developerNoCap,
};

describe('server authorization matrix (unit)', () => {
  it('enforces db export/backup permissions by role', () => {
    expect(PERMISSIONS['db:export']).toEqual(['director', 'developer', 'sneco']);
    expect(PERMISSIONS['db:backup']).toEqual(['director', 'developer', 'sneco']);

    expect(hasPermission(directorA, 'db:export')).toBe(true);
    expect(hasPermission(directorA, 'db:backup')).toBe(true);
    expect(hasPermission({ role: 'sneco' }, 'db:export')).toBe(true);
    expect(hasPermission(developer, 'db:export')).toBe(true);
    expect(hasPermission(teacherA, 'db:export')).toBe(false);
    expect(hasPermission(teacherA, 'db:backup')).toBe(false);
    expect(hasPermission(student1, 'db:export')).toBe(false);
    expect(hasPermission(parent1, 'db:export')).toBe(false);
    expect(hasPermission(orgAdminA, 'db:export')).toBe(false);
    expect(hasPermission({ role: 'org_member' }, 'db:export')).toBe(false);
    expect(hasPermission(null, 'db:export')).toBe(false);
  });

  it('enforces provisioning permissions and platform-admin capability', () => {
    expect(hasPermission(directorA, 'users:provision_school')).toBe(true);
    expect(hasPermission({ role: 'sneco', schoolId: 's' }, 'users:provision_school')).toBe(true);
    expect(hasPermission(teacherA, 'users:provision_school')).toBe(false);

    expect(hasPermission(orgAdminA, 'users:provision_org')).toBe(true);
    expect(hasPermission({ role: 'org_member', organizationId: 'org-a' }, 'users:provision_org')).toBe(false);

    expect(hasPermission(developer, 'users:provision_platform')).toBe(true);
    expect(hasPermission(developerNoCap, 'users:provision_platform')).toBe(false);
    expect(hasPermission(directorA, 'users:provision_platform')).toBe(false);
    expect(
      hasPermission({ role: 'developer', capabilities: ['platform-admin'] }, 'users:provision_platform'),
    ).toBe(true);
  });

  it('enforces lessons, students and progress write permissions', () => {
    expect(hasPermission(teacherA, 'lessons:write')).toBe(true);
    expect(hasPermission(teacherA, 'students:write')).toBe(true);
    expect(hasPermission(directorA, 'lessons:write')).toBe(true);
    expect(hasPermission({ role: 'sneco' }, 'students:write')).toBe(true);
    expect(hasPermission(student1, 'lessons:write')).toBe(false);
    expect(hasPermission(student1, 'students:write')).toBe(false);
    expect(hasPermission(parent1, 'lessons:write')).toBe(false);
    expect(hasPermission(parent1, 'students:write')).toBe(false);

    expect(hasPermission(student1, 'progress:write')).toBe(true);
    expect(hasPermission(teacherA, 'progress:write')).toBe(true);
    expect(hasPermission(directorA, 'progress:write')).toBe(true);
    expect(hasPermission(parent1, 'progress:write')).toBe(false);
    expect(hasPermission(orgAdminA, 'progress:write')).toBe(false);
    expect(hasPermission(developer, 'progress:write')).toBe(false);
  });

  it('enforces school, organization and parent-child tenant guards', () => {
    expect(assertSchoolAccess(directorA, 'school-a')).toBe(true);
    expect(() => assertSchoolAccess(directorA, 'school-b')).toThrow(AuthorizationError);
    try {
      assertSchoolAccess(teacherA, 'school-b');
    } catch (error) {
      expect(error.status).toBe(403);
      expect(error.code).toBe('school-access-denied');
    }
    expect(() => assertSchoolAccess({ role: 'teacher' }, 'school-a')).toThrow();
    expect(() => assertSchoolAccess(null, 'school-a')).toThrow();
    expect(assertSchoolAccess(developer, 'school-b')).toBe(true);

    expect(assertOrganizationAccess(orgAdminA, 'org-a')).toBe(true);
    expect(() => assertOrganizationAccess(orgAdminA, 'org-b')).toThrow(AuthorizationError);
    try {
      assertOrganizationAccess(orgAdminA, 'org-b');
    } catch (error) {
      expect(error.status).toBe(403);
    }
    expect(() => assertOrganizationAccess({ role: 'org_admin' }, 'org-a')).toThrow();

    expect(assertParentChildAccess(parent1, 'student-1', {})).toBe(true);
    expect(() => assertParentChildAccess(parent1, 'student-2', {})).toThrow(AuthorizationError);
    try {
      assertParentChildAccess(parent1, 'student-2', {});
    } catch (error) {
      expect(error.status).toBe(403);
    }
    expect(() => assertParentChildAccess(teacherA, 'student-1', {})).toThrow();

    // Approved DB link works; pending link is denied.
    const linkedDb = {
      parentChildLinks: [
        { id: 'link-1', parentId: 'u-parent-1', studentId: 'student-2', status: 'pending' },
        { id: 'link-2', parentId: 'u-parent-1', studentId: 'student-3', status: 'approved' },
      ],
    };
    expect(assertParentChildAccess({ ...parent1, linkedStudentIds: [] }, 'student-3', linkedDb)).toBe(true);
    expect(() => assertParentChildAccess({ ...parent1, linkedStudentIds: [] }, 'student-2', linkedDb)).toThrow();
  });

  it('stamps schoolId and blocks spoofing and server-only collections in sync items', () => {
    const db = { students: {}, parentChildLinks: [] };

    const scoped = validateAndScopeSyncItems(
      teacherA,
      [{ entity: 'lesson', op: 'upsert', payload: { id: 'l1', title: 'Lesson' } }],
      db,
    );
    expect(scoped[0].payload.schoolId).toBe('school-a');

    expect(() =>
      validateAndScopeSyncItems(
        teacherA,
        [{ entity: 'lesson', op: 'upsert', payload: { id: 'l2', schoolId: 'school-b' } }],
        db,
      ),
    ).toThrow(AuthorizationError);

    expect(() =>
      validateAndScopeSyncItems(
        student1,
        [{ entity: 'lesson', op: 'upsert', payload: { id: 'l3' } }],
        db,
      ),
    ).toThrow();
    expect(() =>
      validateAndScopeSyncItems(
        parent1,
        [{ entity: 'student', op: 'upsert', payload: { id: 'student-2' } }],
        db,
      ),
    ).toThrow();

    const own = validateAndScopeSyncItems(
      student1,
      [{ entity: 'progress', op: 'upsert', payload: { id: 'p1', studentId: 'student-1' } }],
      db,
    );
    expect(own[0].payload.schoolId).toBe('school-a');
    expect(() =>
      validateAndScopeSyncItems(
        student1,
        [{ entity: 'progress', op: 'upsert', payload: { id: 'p2', studentId: 'student-2' } }],
        db,
      ),
    ).toThrow();
    expect(() =>
      validateAndScopeSyncItems(
        student1,
        [{ entity: 'progress', op: 'upsert', payload: { id: 'p3', studentId: 'student-1', userId: 'u-student-2' } }],
        db,
      ),
    ).toThrow();

    for (const entity of ['user', 'users', 'session', 'authToken', 'auditLog', 'organization', 'parentChildLink']) {
      expect(() =>
        validateAndScopeSyncItems(
          directorA,
          [{ entity, op: 'upsert', payload: { id: 'x' } }],
          db,
        ),
      ).toThrow(AuthorizationError);
    }
    expect(() =>
      validateAndScopeSyncItems(directorA, [], db),
    ).not.toThrow();
    expect(() => validateAndScopeSyncItems(null, [], db)).toThrow();
  });
});

describe('server authorization and isolation (HTTP)', () => {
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

  function api(pathname, { method = 'GET', user = null, body, headers: extraHeaders = {} } = {}) {
    const headers = { 'Content-Type': 'application/json', ...extraHeaders };
    if (user) headers.Authorization = `Bearer ${tokens[user]}`;
    return fetch(`${baseUrl}${pathname}`, {
      method,
      headers,
      body: body == null ? undefined : JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-authz-'));
    const now = Date.now();
    const sessions = Object.keys(USERS).map((key) => {
      const user = USERS[key];
      const token = `test-token-${key}`;
      tokens[key] = token;
      return {
        id: `sess-${key}`,
        tokenHash: hashToken(token),
        userId: user.id,
        createdAt: new Date(now - 1000).toISOString(),
        expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
        revokedAt: null,
      };
    });
    const seedDb = {
      lessons: {
        'seed-lesson': { id: 'seed-lesson', title: 'Existing lesson', schoolId: 'school-a' },
      },
      students: {
        'student-1': { id: 'student-1', name: 'Student One', schoolId: 'school-a' },
        'student-2': { id: 'student-2', name: 'Student Two', schoolId: 'school-a' },
      },
      progress: {},
      outbox: [],
      users: Object.values(USERS).map((user) => ({
        ...user,
        passwordHash: null,
        passwordSalt: null,
        passwordAlgorithm: null,
      })),
      sessions,
      authTokens: [],
      media: {},
      languagePacks: {},
      ussdSessions: [],
      auditLogs: [],
      feedback: [],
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

  it('denies unauthenticated access to protected endpoints with 401', async () => {
    expect((await api('/api/db/export')).status).toBe(401);
    expect((await api('/api/db/backup')).status).toBe(401);
    expect((await api('/api/db/checksum')).status).toBe(401);
    expect((await api('/api/db/verify', { method: 'POST', body: { sha256: 'abc' } })).status).toBe(401);
    expect((await api('/api/sync', { method: 'POST', body: { items: [] } })).status).toBe(401);
    expect(
      (
        await api('/api/users/provision', {
          method: 'POST',
          body: { email: 'x@school-a.rw', role: 'student' },
        })
      ).status,
    ).toBe(401);
    expect((await api('/api/users/school')).status).toBe(401);
    expect((await api('/api/ussd-sms', { method: 'POST', body: { code: '*789#', text: '' } })).status).toBe(401);
    expect((await api('/api/ussd-sms?code=*789#')).status).toBe(401);
  });

  it('keeps health and public media endpoints working without a session', async () => {
    expect((await api('/api/health')).status).toBe(200);
    expect((await api('/api/media/native-voice?locale=rw')).status).toBe(200);
  });

  it('denies teacher db:export with 403 but allows director and records an audit log', async () => {
    const denied = await api('/api/db/export', { user: 'teacherA' });
    expect(denied.status).toBe(403);

    const allowed = await api('/api/db/export', { user: 'directorA' });
    expect(allowed.status).toBe(200);
    const exported = await allowed.json();
    expect(exported.lessons['seed-lesson']).toBeTruthy();

    const backup = await api('/api/db/backup', { user: 'directorA' });
    expect(backup.status).toBe(200);

    const checksum = await api('/api/db/checksum', { user: 'directorA' });
    expect(checksum.status).toBe(200);

    const verify = await api('/api/db/verify', {
      method: 'POST',
      user: 'directorA',
      body: { sha256: 'not-the-hash' },
    });
    expect(verify.status).toBe(200);

    const studentDenied = await api('/api/db/export', { user: 'student1' });
    expect(studentDenied.status).toBe(403);

    const db = await readServerDb();
    const exportAudits = db.auditLogs.filter((entry) => entry.action === 'DB_EXPORT_ACCESS');
    expect(exportAudits.length).toBeGreaterThanOrEqual(2);
    const allowedEntry = exportAudits.find((entry) => entry.actorId === 'u-director-a');
    expect(allowedEntry).toBeTruthy();
    expect(allowedEntry.detail).toBe('Access granted');
    const deniedEntry = exportAudits.find((entry) => entry.actorId === 'u-teacher-a');
    expect(deniedEntry).toBeTruthy();
    expect(deniedEntry.detail).toContain('Denied');
    expect(db.auditLogs.some((entry) => entry.action === 'DB_BACKUP_ACCESS')).toBe(true);
    const auditJson = JSON.stringify(db.auditLogs);
    expect(auditJson).not.toContain('passwordHash');
    expect(auditJson).not.toContain('passwordSalt');
    expect(auditJson).not.toContain('test-token-');
  });

  it('isolates school provisioning and blocks cross-school writes', async () => {
    const crossSchool = await api('/api/users/provision', {
      method: 'POST',
      user: 'directorA',
      body: {
        name: 'Smuggled Teacher',
        email: 'smuggled@school-b.rw',
        role: 'teacher',
        schoolId: 'school-b',
      },
    });
    expect(crossSchool.status).toBe(403);

    const teacherProvision = await api('/api/users/provision', {
      method: 'POST',
      user: 'teacherA',
      body: { name: 'New Student', email: 'new-student@school-a.rw', role: 'student' },
    });
    expect(teacherProvision.status).toBe(403);

    const forbiddenRole = await api('/api/users/provision', {
      method: 'POST',
      user: 'directorA',
      body: { name: 'Bad Role', email: 'badrole@school-a.rw', role: 'org_admin' },
    });
    expect(forbiddenRole.status).toBe(403);

    const ownSchool = await api('/api/users/provision', {
      method: 'POST',
      user: 'directorA',
      body: { name: 'New Student', email: 'new-student@school-a.rw', role: 'student' },
    });
    expect(ownSchool.status).toBe(201);
    const created = await ownSchool.json();
    expect(created.user.schoolId).toBe('school-a');
    expect(created.user.role).toBe('student');
    expect(created.user.passwordHash).toBeUndefined();
    expect(created.user.passwordSalt).toBeUndefined();
    expect(created.activationToken).toBeTruthy();

    const lessonIntoSchoolB = await api('/api/sync', {
      method: 'POST',
      user: 'teacherA',
      body: {
        items: [
          {
            entity: 'lesson',
            op: 'upsert',
            payload: { id: 'l-smuggle', title: 'Bad', schoolId: 'school-b' },
          },
        ],
      },
    });
    expect(lessonIntoSchoolB.status).toBe(403);

    const studentIntoSchoolB = await api('/api/sync', {
      method: 'POST',
      user: 'teacherA',
      body: {
        items: [
          {
            entity: 'student',
            op: 'upsert',
            payload: { id: 's-smuggle', name: 'Bad', schoolId: 'school-b' },
          },
        ],
      },
    });
    expect(studentIntoSchoolB.status).toBe(403);

    const ownLesson = await api('/api/sync', {
      method: 'POST',
      user: 'teacherA',
      body: {
        items: [{ entity: 'lesson', op: 'upsert', payload: { id: 'l-own', title: 'Own lesson' } }],
      },
    });
    expect(ownLesson.status).toBe(200);

    const db = await readServerDb();
    expect(db.lessons['l-own'].schoolId).toBe('school-a');
    expect(db.lessons['l-smuggle']).toBeUndefined();
    expect(db.students['s-smuggle']).toBeUndefined();
    expect(db.lessons['seed-lesson']).toBeTruthy();
    expect(db.students['student-1']).toBeTruthy();
    expect(db.auditLogs.some((entry) => entry.action === 'USER_PROVISIONED')).toBe(true);
  });

  it('returns only the director school users from /api/users/school', async () => {
    const denied = await api('/api/users/school', { user: 'teacherA' });
    expect(denied.status).toBe(403);

    const response = await api('/api/users/school', { user: 'directorA' });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.users.every((user) => user.schoolId === 'school-a')).toBe(true);
    expect(data.users.some((user) => user.schoolId === 'school-b')).toBe(false);
    expect(data.users.some((user) => user.role === 'org_admin')).toBe(false);
    for (const user of data.users) {
      expect(user.passwordHash).toBeUndefined();
      expect(user.passwordSalt).toBeUndefined();
      expect(user.tokenHash).toBeUndefined();
    }
  });

  it('isolates students: own progress allowed, other student/lessons/students denied', async () => {
    const ownProgress = await api('/api/sync', {
      method: 'POST',
      user: 'student1',
      body: {
        items: [
          {
            entity: 'progress',
            op: 'upsert',
            payload: { id: 'p-own', studentId: 'student-1', userId: 'u-student-1', lessonId: 'seed-lesson' },
          },
        ],
      },
    });
    expect(ownProgress.status).toBe(200);

    const otherProgress = await api('/api/sync', {
      method: 'POST',
      user: 'student1',
      body: {
        items: [
          {
            entity: 'progress',
            op: 'upsert',
            payload: { id: 'p-other', studentId: 'student-2', userId: 'u-student-2' },
          },
        ],
      },
    });
    expect(otherProgress.status).toBe(403);

    const lessonWrite = await api('/api/sync', {
      method: 'POST',
      user: 'student1',
      body: {
        items: [{ entity: 'lesson', op: 'upsert', payload: { id: 'l-student', title: 'Nope' } }],
      },
    });
    expect(lessonWrite.status).toBe(403);

    const studentWrite = await api('/api/sync', {
      method: 'POST',
      user: 'student1',
      body: {
        items: [{ entity: 'student', op: 'upsert', payload: { id: 'student-2', name: 'Changed' } }],
      },
    });
    expect(studentWrite.status).toBe(403);

    const db = await readServerDb();
    expect(db.progress['p-own']).toBeTruthy();
    expect(db.progress['p-own'].schoolId).toBe('school-a');
    expect(db.progress['p-other']).toBeUndefined();
    expect(db.lessons['l-student']).toBeUndefined();
    expect(db.students['student-2'].name).toBe('Student Two');
  });

  it('isolates organizations for provisioning and access', async () => {
    const crossOrg = await api('/api/users/provision', {
      method: 'POST',
      user: 'orgAdminA',
      body: {
        name: 'Other Org Member',
        email: 'member@org-b.rw',
        role: 'org_member',
        organizationId: 'org-b',
      },
    });
    expect(crossOrg.status).toBe(403);

    const wrongRole = await api('/api/users/provision', {
      method: 'POST',
      user: 'orgAdminA',
      body: { name: 'Teacher', email: 'teacher@org-a.rw', role: 'teacher' },
    });
    expect(wrongRole.status).toBe(403);

    const ownOrg = await api('/api/users/provision', {
      method: 'POST',
      user: 'orgAdminA',
      body: { name: 'Org Member', email: 'member@org-a.rw', role: 'org_member' },
    });
    expect(ownOrg.status).toBe(201);
    const created = await ownOrg.json();
    expect(created.user.organizationId).toBe('org-a');
    expect(created.user.role).toBe('org_member');
  });

  it('isolates parents from unlinked students and blocks progress tampering', async () => {
    const parentProgress = await api('/api/sync', {
      method: 'POST',
      user: 'parent1',
      body: {
        items: [
          {
            entity: 'progress',
            op: 'upsert',
            payload: { id: 'p-parent', studentId: 'student-1', userId: 'u-parent-1' },
          },
        ],
      },
    });
    expect(parentProgress.status).toBe(403);
  });

  it('blocks sync tampering into server-only collections', async () => {
    for (const entity of ['user', 'users', 'session', 'sessions', 'authToken', 'auditLog', 'auditLogs', 'organization', 'parentChildLink']) {
      const response = await api('/api/sync', {
        method: 'POST',
        user: 'directorA',
        body: {
          items: [
            {
              entity,
              op: 'upsert',
              payload: { id: `tamper-${entity}`, role: 'developer', platformAdmin: true },
            },
          ],
        },
      });
      expect(response.status).toBe(403);
    }
    const db = await readServerDb();
    expect(JSON.stringify(db.users)).not.toContain('tamper-');
    expect(db.sessions.every((session) => !String(session.id).startsWith('tamper-'))).toBe(true);
    expect(db.auditLogs.every((entry) => !String(entry.id).startsWith('tamper-'))).toBe(true);
  });

  it('allows platform provisioning only for developers with platform-admin capability', async () => {
    const noCap = await api('/api/users/provision', {
      method: 'POST',
      user: 'developerNoCap',
      body: { name: 'New Dev', email: 'newdev@tacta.rw', role: 'developer' },
    });
    expect(noCap.status).toBe(403);

    const allowed = await api('/api/users/provision', {
      method: 'POST',
      user: 'developer',
      body: { name: 'New Dev', email: 'newdev@tacta.rw', role: 'developer' },
    });
    expect(allowed.status).toBe(201);
    const created = await allowed.json();
    expect(created.user.role).toBe('developer');
  });
});

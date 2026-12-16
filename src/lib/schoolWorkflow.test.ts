// @ts-nocheck - test uses Node built-ins (fs, os, path, child_process, net)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { canRoleAccessRoute } from './portals';
// @ts-ignore - plain ESM server module
import { hashToken } from '../../server/auth/crypto.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.resolve(__dirname, '../../server/index.mjs');

const USERS = {
  directorA: {
    id: 'u-director-a',
    name: 'Director A',
    email: 'director@school-a.rw',
    role: 'director',
    portal: 'school',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    status: 'active',
  },
  directorB: {
    id: 'u-director-b',
    name: 'Director B',
    email: 'director@school-b.rw',
    role: 'director',
    portal: 'school',
    schoolId: 'school-b',
    schoolCode: 'RW-SCH-B',
    status: 'active',
  },
  teacherA: {
    id: 'u-teacher-a',
    name: 'Teacher A',
    email: 'teacher@school-a.rw',
    role: 'teacher',
    portal: 'school',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    status: 'active',
  },
  teacherB: {
    id: 'u-teacher-b',
    name: 'Teacher B',
    email: 'teacher@school-b.rw',
    role: 'teacher',
    portal: 'school',
    schoolId: 'school-b',
    schoolCode: 'RW-SCH-B',
    status: 'active',
  },
  studentB: {
    id: 'u-student-b',
    name: 'Student B',
    email: 'student@school-b.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-b',
    schoolCode: 'RW-SCH-B',
    status: 'active',
  },
};

describe('school workflow role guards', () => {
  it('allows only director and sneco on /portal/school/admin', () => {
    expect(canRoleAccessRoute('director', '/portal/school/admin')).toBe(true);
    expect(canRoleAccessRoute('sneco', '/portal/school/admin')).toBe(true);
    expect(canRoleAccessRoute('teacher', '/portal/school/admin')).toBe(false);
    expect(canRoleAccessRoute('student', '/portal/school/admin')).toBe(false);
    expect(canRoleAccessRoute('parent', '/portal/school/admin')).toBe(false);
    expect(canRoleAccessRoute('org_admin', '/portal/school/admin')).toBe(false);
    expect(canRoleAccessRoute('org_member', '/portal/school/admin')).toBe(false);
    expect(canRoleAccessRoute('developer', '/portal/school/admin')).toBe(false);
  });

  it('allows teacher, director and sneco on /portal/school/classes', () => {
    expect(canRoleAccessRoute('teacher', '/portal/school/classes')).toBe(true);
    expect(canRoleAccessRoute('director', '/portal/school/classes')).toBe(true);
    expect(canRoleAccessRoute('sneco', '/portal/school/classes')).toBe(true);
    expect(canRoleAccessRoute('student', '/portal/school/classes')).toBe(false);
    expect(canRoleAccessRoute('parent', '/portal/school/classes')).toBe(false);
    expect(canRoleAccessRoute('org_admin', '/portal/school/classes')).toBe(false);
    expect(canRoleAccessRoute('developer', '/portal/school/classes')).toBe(false);
  });
});

describe('school workflows and single-school isolation (HTTP)', () => {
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
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-school-'));
    const now = Date.now();
    const sessions = Object.keys(USERS).map((key) => {
      const user = USERS[key];
      const token = `school-token-${key}`;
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
        'lesson-a': { id: 'lesson-a', title: 'School A lesson', schoolId: 'school-a' },
        'lesson-b': { id: 'lesson-b', title: 'School B lesson', schoolId: 'school-b' },
      },
      students: {
        'student-a': { id: 'student-a', name: 'Student A', schoolId: 'school-a' },
        'student-b': { id: 'student-b', name: 'Student B', schoolId: 'school-b' },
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
      media: {
        'media-a': { id: 'media-a', lessonId: 'lesson-a', schoolId: 'school-a', kind: 'audio' },
        'media-b': { id: 'media-b', lessonId: 'lesson-b', schoolId: 'school-b', kind: 'audio' },
      },
      languagePacks: {},
      ussdSessions: [],
      auditLogs: [],
      feedback: [],
      schoolClasses: [
        {
          id: 'class-b-existing',
          schoolId: 'school-b',
          name: 'School B Senior 1',
          gradeLevel: 'S1',
          academicYear: '2026',
          subjects: ['Mathematics'],
          assignedTeacherIds: ['u-teacher-b'],
          createdAt: now,
          updatedAt: now,
        },
      ],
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

  it('requires authentication for school endpoints', async () => {
    expect((await api('/api/school/overview')).status).toBe(401);
    expect((await api('/api/school/classes')).status).toBe(401);
    expect((await api('/api/school/classes', { method: 'POST', body: { name: 'X' } })).status).toBe(401);
    expect((await api('/api/school/assign-teacher', { method: 'POST', body: {} })).status).toBe(401);
    expect((await api('/api/school/user-status', { method: 'POST', body: {} })).status).toBe(401);
  });

  it('lets school-a director create a class, provision a teacher, and assign that teacher', async () => {
    const createdClass = await api('/api/school/classes', {
      method: 'POST',
      user: 'directorA',
      body: {
        name: 'Senior 2 A',
        gradeLevel: 'S2',
        academicYear: '2026',
        subjects: ['Mathematics', 'Physics'],
      },
    });
    expect(createdClass.status).toBe(201);
    const classPayload = await createdClass.json();
    expect(classPayload.class.schoolId).toBe('school-a');
    expect(classPayload.class.assignedTeacherIds).toEqual([]);
    const classId = classPayload.class.id;

    const provisioned = await api('/api/users/provision', {
      method: 'POST',
      user: 'directorA',
      body: {
        name: 'New Teacher A',
        email: 'new-teacher@school-a.rw',
        role: 'teacher',
      },
    });
    expect(provisioned.status).toBe(201);
    const provisionedPayload = await provisioned.json();
    expect(provisionedPayload.user.schoolId).toBe('school-a');
    expect(provisionedPayload.user.role).toBe('teacher');
    expect(provisionedPayload.activationToken).toBeTruthy();
    const teacherId = provisionedPayload.user.id;

    const assigned = await api('/api/school/assign-teacher', {
      method: 'POST',
      user: 'directorA',
      body: { classId, teacherId, subjects: ['Mathematics'] },
    });
    expect(assigned.status).toBe(200);
    const assignedPayload = await assigned.json();
    expect(assignedPayload.class.assignedTeacherIds).toContain(teacherId);
    expect(assignedPayload.teacher.assignedClassIds).toContain(classId);
    expect(assignedPayload.teacher.assignedSubjects).toContain('Mathematics');

    const overview = await api('/api/school/overview', { user: 'directorA' });
    expect(overview.status).toBe(200);
    const overviewData = await overview.json();
    expect(overviewData.schoolId).toBe('school-a');
    expect(overviewData.counts.teachers).toBe(2);
    expect(overviewData.counts.students).toBe(1);
    expect(overviewData.counts.classes).toBe(1);
    expect(overviewData.counts.lessons).toBe(1);
    expect(overviewData.counts.accessibleFormats).toBe(1);
    expect(overviewData.classes.every((cls) => cls.schoolId === 'school-a')).toBe(true);
    expect(overviewData.classes.some((cls) => cls.id === 'class-b-existing')).toBe(false);

    const classesResponse = await api('/api/school/classes', { user: 'directorA' });
    expect(classesResponse.status).toBe(200);
    const classesData = await classesResponse.json();
    expect(classesData.classes.some((cls) => cls.id === classId)).toBe(true);
    expect(classesData.classes.some((cls) => cls.id === 'class-b-existing')).toBe(false);

    const usersResponse = await api('/api/users/school', { user: 'directorA' });
    expect(usersResponse.status).toBe(200);
    const usersData = await usersResponse.json();
    expect(usersData.users.every((user) => user.schoolId === 'school-a')).toBe(true);
    expect(usersData.users.some((user) => user.id === teacherId)).toBe(true);

    const db = await readServerDb();
    expect(db.auditLogs.some((entry) => entry.action === 'SCHOOL_CLASS_UPDATED')).toBe(true);
    expect(db.auditLogs.some((entry) => entry.action === 'SCHOOL_TEACHER_ASSIGNED')).toBe(true);
  });

  it('denies school-a director access to school-b classes and users', async () => {
    const modifyOtherClass = await api('/api/school/classes', {
      method: 'POST',
      user: 'directorA',
      body: { id: 'class-b-existing', name: 'Hijacked class' },
    });
    expect(modifyOtherClass.status).toBe(403);

    const classIntoOtherSchool = await api('/api/school/classes', {
      method: 'POST',
      user: 'directorA',
      body: { name: 'Smuggled class', schoolId: 'school-b' },
    });
    expect(classIntoOtherSchool.status).toBe(403);

    const assignOtherSchoolTeacher = await api('/api/school/assign-teacher', {
      method: 'POST',
      user: 'directorA',
      body: { classId: 'class-b-existing', teacherId: 'u-teacher-b' },
    });
    expect(assignOtherSchoolTeacher.status).toBe(403);

    const suspendOtherSchoolUser = await api('/api/school/user-status', {
      method: 'POST',
      user: 'directorA',
      body: { userId: 'u-student-b', status: 'suspended' },
    });
    expect(suspendOtherSchoolUser.status).toBe(403);

    const suspendOtherDirector = await api('/api/school/user-status', {
      method: 'POST',
      user: 'directorA',
      body: { userId: 'u-director-b', status: 'suspended' },
    });
    expect(suspendOtherDirector.status).toBe(403);

    const suspendSelf = await api('/api/school/user-status', {
      method: 'POST',
      user: 'directorA',
      body: { userId: 'u-director-a', status: 'suspended' },
    });
    expect(suspendSelf.status).toBe(403);

    const directorBClasses = await api('/api/school/classes', { user: 'directorB' });
    expect(directorBClasses.status).toBe(200);
    const directorBData = await directorBClasses.json();
    expect(directorBData.classes.every((cls) => cls.schoolId === 'school-b')).toBe(true);
    expect(directorBData.classes.some((cls) => cls.id === 'class-b-existing')).toBe(true);

    const db = await readServerDb();
    expect(db.schoolClasses.find((cls) => cls.id === 'class-b-existing').name).toBe('School B Senior 1');
    expect(db.users.find((user) => user.id === 'u-student-b').status).toBe('active');
    expect(db.users.find((user) => user.id === 'u-director-a').status).toBe('active');
  });

  it('denies teachers from creating classes, provisioning users, assigning teachers, or suspending accounts', async () => {
    const teacherClasses = await api('/api/school/classes', { user: 'teacherA' });
    expect(teacherClasses.status).toBe(200);
    const teacherData = await teacherClasses.json();
    expect(teacherData.classes.every((cls) => cls.schoolId === 'school-a')).toBe(true);

    const teacherOverview = await api('/api/school/overview', { user: 'teacherA' });
    expect(teacherOverview.status).toBe(200);
    const teacherOverviewData = await teacherOverview.json();
    expect(teacherOverviewData.schoolId).toBe('school-a');

    expect(
      (
        await api('/api/school/classes', {
          method: 'POST',
          user: 'teacherA',
          body: { name: 'Teacher class' },
        })
      ).status,
    ).toBe(403);

    expect(
      (
        await api('/api/users/provision', {
          method: 'POST',
          user: 'teacherA',
          body: { name: 'New Student', email: 'student-x@school-a.rw', role: 'student' },
        })
      ).status,
    ).toBe(403);

    expect(
      (
        await api('/api/school/assign-teacher', {
          method: 'POST',
          user: 'teacherA',
          body: { classId: 'class-b-existing', teacherId: 'u-teacher-a' },
        })
      ).status,
    ).toBe(403);

    expect(
      (
        await api('/api/school/user-status', {
          method: 'POST',
          user: 'teacherA',
          body: { userId: 'u-director-a', status: 'suspended' },
        })
      ).status,
    ).toBe(403);

    expect((await api('/api/users/school', { user: 'teacherA' })).status).toBe(403);
  });

  it('lets a director suspend and reactivate a same-school account with audit logs', async () => {
    const dbBefore = await readServerDb();
    const target = dbBefore.users.find(
      (user) => user.email === 'new-teacher@school-a.rw',
    );
    expect(target).toBeTruthy();

    const suspend = await api('/api/school/user-status', {
      method: 'POST',
      user: 'directorA',
      body: { userId: target.id, status: 'suspended' },
    });
    expect(suspend.status).toBe(200);
    const suspendPayload = await suspend.json();
    expect(suspendPayload.user.status).toBe('suspended');

    const activate = await api('/api/school/user-status', {
      method: 'POST',
      user: 'directorA',
      body: { userId: target.id, status: 'active' },
    });
    expect(activate.status).toBe(200);
    const activatePayload = await activate.json();
    expect(activatePayload.user.status).toBe('active');

    const db = await readServerDb();
    const statusAudits = db.auditLogs.filter((entry) => entry.action === 'SCHOOL_USER_STATUS_UPDATED');
    expect(statusAudits.length).toBeGreaterThanOrEqual(2);
    expect(statusAudits.every((entry) => entry.actorId === 'u-director-a')).toBe(true);
  });
});

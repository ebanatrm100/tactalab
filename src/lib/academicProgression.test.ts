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
  studentAUser: {
    id: 'u-student-a',
    name: 'Aline A',
    email: 'aline@school-a.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    studentId: 'student-a',
    status: 'active',
  },
  studentBUser: {
    id: 'u-student-b',
    name: 'Bob A',
    email: 'bob@school-a.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    studentId: 'student-b',
    status: 'active',
  },
  studentOtherSchool: {
    id: 'u-student-b2',
    name: 'Chantal B',
    email: 'chantal@school-b.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-b',
    schoolCode: 'RW-SCH-B',
    studentId: 'student-b2',
    status: 'active',
  },
};

describe('student workspace and academic progression (HTTP)', () => {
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
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-progression-'));
    const now = Date.now();
    const sessions = Object.keys(USERS).map((key) => {
      const user = USERS[key];
      const token = `progression-token-${key}`;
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
        'lesson-a': {
          id: 'lesson-a',
          title: 'School A lesson',
          schoolId: 'school-a',
          published: true,
        },
        'lesson-a-class': {
          id: 'lesson-a-class',
          title: 'Class A1 lesson',
          schoolId: 'school-a',
          classId: 'class-a1',
          published: true,
        },
        'lesson-b': {
          id: 'lesson-b',
          title: 'School B lesson',
          schoolId: 'school-b',
          published: true,
        },
      },
      students: {
        'student-a': {
          id: 'student-a',
          name: 'Aline A',
          schoolId: 'school-a',
          academicYear: '2025-2026',
          classId: 'class-a1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
          effectiveDate: '2025-09-01',
          promotionHistory: [],
          sensitive: { iv: 'x', data: 'secret', v: 1 },
        },
        'student-b': {
          id: 'student-b',
          name: 'Bob A',
          schoolId: 'school-a',
          academicYear: '2025-2026',
          classId: 'class-a1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
          effectiveDate: '2025-09-01',
          promotionHistory: [],
        },
        'student-b2': {
          id: 'student-b2',
          name: 'Chantal B',
          schoolId: 'school-b',
          academicYear: '2025-2026',
          classId: 'class-b1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
          effectiveDate: '2025-09-01',
          promotionHistory: [],
        },
      },
      progress: {
        'p-1': { id: 'p-1', studentId: 'student-a', lessonId: 'lesson-a', completed: true, score: 8, total: 10 },
        'p-2': { id: 'p-2', studentId: 'student-a', lessonId: 'lesson-a-class', completed: false, score: 0, total: 0 },
        'p-3': { id: 'p-3', studentId: 'student-b', lessonId: 'lesson-a', completed: true, score: 9, total: 10 },
      },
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
      schoolClasses: [
        {
          id: 'class-a1',
          schoolId: 'school-a',
          name: 'Senior 1 A',
          gradeLevel: 'S1',
          academicYear: '2025-2026',
          subjects: ['Mathematics'],
          assignedTeacherIds: ['u-teacher-a'],
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'class-a2',
          schoolId: 'school-a',
          name: 'Senior 2 A',
          gradeLevel: 'S2',
          academicYear: '2026-2027',
          subjects: ['Mathematics'],
          assignedTeacherIds: [],
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'class-b1',
          schoolId: 'school-b',
          name: 'Senior 1 B',
          gradeLevel: 'S1',
          academicYear: '2025-2026',
          subjects: ['Mathematics'],
          assignedTeacherIds: [],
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

  it('returns only the logged-in student own record and progress', async () => {
    expect((await api('/api/student/me')).status).toBe(401);
    expect((await api('/api/student/me', { user: 'teacherA' })).status).toBe(403);
    expect((await api('/api/student/me', { user: 'directorA' })).status).toBe(403);

    const own = await api('/api/student/me', { user: 'studentAUser' });
    expect(own.status).toBe(200);
    const ownData = await own.json();
    expect(ownData.student.id).toBe('student-a');
    expect(ownData.student.sensitive).toBeUndefined();
    expect(ownData.placement.classId).toBe('class-a1');
    expect(ownData.placement.academicYear).toBe('2025-2026');
    expect(ownData.personalProgress).toHaveLength(2);
    expect(ownData.personalProgress.every((record) => record.studentId === 'student-a')).toBe(true);
    expect(ownData.assignedLessons.some((lesson) => lesson.id === 'lesson-a')).toBe(true);
    expect(ownData.assignedLessons.some((lesson) => lesson.id === 'lesson-a-class')).toBe(true);
    expect(ownData.assignedLessons.some((lesson) => lesson.id === 'lesson-b')).toBe(false);

    // A client-supplied studentId query parameter must never switch identity.
    const forged = await api('/api/student/me?studentId=student-b', { user: 'studentAUser' });
    expect(forged.status).toBe(200);
    const forgedData = await forged.json();
    expect(forgedData.student.id).toBe('student-a');
    expect(forgedData.personalProgress.every((record) => record.studentId === 'student-a')).toBe(true);

    const other = await api('/api/student/me', { user: 'studentOtherSchool' });
    expect(other.status).toBe(200);
    const otherData = await other.json();
    expect(otherData.student.id).toBe('student-b2');
    expect(otherData.personalProgress).toEqual([]);
    expect(otherData.assignedLessons.some((lesson) => lesson.id === 'lesson-b')).toBe(true);
    expect(otherData.assignedLessons.some((lesson) => lesson.id === 'lesson-a')).toBe(false);
  });

  it('denies teachers and rejects cross-school promotion attempts', async () => {
    const payload = {
      studentIds: ['student-a'],
      targetAcademicYear: '2026-2027',
      targetClassId: 'class-a2',
      targetGradeLevel: 'S2',
      effectiveDate: '2026-09-01',
    };
    expect(
      (await api('/api/school/promotions/preview', { method: 'POST', user: 'teacherA', body: payload })).status,
    ).toBe(403);
    expect(
      (await api('/api/school/promotions/commit', { method: 'POST', user: 'teacherA', body: payload })).status,
    ).toBe(403);

    const crossPayload = { ...payload, studentIds: ['student-b2'] };
    expect(
      (await api('/api/school/promotions/preview', { method: 'POST', user: 'directorA', body: crossPayload })).status,
    ).toBe(403);
    expect(
      (await api('/api/school/promotions/commit', { method: 'POST', user: 'directorA', body: crossPayload })).status,
    ).toBe(403);
    expect((await api('/api/school/promotions/preview', { method: 'POST', body: payload })).status).toBe(401);
  });

  it('previews and commits bulk promotions once, preserving history and progress', async () => {
    const payload = {
      studentIds: ['student-a', 'student-b'],
      targetAcademicYear: '2026-2027',
      targetClassId: 'class-a2',
      targetGradeLevel: 'S2',
      effectiveDate: '2026-09-01',
    };

    const previewResponse = await api('/api/school/promotions/preview', {
      method: 'POST',
      user: 'directorA',
      body: payload,
    });
    expect(previewResponse.status).toBe(200);
    const preview = await previewResponse.json();
    expect(preview.eligible.map((item) => item.studentId)).toEqual(['student-a', 'student-b']);
    expect(preview.skippedDuplicates).toEqual([]);
    expect(preview.invalid).toEqual([]);
    expect(preview.eligible.every((item) => item.duplicate === false)).toBe(true);

    const dbBefore = await readServerDb();
    const progressBefore = Object.keys(dbBefore.progress).length;

    const commitResponse = await api('/api/school/promotions/commit', {
      method: 'POST',
      user: 'directorA',
      body: payload,
    });
    expect(commitResponse.status).toBe(200);
    const result = await commitResponse.json();
    expect(result.promotedCount).toBe(2);
    expect(result.skippedCount).toBe(0);
    expect(result.promotions).toHaveLength(2);
    expect(result.promotions.every((entry) => entry.promotedBy === 'u-director-a')).toBe(true);

    const dbAfter = await readServerDb();
    const studentA = dbAfter.students['student-a'];
    expect(studentA.academicYear).toBe('2026-2027');
    expect(studentA.classId).toBe('class-a2');
    expect(studentA.gradeLevel).toBe('S2');
    expect(studentA.enrolmentStatus).toBe('active');
    expect(studentA.effectiveDate).toBe('2026-09-01');
    expect(studentA.promotionHistory).toHaveLength(1);
    expect(studentA.promotionHistory[0]).toMatchObject({
      fromAcademicYear: '2025-2026',
      toAcademicYear: '2026-2027',
      fromClassId: 'class-a1',
      toClassId: 'class-a2',
      fromGradeLevel: 'S1',
      toGradeLevel: 'S2',
      effectiveDate: '2026-09-01',
      promotedBy: 'u-director-a',
    });
    expect(Object.keys(dbAfter.progress).length).toBe(progressBefore);
    expect(dbAfter.progress['p-1'].completed).toBe(true);
    expect(dbAfter.progress['p-2'].studentId).toBe('student-a');
    expect(dbAfter.students['student-b2'].academicYear).toBe('2025-2026');

    const linkedUser = dbAfter.users.find((user) => user.id === 'u-student-a');
    expect(linkedUser.academicYear).toBe('2026-2027');
    expect(linkedUser.classId).toBe('class-a2');
    expect(linkedUser.gradeLevel).toBe('S2');

    const audit = dbAfter.auditLogs.find((entry) => entry.action === 'ACADEMIC_PROMOTION_COMMITTED');
    expect(audit).toBeTruthy();
    expect(audit.actorId).toBe('u-director-a');
    expect(audit.detail).toContain('2');
    expect(audit.detail).toContain('2026-2027');
    expect(audit.detail).not.toContain('student-a');

    const workspace = await api('/api/student/me', { user: 'studentAUser' });
    const workspaceData = await workspace.json();
    expect(workspaceData.placement.academicYear).toBe('2026-2027');
    expect(workspaceData.placement.classId).toBe('class-a2');
    expect(workspaceData.promotionHistory).toHaveLength(1);
    expect(workspaceData.personalProgress).toHaveLength(2);
  });

  it('prevents duplicate promotion on a second preview and commit', async () => {
    const payload = {
      studentIds: ['student-a', 'student-b'],
      targetAcademicYear: '2026-2027',
      targetClassId: 'class-a2',
      targetGradeLevel: 'S2',
      effectiveDate: '2026-09-01',
    };
    const secondPreview = await api('/api/school/promotions/preview', {
      method: 'POST',
      user: 'directorA',
      body: payload,
    });
    expect(secondPreview.status).toBe(200);
    const previewData = await secondPreview.json();
    expect(previewData.eligible).toEqual([]);
    expect(previewData.skippedDuplicates).toHaveLength(2);
    expect(previewData.skippedDuplicates.every((item) => item.duplicate === true)).toBe(true);

    const secondCommit = await api('/api/school/promotions/commit', {
      method: 'POST',
      user: 'directorA',
      body: payload,
    });
    expect(secondCommit.status).toBe(200);
    const commitData = await secondCommit.json();
    expect(commitData.promotedCount).toBe(0);
    expect(commitData.skippedCount).toBe(2);
    expect(commitData.promotions).toEqual([]);

    const dbAfter = await readServerDb();
    expect(dbAfter.students['student-a'].promotionHistory).toHaveLength(1);
    expect(dbAfter.students['student-b'].promotionHistory).toHaveLength(1);
  });
});

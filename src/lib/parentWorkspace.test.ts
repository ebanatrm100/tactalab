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
  studentA: {
    id: 'u-student-a',
    name: 'Aline A',
    email: 'aline@school-a.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-a',
    studentId: 'student-1',
    status: 'active',
  },
  parent1: {
    id: 'u-parent-1',
    name: 'Family One',
    email: 'parent1@school-a.rw',
    role: 'parent',
    portal: 'parent',
    schoolId: 'school-a',
    linkedStudentIds: [],
    status: 'active',
  },
  parentOther: {
    id: 'u-parent-other',
    name: 'Family Other',
    email: 'parent@school-b.rw',
    role: 'parent',
    portal: 'parent',
    schoolId: 'school-b',
    linkedStudentIds: [],
    status: 'active',
  },
};

describe('parent workspace and verified linking (HTTP)', () => {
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
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-parent-'));
    const now = Date.now();
    const sessions = Object.keys(USERS).map((key) => {
      const user = USERS[key];
      const token = `parent-token-${key}`;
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
          subject: 'Science',
          schoolId: 'school-a',
          published: true,
          summary: 'A visible lesson.',
        },
        'lesson-b': {
          id: 'lesson-b',
          title: 'School B lesson',
          subject: 'Science',
          schoolId: 'school-b',
          published: true,
        },
      },
      students: {
        'student-1': {
          id: 'student-1',
          name: 'Aline A',
          schoolId: 'school-a',
          academicYear: '2026-2027',
          classId: 'class-a1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
          effectiveDate: '2026-09-01',
          sensitive: { iv: 'iv', data: 'secret-diagnosis-xyz', v: 1 },
          teacherNotes: 'teacher secret note',
          internalNotes: 'internal teacher secret',
        },
        'student-2': {
          id: 'student-2',
          name: 'Bob A',
          schoolId: 'school-a',
          academicYear: '2026-2027',
          classId: 'class-a1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
        },
        'student-3': {
          id: 'student-3',
          name: 'Chantal B',
          schoolId: 'school-b',
          academicYear: '2026-2027',
          classId: 'class-b1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
          sensitive: { iv: 'iv', data: 'school-b-secret', v: 1 },
        },
      },
      progress: {
        'p-1': {
          id: 'p-1',
          studentId: 'student-1',
          lessonId: 'lesson-a',
          completed: true,
          score: 8,
          total: 10,
          minutes: 15,
          lastAt: now - 2000,
        },
        'p-2': {
          id: 'p-2',
          studentId: 'student-1',
          lessonId: 'lesson-a',
          completed: false,
          score: 0,
          total: 0,
          minutes: 5,
          lastAt: now - 1000,
        },
        'p-3': {
          id: 'p-3',
          studentId: 'student-2',
          lessonId: 'lesson-a',
          completed: true,
          score: 9,
          total: 10,
          lastAt: now - 500,
        },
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
      media: {
        'media-audio': {
          id: 'media-audio',
          lessonId: 'lesson-a',
          kind: 'audio',
          mimeType: 'audio/mpeg',
        },
      },
      languagePacks: {},
      ussdSessions: [],
      auditLogs: [],
      feedback: [],
      schoolClasses: [],
      parentChildLinks: [],
      schoolUpdates: [
        {
          id: 'upd-1',
          schoolId: 'school-a',
          title: 'Sports day',
          message: 'Sports day is on Friday.',
          confidential: false,
          date: '2026-10-01',
        },
        {
          id: 'upd-2',
          schoolId: 'school-a',
          title: 'Confidential case note',
          message: 'Do not share this.',
          confidential: true,
        },
        {
          id: 'upd-3',
          schoolId: 'school-b',
          title: 'Other school update',
          message: 'Not for school-a families.',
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

  it('lets a director link parent-1 to student-1 in their school and rejects cross-school links', async () => {
    expect((await api('/api/school/link-parent-child', { method: 'POST', body: {} })).status).toBe(401);

    const linked = await api('/api/school/link-parent-child', {
      method: 'POST',
      user: 'directorA',
      body: { parentUserId: 'u-parent-1', studentId: 'student-1', relationship: 'mother' },
    });
    expect(linked.status).toBe(200);
    const payload = await linked.json();
    expect(payload.ok).toBe(true);
    expect(payload.link.parentUserId).toBe('u-parent-1');
    expect(payload.link.studentId).toBe('student-1');
    expect(payload.link.relationship).toBe('mother');
    expect(payload.link.verifiedBy).toBe('u-director-a');
    expect(payload.link.schoolId).toBe('school-a');

    const db = await readServerDb();
    const parentUser = db.users.find((user) => user.id === 'u-parent-1');
    expect(parentUser.linkedStudentIds).toContain('student-1');
    expect(db.parentChildLinks).toHaveLength(1);
    const audit = db.auditLogs.find((entry) => entry.action === 'PARENT_CHILD_LINKED');
    expect(audit).toBeTruthy();
    expect(audit.detail).toContain('u-parent-1');
    expect(audit.detail).toContain('student-1');
    expect(audit.detail).not.toContain('Aline');

    const crossStudent = await api('/api/school/link-parent-child', {
      method: 'POST',
      user: 'directorA',
      body: { parentUserId: 'u-parent-1', studentId: 'student-3' },
    });
    expect(crossStudent.status).toBe(403);

    const crossParent = await api('/api/school/link-parent-child', {
      method: 'POST',
      user: 'directorA',
      body: { parentUserId: 'u-parent-other', studentId: 'student-1' },
    });
    expect(crossParent.status).toBe(403);

    const dbAfter = await readServerDb();
    expect(dbAfter.parentChildLinks).toHaveLength(1);
  });

  it('returns only linked children and strips sensitive or confidential data', async () => {
    const childrenResponse = await api('/api/parent/children', { user: 'parent1' });
    expect(childrenResponse.status).toBe(200);
    const childrenData = await childrenResponse.json();
    expect(childrenData.children).toHaveLength(1);
    expect(childrenData.children[0].id).toBe('student-1');

    // Search-style query parameters must never expose unlinked students.
    const searched = await api('/api/parent/children?studentId=student-2', { user: 'parent1' });
    expect(searched.status).toBe(200);
    const searchedData = await searched.json();
    expect(searchedData.children.map((item) => item.id)).toEqual(['student-1']);

    const detailResponse = await api('/api/parent/child/student-1', { user: 'parent1' });
    expect(detailResponse.status).toBe(200);
    const rawText = await detailResponse.text();
    expect(rawText).not.toContain('secret-diagnosis-xyz');
    expect(rawText).not.toContain('teacher secret note');
    expect(rawText).not.toContain('internal teacher secret');
    expect(rawText).not.toContain('"sensitive"');
    expect(rawText).not.toContain('Confidential case note');
    expect(rawText).not.toContain('Other school update');

    const detail = JSON.parse(rawText);
    expect(detail.child).toMatchObject({
      id: 'student-1',
      name: 'Aline A',
      schoolId: 'school-a',
      academicYear: '2026-2027',
      classId: 'class-a1',
      gradeLevel: 'S1',
      enrolmentStatus: 'active',
    });
    expect(detail.child.sensitive).toBeUndefined();
    expect(detail.progressSummary.completedLessons).toBe(1);
    expect(detail.progressSummary.inProgressLessons).toBe(1);
    expect(detail.progressSummary.recentProgress).toHaveLength(2);
    expect(detail.progressSummary.recentProgress.every((item) => item.lessonId === 'lesson-a')).toBe(true);

    const lessonResource = detail.accessibleResources.find((item) => item.id === 'lesson-a');
    expect(lessonResource).toBeTruthy();
    expect(lessonResource.formats).toEqual(
      expect.arrayContaining(['Audio', 'Braille', 'Easy-Read']),
    );
    expect(detail.accessibleResources.some((item) => item.id === 'lesson-b')).toBe(false);
    expect(detail.accessibleResources.some((item) => item.type === 'guide')).toBe(true);

    const updateIds = detail.schoolUpdates.map((item) => item.id);
    expect(updateIds).toContain('upd-1');
    expect(updateIds).not.toContain('upd-2');
    expect(updateIds).not.toContain('upd-3');
  });

  it('denies parents reading unlinked students and denies wrong roles', async () => {
    expect((await api('/api/parent/child/student-2', { user: 'parent1' })).status).toBe(403);
    expect((await api('/api/parent/child/student-3', { user: 'parent1' })).status).toBe(403);
    expect((await api('/api/parent/child/student-1', { user: 'parentOther' })).status).toBe(403);

    expect((await api('/api/parent/children')).status).toBe(401);
    expect((await api('/api/parent/child/student-1')).status).toBe(401);
    expect((await api('/api/parent/children', { user: 'studentA' })).status).toBe(403);
    expect((await api('/api/parent/children', { user: 'teacherA' })).status).toBe(403);
    expect((await api('/api/parent/child/student-1', { user: 'studentA' })).status).toBe(403);
    expect((await api('/api/parent/child/student-1', { user: 'teacherA' })).status).toBe(403);

    const parentLinkAttempt = await api('/api/school/link-parent-child', {
      method: 'POST',
      user: 'parent1',
      body: { parentUserId: 'u-parent-1', studentId: 'student-2' },
    });
    expect(parentLinkAttempt.status).toBe(403);
    const parentUnlinkAttempt = await api('/api/school/unlink-parent-child', {
      method: 'POST',
      user: 'parent1',
      body: { parentUserId: 'u-parent-1', studentId: 'student-1' },
    });
    expect(parentUnlinkAttempt.status).toBe(403);
  });

  it('lets a director unlink a parent-child relationship and audits it', async () => {
    const unlinked = await api('/api/school/unlink-parent-child', {
      method: 'POST',
      user: 'directorA',
      body: { parentUserId: 'u-parent-1', studentId: 'student-1' },
    });
    expect(unlinked.status).toBe(200);
    const payload = await unlinked.json();
    expect(payload.ok).toBe(true);
    expect(payload.unlinked).toBe(true);

    const db = await readServerDb();
    const parentUser = db.users.find((user) => user.id === 'u-parent-1');
    expect(parentUser.linkedStudentIds).toEqual([]);
    expect(db.parentChildLinks).toHaveLength(0);
    expect(db.auditLogs.some((entry) => entry.action === 'PARENT_CHILD_UNLINKED')).toBe(true);

    const childrenResponse = await api('/api/parent/children', { user: 'parent1' });
    expect(childrenResponse.status).toBe(200);
    expect((await childrenResponse.json()).children).toEqual([]);
    expect((await api('/api/parent/child/student-1', { user: 'parent1' })).status).toBe(403);
  });
});

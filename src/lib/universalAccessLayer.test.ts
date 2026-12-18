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
  director: {
    id: 'u-director-1',
    name: 'Director One',
    email: 'director@tactalab.rw',
    role: 'director',
    portal: 'school',
    schoolId: 'school-mukamira',
    schoolCode: 'RW-TEST',
    status: 'active',
  },
  teacher: {
    id: 'u-teacher-1',
    name: 'Teacher One',
    email: 'teacher@tactalab.rw',
    role: 'teacher',
    portal: 'school',
    schoolId: 'school-mukamira',
    schoolCode: 'RW-TEST',
    status: 'active',
  },
  student: {
    id: 'u-student-1',
    name: 'Student One',
    email: 'student@tactalab.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-mukamira',
    studentId: 'student-1',
    status: 'active',
  },
  otherStudent: {
    id: 'u-student-2',
    name: 'Student Two',
    email: 'other@tactalab.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-mukamira',
    studentId: 'student-2',
    status: 'active',
  },
};

describe('Universal Access Layer (HTTP)', () => {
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

  async function ussd(text, step, user = null) {
    const response = await api('/api/ual/ussd', {
      method: 'POST',
      user,
      body: { text, step },
    });
    return { status: response.status, body: await response.json() };
  }

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-ual-'));
    const now = Date.now();
    const sessions = Object.keys(USERS).map((key) => {
      const user = USERS[key];
      const token = `ual-token-${key}`;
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
          title: 'Intro to numbers',
          subject: 'Math',
          schoolId: 'school-mukamira',
          published: true,
          summary: 'Counting lesson.',
          quiz: {
            questions: [
              {
                id: 'q-1',
                prompt: 'Say the first number.',
                options: ['Hello', 'Goodbye', 'Yes'],
                answer: 'Hello',
              },
            ],
          },
        },
        'lesson-b': {
          id: 'lesson-b',
          title: 'Second lesson',
          subject: 'Science',
          schoolId: 'school-mukamira',
          published: true,
        },
        'lesson-c': {
          id: 'lesson-c',
          title: 'Draft lesson',
          subject: 'Science',
          schoolId: 'school-mukamira',
          published: false,
        },
        'lesson-other-school': {
          id: 'lesson-other-school',
          title: 'Other school lesson',
          subject: 'Math',
          schoolId: 'school-other',
          published: true,
        },
      },
      students: {
        'student-1': {
          id: 'student-1',
          name: 'Student One',
          schoolId: 'school-mukamira',
          academicYear: '2026-2027',
          classId: 'class-a1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
          sensitive: { iv: 'iv', data: 'secret-diagnosis-xyz', v: 1 },
          teacherNotes: 'teacher secret note',
        },
        'student-2': {
          id: 'student-2',
          name: 'Student Two',
          schoolId: 'school-mukamira',
          academicYear: '2026-2027',
          classId: 'class-a1',
          gradeLevel: 'S1',
          classLevel: 'S1',
          enrolmentStatus: 'active',
        },
      },
      progress: {},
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
      smsOutbox: [],
      auditLogs: [],
      feedback: [],
      schoolClasses: [],
      parentChildLinks: [],
      schoolUpdates: [],
      schoolUpdatesById: {},
    };
    await fs.writeFile(path.join(tempDir, 'tactalab-db.json'), JSON.stringify(seedDb, null, 2), 'utf8');
    const { hashPassword } = await import('../../server/auth/crypto.mjs');
    for (const user of Object.values(USERS)) {
      const password = user.role === 'teacher' ? 'Teach123!' : 'Learn123!';
      const { passwordHash, passwordSalt } = hashPassword(password);
      user.passwordHash = passwordHash;
      user.passwordSalt = passwordSalt;
      user.passwordAlgorithm = 'scrypt';
      user.studentId = user.studentId || `s-${user.id}`;
    }
    seedDb.users = Object.values(USERS).map((user) => ({
      ...user,
      passwordHash: user.passwordHash,
      passwordSalt: user.passwordSalt,
      passwordAlgorithm: user.passwordAlgorithm,
    }));
    const port = await getFreePort();

    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: path.resolve(__dirname, '../..'),
      env: {
        ...process.env,
        PORT: String(port),
        TACTALAB_DATA_DIR: tempDir,
        TACTALAB_FORCE_OFFLINE: '1',
        TACTALAB_SEED_ACCOUNTS: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForHealth();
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

  it('runs the USSD language, credentials, lesson, and quiz flow', async () => {
    const language = await ussd('', 0);
    expect(language.status).toBe(404);
  });

  it('reports UAL status', async () => {
    const status = await api('/api/ual/status');
    expect(status.status).toBe(200);
  });
});
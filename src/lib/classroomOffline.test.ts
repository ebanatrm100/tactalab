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

function buildSeed(now, studentCount = 1) {
  const users = [];
  const sessions = [];
  const students = {};
  const tokens = {};

  const teacher = {
    id: 'u-teacher',
    name: 'Teacher One',
    email: 'teacher@school.example',
    role: 'teacher',
    portal: 'school',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    status: 'active',
  };
  const director = {
    id: 'u-director',
    name: 'Director One',
    email: 'director@school.example',
    role: 'director',
    portal: 'school',
    schoolId: 'school-a',
    schoolCode: 'RW-SCH-A',
    status: 'active',
  };
  const studentUser = {
    id: 'u-student',
    name: 'Student Account',
    email: 'student@school.example',
    role: 'student',
    portal: 'student',
    schoolId: 'school-a',
    studentId: 'student-1',
    status: 'active',
  };

  users.push(teacher, director, studentUser);
  sessions.push({ id: 'sess-teacher', tokenHash: hashToken('lan-token-teacher'), userId: teacher.id, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null });
  sessions.push({ id: 'sess-director', tokenHash: hashToken('lan-token-director'), userId: director.id, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null });
  sessions.push({ id: 'sess-student', tokenHash: hashToken('lan-token-student'), userId: studentUser.id, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null });
  students['student-1'] = { id: 'student-1', name: 'Learner One', schoolId: 'school-a', classId: 'class-a' };

  tokens.teacher = 'lan-token-teacher';
  tokens.director = 'lan-token-director';
  tokens.student = 'lan-token-student';

  for (let i = 0; i < studentCount; i += 1) {
    const id = `u-lan-student-${i}`;
    const studentId = `student-lan-${i}`;
    users.push({
      id,
      name: `LAN Student ${i}`,
      email: `lan-student-${i}@school.example`,
      role: 'student',
      portal: 'student',
      schoolId: 'school-a',
      studentId,
      status: 'active',
    });
    students[studentId] = { id: studentId, name: `LAN Learner ${i}`, schoolId: 'school-a', classId: 'class-a' };
    const token = `lan-token-student-${i}`;
    tokens[`student${i}`] = token;
    sessions.push({
      id: `sess-lan-student-${i}`,
      tokenHash: hashToken(token),
      userId: id,
      createdAt: new Date(now - 1000).toISOString(),
      expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
      revokedAt: null,
    });
  }

  return {
    seed: {
      lessons: { 'lesson-1': { id: 'lesson-1', title: 'Lesson one', schoolId: 'school-a', published: true, classId: 'class-a' } },
      students,
      progress: {},
      outbox: [],
      users: users.map((user) => ({
        ...user,
        passwordHash: 'HASH',
        passwordSalt: 'SALT',
        passwordAlgorithm: 'scrypt',
        createdAt: now - 10_000,
      })),
      sessions,
      authTokens: [],
      media: {},
      languagePacks: {},
      ussdSessions: [],
      auditLogs: [],
      feedback: [],
      schoolClasses: [{ id: 'class-a', name: 'Class A', schoolId: 'school-a' }],
      portalInitialized: {},
      parentChildLinks: [],
      organizations: [],
    },
    tokens,
  };
}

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

describe('Offline session policy', () => {
  it('uses 24h TTL for personal devices and 2h TTL for shared classroom devices', async () => {
    const { saveOfflineSession, loadValidOfflineSession, clearOfflineSession, OFFLINE_SESSION_TTL_MS, SHARED_DEVICE_OFFLINE_TTL_MS } = await import('./authClient');
    const storage = new Map();
    (globalThis as any).localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, String(value)); },
      removeItem: (key: string) => { storage.delete(key); },
    };

    const now = 1_700_000_000_000;
    const personal = saveOfflineSession({ id: 'u-1', name: 'Alice', role: 'teacher' }, now);
    expect(personal.offlineExpiresAt - personal.cachedAt).toBe(OFFLINE_SESSION_TTL_MS);
    expect(personal.offlineExpiresAt - personal.cachedAt).toBe(24 * 60 * 60 * 1000);

    const shared = saveOfflineSession({ id: 'u-2', name: 'Bob', role: 'student' }, { sharedDevice: true, now });
    expect(shared.sharedDevice).toBe(true);
    expect(shared.offlineExpiresAt - shared.cachedAt).toBe(SHARED_DEVICE_OFFLINE_TTL_MS);
    expect(shared.offlineExpiresAt - shared.cachedAt).toBe(2 * 60 * 60 * 1000);

    // shared session expires after 2 hours
    storage.clear();
    saveOfflineSession({ id: 'u-3', name: 'Carol', role: 'student' }, { sharedDevice: true }, now);
    expect(loadValidOfflineSession(now + 2 * 60 * 60 * 1000 + 1)).toBeNull();

    clearOfflineSession();
    expect(storage.size).toBe(0);

    delete (globalThis as any).localStorage;
  });
});

describe('Classroom LAN info (HTTP)', () => {
  let child;
  let tempDir;
  let baseUrl;

  beforeAll(async () => {
    const built = buildSeed(Date.now(), 1);
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-lan-'));
    await fs.writeFile(path.join(tempDir, 'tactalab-db.json'), JSON.stringify(built.seed, null, 2), 'utf8');
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: path.resolve(__dirname, '../..'),
      env: { ...process.env, PORT: String(port), TACTALAB_DATA_DIR: tempDir },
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

  it('denies unauthenticated and student requests', async () => {
    const unauth = await fetch(`${baseUrl}/api/classroom/lan-info`);
    expect(unauth.status).toBe(401);

    const student = await fetch(`${baseUrl}/api/classroom/lan-info`, {
      headers: { Authorization: 'Bearer lan-token-student' },
    });
    expect(student.status).toBe(403);
  });

  it('returns LAN URLs for teacher and director', async () => {
    for (const token of ['lan-token-teacher', 'lan-token-director']) {
      const response = await fetch(`${baseUrl}/api/classroom/lan-info`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(typeof data.port).toBe('number');
      expect(Array.isArray(data.lanUrls)).toBe(true);
      for (const url of data.lanUrls) {
        expect(url).toMatch(/^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/);
      }
    }
  });
});

describe('35-device concurrent classroom load (HTTP)', () => {
  let child;
  let tempDir;
  let baseUrl;
  let tokens: Record<string, string>;

  beforeAll(async () => {
    const built = buildSeed(Date.now(), 35);
    tokens = built.tokens;
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-lan-load-'));
    await fs.writeFile(path.join(tempDir, 'tactalab-db.json'), JSON.stringify(built.seed, null, 2), 'utf8');
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: path.resolve(__dirname, '../..'),
      env: { ...process.env, PORT: String(port), TACTALAB_DATA_DIR: tempDir },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForHealth(baseUrl);
  }, 30000);

  afterAll(async () => {
    if (child) {
      child.kill();
      await new Promise((resolve) => { child.once('exit', resolve); setTimeout(resolve, 2000); });
    }
    if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('handles 35 concurrent student sessions with 100% 200 and zero lost writes', async () => {
    const clients = Array.from({ length: 35 }, (_, i) => i);

    const meResponses = await Promise.all(
      clients.map((i) =>
        fetch(`${baseUrl}/api/student/me`, {
          headers: { Authorization: `Bearer ${tokens[`student${i}`]}` },
        }),
      ),
    );
    expect(meResponses.every((response) => response.status === 200)).toBe(true);

    const syncResponses = await Promise.all(
      clients.map((i) =>
        fetch(`${baseUrl}/api/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens[`student${i}`]}`,
          },
          body: JSON.stringify({
            items: [
              {
                entity: 'progress',
                op: 'upsert',
                payload: {
                  id: `progress-lan-${i}`,
                  studentId: `student-lan-${i}`,
                  userId: `u-lan-student-${i}`,
                  lessonId: 'lesson-1',
                  mode: 'standard',
                  completed: true,
                  score: 1,
                  total: 1,
                  minutes: 1,
                  attempts: 1,
                  lastAt: Date.now(),
                },
              },
            ],
          }),
        }),
      ),
    );
    expect(syncResponses.every((response) => response.status === 200)).toBe(true);

    const dbRaw = await fs.readFile(path.join(tempDir, 'tactalab-db.json'), 'utf8');
    const db = JSON.parse(dbRaw);
    const progressIds = new Set(Object.keys(db.progress ?? {}));
    for (let i = 0; i < 35; i += 1) {
      expect(progressIds.has(`progress-lan-${i}`)).toBe(true);
    }
    expect(progressIds.size).toBeGreaterThanOrEqual(35);
  });
});

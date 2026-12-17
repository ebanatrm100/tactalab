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

describe('Phase 21 native voice recording', () => {
  let child;
  let tempDir;
  let baseUrl;
  const tokens = {};

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-nativevoice-'));
    const now = Date.now();
    const teacher = {
      id: 'u-teacher', name: 'Teacher One', email: 'teacher@school.rw', role: 'teacher',
      portal: 'school', schoolId: 'school-a', status: 'active',
    };
    const student = {
      id: 'u-student', name: 'Student One', email: 'student@school.rw', role: 'student',
      portal: 'student', schoolId: 'school-a', studentId: 'student-1', status: 'active',
    };
    const users = [teacher, student].map((u) => ({ ...u, passwordHash: null, passwordSalt: null, passwordAlgorithm: null }));
    const sessions = [
      { id: 'sess-teacher', tokenHash: hashToken('tok-teacher'), userId: teacher.id, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null },
      { id: 'sess-student', tokenHash: hashToken('tok-student'), userId: student.id, createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(), revokedAt: null },
    ];
    tokens.teacher = 'tok-teacher';
    tokens.student = 'tok-student';
    const seedDb = {
      lessons: {}, students: {}, progress: {}, outbox: [], users, sessions, authTokens: [],
      media: {}, languagePacks: {}, ussdSessions: [], auditLogs: [], feedback: [],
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
  }, 30000);

  afterAll(async () => {
    if (child) {
      child.kill();
      await new Promise((resolve) => { child.once('exit', resolve); setTimeout(resolve, 2000); });
    }
    if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
  });

  function api(pathname, token, method = 'GET', body) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${baseUrl}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  }

  it('requires authentication for POST /api/media/native-voice', async () => {
    const res = await api('/api/media/native-voice', null, 'POST', { text: 'Muraho', locale: 'rw', dataUrl: 'data:audio/webm;base64,AAAA' });
    expect(res.status).toBe(401);
  });

  it('forbids students from POST /api/media/native-voice', async () => {
    const res = await api('/api/media/native-voice', tokens.student, 'POST', { text: 'Muraho', locale: 'rw', dataUrl: 'data:audio/webm;base64,AAAA' });
    expect(res.status).toBe(403);
  });

  it('caches teacher recording so subsequent TTS finds it cached', async () => {
    const text = 'Muraho neza';
    const lessonId = 'lesson-1';
    const paragraphIndex = 0;
    const post = await api('/api/media/native-voice', tokens.teacher, 'POST', {
      text, lessonId, paragraphIndex, locale: 'rw', dataUrl: 'data:audio/webm;base64,AAAA',
    });
    expect(post.status).toBe(201);
    const postData = await post.json();
    expect(postData.ok).toBe(true);
    expect(postData.hash).toBeTruthy();

    // GET media serves it
    const get = await api('/api/media/native-voice?locale=rw', null, 'GET');
    expect(get.status).toBe(200);
    const getData = await get.json();
    expect(Array.isArray(getData.clips)).toBe(true);
    expect(getData.clips.length).toBeGreaterThan(0);

    // TTS cacheOnly finds it cached
    const tts = await api('/api/tts/kinyarwanda', null, 'POST', {
      lessonId, paragraphIndex, text, cacheOnly: true,
    });
    expect(tts.status).toBe(200);
    const ttsData = await tts.json();
    expect(ttsData.ok).toBe(true);
    expect(ttsData.cached).toBe(true);
  });
});

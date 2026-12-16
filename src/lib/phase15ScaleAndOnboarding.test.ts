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

describe('Phase 15 scale and onboarding', () => {
  let child;
  let tempDir;
  let baseUrl;
  const devPasswords = {};
  const devEmails = {};
  const devTokens = {};
  let firstDeveloper = null;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-phase15-'));
    const now = Date.now();
    const directorId = 'u-dir-school';
    const passwordHash = hashPassword('DirPass1!');
    const users = [
      {
        id: directorId,
        name: 'Director School',
        email: 'director@school.rw',
        role: 'director',
        portal: 'school',
        schoolId: 'school-a',
        schoolCode: 'SCH-A',
        status: 'active',
        passwordHash: passwordHash.hash,
        passwordSalt: passwordHash.salt,
        passwordAlgorithm: passwordHash.algorithm,
      },
    ];
    const sessions = [
      {
        id: 'sess-director',
        tokenHash: hashToken('tok-director'),
        userId: directorId,
        createdAt: new Date(now - 1000).toISOString(),
        expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
        revokedAt: null,
      },
    ];
    const students = {};
    for (let i = 0; i < 25; i += 1) {
      students[`stu-a-${i}`] = {
        id: `stu-a-${i}`,
        name: `Student A ${i}`,
        schoolId: 'school-a',
        classLevel: i % 2 === 0 ? 'S1' : 'S2',
        gradeLevel: i % 2 === 0 ? 'S1' : 'S2',
      };
    }
    for (let i = 0; i < 5; i += 1) {
      students[`stu-b-${i}`] = {
        id: `stu-b-${i}`,
        name: `Student B ${i}`,
        schoolId: 'school-b',
        classLevel: 'S1',
        gradeLevel: 'S1',
      };
    }
    const seedDb = {
      lessons: {},
      students,
      progress: {},
      outbox: [],
      users,
      sessions,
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

  function cookieToken(response) {
    const raw = response.headers.get('set-cookie') || '';
    const match = /tactalab_session=([^;]+)/.exec(raw);
    return match ? decodeURIComponent(match[1]) : null;
  }

  it('registers five developers and supports individual password setup once', async () => {
    const pendingRes = await fetch(`${baseUrl}/api/tacta/developers/pending`);
    expect(pendingRes.status).toBe(200);
    const pendingData = await pendingRes.json();
    expect(Array.isArray(pendingData.developers)).toBe(true);
    expect(pendingData.developers.length).toBe(5);

    for (let i = 0; i < pendingData.developers.length; i += 1) {
      const dev = pendingData.developers[i];
      const password = `IndivPass${i + 1}!`;
      const realEmail = `${String(dev.name).toLowerCase().replace(/\s+/g, '.')}@example.com`;
      devPasswords[dev.id] = password;
      devEmails[dev.id] = realEmail;
      if (i === 0) firstDeveloper = dev;
      const setupRes = await api('/api/tacta/developers/setup-password', null, 'POST', {
        developerId: dev.id,
        password,
        email: realEmail,
      });
      expect(setupRes.status).toBe(200);

      if (i === 0) {
        const pendingMidRes = await fetch(`${baseUrl}/api/tacta/developers/pending`);
        expect(pendingMidRes.status).toBe(200);
        const pendingMidData = await pendingMidRes.json();
        expect(Array.isArray(pendingMidData.developers)).toBe(true);
        expect(pendingMidData.developers.length).toBe(4);
        expect(pendingMidData.developers.some((d: any) => d.id === dev.id || d.name === 'Regis TWIRINGIYIMANA')).toBe(false);
      }

      // second attempt rejected
      const againRes = await api('/api/tacta/developers/setup-password', null, 'POST', {
        developerId: dev.id,
        password: 'AnotherPass1!',
      });
      expect(againRes.status).toBe(409);
    }

    const pendingAfter = await (await fetch(`${baseUrl}/api/tacta/developers/pending`)).json();
    expect(pendingAfter.developers.length).toBe(0);

    // login each with own password
    const pendingBefore = pendingData.developers;
    for (let i = 0; i < pendingBefore.length; i += 1) {
      const dev = pendingBefore[i];
      const loginRes = await api('/api/auth/login', null, 'POST', {
        identifier: dev.name,
        password: devPasswords[dev.id],
        portal: 'tacta',
      });
      expect(loginRes.status).toBe(200);
      const loginData = await loginRes.json();
      devTokens[dev.id] = loginData.token;

      const emailLoginRes = await api('/api/auth/login', null, 'POST', {
        identifier: devEmails[dev.id],
        password: devPasswords[dev.id],
        portal: 'tacta',
      });
      expect(emailLoginRes.status).toBe(200);
    }

    // shared password cannot unlock another developer
    const firstDev = pendingBefore[0];
    const secondDev = pendingBefore[1];
    const crossRes = await api('/api/auth/login', null, 'POST', {
      identifier: secondDev.name,
      password: devPasswords[firstDev.id],
      portal: 'tacta',
    });
    expect(crossRes.status).toBe(401);
  });

  it('allows platform_admin to create school and organization with audit logging', async () => {
    // use first developer as platform_admin: set password already done; login
    const pendingRes = await fetch(`${baseUrl}/api/tacta/developers/pending`);
    // already empty; use known first developer by re-fetching team? Instead login with seeded regis
    // We'll find developer id from earlier pending list? Not stored globally; use name.
    let token;
    const loginRes = await api('/api/auth/login', null, 'POST', {
      identifier: firstDeveloper.name,
      password: devPasswords[firstDeveloper.id],
      portal: 'tacta',
    });
    if (loginRes.status === 200) {
      await loginRes.json();
      token = cookieToken(loginRes);
    }
    expect(token).toBeTruthy();

    const teamRes = await api('/api/tacta/team', token, 'GET');
    expect(teamRes.status).toBe(200);
    const teamData = await teamRes.json();
    const byName = Object.fromEntries(
      (teamData.developers || []).map((developer: any) => [developer.name, developer]),
    );
    expect(byName['Regis TWIRINGIYIMANA']?.developerRole).toBe('platform_admin');
    expect(byName['Regis TWIRINGIYIMANA']?.developerTitle).toBe('Platform Admin & AI Transformation Lead');
    expect(byName['Regis TWIRINGIYIMANA']?.developerDomain).toBe('Admin, Transformation & Intelligence Core (AI Integration)');
    expect(byName['SHEMA Lucky Tristan']?.developerRole).toBe('frontend_eng');
    expect(byName['SHEMA Lucky Tristan']?.developerTitle).toBe('Frontend & Accessibility Lead');
    expect(byName['SHEMA Lucky Tristan']?.developerDomain).toBe('Experience & Accessibility Core (Frontend)');
    expect(byName['ASIFIWE Kellia']?.developerRole).toBe('backend_eng');
    expect(byName['ASIFIWE Kellia']?.developerTitle).toBe('Backend & Offline Infrastructure Lead');
    expect(byName['ASIFIWE Kellia']?.developerDomain).toBe('System & Offline Backbone (Backend)');
    expect(byName['UGANJE Sangwa Lisa']?.developerRole).toBe('qa_accessibility');
    expect(byName['UGANJE Sangwa Lisa']?.developerTitle).toBe('Product Research & QA Lead');
    expect(byName['UGANJE Sangwa Lisa']?.developerDomain).toBe('Classroom Truth, Specs & Quality Assurance');
    expect(byName['Ukundwa Narada Glory Blessed']?.developerRole).toBe('partnerships_compliance');
    expect(byName['Ukundwa Narada Glory Blessed']?.developerTitle).toBe('Partnerships & Compliance Lead');
    expect(byName['Ukundwa Narada Glory Blessed']?.developerDomain).toBe('Ecosystem Bridge, Contracts & Compliance');

    const schoolRes = await api('/api/tacta/schools', token, 'POST', {
      name: 'Test School',
      province: 'Western Province',
      district: 'Nyabihu',
      sector: 'Mukamira',
      schoolCode: 'TS-001',
    });
    expect(schoolRes.status).toBe(201);
    const schoolData = await schoolRes.json();
    expect(schoolData.school.name).toBe('Test School');

    const orgRes = await api('/api/tacta/organizations', token, 'POST', {
      name: 'Test Org',
      category: 'NGO',
      verificationStatus: 'verified',
      approvedProgrammes: ['literacy'],
      linkedSchoolIds: [schoolData.school.id],
    });
    expect(orgRes.status).toBe(201);
    const orgData = await orgRes.json();
    expect(orgData.organization.name).toBe('Test Org');

    // audit logs contain creation entries
    const logsRes = await api('/api/tacta/audit-logs', token, 'GET');
    const logsData = await logsRes.json();
    const actions = logsData.logs.map((l) => l.action);
    expect(actions).toContain('TACTA_SCHOOL_CREATED');
    expect(actions).toContain('TACTA_ORG_CREATED');
  });

  it('paginates students and enforces school isolation', async () => {
    const directorToken = 'tok-director';
    const page1 = await api('/api/school/students?page=1&limit=10', directorToken, 'GET');
    expect(page1.status).toBe(200);
    const data1 = await page1.json();
    expect(data1.items.length).toBe(10);
    expect(data1.total).toBe(25);
    expect(data1.page).toBe(1);
    expect(data1.limit).toBe(10);
    expect(data1.totalPages).toBe(3);

    const page3 = await api('/api/school/students?page=3&limit=10', directorToken, 'GET');
    const data3 = await page3.json();
    expect(data3.items.length).toBe(5);

    // all returned students belong to school-a
    for (const item of data1.items) {
      expect(item.schoolId).toBe('school-a');
    }

    // query filter
    const filtered = await api('/api/school/students?page=1&limit=10&q=Student%20A%201&gradeLevel=S1', directorToken, 'GET');
    const filteredData = await filtered.json();
    expect(filteredData.total).toBeGreaterThan(0);
    for (const item of filteredData.items) {
      expect(item.gradeLevel).toBe('S1');
    }
  });
});
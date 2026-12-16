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
  orgAdminA: {
    id: 'u-org-admin-a',
    name: 'Org Admin A',
    email: 'admin@org-a.rw',
    role: 'org_admin',
    portal: 'organization',
    organizationId: 'org-a',
    status: 'active',
  },
  orgMemberA: {
    id: 'u-org-member-a',
    name: 'Org Member A',
    email: 'member@org-a.rw',
    role: 'org_member',
    portal: 'organization',
    organizationId: 'org-a',
    status: 'active',
  },
  orgAdminB: {
    id: 'u-org-admin-b',
    name: 'Org Admin B',
    email: 'admin@org-b.rw',
    role: 'org_admin',
    portal: 'organization',
    organizationId: 'org-b',
    status: 'active',
  },
  orgPendingAdmin: {
    id: 'u-org-pending-admin',
    name: 'Pending Org Admin',
    email: 'admin@org-pending.rw',
    role: 'org_admin',
    portal: 'organization',
    organizationId: 'org-pending',
    status: 'active',
  },
  orgSmallAdmin: {
    id: 'u-org-small-admin',
    name: 'Small Org Admin',
    email: 'admin@org-small.rw',
    role: 'org_admin',
    portal: 'organization',
    organizationId: 'org-small',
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
  studentA: {
    id: 'u-student-a',
    name: 'Aline A',
    email: 'student@school-a.rw',
    role: 'student',
    portal: 'student',
    schoolId: 'school-a',
    studentId: 'student-a-1',
    status: 'active',
  },
  parentA: {
    id: 'u-parent-a',
    name: 'Parent A',
    email: 'parent@school-a.rw',
    role: 'parent',
    portal: 'parent',
    schoolId: 'school-a',
    status: 'active',
  },
};

const ORG_A_STUDENT_NAMES = ['Aline A', 'Bob A', 'Chantal A', 'David A', 'Esther A'];

function buildSeed(now) {
  const students = {};

  ORG_A_STUDENT_NAMES.forEach((name, index) => {
    const id = `student-a-${index + 1}`;
    students[id] = {
      id,
      name,
      schoolId: 'school-a',
      gradeLevel: 'S1',
      classLevel: 'S1',
      ...(index === 0
        ? { sensitive: { iv: 'iv', data: 'secret-diagnosis-xyz', v: 1 } }
        : {}),
    };
  });
  students['student-a2-1'] = {
    id: 'student-a2-1',
    name: 'Frank A2',
    schoolId: 'school-a2',
    gradeLevel: 'S2',
    classLevel: 'S2',
  };
  ['Unlinked Learner One', 'Unlinked Learner Two', 'Unlinked Learner Three'].forEach(
    (name, index) => {
      const id = `student-b-${index + 1}`;
      students[id] = {
        id,
        name,
        schoolId: 'school-b',
        gradeLevel: 'S1',
        classLevel: 'S1',
      };
    },
  );
  ['Small Learner One', 'Small Learner Two'].forEach((name, index) => {
    const id = `student-small-${index + 1}`;
    students[id] = {
      id,
      name,
      schoolId: 'school-small',
      gradeLevel: 'S1',
      classLevel: 'S1',
    };
  });

  const progress = {};
  for (let index = 1; index <= 5; index += 1) {
    progress[`prog-a-${index}`] = {
      id: `prog-a-${index}`,
      studentId: `student-a-${index}`,
      lessonId: 'lesson-a1',
      completed: true,
      score: 8,
      total: 10,
      lastAt: now - index * 1000,
    };
  }
  progress['prog-a2-1'] = {
    id: 'prog-a2-1',
    studentId: 'student-a2-1',
    lessonId: 'lesson-a3',
    completed: false,
    lastAt: now - 500,
  };
  progress['prog-b-1'] = {
    id: 'prog-b-1',
    studentId: 'student-b-1',
    lessonId: 'lesson-b1',
    completed: true,
    lastAt: now - 400,
  };
  progress['prog-b-2'] = {
    id: 'prog-b-2',
    studentId: 'student-b-2',
    lessonId: 'lesson-b1',
    completed: true,
    lastAt: now - 300,
  };
  progress['prog-small-1'] = {
    id: 'prog-small-1',
    studentId: 'student-small-1',
    lessonId: 'lesson-small1',
    completed: true,
    lastAt: now - 200,
  };

  return {
    lessons: {
      'lesson-a1': {
        id: 'lesson-a1',
        title: 'Linked lesson one',
        subject: 'Science',
        schoolId: 'school-a',
        published: true,
        accessibleFormats: ['Braille', 'Audio', 'Tactile'],
      },
      'lesson-a2': {
        id: 'lesson-a2',
        title: 'Linked lesson two',
        subject: 'English',
        schoolId: 'school-a',
        published: true,
        formats: ['Easy-Read'],
      },
      'lesson-a3': {
        id: 'lesson-a3',
        title: 'Linked lesson three',
        subject: 'Mathematics',
        schoolId: 'school-a2',
        published: true,
        accessibleFormats: ['Braille'],
      },
      'lesson-b1': {
        id: 'lesson-b1',
        title: 'Unlinked lesson B',
        subject: 'Science',
        schoolId: 'school-b',
        published: true,
        accessibleFormats: ['Braille', 'Audio', 'Captions', 'Easy-Read', 'Tactile'],
      },
      'lesson-small1': {
        id: 'lesson-small1',
        title: 'Small org lesson',
        subject: 'Science',
        schoolId: 'school-small',
        published: true,
        accessibleFormats: ['Braille'],
      },
    },
    students,
    progress,
    outbox: [],
    users: Object.values(USERS).map((user) => ({
      ...user,
      passwordHash: null,
      passwordSalt: null,
      passwordAlgorithm: null,
    })),
    sessions: Object.keys(USERS).map((key) => {
      const token = `org-token-${key}`;
      return {
        id: `sess-${key}`,
        tokenHash: hashToken(token),
        userId: USERS[key].id,
        createdAt: new Date(now - 1000).toISOString(),
        expiresAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
        revokedAt: null,
      };
    }),
    authTokens: [],
    media: {
      'media-a2': {
        id: 'media-a2',
        lessonId: 'lesson-a2',
        kind: 'audio',
        mimeType: 'audio/mpeg',
      },
      'media-a3': {
        id: 'media-a3',
        lessonId: 'lesson-a3',
        kind: 'video',
        mimeType: 'video/mp4',
      },
    },
    languagePacks: {},
    ussdSessions: [],
    auditLogs: [],
    feedback: [],
    schoolClasses: [],
    parentChildLinks: [],
    organizations: [
      {
        id: 'org-a',
        name: 'Inclusive Education Alliance',
        category: 'inclusive_education_org',
        verificationStatus: 'verified',
        approvedProgrammes: ['Inclusive teaching', 'Braille production'],
        linkedSchoolIds: ['school-a', 'school-a2'],
        createdAt: now - 5000,
      },
      {
        id: 'org-b',
        name: 'Partner Org B',
        category: 'research_partner',
        verificationStatus: 'verified',
        approvedProgrammes: ['Research'],
        linkedSchoolIds: ['school-b'],
        createdAt: now - 4000,
      },
      {
        id: 'org-pending',
        name: 'Pending Org',
        category: 'development_partner',
        verificationStatus: 'pending',
        approvedProgrammes: [],
        linkedSchoolIds: ['school-a'],
        createdAt: now - 3000,
      },
      {
        id: 'org-small',
        name: 'Small Org',
        category: 'disability_org',
        verificationStatus: 'verified',
        approvedProgrammes: ['Tactile materials'],
        linkedSchoolIds: ['school-small'],
        createdAt: now - 2000,
      },
    ],
  };
}

describe('education organization registry and reporting (HTTP)', () => {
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
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tactalab-org-'));
    const now = Date.now();
    for (const key of Object.keys(USERS)) tokens[key] = `org-token-${key}`;
    const seedDb = buildSeed(now);
    await fs.writeFile(
      path.join(tempDir, 'tactalab-db.json'),
      JSON.stringify(seedDb, null, 2),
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

  it('enforces organization isolation for overview, members, and provisioning', async () => {
    expect((await api('/api/organizations/overview')).status).toBe(401);
    expect((await api('/api/organizations/reports')).status).toBe(401);
    expect((await api('/api/organizations/members')).status).toBe(401);

    const overviewA = await api('/api/organizations/overview', { user: 'orgAdminA' });
    expect(overviewA.status).toBe(200);
    const overviewAData = await overviewA.json();
    expect(overviewAData.organization.id).toBe('org-a');
    expect(overviewAData.organization.verificationStatus).toBe('verified');
    expect(overviewAData.approvedProgrammes).toEqual(['Inclusive teaching', 'Braille production']);
    expect(overviewAData.linkedSchoolCount).toBe(2);
    expect(overviewAData.memberCount).toBe(2);

    // Query parameters must never switch the organization.
    const spoofedOverview = await api('/api/organizations/overview?organizationId=org-b', {
      user: 'orgAdminA',
    });
    expect(spoofedOverview.status).toBe(200);
    expect((await spoofedOverview.json()).organization.id).toBe('org-a');

    const overviewB = await api('/api/organizations/overview', { user: 'orgAdminB' });
    expect(overviewB.status).toBe(200);
    const overviewBData = await overviewB.json();
    expect(overviewBData.organization.id).toBe('org-b');
    expect(overviewBData.linkedSchoolCount).toBe(1);
    expect(overviewBData.memberCount).toBe(1);

    const membersA = await api('/api/organizations/members?organizationId=org-b', {
      user: 'orgAdminA',
    });
    expect(membersA.status).toBe(200);
    const membersAText = await membersA.text();
    expect(membersAText).not.toContain('admin@org-b.rw');
    expect(membersAText).not.toContain('passwordHash');
    expect(membersAText).not.toContain('passwordSalt');
    expect(membersAText).not.toContain('tokenHash');
    const membersAData = JSON.parse(membersAText);
    expect(membersAData.organizationId).toBe('org-a');
    expect(membersAData.members.map((member) => member.id).sort()).toEqual([
      'u-org-admin-a',
      'u-org-member-a',
    ]);

    const membersB = await api('/api/organizations/members', { user: 'orgAdminB' });
    expect(membersB.status).toBe(200);
    const membersBData = await membersB.json();
    expect(membersBData.members.map((member) => member.id)).toEqual(['u-org-admin-b']);

    // Cross-organization provisioning is denied and must not create a user.
    const crossProvision = await api('/api/organizations/members/provision', {
      method: 'POST',
      user: 'orgAdminA',
      body: {
        name: 'Cross Org Member',
        email: 'cross@org-b.rw',
        organizationId: 'org-b',
      },
    });
    expect(crossProvision.status).toBe(403);
    expect((await crossProvision.json()).error).toBe('organization-access-denied');

    const dbAfter = await readServerDb();
    expect(dbAfter.users.some((user) => user.email === 'cross@org-b.rw')).toBe(false);
  });

  it('denies pending organizations from overview, reports, members, and provisioning', async () => {
    const overview = await api('/api/organizations/overview', { user: 'orgPendingAdmin' });
    expect(overview.status).toBe(403);
    expect((await overview.json()).error).toBe('organization-not-verified');

    const reports = await api('/api/organizations/reports', { user: 'orgPendingAdmin' });
    expect(reports.status).toBe(403);
    expect((await reports.json()).error).toBe('organization-not-verified');

    const members = await api('/api/organizations/members', { user: 'orgPendingAdmin' });
    expect(members.status).toBe(403);
    expect((await members.json()).error).toBe('organization-not-verified');

    const provision = await api('/api/organizations/members/provision', {
      method: 'POST',
      user: 'orgPendingAdmin',
      body: { name: 'Pending New Member', email: 'new@pending.rw' },
    });
    expect(provision.status).toBe(403);
    expect((await provision.json()).error).toBe('organization-not-verified');

    const db = await readServerDb();
    expect(db.users.some((user) => user.email === 'new@pending.rw')).toBe(false);
    expect(
      db.auditLogs.some(
        (entry) =>
          entry.action === 'ORG_REPORT_VIEWED' && entry.actorId === 'u-org-pending-admin',
      ),
    ).toBe(false);
  });

  it('returns de-identified aggregate reports and suppresses small learner counts', async () => {
    const response = await api('/api/organizations/reports', { user: 'orgAdminA' });
    expect(response.status).toBe(200);
    const rawText = await response.text();

    // No student names, student IDs, sensitive data, or unlinked school data.
    for (const name of [...ORG_A_STUDENT_NAMES, 'Frank A2', 'Unlinked Learner One', 'Small Learner One']) {
      expect(rawText).not.toContain(name);
    }
    for (const forbidden of [
      'student-a-1',
      'student-a2-1',
      'student-b-1',
      'student-small-1',
      'secret-diagnosis-xyz',
      '"sensitive"',
      'lesson-b1',
      'school-b',
    ]) {
      expect(rawText).not.toContain(forbidden);
    }

    const report = JSON.parse(rawText);
    expect(report.organization.id).toBe('org-a');
    expect(report.privacy.includesPersonalData).toBe(false);
    expect(report.participatingSchools).toBe(2);
    expect(report.participatingSchoolIds).toEqual(['school-a', 'school-a2']);
    expect(report.enrolledLearners).toMatchObject({
      count: 6,
      suppressed: false,
      displayValue: '6',
    });
    expect(report.totalLessons).toBe(3);
    expect(report.accessibleFormats).toEqual({
      Braille: 2,
      Audio: 2,
      Captions: 1,
      'Easy-Read': 1,
      Tactile: 1,
    });

    const bySchool = Object.fromEntries(
      report.learnersBySchool.map((item) => [item.schoolId, item]),
    );
    expect(bySchool['school-a']).toMatchObject({
      count: 5,
      suppressed: false,
      displayValue: '5',
    });
    expect(bySchool['school-a2']).toMatchObject({
      count: null,
      suppressed: true,
      displayValue: '< 5',
    });

    const byLevel = Object.fromEntries(
      report.learnersByClassLevel.map((item) => [item.label, item]),
    );
    expect(byLevel.S1).toMatchObject({ count: 5, suppressed: false, displayValue: '5' });
    expect(byLevel.S2).toMatchObject({ count: null, suppressed: true, displayValue: '< 5' });

    expect(report.progressCompletion.completed).toMatchObject({
      count: 5,
      suppressed: false,
      displayValue: '5',
    });
    expect(report.progressCompletion.inProgress).toMatchObject({
      count: null,
      suppressed: true,
      displayValue: '< 5',
    });
    expect(report.progressCompletion.totalRecords).toMatchObject({
      count: 6,
      suppressed: false,
      displayValue: '6',
    });

    const db = await readServerDb();
    const audit = db.auditLogs.find((entry) => entry.action === 'ORG_REPORT_VIEWED');
    expect(audit).toBeTruthy();
    expect(audit.actorId).toBe('u-org-admin-a');
    expect(audit.entityId).toBe('org-a');
    expect(audit.detail).not.toContain('Aline');

    // Very small total learner counts are suppressed too.
    const smallResponse = await api('/api/organizations/reports', { user: 'orgSmallAdmin' });
    expect(smallResponse.status).toBe(200);
    const smallReport = await smallResponse.json();
    expect(smallReport.enrolledLearners).toMatchObject({
      count: null,
      suppressed: true,
      displayValue: '< 5',
    });
  });

  it('lets org_member view reports but denies member listing and provisioning', async () => {
    const overview = await api('/api/organizations/overview', { user: 'orgMemberA' });
    expect(overview.status).toBe(200);

    const reports = await api('/api/organizations/reports', { user: 'orgMemberA' });
    expect(reports.status).toBe(200);
    expect((await reports.json()).organization.id).toBe('org-a');

    expect((await api('/api/organizations/members', { user: 'orgMemberA' })).status).toBe(403);

    const memberProvision = await api('/api/organizations/members/provision', {
      method: 'POST',
      user: 'orgMemberA',
      body: { name: 'Blocked Member', email: 'blocked@org-a.rw' },
    });
    expect(memberProvision.status).toBe(403);

    for (const key of ['teacherA', 'directorA', 'studentA', 'parentA']) {
      expect((await api('/api/organizations/overview', { user: key })).status).toBe(403);
      expect((await api('/api/organizations/reports', { user: key })).status).toBe(403);
      const attempt = await api('/api/organizations/members/provision', {
        method: 'POST',
        user: key,
        body: { name: 'Blocked', email: `blocked-${key}@org-a.rw` },
      });
      expect(attempt.status).toBe(403);
    }

    const db = await readServerDb();
    expect(db.users.some((user) => user.email === 'blocked@org-a.rw')).toBe(false);
  });

  it('provisions organization members inside the admin organization and audits it', async () => {
    const created = await api('/api/organizations/members/provision', {
      method: 'POST',
      user: 'orgAdminA',
      body: { name: 'New Member A', email: 'new-member@org-a.rw', role: 'org_member' },
    });
    expect(created.status).toBe(201);
    const createdData = await created.json();
    expect(createdData.ok).toBe(true);
    expect(createdData.organizationId).toBe('org-a');
    expect(createdData.member.organizationId).toBe('org-a');
    expect(createdData.member.role).toBe('org_member');
    expect(createdData.member.portal).toBe('organization');
    expect(createdData.member.passwordHash).toBeUndefined();
    expect(typeof createdData.activationToken).toBe('string');
    expect(createdData.activationToken.length).toBeGreaterThan(10);
    expect(typeof createdData.expiresAt).toBe('string');

    const createdAdmin = await api('/api/organizations/members/provision', {
      method: 'POST',
      user: 'orgAdminA',
      body: { name: 'New Admin A', email: 'new-admin@org-a.rw', role: 'org_admin' },
    });
    expect(createdAdmin.status).toBe(201);
    const createdAdminData = await createdAdmin.json();
    expect(createdAdminData.member.role).toBe('org_admin');
    expect(createdAdminData.member.organizationId).toBe('org-a');

    const db = await readServerDb();
    const newMember = db.users.find((user) => user.email === 'new-member@org-a.rw');
    expect(newMember).toBeTruthy();
    expect(newMember.organizationId).toBe('org-a');
    expect(newMember.status).toBe('pending_activation');
    const audit = db.auditLogs.find((entry) => entry.action === 'ORG_MEMBER_PROVISIONED');
    expect(audit).toBeTruthy();
    expect(audit.actorId).toBe('u-org-admin-a');
    expect(audit.detail).toContain(createdData.member.id);
    expect(audit.detail).not.toContain('new-member@org-a.rw');

    const members = await api('/api/organizations/members', { user: 'orgAdminA' });
    expect(members.status).toBe(200);
    const membersData = await members.json();
    expect(membersData.members.some((member) => member.email === 'new-member@org-a.rw')).toBe(true);
    expect(membersData.members.some((member) => member.organizationId !== 'org-a')).toBe(false);
  });
});

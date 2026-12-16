import { describe, expect, it } from 'vitest';
// @ts-ignore - plain ESM server module without TypeScript declarations
import {
  hashPassword,
  hashToken,
  parseCookies,
  serializeSessionCookie,
  verifyPassword,
} from '../../server/auth/crypto.mjs';
// @ts-ignore - plain ESM server module without TypeScript declarations
import { createLoginRateLimiter } from '../../server/auth/rateLimit.mjs';
// @ts-ignore - plain ESM server module without TypeScript declarations
import {
  activateAccount,
  authenticateRequest,
  bootstrapInitialDirector,
  bootstrapStatus,
  confirmPasswordRecovery,
  createProvisionedUser,
  listUsers,
  loginUser,
  logoutSession,
  requestPasswordRecovery,
  toSafeUser,
} from '../../server/auth/authService.mjs';

const BASE_NOW = 1_700_000_000_000;
const HOUR = 60 * 60 * 1000;

function createDb() {
  return {
    users: [] as any[],
    sessions: [] as any[],
    authTokens: [] as any[],
    auditLogs: [] as any[],
    lessons: { 'lesson-1': { id: 'lesson-1', title: 'Keep me' } },
    students: { 'student-1': { id: 'student-1', name: 'Keep me' } },
    progress: { p1: { id: 'p1' } },
    media: { m1: { id: 'm1' } },
    languagePacks: { lp1: { id: 'lp1' } },
  };
}

function bootstrappedDb(now = BASE_NOW) {
  const db = createDb();
  const result = bootstrapInitialDirector(
    db,
    {
      name: 'Initial Director',
      email: 'director@school.rw',
      username: 'director',
      password: 'DirectorPass1!',
      schoolCode: 'RW-SCH-001',
    },
    { now },
  );
  expect(result.ok).toBe(true);
  return db;
}

describe('server auth crypto helpers', () => {
  it('hashes passwords with scrypt and verifies them timing-safely', () => {
    const hashed = hashPassword('CorrectHorse1!');
    expect(hashed.algorithm).toBe('scrypt');
    expect(hashed.salt).toHaveLength(32);
    expect(hashed.hash).toHaveLength(128);
    expect(hashed.hash).not.toContain('CorrectHorse1!');
    expect(verifyPassword('CorrectHorse1!', hashed.hash, hashed.salt)).toBe(true);
    expect(verifyPassword('WrongHorse1!', hashed.hash, hashed.salt)).toBe(false);
  });

  it('rejects short passwords', () => {
    expect(() => hashPassword('short')).toThrow('password-too-short');
    expect(() => hashPassword('')).toThrow('password-too-short');
  });

  it('generates URL-safe tokens and hashes them with SHA-256', () => {
    const token = hashToken('tactalab-token');
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(token).not.toContain('tactalab-token');
  });

  it('parses cookies and only adds Secure when isSecure is true', () => {
    expect(parseCookies('theme=dark; tactalab_session=abc123')).toEqual({
      theme: 'dark',
      tactalab_session: 'abc123',
    });
    const localCookie = serializeSessionCookie('abc123', { isSecure: false });
    expect(localCookie).toContain('HttpOnly');
    expect(localCookie).toContain('Path=/');
    expect(localCookie).toContain('SameSite=Lax');
    expect(localCookie).not.toContain('Secure');
    const secureCookie = serializeSessionCookie('abc123', { isSecure: true });
    expect(secureCookie).toContain('Secure');
  });
});

describe('login brute-force limiter', () => {
  it('locks after 5 failed logins, resets after valid login, and cleans up expired entries', () => {
    let now = BASE_NOW;
    const limiter = createLoginRateLimiter({ now: () => now });
    const ip = '192.168.1.20';
    const identifier = 'Director@School.RW';

    for (let i = 0; i < 3; i += 1) limiter.recordFailure(ip, identifier);
    expect(limiter.check(ip, identifier)).toMatchObject({ locked: false, attempts: 3 });

    limiter.reset(ip, identifier);
    expect(limiter.check(ip, identifier)).toMatchObject({
      locked: false,
      attempts: 0,
      remaining: 5,
    });

    for (let i = 0; i < 5; i += 1) limiter.recordFailure(ip, identifier);
    const locked = limiter.check(ip, identifier);
    expect(locked.locked).toBe(true);
    expect(locked.retryAfterSeconds).toBeGreaterThan(0);
    expect(locked.retryAfterSeconds).toBeLessThanOrEqual(15 * 60);

    now += 15 * 60 * 1000 + 1;
    expect(limiter.check(ip, identifier)).toMatchObject({ locked: false, attempts: 0 });
    expect(limiter.size()).toBe(0);
  });

  it('locks the auth service after 5 failed logins and resets on a valid login', () => {
    let now = BASE_NOW;
    const limiter = createLoginRateLimiter({ now: () => now });
    const db = bootstrappedDb(now);
    const ip = '10.0.0.44';

    for (let i = 0; i < 3; i += 1) {
      const failed = loginUser(
        db,
        { identifier: 'director@school.rw', password: 'WrongPass1!', ip },
        { now, rateLimiter: limiter },
      );
      expect(failed.ok).toBe(false);
      expect(failed.status).toBe(401);
      expect(failed.message).toBe('Invalid credentials');
    }

    const valid = loginUser(
      db,
      { identifier: 'director@school.rw', password: 'DirectorPass1!', ip },
      { now, rateLimiter: limiter },
    );
    expect(valid.ok).toBe(true);
    expect(limiter.check(ip, 'director@school.rw').attempts).toBe(0);

    for (let i = 0; i < 5; i += 1) {
      const failed = loginUser(
        db,
        { identifier: 'director@school.rw', password: 'WrongPass1!', ip },
        { now, rateLimiter: limiter },
      );
      expect(failed.status).toBe(401);
    }
    const blocked = loginUser(
      db,
      { identifier: 'director@school.rw', password: 'DirectorPass1!', ip },
      { now, rateLimiter: limiter },
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.status).toBe(429);
    expect(blocked.locked).toBe(true);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe('bootstrap setup', () => {
  it('creates the first director account only when no user exists', () => {
    const db = createDb();
    expect(bootstrapStatus(db)).toEqual({ needsBootstrap: true });

    const result = bootstrapInitialDirector(
      db,
      {
        name: 'Initial Director',
        email: 'Director@School.RW',
        username: 'Director',
        password: 'DirectorPass1!',
        schoolCode: 'RW-SCH-001',
      },
      { now: BASE_NOW },
    );
    expect(result.ok).toBe(true);
    expect(result.status).toBe(201);
    expect(result.user.role).toBe('director');
    expect(result.user.portal).toBe('school');
    expect(result.user.status).toBe('active');
    expect(result.user.email).toBe('director@school.rw');
    expect(result.user.passwordHash).toBeUndefined();
    expect(result.user.passwordSalt).toBeUndefined();
    expect(JSON.stringify(result.user)).not.toContain('DirectorPass1!');
    expect(bootstrapStatus(db)).toEqual({ needsBootstrap: false });

    const stored = listUsers(db)[0];
    expect(stored.passwordHash).toBeTruthy();
    expect(stored.passwordSalt).toBeTruthy();
    expect(JSON.stringify(stored)).not.toContain('DirectorPass1!');

    const again = bootstrapInitialDirector(
      db,
      { email: 'second@school.rw', password: 'SecondPass1!' },
      { now: BASE_NOW },
    );
    expect(again.ok).toBe(false);
    expect(again.status).toBe(409);
    expect(again.error).toBe('bootstrap-already-completed');
    expect(listUsers(db)).toHaveLength(1);
    expect(db.lessons['lesson-1']).toEqual({ id: 'lesson-1', title: 'Keep me' });
    expect(db.students['student-1']).toEqual({ id: 'student-1', name: 'Keep me' });
  });

  it('requires a supplied password and preserves existing DB records', () => {
    const db = createDb();
    const missingPassword = bootstrapInitialDirector(
      db,
      { email: 'director@school.rw' },
      { now: BASE_NOW },
    );
    expect(missingPassword.ok).toBe(false);
    expect(missingPassword.status).toBe(400);
    expect(missingPassword.error).toBe('password-too-short');
    expect(listUsers(db)).toHaveLength(0);
    expect(db.progress.p1).toEqual({ id: 'p1' });
    expect(db.media.m1).toEqual({ id: 'm1' });
    expect(db.languagePacks.lp1).toEqual({ id: 'lp1' });
  });
});

describe('sessions and login', () => {
  it('creates, validates, expires, and revokes server sessions', () => {
    const db = bootstrappedDb();
    const limiter = createLoginRateLimiter({ now: () => BASE_NOW });
    const login = loginUser(
      db,
      {
        identifier: 'director',
        password: 'DirectorPass1!',
        portal: 'school',
        schoolCode: 'RW-SCH-001',
        ip: '10.0.0.10',
        userAgent: 'vitest',
      },
      { now: BASE_NOW, rateLimiter: limiter },
    );
    expect(login.ok).toBe(true);
    expect(login.user.email).toBe('director@school.rw');
    expect(login.user.passwordHash).toBeUndefined();
    expect(login.user.passwordSalt).toBeUndefined();
    expect(login.token).toBeTruthy();
    expect(login.session.tokenHash).toBeUndefined();
    expect(Date.parse(login.expiresAt) - BASE_NOW).toBe(12 * HOUR);

    expect(db.sessions).toHaveLength(1);
    expect(db.sessions[0].tokenHash).toBe(hashToken(login.token));
    expect(db.sessions[0].tokenHash).not.toBe(login.token);

    const fromCookie = authenticateRequest(
      db,
      { headers: { cookie: `tactalab_session=${login.token}` } },
      { now: BASE_NOW + 1000 },
    );
    expect(fromCookie?.user.email).toBe('director@school.rw');
    expect(fromCookie?.user.passwordHash).toBeUndefined();
    expect(fromCookie?.user.passwordSalt).toBeUndefined();
    expect(fromCookie?.session.expiresAt).toBe(login.expiresAt);

    const fromBearer = authenticateRequest(
      db,
      { headers: { authorization: `Bearer ${login.token}` } },
      { now: BASE_NOW + 1000 },
    );
    expect(fromBearer?.user.email).toBe('director@school.rw');

    expect(
      authenticateRequest(
        db,
        { headers: { cookie: `tactalab_session=${login.token}` } },
        { now: BASE_NOW + 12 * HOUR + 1 },
      ),
    ).toBeNull();

    const logout = logoutSession(
      db,
      { headers: { cookie: `tactalab_session=${login.token}` } },
      { now: BASE_NOW + 2000 },
    );
    expect(logout.ok).toBe(true);
    expect(logout.revoked).toBe(true);
    expect(logout.clearCookie).toContain('Max-Age=0');
    expect(
      authenticateRequest(
        db,
        { headers: { authorization: `Bearer ${login.token}` } },
        { now: BASE_NOW + 3000 },
      ),
    ).toBeNull();

    const actions = db.auditLogs.map((entry) => entry.action);
    expect(actions).toContain('AUTH_LOGIN_SUCCESS');
    expect(actions).toContain('AUTH_LOGOUT');
  });

  it('rejects wrong passwords and portal mismatches without creating sessions', () => {
    const db = bootstrappedDb();
    const limiter = createLoginRateLimiter({ now: () => BASE_NOW });
    const wrong = loginUser(
      db,
      { identifier: 'director@school.rw', password: 'WrongPass1!', ip: '10.0.0.11' },
      { now: BASE_NOW, rateLimiter: limiter },
    );
    expect(wrong.ok).toBe(false);
    expect(wrong.status).toBe(401);
    expect(wrong.message).toBe('Invalid credentials');
    expect(db.sessions).toHaveLength(0);

    const wrongPortal = loginUser(
      db,
      {
        identifier: 'director@school.rw',
        password: 'DirectorPass1!',
        portal: 'student',
        ip: '10.0.0.12',
      },
      { now: BASE_NOW, rateLimiter: createLoginRateLimiter({ now: () => BASE_NOW }) },
    );
    expect(wrongPortal.ok).toBe(false);
    expect(wrongPortal.status).toBe(401);
    expect(wrongPortal.message).toBe('Invalid credentials');
    expect(db.sessions).toHaveLength(0);

    expect(db.auditLogs.some((entry) => entry.action === 'AUTH_LOGIN_FAILED')).toBe(true);
  });
});

describe('account activation and password recovery', () => {
  it('activates a provisioned account once and rejects token reuse', () => {
    const db = bootstrappedDb();
    const provisioned = createProvisionedUser(
      db,
      {
        name: 'Teacher One',
        email: 'teacher1@school.rw',
        role: 'teacher',
        schoolCode: 'RW-SCH-001',
      },
      { now: BASE_NOW },
    );
    expect(provisioned.ok).toBe(true);
    expect(provisioned.user.status).toBe('pending_activation');
    expect(provisioned.user.passwordHash).toBeUndefined();
    expect(provisioned.activationToken).toBeTruthy();

    const stored = db.users.find((user) => user.email === 'teacher1@school.rw');
    expect(stored.passwordHash).toBeNull();
    expect(stored.passwordSalt).toBeNull();
    expect(db.authTokens[0].tokenHash).toBe(hashToken(provisioned.activationToken));
    expect(db.authTokens[0].tokenHash).not.toBe(provisioned.activationToken);

    const activated = activateAccount(db, provisioned.activationToken, 'TeacherPass1!', {
      now: BASE_NOW + 1000,
    });
    expect(activated.ok).toBe(true);
    expect(activated.user.status).toBe('active');
    expect(activated.user.passwordHash).toBeUndefined();
    expect(stored.passwordHash).toBeTruthy();
    expect(stored.passwordSalt).toBeTruthy();
    expect(JSON.stringify(stored)).not.toContain('TeacherPass1!');
    expect(db.auditLogs.some((entry) => entry.action === 'AUTH_ACCOUNT_ACTIVATED')).toBe(true);

    const reuse = activateAccount(db, provisioned.activationToken, 'AnotherPass1!', {
      now: BASE_NOW + 2000,
    });
    expect(reuse.ok).toBe(false);
    expect(reuse.error).toBe('invalid-or-expired-token');

    const login = loginUser(
      db,
      {
        identifier: 'teacher1@school.rw',
        password: 'TeacherPass1!',
        portal: 'school',
        schoolCode: 'RW-SCH-001',
        ip: '10.0.0.30',
      },
      { now: BASE_NOW + 3000, rateLimiter: createLoginRateLimiter({ now: () => BASE_NOW }) },
    );
    expect(login.ok).toBe(true);
  });

  it('recovers a password, revokes prior sessions, and returns non-enumerating responses', () => {
    const db = bootstrappedDb();
    const limiter = createLoginRateLimiter({ now: () => BASE_NOW });
    const login = loginUser(
      db,
      {
        identifier: 'director@school.rw',
        password: 'DirectorPass1!',
        ip: '10.0.0.40',
      },
      { now: BASE_NOW, rateLimiter: limiter },
    );
    expect(login.ok).toBe(true);

    const unknown = requestPasswordRecovery(
      db,
      { email: 'nobody@school.rw' },
      { now: BASE_NOW + 1000, nodeEnv: 'development', isLocalRequest: true },
    );
    const known = requestPasswordRecovery(
      db,
      { email: 'director@school.rw' },
      { now: BASE_NOW + 1000, nodeEnv: 'development', isLocalRequest: true },
    );
    expect(unknown.ok).toBe(true);
    expect(known.ok).toBe(true);
    expect(unknown.status).toBe(200);
    expect(known.status).toBe(200);
    expect(known.message).toBe(unknown.message);
    expect(unknown.recoveryToken).toBeUndefined();
    expect(known.recoveryToken).toBeTruthy();

    const production = requestPasswordRecovery(
      db,
      { email: 'director@school.rw' },
      { now: BASE_NOW + 1500, nodeEnv: 'production', isLocalRequest: true },
    );
    expect(production.recoveryToken).toBeUndefined();
    const remote = requestPasswordRecovery(
      db,
      { email: 'director@school.rw' },
      { now: BASE_NOW + 1500, nodeEnv: 'development', isLocalRequest: false },
    );
    expect(remote.recoveryToken).toBeUndefined();

    const storedToken = db.authTokens.find((entry) => entry.tokenHash === hashToken(known.recoveryToken));
    expect(storedToken).toBeTruthy();
    expect(storedToken.tokenHash).not.toBe(known.recoveryToken);
    expect(db.auditLogs.some((entry) => entry.action === 'AUTH_RECOVERY_REQUESTED')).toBe(true);

    const confirmed = confirmPasswordRecovery(db, known.recoveryToken, 'RecoveredPass1!', {
      now: BASE_NOW + 2000,
    });
    expect(confirmed.ok).toBe(true);
    expect(confirmed.revokedSessions).toBeGreaterThanOrEqual(1);
    expect(confirmed.user.passwordHash).toBeUndefined();
    expect(db.auditLogs.some((entry) => entry.action === 'AUTH_RECOVERY_COMPLETED')).toBe(true);

    expect(
      authenticateRequest(
        db,
        { headers: { cookie: `tactalab_session=${login.token}` } },
        { now: BASE_NOW + 3000 },
      ),
    ).toBeNull();

    const oldPassword = loginUser(
      db,
      { identifier: 'director@school.rw', password: 'DirectorPass1!', ip: '10.0.0.41' },
      { now: BASE_NOW + 4000, rateLimiter: createLoginRateLimiter({ now: () => BASE_NOW }) },
    );
    expect(oldPassword.ok).toBe(false);
    const newPassword = loginUser(
      db,
      { identifier: 'director@school.rw', password: 'RecoveredPass1!', ip: '10.0.0.42' },
      { now: BASE_NOW + 4000, rateLimiter: createLoginRateLimiter({ now: () => BASE_NOW }) },
    );
    expect(newPassword.ok).toBe(true);

    const reuse = confirmPasswordRecovery(db, known.recoveryToken, 'AnotherPass1!', {
      now: BASE_NOW + 5000,
    });
    expect(reuse.ok).toBe(false);
    expect(reuse.error).toBe('invalid-or-expired-token');
  });
});

describe('secret hygiene', () => {
  it('never leaks password hashes, raw tokens, or passwords in safe objects and audit logs', () => {
    const db = bootstrappedDb();
    const provisioned = createProvisionedUser(
      db,
      { name: 'Student One', email: 'student1@school.rw', role: 'student', schoolCode: 'RW-SCH-001' },
      { now: BASE_NOW },
    );
    activateAccount(db, provisioned.activationToken, 'StudentPass1!', { now: BASE_NOW + 1000 });
    const login = loginUser(
      db,
      { identifier: 'student1@school.rw', password: 'StudentPass1!', ip: '10.0.0.50' },
      {
        now: BASE_NOW + 2000,
        rateLimiter: createLoginRateLimiter({ now: () => BASE_NOW }),
      },
    );
    const recovery = requestPasswordRecovery(
      db,
      { email: 'student1@school.rw' },
      { now: BASE_NOW + 3000, nodeEnv: 'development', isLocalRequest: true },
    );

    const storedUser = db.users.find((user) => user.email === 'student1@school.rw');
    const safe = toSafeUser(storedUser);
    expect(safe.passwordHash).toBeUndefined();
    expect(safe.passwordSalt).toBeUndefined();
    expect(safe.salt).toBeUndefined();
    expect(JSON.stringify(safe)).not.toContain('StudentPass1!');
    expect(JSON.stringify(login.user)).not.toContain('StudentPass1!');
    expect(JSON.stringify(login.user)).not.toContain(login.token);

    const auditJson = JSON.stringify(db.auditLogs);
    for (const secret of [
      'DirectorPass1!',
      'StudentPass1!',
      provisioned.activationToken,
      login.token,
      recovery.recoveryToken,
    ]) {
      expect(auditJson).not.toContain(secret);
    }
    expect(JSON.stringify(db.sessions)).not.toContain(login.token);
    expect(JSON.stringify(db.authTokens)).not.toContain(provisioned.activationToken);
    expect(JSON.stringify(db.authTokens)).not.toContain(recovery.recoveryToken);
  });
});

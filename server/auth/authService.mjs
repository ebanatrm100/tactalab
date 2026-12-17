import crypto from 'node:crypto';
import {
  generateToken,
  hashPassword,
  hashToken,
  parseCookies,
  serializeClearSessionCookie,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from './crypto.mjs';
import { defaultLoginRateLimiter, clearRateLimitsForIdentifier } from './rateLimit.mjs';

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;
export const RECOVERY_TTL_MS = 30 * 60 * 1000;

const VALID_ROLES = [
  'teacher',
  'director',
  'student',
  'org_admin',
  'org_member',
  'developer',
  'parent',
  'sneco',
];

function randomId(prefix = 'auth') {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
}

function normalizeIdentifier(value) {
  return String(value ?? '').trim().toLowerCase();
}

function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

function nowMs(options = {}) {
  return typeof options.now === 'number' ? options.now : Date.now();
}

export const PORTAL_SETUP_KEYS = {
  school_director: { role: 'director', portal: 'school' },
  school_teacher: { role: 'teacher', portal: 'school' },
  student: { role: 'student', portal: 'student' },
  organization: { role: 'org_admin', portal: 'organization' },
  tacta: { role: 'developer', portal: 'tacta' },
  parent: { role: 'parent', portal: 'parent' },
};

function portalForRole(role) {
  if (role === 'student') return 'student';
  if (role === 'org_admin' || role === 'org_member') return 'organization';
  if (role === 'developer') return 'tacta';
  if (role === 'parent') return 'parent';
  return 'school';
}

function ensureAuthCollections(db) {
  if (!db || typeof db !== 'object') throw new Error('invalid-database');
  if (!db.users || typeof db.users !== 'object') db.users = {};
  if (!Array.isArray(db.sessions)) {
    db.sessions = db.sessions && typeof db.sessions === 'object' ? Object.values(db.sessions) : [];
  }
  if (!Array.isArray(db.authTokens)) {
    db.authTokens = db.authTokens && typeof db.authTokens === 'object' ? Object.values(db.authTokens) : [];
  }
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs =
      db.auditLogs && typeof db.auditLogs === 'object' ? Object.values(db.auditLogs) : [];
  }
  if (!db.portalInitialized || typeof db.portalInitialized !== 'object' || Array.isArray(db.portalInitialized)) {
    db.portalInitialized = {};
  }
  return db;
}

export function listUsers(db) {
  ensureAuthCollections(db);
  if (Array.isArray(db.users)) return db.users.filter(Boolean);
  return Object.values(db.users).filter(Boolean);
}

export function findUserById(db, id) {
  if (!id) return null;
  return listUsers(db).find((user) => user.id === id) ?? null;
}

export function findUserByIdentifier(db, identifier) {
  const normalized = normalizeIdentifier(identifier);
  if (!normalized) return null;
  return (
    listUsers(db).find((user) => {
      if (user.email && normalizeEmail(user.email) === normalized) return true;
      if (user.username && normalizeIdentifier(user.username) === normalized) return true;
      if (user.name && normalizeIdentifier(user.name) === normalized) return true;
      if (Array.isArray(user.aliases)) {
        return user.aliases.some((alias) => normalizeIdentifier(alias) === normalized);
      }
      return false;
    }) ?? null
  );
}

function addUser(db, user) {
  ensureAuthCollections(db);
  if (Array.isArray(db.users)) db.users.push(user);
  else db.users[user.id] = user;
  return user;
}

function recordAudit(db, entry) {
  ensureAuthCollections(db);
  const item = {
    id: randomId('audit'),
    action: entry.action,
    actorId: entry.actorId ?? null,
    actorName: entry.actorName ?? null,
    role: entry.role ?? null,
    entityType: 'auth',
    entityId: entry.entityId ?? null,
    detail: entry.detail ?? null,
    ip: entry.ip ?? null,
    portal: entry.portal ?? null,
    at: entry.at ?? Date.now(),
  };
  db.auditLogs.push(item);
  if (db.auditLogs.length > 5000) {
    db.auditLogs.splice(0, db.auditLogs.length - 5000);
  }
  return item;
}

export function toSafeUser(user) {
  if (!user) return null;
  const safe = {
    id: user.id,
    name: user.name ?? '',
    email: user.email ?? '',
    username: user.username ?? null,
    role: user.role ?? null,
    portal: user.portal ?? portalForRole(user.role),
    schoolId: user.schoolId ?? null,
    schoolCode: user.schoolCode ?? null,
    organizationId: user.organizationId ?? null,
    status: user.status ?? 'active',
    avatar: user.avatar ?? null,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
  if (user.studentId) safe.studentId = user.studentId;
  if (Array.isArray(user.childIds)) safe.childIds = [...user.childIds];
  if (Array.isArray(user.linkedStudentIds)) safe.linkedStudentIds = [...user.linkedStudentIds];
  if (Array.isArray(user.aliases)) safe.aliases = [...user.aliases];
  if (user.developerRole) safe.developerRole = user.developerRole;
  if (user.developerTitle) safe.developerTitle = user.developerTitle;
  if (user.developerDomain) safe.developerDomain = user.developerDomain;
  if (user.platformAdmin === true) safe.platformAdmin = true;
  if (user.isPlatformAdmin === true) safe.isPlatformAdmin = true;
  if (Array.isArray(user.capabilities)) safe.capabilities = [...user.capabilities];
  return safe;
}

function toSafeSession(session) {
  if (!session) return null;
  return {
    id: session.id,
    userId: session.userId,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt ?? null,
  };
}

function extractToken(reqOrToken) {
  if (typeof reqOrToken === 'string') {
    const token = reqOrToken.trim();
    return token || null;
  }
  if (!reqOrToken || typeof reqOrToken !== 'object') return null;
  const headers =
    reqOrToken.headers && typeof reqOrToken.headers === 'object' ? reqOrToken.headers : reqOrToken;
  const authorization = headers.authorization ?? headers.Authorization;
  if (typeof authorization === 'string') {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    if (match && match[1].trim()) return match[1].trim();
  }
  const cookieHeader = headers.cookie ?? headers.Cookie ?? '';
  if (cookieHeader) {
    const cookies = parseCookies(cookieHeader);
    if (cookies[SESSION_COOKIE_NAME]) return cookies[SESSION_COOKIE_NAME];
  }
  if (typeof headers.token === 'string' && headers.token.trim()) return headers.token.trim();
  return null;
}

export function bootstrapStatus(db) {
  ensureAuthCollections(db);
  return { needsBootstrap: listUsers(db).length === 0 };
}

export function bootstrapInitialDirector(db, input = {}, options = {}) {
  ensureAuthCollections(db);
  if (listUsers(db).length > 0) {
    return {
      ok: false,
      status: 409,
      error: 'bootstrap-already-completed',
      message: 'Bootstrap is already completed.',
    };
  }

  const email = normalizeEmail(input.email);
  if (!email) {
    return { ok: false, status: 400, error: 'invalid-email', message: 'A valid email is required.' };
  }

  let hashed;
  try {
    hashed = hashPassword(input.password);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'password-too-short',
      message: 'Password must be at least 8 characters.',
    };
  }

  const now = nowMs(options);
  const role = VALID_ROLES.includes(input.role) ? input.role : 'director';
  const user = {
    id: randomId('u'),
    name: String(input.name ?? 'Initial Director').trim().slice(0, 120) || 'Initial Director',
    email,
    username: input.username ? normalizeIdentifier(input.username) : undefined,
    role,
    portal: input.portal || portalForRole(role),
    schoolId: input.schoolId ?? input.schoolCode ?? null,
    schoolCode: input.schoolCode ?? input.schoolId ?? null,
    organizationId: input.organizationId ?? null,
    status: 'active',
    passwordHash: hashed.hash,
    passwordSalt: hashed.salt,
    passwordAlgorithm: hashed.algorithm,
    avatar: input.avatar ?? null,
    createdAt: now,
    updatedAt: now,
  };
  addUser(db, user);
  recordAudit(db, {
    action: 'AUTH_BOOTSTRAP_COMPLETED',
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    entityId: user.id,
    detail: 'Initial administrator created',
    ip: options.ip ?? null,
    at: now,
  });

  return { ok: true, status: 201, user: toSafeUser(user) };
}

function createAuthToken(db, userId, type, ttlMs, now) {
  const token = generateToken(32);
  const record = {
    id: randomId('tok'),
    userId,
    type,
    tokenHash: hashToken(token),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
    usedAt: null,
  };
  ensureAuthCollections(db);
  db.authTokens.push(record);
  return { token, record };
}

function findAuthToken(db, token, type, now) {
  if (!token) return null;
  const tokenHash = hashToken(token);
  return (
    db.authTokens.find((entry) => {
      if (entry.tokenHash !== tokenHash) return false;
      if (entry.type !== type) return false;
      if (entry.usedAt) return false;
      const expiresMs = Date.parse(entry.expiresAt);
      return Number.isFinite(expiresMs) && expiresMs > now;
    }) ?? null
  );
}

function revokeUserSessions(db, userId, now) {
  const revokedAt = new Date(now).toISOString();
  let count = 0;
  for (const session of db.sessions) {
    if (session.userId === userId && !session.revokedAt) {
      session.revokedAt = revokedAt;
      count += 1;
    }
  }
  return count;
}

function portalHasExistingUser(db, key) {
  const config = PORTAL_SETUP_KEYS[key];
  if (!config) return false;
  return listUsers(db).some((user) => {
    if (!user) return false;
    if ((user.status ?? 'active') !== 'active') return false;
    if (user.role !== config.role) return false;
    return (user.portal ?? portalForRole(user.role)) === config.portal;
  });
}

export function getPortalSetupStatus(db) {
  ensureAuthCollections(db);
  const status = {};
  for (const key of Object.keys(PORTAL_SETUP_KEYS)) {
    const initialized = db.portalInitialized[key] === true || portalHasExistingUser(db, key);
    status[key] = !initialized;
  }
  return { status };
}

export function initializePortalAccount(db, input = {}, options = {}) {
  ensureAuthCollections(db);
  const portalKey = String(input.portalKey ?? input.portal_key ?? '').trim();
  const config = PORTAL_SETUP_KEYS[portalKey];
  if (!config) {
    return { ok: false, status: 400, error: 'invalid-portal-key', message: 'Unknown portal.' };
  }
  if (!getPortalSetupStatus(db).status[portalKey]) {
    return {
      ok: false,
      status: 409,
      error: 'portal-already-initialized',
      message: 'Initial password setup is already completed for this portal.',
    };
  }

  const name = String(input.name ?? '').trim().slice(0, 120);
  if (!name) {
    return { ok: false, status: 400, error: 'invalid-name', message: 'A full name is required.' };
  }
  const email = normalizeEmail(input.email ?? input.identifier ?? input.username);
  if (!email) {
    return { ok: false, status: 400, error: 'invalid-email', message: 'A valid email or account ID is required.' };
  }
  if (findUserByIdentifier(db, email)) {
    return { ok: false, status: 409, error: 'user-already-exists', message: 'An account with this identifier already exists.' };
  }

  let hashed;
  try {
    hashed = hashPassword(input.password);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'password-too-short',
      message: 'Password must be at least 8 characters.',
    };
  }

  const now = nowMs(options);
  const isSchoolPortal = config.portal === 'school';
  const isOrganizationPortal = config.portal === 'organization';
  const schoolId = isSchoolPortal
    ? String(input.schoolId ?? input.schoolCode ?? '').trim() || 'school-default'
    : null;
  const organizationId = isOrganizationPortal
    ? String(input.organizationId ?? '').trim() || 'org-default'
    : null;
  const isTactaPortal = config.portal === 'tacta';
  const user = {
    id: randomId('u'),
    name,
    email,
    username: input.username ? normalizeIdentifier(input.username) : undefined,
    role: config.role,
    portal: config.portal,
    schoolId,
    schoolCode: schoolId,
    organizationId,
    ...(isTactaPortal
      ? {
          developerRole: 'platform_admin',
          developerTitle: 'Platform Admin & AI Transformation Lead',
          developerDomain: 'Admin, Transformation & Intelligence Core (AI Integration)',
          capabilities: ['platform_admin'],
        }
      : {}),
    status: 'active',
    passwordHash: hashed.hash,
    passwordSalt: hashed.salt,
    passwordAlgorithm: hashed.algorithm,
    avatar: null,
    createdAt: now,
    updatedAt: now,
  };
  addUser(db, user);
  db.portalInitialized[portalKey] = true;
  clearRateLimitsForIdentifier(email);
  clearRateLimitsForIdentifier(name);
  const rateLimiter = options.rateLimiter;
  if (rateLimiter && typeof rateLimiter.clearRateLimitsForIdentifier === 'function') {
    rateLimiter.clearRateLimitsForIdentifier(email);
    rateLimiter.clearRateLimitsForIdentifier(name);
  }
  recordAudit(db, {
    action: 'AUTH_PORTAL_INITIALIZED',
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    entityId: user.id,
    detail: `Initial password set for portal:${portalKey}`,
    ip: options.ip ?? null,
    portal: config.portal,
    at: now,
  });

  return { ok: true, status: 201, user: toSafeUser(user) };
}

export function changeUserPassword(db, userId, input = {}, currentSessionTokenHash = null, options = {}) {
  ensureAuthCollections(db);
  const now = nowMs(options);
  const user = findUserById(db, userId);
  if (!user) {
    return { ok: false, status: 401, error: 'unauthenticated', message: 'Authentication is required.' };
  }
  const currentPassword = input.currentPassword ?? input.current_password;
  const newPassword = input.newPassword ?? input.new_password;
  const currentOk =
    typeof currentPassword === 'string' &&
    currentPassword.length > 0 &&
    verifyPassword(currentPassword, user.passwordHash, user.passwordSalt);
  if (!currentOk) {
    recordAudit(db, {
      action: 'AUTH_PASSWORD_CHANGE_FAILED',
      actorId: user.id,
      actorName: user.name ?? null,
      role: user.role ?? null,
      entityId: user.id,
      detail: 'Current password is incorrect',
      ip: options.ip ?? null,
      at: now,
    });
    return {
      ok: false,
      status: 401,
      error: 'Current password is incorrect.',
      message: 'Current password is incorrect.',
    };
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return {
      ok: false,
      status: 400,
      error: 'password-too-short',
      message: 'New password must be at least 8 characters.',
    };
  }
  if (newPassword === currentPassword) {
    return {
      ok: false,
      status: 400,
      error: 'password-unchanged',
      message: 'New password must be different from the current password.',
    };
  }
  const hashed = hashPassword(newPassword);
  user.passwordHash = hashed.hash;
  user.passwordSalt = hashed.salt;
  user.passwordAlgorithm = hashed.algorithm;
  user.updatedAt = now;

  const revokedAt = new Date(now).toISOString();
  let revokedSessions = 0;
  for (const session of db.sessions) {
    if (session.userId !== user.id || session.revokedAt) continue;
    if (currentSessionTokenHash && session.tokenHash === currentSessionTokenHash) continue;
    session.revokedAt = revokedAt;
    revokedSessions += 1;
  }
  recordAudit(db, {
    action: 'AUTH_PASSWORD_CHANGED',
    actorId: user.id,
    actorName: user.name ?? null,
    role: user.role ?? null,
    entityId: user.id,
    detail: `Password changed; other sessions revoked: ${revokedSessions}`,
    ip: options.ip ?? null,
    at: now,
  });
  return { ok: true, status: 200, revokedSessions };
}

export function sessionTokenHashFromRequest(reqOrToken) {
  const token = extractToken(reqOrToken);
  return token ? hashToken(token) : null;
}

export function createProvisionedUser(db, input = {}, options = {}) {
  ensureAuthCollections(db);
  const email = normalizeEmail(input.email);
  if (!email || typeof input.password === 'boolean') {
    return { ok: false, status: 400, error: 'invalid-input', message: 'An email is required.' };
  }
  if (findUserByIdentifier(db, email)) {
    return { ok: false, status: 409, error: 'user-already-exists', message: 'User already exists.' };
  }
  const role = VALID_ROLES.includes(input.role) ? input.role : 'student';
  const now = nowMs(options);
  const user = {
    id: randomId('u'),
    name: String(input.name ?? email).trim().slice(0, 120) || email,
    email,
    username: input.username ? normalizeIdentifier(input.username) : undefined,
    role,
    portal: input.portal || portalForRole(role),
    schoolId: input.schoolId ?? input.schoolCode ?? null,
    schoolCode: input.schoolCode ?? input.schoolId ?? null,
    organizationId: input.organizationId ?? null,
    ...(input.developerRole ? { developerRole: input.developerRole } : {}),
    ...(input.developerTitle ? { developerTitle: input.developerTitle } : {}),
    ...(input.developerDomain ? { developerDomain: input.developerDomain } : {}),
    ...(Array.isArray(input.capabilities) ? { capabilities: [...input.capabilities] } : {}),
    status: 'pending_activation',
    passwordHash: null,
    passwordSalt: null,
    passwordAlgorithm: null,
    avatar: input.avatar ?? null,
    createdAt: now,
    updatedAt: now,
  };
  addUser(db, user);
  const { token, record } = createAuthToken(db, user.id, 'activation', ACTIVATION_TTL_MS, now);
  recordAudit(db, {
    action: 'AUTH_USER_PROVISIONED',
    actorId: options.actorId ?? null,
    actorName: options.actorName ?? null,
    role,
    entityId: user.id,
    detail: 'Account provisioned',
    ip: options.ip ?? null,
    at: now,
  });
  return {
    ok: true,
    status: 201,
    user: toSafeUser(user),
    activationToken: token,
    expiresAt: record.expiresAt,
  };
}

export function activateAccount(db, token, newPassword, options = {}) {
  ensureAuthCollections(db);
  const now = nowMs(options);
  const entry = findAuthToken(db, token, 'activation', now);
  if (!entry) {
    return {
      ok: false,
      status: 400,
      error: 'invalid-or-expired-token',
      message: 'Activation link is invalid or expired.',
    };
  }
  let hashed;
  try {
    hashed = hashPassword(newPassword);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'password-too-short',
      message: 'Password must be at least 8 characters.',
    };
  }
  const user = findUserById(db, entry.userId);
  if (!user) {
    return {
      ok: false,
      status: 400,
      error: 'invalid-or-expired-token',
      message: 'Activation link is invalid or expired.',
    };
  }
  if ((user.status ?? 'active') === 'active' && user.passwordHash) {
    return {
      ok: false,
      status: 409,
      error: 'already-active',
      message: 'This account has already been activated.',
    };
  }
  user.passwordHash = hashed.hash;
  user.passwordSalt = hashed.salt;
  user.passwordAlgorithm = hashed.algorithm;
  user.status = 'active';
  user.updatedAt = now;
  entry.usedAt = new Date(now).toISOString();
  for (const other of db.authTokens) {
    if (other.userId === user.id && other.type === 'activation' && !other.usedAt) {
      other.usedAt = entry.usedAt;
    }
  }
  recordAudit(db, {
    action: 'AUTH_ACCOUNT_ACTIVATED',
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    entityId: user.id,
    detail: 'Account activated',
    ip: options.ip ?? null,
    at: now,
  });
  return { ok: true, status: 200, user: toSafeUser(user) };
}

export function loginUser(db, params = {}, options = {}) {
  ensureAuthCollections(db);
  const now = nowMs({ now: options.now ?? params.now });
  const limiter = options.rateLimiter ?? params.rateLimiter ?? defaultLoginRateLimiter;
  const ip = String(params.ip ?? options.ip ?? 'unknown');
  const rawIdentifier = params.identifier ?? params.email ?? params.username ?? '';
  const normalizedIdentifier = normalizeIdentifier(rawIdentifier);

  const rate = limiter.check(ip, normalizedIdentifier);
  if (rate.locked) {
    return {
      ok: false,
      status: 429,
      error: 'rate-limit-exceeded',
      message: 'Too many failed attempts. Try again later.',
      locked: true,
      retryAfterSeconds: rate.retryAfterSeconds,
    };
  }

  const user = findUserByIdentifier(db, rawIdentifier);
  const fail = () => {
    const failure = limiter.recordFailure(ip, normalizedIdentifier);
    recordAudit(db, {
      action: 'AUTH_LOGIN_FAILED',
      actorId: null,
      actorName: null,
      role: user?.role ?? null,
      entityId: null,
      detail: 'Invalid credentials',
      ip,
      portal: params.portal ?? null,
      at: now,
    });
    return {
      ok: false,
      status: 401,
      error: 'invalid-credentials',
      message: 'Invalid credentials',
      ...(failure.locked
        ? { locked: true, retryAfterSeconds: failure.retryAfterSeconds }
        : {}),
    };
  };

  if (!user) return fail();
  if ((user.status ?? 'active') !== 'active') return fail();
  if (typeof params.password !== 'string' || !params.password) return fail();
  if (!verifyPassword(params.password, user.passwordHash, user.passwordSalt)) return fail();
  if (params.portal) {
    const userPortal = user.portal ?? portalForRole(user.role);
    if (userPortal !== params.portal) return fail();
  }
  if (params.schoolCode) {
    const expected = normalizeIdentifier(user.schoolCode ?? user.schoolId ?? '');
    if (!expected || expected !== normalizeIdentifier(params.schoolCode)) return fail();
  }

  limiter.reset(ip, normalizedIdentifier);
  const token = generateToken(32);
  const expiresAtMs = now + SESSION_TTL_MS;
  const session = {
    id: randomId('sess'),
    tokenHash: hashToken(token),
    userId: user.id,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(expiresAtMs).toISOString(),
    ip,
    userAgent: params.userAgent ? String(params.userAgent).slice(0, 200) : null,
    revokedAt: null,
  };
  db.sessions.push(session);
  recordAudit(db, {
    action: 'AUTH_LOGIN_SUCCESS',
    actorId: user.id,
    actorName: user.name ?? null,
    role: user.role ?? null,
    entityId: user.id,
    detail: params.portal ? `portal:${params.portal}` : 'login',
    ip,
    portal: params.portal ?? null,
    at: now,
  });

  return {
    ok: true,
    status: 200,
    user: toSafeUser(user),
    token,
    expiresAt: session.expiresAt,
    session: toSafeSession(session),
  };
}

export function authenticateRequest(db, reqOrToken, options = {}) {
  ensureAuthCollections(db);
  const token = extractToken(reqOrToken);
  if (!token) return null;
  const now = nowMs(options);
  const tokenHash = hashToken(token);
  const session = db.sessions.find((entry) => entry.tokenHash === tokenHash && !entry.revokedAt);
  if (!session) return null;
  const expiresMs = Date.parse(session.expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= now) return null;
  const user = findUserById(db, session.userId);
  if (!user) return null;
  if ((user.status ?? 'active') !== 'active') return null;
  return { user: toSafeUser(user), session: toSafeSession(session) };
}

export function logoutSession(db, reqOrToken, options = {}) {
  ensureAuthCollections(db);
  const token = extractToken(reqOrToken);
  const now = nowMs(options);
  let session = null;
  if (token) {
    const tokenHash = hashToken(token);
    session = db.sessions.find((entry) => entry.tokenHash === tokenHash && !entry.revokedAt) ?? null;
  }
  if (session) {
    session.revokedAt = new Date(now).toISOString();
    const user = findUserById(db, session.userId);
    recordAudit(db, {
      action: 'AUTH_LOGOUT',
      actorId: user?.id ?? session.userId,
      actorName: user?.name ?? null,
      role: user?.role ?? null,
      entityId: session.userId,
      detail: 'Session revoked',
      ip: options.ip ?? null,
      at: now,
    });
  }
  return {
    ok: true,
    status: 200,
    revoked: Boolean(session),
    userId: session?.userId ?? null,
    clearCookie: serializeClearSessionCookie({ isSecure: Boolean(options.isSecure) }),
  };
}

export function requestPasswordRecovery(db, params = {}, options = {}) {
  ensureAuthCollections(db);
  const now = nowMs({ now: options.now ?? params.now });
  const identifier = params.identifier ?? params.email ?? params.username ?? '';
  const user = findUserByIdentifier(db, identifier);
  const message = 'If an account exists for that identifier, recovery instructions have been sent.';
  let recoveryToken;
  let changed = false;

  if (user && (user.status ?? 'active') !== 'suspended') {
    const { token } = createAuthToken(db, user.id, 'recovery', RECOVERY_TTL_MS, now);
    recordAudit(db, {
      action: 'AUTH_RECOVERY_REQUESTED',
      actorId: null,
      actorName: null,
      role: user.role ?? null,
      entityId: null,
      detail: 'Password recovery requested',
      ip: options.ip ?? params.ip ?? null,
      at: now,
    });
    changed = true;
    const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';
    const isLocalRequest = Boolean(options.isLocalRequest ?? params.isLocalRequest);
    if (nodeEnv !== 'production' && isLocalRequest) recoveryToken = token;
  }

  return {
    ok: true,
    status: 200,
    message,
    ...(recoveryToken ? { recoveryToken } : {}),
    _changed: changed,
  };
}

export const TACTA_DEVELOPER_SEEDS = Object.freeze([
  {
    id: 'u-dev-regis',
    name: 'Regis TWIRINGIYIMANA',
    developerRole: 'platform_admin',
    developerTitle: 'Platform Admin & AI Transformation Lead',
    developerDomain: 'Admin, Transformation & Intelligence Core (AI Integration)',
    capabilities: ['platform_admin'],
  },
  {
    id: 'u-dev-shema',
    name: 'SHEMA Lucky Tristan',
    developerRole: 'frontend_eng',
    developerTitle: 'Frontend & Accessibility Lead',
    developerDomain: 'Experience & Accessibility Core (Frontend)',
    capabilities: [],
  },
  {
    id: 'u-dev-asifiwe',
    name: 'ASIFIWE Kellia',
    developerRole: 'backend_eng',
    developerTitle: 'Backend & Offline Infrastructure Lead',
    developerDomain: 'System & Offline Backbone (Backend)',
    capabilities: [],
  },
  {
    id: 'u-dev-uganje',
    name: 'UGANJE Sangwa Lisa',
    developerRole: 'qa_accessibility',
    developerTitle: 'Product Research & QA Lead',
    developerDomain: 'Classroom Truth, Specs & Quality Assurance',
    capabilities: [],
  },
  {
    id: 'u-dev-ukundwa',
    name: 'Ukundwa Narada Glory Blessed',
    developerRole: 'partnerships_compliance',
    developerTitle: 'Partnerships & Compliance Lead',
    developerDomain: 'Ecosystem Bridge, Contracts & Compliance',
    capabilities: [],
  },
]);

function slugifyDeveloperName(name) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+/g, '');
}

export function ensureSeededAccounts(db) {
  ensureAuthCollections(db);
  if (!db.students || typeof db.students !== 'object' || Array.isArray(db.students)) {
    db.students = {};
  }
  let changed = false;

  const seedPassword = (password) => hashPassword(password);

  const hasTeacher = listUsers(db).some((u) => u && u.role === 'teacher');
  // Teacher account
  if (!hasTeacher && !findUserById(db, 'u-teacher-1') && !findUserByIdentifier(db, 'teacher@tactalab.rw')) {
    const hashed = seedPassword('Teach123!');
    addUser(db, {
      id: 'u-teacher-1',
      name: 'Marie Claire Uwimana',
      email: 'teacher@tactalab.rw',
      role: 'teacher',
      portal: 'school',
      schoolId: 'school-mukamira',
      schoolCode: 'school-mukamira',
      status: 'active',
      passwordHash: hashed.hash,
      passwordSalt: hashed.salt,
      passwordAlgorithm: hashed.algorithm,
      avatar: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    changed = true;
  }

  // Student accounts
  const studentSeeds = [
    { id: 'u-student-aline', name: 'Aline Uwase', email: 'aline@tactalab.rw', studentId: 's-aline' },
    { id: 'u-student-eric', name: 'Eric Niyonzima', email: 'eric@tactalab.rw', studentId: 's-eric' },
    { id: 'u-student-claudine', name: 'Claudine Mukamana', email: 'claudine@tactalab.rw', studentId: 's-claudine' },
    { id: 'u-student-jb', name: 'Jean Bosco Habimana', email: 'jeanbosco@tactalab.rw', studentId: 's-jb' },
    { id: 'u-student-keza', name: 'Keza Uwera', email: 'keza@tactalab.rw', studentId: 's-keza' },
    { id: 'u-student-diane', name: 'Diane Ingabire', email: 'diane@tactalab.rw', studentId: 's-diane' },
  ];
  const hasStudent = listUsers(db).some((u) => u && u.role === 'student');
  const hashedStudent = seedPassword('Learn123!');
  if (!hasStudent) {
    for (const seed of studentSeeds) {
    if (findUserById(db, seed.id) || findUserByIdentifier(db, seed.email)) continue;
    addUser(db, {
      id: seed.id,
      name: seed.name,
      email: seed.email,
      role: 'student',
      portal: 'student',
      schoolId: 'school-mukamira',
      studentId: seed.studentId,
      status: 'active',
      passwordHash: hashedStudent.hash,
      passwordSalt: hashedStudent.salt,
      passwordAlgorithm: hashedStudent.algorithm,
      avatar: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    changed = true;
    }
  }

  // Five official TACTA developers (pending individual password setup), only when no
  // developer accounts exist yet, so existing test fixtures are not disrupted.
  const hasDevelopers = listUsers(db).some((u) => u && u.role === 'developer');
  if (!hasDevelopers) {
    for (const dev of TACTA_DEVELOPER_SEEDS) {
    if (findUserById(db, dev.id) || findUserByIdentifier(db, dev.name)) continue;
    const slug = slugifyDeveloperName(dev.name);
    addUser(db, {
      id: dev.id,
      name: dev.name,
      email: `${slug}@tacta.tactalab`,
      username: slug,
      role: 'developer',
      portal: 'tacta',
      developerRole: dev.developerRole,
      developerTitle: dev.developerTitle,
      developerDomain: dev.developerDomain,
      capabilities: [...dev.capabilities],
      status: 'pending_individual_setup',
      passwordHash: null,
      passwordSalt: null,
      passwordAlgorithm: null,
      avatar: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    changed = true;
    }
  }

  // Keep the 5 seeded developer profiles aligned with their authoritative titles,
  // domains, and roles without resetting passwords or account status.
  for (const dev of TACTA_DEVELOPER_SEEDS) {
    const existing = findUserById(db, dev.id) || findUserByIdentifier(db, dev.name);
    if (!existing || existing.role !== 'developer') continue;
    let updated = false;
    if (existing.developerRole !== dev.developerRole) {
      existing.developerRole = dev.developerRole;
      updated = true;
    }
    if (existing.developerTitle !== dev.developerTitle) {
      existing.developerTitle = dev.developerTitle;
      updated = true;
    }
    if (existing.developerDomain !== dev.developerDomain) {
      existing.developerDomain = dev.developerDomain;
      updated = true;
    }
    if (JSON.stringify(existing.capabilities ?? []) !== JSON.stringify(dev.capabilities)) {
      existing.capabilities = [...dev.capabilities];
      updated = true;
    }
    if (updated) {
      existing.updatedAt = Date.now();
      changed = true;
    }
  }

  return changed;
}

export function confirmPasswordRecovery(db, token, newPassword, options = {}) {
  ensureAuthCollections(db);
  const now = nowMs(options);
  const entry = findAuthToken(db, token, 'recovery', now);
  if (!entry) {
    return {
      ok: false,
      status: 400,
      error: 'invalid-or-expired-token',
      message: 'Recovery link is invalid or expired.',
    };
  }
  let hashed;
  try {
    hashed = hashPassword(newPassword);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'password-too-short',
      message: 'Password must be at least 8 characters.',
    };
  }
  const user = findUserById(db, entry.userId);
  if (!user) {
    return {
      ok: false,
      status: 400,
      error: 'invalid-or-expired-token',
      message: 'Recovery link is invalid or expired.',
    };
  }
  user.passwordHash = hashed.hash;
  user.passwordSalt = hashed.salt;
  user.passwordAlgorithm = hashed.algorithm;
  user.status = 'active';
  user.updatedAt = now;
  const usedAt = new Date(now).toISOString();
  entry.usedAt = usedAt;
  for (const other of db.authTokens) {
    if (other.userId === user.id && other.type === 'recovery' && !other.usedAt) {
      other.usedAt = usedAt;
    }
  }
  const revokedSessions = revokeUserSessions(db, user.id, now);
  recordAudit(db, {
    action: 'AUTH_RECOVERY_COMPLETED',
    actorId: user.id,
    actorName: user.name ?? null,
    role: user.role ?? null,
    entityId: user.id,
    detail: `Password reset; sessions revoked: ${revokedSessions}`,
    ip: options.ip ?? null,
    at: now,
  });
  return { ok: true, status: 200, user: toSafeUser(user), revokedSessions };
}

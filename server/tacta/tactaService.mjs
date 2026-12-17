/**
 * TACTA Developer Workspace service.
 *
 * Supports up to five individually identifiable developer accounts with
 * granular engineering roles. Developer access always resolves from the
 * server-authenticated session. Runtime diagnostics never expose secrets,
 * environment variables, password hashes, or learner personal data.
 */
import crypto from 'node:crypto';
import { AuthorizationError } from '../auth/authorize.mjs';
import { createProvisionedUser, findUserById, findUserByIdentifier, listUsers } from '../auth/authService.mjs';
import { hashPassword } from '../auth/crypto.mjs';
import { clearRateLimitsForIdentifier } from '../auth/rateLimit.mjs';

export const MAX_DEVELOPER_ACCOUNTS = 5;

export const DEVELOPER_ROLES = Object.freeze([
  'platform_admin',
  'frontend_eng',
  'backend_eng',
  'qa_accessibility',
  'partnerships_compliance',
]);

// Backward-compatible alias for older stored records.
const DEVELOPER_ROLE_ALIASES = Object.freeze({
  infra_deploy: 'infra_deploy',
});

export const DEVELOPER_ROLE_LABELS = Object.freeze({
  platform_admin: 'Platform Admin & AI Transformation Lead',
  frontend_eng: 'Frontend & Accessibility Lead',
  backend_eng: 'Backend & Offline Infrastructure Lead',
  qa_accessibility: 'Product Research & QA Lead',
  partnerships_compliance: 'Partnerships & Compliance Lead',
  infra_deploy: 'Infrastructure & deploy',
});

export const DEVELOPER_ROLE_DOMAINS = Object.freeze({
  platform_admin: 'Admin, Transformation & Intelligence Core (AI Integration)',
  frontend_eng: 'Experience & Accessibility Core (Frontend)',
  backend_eng: 'System & Offline Backbone (Backend)',
  qa_accessibility: 'Classroom Truth, Specs & Quality Assurance',
  partnerships_compliance: 'Ecosystem Bridge, Contracts & Compliance',
  infra_deploy: 'Infrastructure & deploy',
});

const DEVELOPER_ROLE_SET = new Set([...DEVELOPER_ROLES, ...Object.keys(DEVELOPER_ROLE_ALIASES)]);
const PLATFORM_ADMIN_ROLE = 'platform_admin';
const DEVELOPER_STATUSES = new Set(['active', 'suspended']);
const MIN_REDACTED_AUDIT_LIMIT = 100;

function randomId(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function cleanString(value, max = 120) {
  return String(value ?? '').trim().slice(0, max);
}

function listOf(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection.filter(Boolean);
  if (typeof collection === 'object') {
    return Object.entries(collection)
      .filter(([, value]) => value && typeof value === 'object')
      .map(([key, value]) => (value.id == null ? { ...value, id: key } : value));
  }
  return [];
}

function hasPlatformAdminCapability(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.platformAdmin === true || user.isPlatformAdmin === true) return true;
  if (Array.isArray(user.capabilities)) {
    return user.capabilities.some((cap) => {
      const value = String(cap ?? '').toLowerCase();
      return (
        value === 'platform-admin' ||
        value === 'platform_admin' ||
        value === 'platform:admin'
      );
    });
  }
  return false;
}

function developerRoleOf(user) {
  if (!user || typeof user !== 'object') return null;
  if (DEVELOPER_ROLE_SET.has(user.developerRole)) return user.developerRole;
  if (hasPlatformAdminCapability(user)) return PLATFORM_ADMIN_ROLE;
  return null;
}

function requireDeveloper(actor) {
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (actor.role !== 'developer') {
    throw new AuthorizationError(403, 'forbidden', 'TACTA developer access required');
  }
  return actor;
}

function requirePlatformAdmin(actor) {
  requireDeveloper(actor);
  if (developerRoleOf(actor) !== PLATFORM_ADMIN_ROLE) {
    throw new AuthorizationError(403, 'platform-admin-required', 'Platform administrator access required');
  }
  return actor;
}

function listDevelopers(db) {
  return listUsers(db).filter((user) => user && user.role === 'developer');
}

function lastLoginFor(db, userId) {
  let latest = null;
  for (const entry of listOf(db?.auditLogs)) {
    if (!entry || entry.action !== 'AUTH_LOGIN_SUCCESS') continue;
    if (String(entry.actorId ?? '') !== String(userId ?? '')) continue;
    const at = typeof entry.at === 'number' ? entry.at : Date.parse(entry.at);
    if (!Number.isFinite(at)) continue;
    if (latest == null || at > latest) latest = at;
  }
  if (latest == null) return null;
  return new Date(latest).toISOString();
}

function safeDeveloper(db, user) {
  const role = developerRoleOf(user);
  return {
    id: user.id,
    name: user.name ?? '',
    email: user.email ?? '',
    developerRole: role,
    developerTitle: user.developerTitle ?? (role ? DEVELOPER_ROLE_LABELS[role] ?? null : null),
    developerDomain: user.developerDomain ?? (role ? DEVELOPER_ROLE_DOMAINS[role] ?? null : null),
    status: user.status ?? 'active',
    createdAt: user.createdAt ?? null,
    lastLoginAt: lastLoginFor(db, user.id),
  };
}

function countSchools(db) {
  const explicit = listOf(db?.schools);
  if (explicit.length > 0) return explicit.length;
  const ids = new Set();
  for (const user of listUsers(db)) {
    if (user && user.schoolId != null && String(user.schoolId).trim() !== '') {
      ids.add(String(user.schoolId));
    }
  }
  for (const student of listOf(db?.students)) {
    if (student && student.schoolId != null && String(student.schoolId).trim() !== '') {
      ids.add(String(student.schoolId));
    }
  }
  for (const cls of listOf(db?.schoolClasses)) {
    if (cls && cls.schoolId != null && String(cls.schoolId).trim() !== '') {
      ids.add(String(cls.schoolId));
    }
  }
  return ids.size;
}

function countActiveSessions(db, now) {
  let count = 0;
  for (const session of listOf(db?.sessions)) {
    if (!session || session.revokedAt) continue;
    const expires = Date.parse(session.expiresAt);
    if (Number.isFinite(expires) && expires <= now) continue;
    count += 1;
  }
  return count;
}

/** Real runtime diagnostics. Never includes environment values or secrets. */
export function getTactaOverview(db, actor, options = {}) {
  requireDeveloper(actor);
  const now = Date.now();
  return {
    ok: true,
    service: 'tactalab-api',
    nodeVersion: process.version,
    uptimeSeconds: Math.floor(process.uptime()),
    storageMode: options.storageMode === 'postgres' ? 'postgres' : 'json-file',
    environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
    counts: {
      users: listUsers(db).length,
      activeSessions: countActiveSessions(db, now),
      schools: countSchools(db),
      organizations: listOf(db?.organizations).length,
      lessons: listOf(db?.lessons).length,
      students: listOf(db?.students).length,
      auditLogs: listOf(db?.auditLogs).length,
    },
    securityStatus: {
      serverSessions: true,
      csrfProtection: true,
      rateLimiting: true,
      tenantIsolation: true,
    },
    generatedAt: new Date(now).toISOString(),
  };
}

export function getTactaTeam(db, actor) {
  requireDeveloper(actor);
  const developers = listDevelopers(db)
    .map((user) => safeDeveloper(db, user))
    .sort((a, b) => {
      const aTime = typeof a.createdAt === 'number' ? a.createdAt : Date.parse(a.createdAt) || 0;
      const bTime = typeof b.createdAt === 'number' ? b.createdAt : Date.parse(b.createdAt) || 0;
      return aTime - bTime;
    });
  return {
    ok: true,
    viewer: {
      id: actor.id,
      developerRole: developerRoleOf(actor),
    },
    developers,
    maxAccounts: MAX_DEVELOPER_ACCOUNTS,
    remainingSlots: Math.max(0, MAX_DEVELOPER_ACCOUNTS - developers.length),
  };
}

export function provisionDeveloper(db, actor, input = {}, options = {}) {
  requirePlatformAdmin(actor);

  const existing = listDevelopers(db);
  if (existing.length >= MAX_DEVELOPER_ACCOUNTS) {
    return {
      ok: false,
      status: 409,
      error: 'developer-limit-reached',
      message: `The maximum of ${MAX_DEVELOPER_ACCOUNTS} developer accounts has been reached.`,
    };
  }

  const name = cleanString(input.name, 120);
  const email = cleanString(input.email, 160).toLowerCase();
  if (!name) {
    return { ok: false, status: 400, error: 'invalid-name', message: 'A full name is required.' };
  }
  if (!email) {
    return { ok: false, status: 400, error: 'invalid-email', message: 'A valid email is required.' };
  }

  const rawRole = input.developerRole;
  const developerRole =
    rawRole == null || String(rawRole).trim() === ''
      ? 'frontend_eng'
      : String(rawRole).trim();
  if (!DEVELOPER_ROLE_SET.has(developerRole)) {
    return {
      ok: false,
      status: 400,
      error: 'invalid-developer-role',
      message: `developerRole must be one of: ${DEVELOPER_ROLES.join(', ')}.`,
    };
  }

  const result = createProvisionedUser(
    db,
    {
      name,
      email,
      username: input.username,
      avatar: input.avatar,
      role: 'developer',
      portal: 'tacta',
      developerRole,
      developerTitle: DEVELOPER_ROLE_LABELS[developerRole] ?? null,
      developerDomain: DEVELOPER_ROLE_DOMAINS[developerRole] ?? null,
      capabilities: developerRole === PLATFORM_ADMIN_ROLE ? ['platform_admin'] : [],
    },
    {
      actorId: actor.id,
      actorName: actor.name,
      ip: options.ip ?? null,
    },
  );
  if (!result.ok) return result;

  const created = listUsers(db).find((user) => user.id === result.user.id) ?? result.user;
  const count = listDevelopers(db).length;
  return {
    ok: true,
    status: result.status || 201,
    developer: safeDeveloper(db, created),
    activationToken: result.activationToken,
    expiresAt: result.expiresAt,
    maxAccounts: MAX_DEVELOPER_ACCOUNTS,
    remainingSlots: Math.max(0, MAX_DEVELOPER_ACCOUNTS - count),
  };
}

export function updateDeveloper(db, actor, input = {}, options = {}) {
  requirePlatformAdmin(actor);

  const targetId = cleanString(input.developerId ?? input.userId ?? input.id, 160);
  if (!targetId) {
    return { ok: false, status: 400, error: 'invalid-developer', message: 'A developer id is required.' };
  }
  const developers = listDevelopers(db);
  const target = developers.find((user) => String(user.id) === targetId);
  if (!target) {
    return { ok: false, status: 404, error: 'developer-not-found', message: 'Developer account not found.' };
  }

  const next = {};
  if (input.developerRole !== undefined && input.developerRole !== null) {
    const role = String(input.developerRole).trim();
    if (!DEVELOPER_ROLE_SET.has(role)) {
      return {
        ok: false,
        status: 400,
        error: 'invalid-developer-role',
        message: `developerRole must be one of: ${DEVELOPER_ROLES.join(', ')}.`,
      };
    }
    next.developerRole = role;
  }
  if (input.status !== undefined && input.status !== null) {
    const status = String(input.status).trim();
    if (!DEVELOPER_STATUSES.has(status)) {
      return {
        ok: false,
        status: 400,
        error: 'invalid-status',
        message: 'status must be active or suspended.',
      };
    }
    next.status = status;
  }
  const hasRoleChange = next.developerRole !== undefined;
  const hasStatusChange = next.status !== undefined;
  if (!hasRoleChange && !hasStatusChange) {
    return { ok: false, status: 400, error: 'no-changes', message: 'No developer changes were provided.' };
  }

  const isSelf = String(target.id) === String(actor.id);
  const currentRole = developerRoleOf(target);
  const currentStatus = target.status ?? 'active';

  if (isSelf && next.status === 'suspended') {
    return {
      ok: false,
      status: 400,
      error: 'cannot-suspend-self',
      message: 'A platform administrator cannot suspend their own account.',
    };
  }

  const finalRole = hasRoleChange ? next.developerRole : currentRole;
  const finalStatus = hasStatusChange ? next.status : currentStatus;
  const losesActiveAdmin =
    currentRole === PLATFORM_ADMIN_ROLE &&
    currentStatus === 'active' &&
    (finalRole !== PLATFORM_ADMIN_ROLE || finalStatus !== 'active');
  if (losesActiveAdmin) {
    const otherActiveAdmins = developers.filter((user) => {
      if (String(user.id) === String(target.id)) return false;
      if ((user.status ?? 'active') !== 'active') return false;
      return developerRoleOf(user) === PLATFORM_ADMIN_ROLE;
    });
    if (otherActiveAdmins.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'last-platform-admin',
        message: 'At least one active platform administrator is required.',
      };
    }
  }

  const now = Date.now();
  if (hasRoleChange) {
    target.developerRole = next.developerRole;
    target.developerTitle = DEVELOPER_ROLE_LABELS[next.developerRole] ?? null;
    target.developerDomain = DEVELOPER_ROLE_DOMAINS[next.developerRole] ?? null;
    if (target.developerRole === PLATFORM_ADMIN_ROLE) {
      if (!Array.isArray(target.capabilities)) target.capabilities = [];
      if (!target.capabilities.includes('platform_admin')) {
        target.capabilities.push('platform_admin');
      }
    } else if (Array.isArray(target.capabilities)) {
      target.capabilities = target.capabilities.filter((cap) => cap !== 'platform_admin');
    }
  }
  if (hasStatusChange) {
    target.status = next.status;
    if (next.status === 'suspended') {
      const revokedAt = new Date(now).toISOString();
      for (const session of listOf(db?.sessions)) {
        if (session && String(session.userId) === String(target.id) && !session.revokedAt) {
          session.revokedAt = revokedAt;
        }
      }
    }
  }
  target.updatedAt = now;

  return {
    ok: true,
    status: 200,
    developer: safeDeveloper(db, target),
  };
}

export function listPendingDevelopers(db) {
  return listUsers(db)
    .filter((user) => user && user.role === 'developer' && user.status === 'pending_individual_setup')
    .map((user) => ({ id: user.id, name: user.name ?? '', email: user.email ?? '' }));
}

export function setupDeveloperPassword(db, input = {}, options = {}) {
  const identifier = input.developerId ?? input.id ?? input.email ?? input.name ?? input.identifier;
  let user = null;
  if (input.developerId || input.id) {
    user = findUserById(db, input.developerId ?? input.id);
  }
  if (!user && identifier) {
    user = findUserByIdentifier(db, identifier);
  }
  if (!user || user.role !== 'developer') {
    return { ok: false, status: 400, error: 'invalid-activation-request', message: 'Invalid or expired activation request.' };
  }
  if (user.status !== 'pending_individual_setup') {
    return { ok: false, status: 409, error: 'already-activated', message: 'This account has already been activated.' };
  }
  const password = input.password ?? input.newPassword ?? input.new_password;
  const priorEmail = user.email;
  const rawEmail = input.email ?? input.realEmail ?? input.real_email;
  let hashed;
  try {
    hashed = hashPassword(password);
  } catch {
    return { ok: false, status: 400, error: 'password-too-short', message: 'Password must be at least 8 characters.' };
  }
  const now = Date.now();
  if (rawEmail != null && String(rawEmail).trim() !== '') {
    const normalizedEmail = String(rawEmail).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return { ok: false, status: 400, error: 'invalid-email', message: 'A valid email address is required.' };
    }
    const existing = findUserByIdentifier(db, normalizedEmail);
    if (existing && String(existing.id) !== String(user.id)) {
      return { ok: false, status: 409, error: 'email-already-used', message: 'That email address is already used by another account.' };
    }
    if (!Array.isArray(user.aliases)) user.aliases = [];
    const priorAliases = [...user.aliases];
    if (user.email && String(user.email).trim().toLowerCase() !== normalizedEmail && !priorAliases.includes(user.email)) {
      priorAliases.push(user.email);
    }
    if (user.name && !priorAliases.includes(user.name)) priorAliases.push(user.name);
    user.aliases = Array.from(new Set(priorAliases));
    user.email = normalizedEmail;
  }
  user.passwordHash = hashed.hash;
  user.passwordSalt = hashed.salt;
  user.passwordAlgorithm = hashed.algorithm;
  user.status = 'active';
  user.updatedAt = now;
  clearRateLimitsForIdentifier(priorEmail);
  clearRateLimitsForIdentifier(user.email);
  clearRateLimitsForIdentifier(user.name);
  const rateLimiter = options.rateLimiter;
  if (rateLimiter && typeof rateLimiter.clearRateLimitsForIdentifier === 'function') {
    rateLimiter.clearRateLimitsForIdentifier(priorEmail);
    rateLimiter.clearRateLimitsForIdentifier(user.email);
    rateLimiter.clearRateLimitsForIdentifier(user.name);
  }
  // ensure auth collections for audit
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.push({
    id: randomId('audit'),
    action: 'TACTA_DEVELOPER_ACTIVATED',
    actorId: user.id,
    actorName: user.name ?? null,
    role: user.role ?? null,
    entityType: 'user',
    entityId: user.id,
    detail: 'Individual developer password set',
    ip: options.ip ?? null,
    portal: 'tacta',
    at: now,
  });
  return { ok: true, status: 200, developer: { id: user.id, name: user.name, email: user.email, developerRole: user.developerRole, status: user.status } };
}

export function listSchools(db, actor) {
  requirePlatformAdmin(actor);
  if (!Array.isArray(db.schools)) db.schools = Array.isArray(db.schools) ? db.schools : [];
  if (!db.schools) db.schools = [];
  if (typeof db.schools === 'object' && !Array.isArray(db.schools)) {
    db.schools = Object.values(db.schools).filter(Boolean);
  }
  return { ok: true, schools: db.schools };
}

export function createSchool(db, actor, input = {}, options = {}) {
  requirePlatformAdmin(actor);
  const name = cleanString(input.name, 160);
  if (!name) return { ok: false, status: 400, error: 'invalid-name', message: 'School name is required.' };
  if (!Array.isArray(db.schools)) {
    db.schools = db.schools && typeof db.schools === 'object' ? Object.values(db.schools).filter(Boolean) : [];
  }
  const school = {
    id: cleanString(input.id, 120) || randomId('school'),
    name,
    province: cleanString(input.province, 120),
    district: cleanString(input.district, 120),
    sector: cleanString(input.sector, 120),
    schoolCode: cleanString(input.schoolCode ?? input.school_code, 120),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  db.schools.push(school);

  let director = null;
  let activationToken = null;
  let expiresAt = null;
  const directorEmail = cleanString(input.directorEmail ?? input.director?.email, 160).toLowerCase();
  if (directorEmail) {
    const directorName = cleanString(input.directorName ?? input.director?.name, 120) || 'School Director';
    const result = createProvisionedUser(
      db,
      {
        name: directorName,
        email: directorEmail,
        role: 'director',
        portal: 'school',
        schoolId: school.id,
        schoolCode: school.schoolCode || school.id,
      },
      { actorId: actor.id, actorName: actor.name, ip: options.ip ?? null },
    );
    if (result.ok) {
      director = result.user;
      activationToken = result.activationToken;
      expiresAt = result.expiresAt;
    }
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.push({
    id: randomId('audit'),
    action: 'TACTA_SCHOOL_CREATED',
    actorId: actor.id,
    actorName: actor.name ?? null,
    role: actor.role ?? null,
    entityType: 'school',
    entityId: school.id,
    detail: `Created school ${school.name}`,
    ip: options.ip ?? null,
    portal: 'tacta',
    at: Date.now(),
  });

  return { ok: true, status: 201, school, director, activationToken, expiresAt };
}

export function listOrganizations(db, actor) {
  requirePlatformAdmin(actor);
  if (!Array.isArray(db.organizations)) {
    db.organizations = db.organizations && typeof db.organizations === 'object' ? Object.values(db.organizations).filter(Boolean) : [];
  }
  return { ok: true, organizations: db.organizations };
}

export function createOrganization(db, actor, input = {}, options = {}) {
  requirePlatformAdmin(actor);
  const name = cleanString(input.name, 160);
  if (!name) return { ok: false, status: 400, error: 'invalid-name', message: 'Organization name is required.' };
  if (!Array.isArray(db.organizations)) {
    db.organizations = db.organizations && typeof db.organizations === 'object' ? Object.values(db.organizations).filter(Boolean) : [];
  }
  const org = {
    id: cleanString(input.id, 120) || randomId('org'),
    name,
    category: cleanString(input.category, 120),
    verificationStatus: input.verificationStatus === 'pending' ? 'pending' : 'verified',
    approvedProgrammes: Array.isArray(input.approvedProgrammes) ? [...input.approvedProgrammes] : [],
    linkedSchoolIds: Array.isArray(input.linkedSchoolIds) ? [...input.linkedSchoolIds] : [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  db.organizations.push(org);

  let admin = null;
  let activationToken = null;
  let expiresAt = null;
  const adminEmail = cleanString(input.adminEmail ?? input.admin?.email ?? input.orgAdminEmail, 160).toLowerCase();
  if (adminEmail) {
    const adminName = cleanString(input.adminName ?? input.admin?.name, 120) || 'Organization Admin';
    const result = createProvisionedUser(
      db,
      {
        name: adminName,
        email: adminEmail,
        role: 'org_admin',
        portal: 'organization',
        organizationId: org.id,
      },
      { actorId: actor.id, actorName: actor.name, ip: options.ip ?? null },
    );
    if (result.ok) {
      admin = result.user;
      activationToken = result.activationToken;
      expiresAt = result.expiresAt;
    }
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.push({
    id: randomId('audit'),
    action: 'TACTA_ORG_CREATED',
    actorId: actor.id,
    actorName: actor.name ?? null,
    role: actor.role ?? null,
    entityType: 'organization',
    entityId: org.id,
    detail: `Created organization ${org.name}`,
    ip: options.ip ?? null,
    portal: 'tacta',
    at: Date.now(),
  });

  return { ok: true, status: 201, organization: org, admin, activationToken, expiresAt };
}

const REDACT_PATTERNS = [
  /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /tactalab_session=[^;\s]+/gi,
  /(?:password|passwd|secret|token|api[_-]?key|authorization)\s*[:=]\s*\S+/gi,
];

function redactText(value, max = 240) {
  let text = cleanString(value, 600);
  for (const pattern of REDACT_PATTERNS) {
    text = text.replace(pattern, '[redacted]');
  }
  return text.slice(0, max);
}

function deriveAuditStatus(entry) {
  if (entry && typeof entry.status === 'string' && entry.status.trim() !== '') {
    return cleanString(entry.status, 40);
  }
  const detail = typeof entry?.detail === 'string' ? entry.detail : '';
  if (/^denied/i.test(detail)) return 'denied';
  if (/failed|invalid/i.test(entry?.action ?? '')) return 'failed';
  return 'recorded';
}

/** Most recent redacted audit entries, newest first, at most 100. */
export function getTactaAuditLogs(db, actor) {
  requireDeveloper(actor);
  const entries = listOf(db?.auditLogs)
    .filter((entry) => entry && typeof entry === 'object')
    .slice()
    .sort((a, b) => {
      const aAt = typeof a.at === 'number' ? a.at : Date.parse(a.at) || 0;
      const bAt = typeof b.at === 'number' ? b.at : Date.parse(b.at) || 0;
      return bAt - aAt;
    })
    .slice(0, MIN_REDACTED_AUDIT_LIMIT)
    .map((entry) => ({
      id: entry.id ?? null,
      action: cleanString(entry.action, 120),
      actorId: entry.actorId ?? null,
      actorName: entry.actorName == null ? null : cleanString(entry.actorName, 120),
      role: entry.role ?? null,
      portal: entry.portal ?? null,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId == null ? null : cleanString(entry.entityId, 160),
      detail: entry.detail == null ? null : redactText(entry.detail),
      status: deriveAuditStatus(entry),
      at: entry.at ?? null,
    }));
  return {
    ok: true,
    count: entries.length,
    limit: MIN_REDACTED_AUDIT_LIMIT,
    logs: entries,
  };
}

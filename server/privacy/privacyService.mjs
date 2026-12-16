import { AuthorizationError } from '../auth/authorize.mjs';
import { listUsers, toSafeUser } from '../auth/authService.mjs';

const ADMIN_ROLES = new Set(['director', 'sneco']);

function listOf(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection.filter(Boolean);
  if (typeof collection === 'object') return Object.values(collection).filter(Boolean);
  return [];
}

function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

function findUser(db, id) {
  if (!id) return null;
  return listUsers(db).find((user) => user && sameId(user.id, id)) ?? null;
}

function isPlatformAdmin(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.platformAdmin === true || user.isPlatformAdmin === true) return true;
  if (user.developerRole === 'platform_admin') return true;
  if (Array.isArray(user.capabilities)) {
    return user.capabilities.some((cap) => {
      const value = String(cap ?? '').toLowerCase();
      return value === 'platform-admin' || value === 'platform_admin' || value === 'platform:admin';
    });
  }
  return false;
}

function recordAudit(db, entry) {
  if (!db || typeof db !== 'object') return null;
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = listOf(db.auditLogs);
  }
  const item = {
    id: `audit-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`,
    action: entry.action,
    actorId: entry.actorId ?? null,
    actorName: entry.actorName ?? null,
    role: entry.role ?? null,
    entityType: entry.entityType ?? 'user',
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

function canCorrect(actor, target) {
  if (!actor || !target) return false;
  if (sameId(actor.id, target.id)) return true;
  if (ADMIN_ROLES.has(actor.role)) {
    if (actor.schoolId == null || target.schoolId == null) return false;
    return String(actor.schoolId) === String(target.schoolId);
  }
  return false;
}

function validateEmail(value) {
  const normalized = normalizeEmail(value);
  if (!normalized) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
  return normalized;
}

export function correctUserProfile(db, actor, input = {}) {
  if (!db || typeof db !== 'object') throw new Error('invalid-database');
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }

  const targetUserId = String(input.targetUserId ?? input.targetUserId ?? '').trim();
  if (!targetUserId) {
    return { ok: false, status: 400, error: 'invalid-target', message: 'targetUserId is required.' };
  }
  const target = findUser(db, targetUserId);
  if (!target) {
    return { ok: false, status: 404, error: 'user-not-found', message: 'User not found.' };
  }
  if (!canCorrect(actor, target)) {
    throw new AuthorizationError(403, 'forbidden', 'Cannot correct this user profile');
  }

  const updates = {};
  if (input.name !== undefined) {
    const name = String(input.name ?? '').trim();
    if (!name) {
      return { ok: false, status: 400, error: 'invalid-name', message: 'Name cannot be empty.' };
    }
    updates.name = name;
  }
  if (input.email !== undefined) {
    const normalized = validateEmail(input.email);
    if (!normalized) {
      return { ok: false, status: 400, error: 'invalid-email', message: 'A valid email is required.' };
    }
    const duplicate = listUsers(db).some(
      (user) => user && !sameId(user.id, target.id) && normalizeEmail(user.email) === normalized,
    );
    if (duplicate) {
      return { ok: false, status: 409, error: 'email-already-in-use', message: 'Email is already in use.' };
    }
    updates.email = normalized;
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'name')) target.name = updates.name;
  if (Object.prototype.hasOwnProperty.call(updates, 'email')) target.email = updates.email;
  target.updatedAt = Date.now();

  recordAudit(db, {
    action: 'PRIVACY_DATA_CORRECTED',
    actorId: actor.id ?? null,
    actorName: null,
    role: actor.role ?? null,
    entityType: 'user',
    entityId: target.id,
    detail: `Corrected profile ${target.id}`,
    ip: input.ip ?? null,
    portal: actor.portal ?? null,
    at: Date.now(),
  });

  return { ok: true, status: 200, user: toSafeUser(target) };
}

export function eraseOrAnonymizeUser(db, actor, input = {}) {
  if (!db || typeof db !== 'object') throw new Error('invalid-database');
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }

  const targetUserId = String(input.targetUserId ?? '').trim();
  if (!targetUserId) {
    return { ok: false, status: 400, error: 'invalid-target', message: 'targetUserId is required.' };
  }
  const target = findUser(db, targetUserId);
  if (!target) {
    return { ok: false, status: 404, error: 'user-not-found', message: 'User not found.' };
  }

  const self = sameId(actor.id, target.id);
  const sameSchool =
    ADMIN_ROLES.has(actor.role) &&
    actor.schoolId != null &&
    target.schoolId != null &&
    String(actor.schoolId) === String(target.schoolId);
  if (!self && !sameSchool) {
    throw new AuthorizationError(403, 'forbidden', 'Cannot erase this user');
  }

  // Prevent erasure of the last active developer platform_admin.
  if (target.role === 'developer' && isPlatformAdmin(target) && (target.status ?? 'active') === 'active') {
    const otherActiveAdmins = listUsers(db).filter((user) => {
      if (!user || sameId(user.id, target.id)) return false;
      if (user.role !== 'developer') return false;
      if ((user.status ?? 'active') !== 'active') return false;
      return isPlatformAdmin(user);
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

  const linkedStudentIds = Array.isArray(target.linkedStudentIds)
    ? [...target.linkedStudentIds]
    : [];
  if (target.studentId) linkedStudentIds.push(target.studentId);

  // Scrub personal identifiers.
  target.name = '[Erased User]';
  target.email = `erased-${target.id}@redacted.local`;
  target.passwordHash = null;
  target.passwordSalt = null;
  target.passwordAlgorithm = null;
  target.linkedStudentIds = [];
  if (Array.isArray(target.childIds)) target.childIds = [];
  target.status = 'erased';
  target.updatedAt = Date.now();

  // Revoke all active sessions.
  const revokedAt = new Date().toISOString();
  let revokedSessions = 0;
  const sessions = Array.isArray(db.sessions) ? db.sessions : [];
  for (const session of sessions) {
    if (session && sameId(session.userId, target.id) && !session.revokedAt) {
      session.revokedAt = revokedAt;
      revokedSessions += 1;
    }
  }

  // Scrub matching student PII while preserving anonymized aggregate counts.
  const students = db.students;
  const studentCollection = students && typeof students === 'object' ? students : null;
  if (studentCollection) {
    const ids = new Set(linkedStudentIds.map(String));
    const scrub = (student) => {
      if (!student) return;
      student.name = '[Erased Student]';
      if (Object.prototype.hasOwnProperty.call(student, 'birthDate')) student.birthDate = null;
      if (Object.prototype.hasOwnProperty.call(student, 'consentReceiptId')) student.consentReceiptId = null;
      if (Object.prototype.hasOwnProperty.call(student, 'email')) student.email = null;
      student.updatedAt = Date.now();
    };
    if (Array.isArray(studentCollection)) {
      for (const student of studentCollection) {
        if (student && ids.has(String(student.id))) scrub(student);
      }
    } else {
      for (const key of Object.keys(studentCollection)) {
        const student = studentCollection[key];
        if (student && ids.has(String(student.id ?? key))) scrub(student);
      }
    }
  }

  recordAudit(db, {
    action: 'PRIVACY_ERASURE_COMPLETED',
    actorId: actor.id ?? null,
    actorName: null,
    role: actor.role ?? null,
    entityType: 'user',
    entityId: target.id,
    detail: `Erased user ${target.id}`,
    ip: input.ip ?? null,
    portal: actor.portal ?? null,
    at: Date.now(),
  });

  return { ok: true, status: 200, user: toSafeUser(target), revokedSessions };
}

/**
 * Server-side Role-Based Access Control (RBAC) and tenant isolation guards.
 *
 * Every guard trusts the server-authenticated user over any client-supplied ID.
 */

export class AuthorizationError extends Error {
  constructor(status, code, message) {
    super(message || code || 'authorization-error');
    this.name = 'AuthorizationError';
    this.status = status;
    this.statusCode = status;
    this.code = code || 'authorization-error';
    this.error = this.code;
  }
}

/** Role allow-lists for each permission. */
export const PERMISSIONS = Object.freeze({
  'db:export': Object.freeze(['director', 'developer', 'sneco']),
  'db:backup': Object.freeze(['director', 'developer', 'sneco']),
  'users:provision_school': Object.freeze(['director', 'sneco']),
  'users:provision_org': Object.freeze(['org_admin']),
  'users:provision_platform': Object.freeze(['developer']),
  'lessons:write': Object.freeze(['teacher', 'director', 'sneco']),
  'students:write': Object.freeze(['teacher', 'director', 'sneco']),
  'progress:write': Object.freeze(['student', 'teacher', 'director', 'sneco']),
});

const SCHOOL_STAFF_ROLES = new Set(['teacher', 'director', 'sneco']);

function hasPlatformAdminCapability(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.platformAdmin === true || user.isPlatformAdmin === true) return true;
  if (Array.isArray(user.capabilities)) {
    return user.capabilities.some((cap) => {
      const value = String(cap ?? '').toLowerCase();
      return (
        value === 'platform-admin' ||
        value === 'platform_admin' ||
        value === 'platform:admin' ||
        value === 'platform_admin_capability'
      );
    });
  }
  return false;
}

export function hasPermission(user, permission) {
  if (!user || typeof user !== 'object' || !user.role) return false;
  const allowedRoles = PERMISSIONS[permission];
  if (!allowedRoles) return false;
  if (!allowedRoles.includes(user.role)) return false;
  if (permission === 'users:provision_platform') {
    return hasPlatformAdminCapability(user);
  }
  return true;
}

/**
 * School scope guard. A school-scoped user can only touch their own school.
 * `developer` is a platform role and is not bound to a school.
 */
export function assertSchoolAccess(user, targetSchoolId) {
  if (!user || typeof user !== 'object') {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (user.role === 'developer') return true;
  const userSchool = user.schoolId == null ? null : String(user.schoolId);
  const target = targetSchoolId == null ? null : String(targetSchoolId);
  if (!userSchool) {
    throw new AuthorizationError(403, 'school-scope-required', 'A school scope is required');
  }
  if (!target || userSchool !== target) {
    throw new AuthorizationError(403, 'school-access-denied', 'Cannot access another school');
  }
  return true;
}

/**
 * Organization scope guard. An organization user can only touch their own org.
 * `developer` is a platform role and is not bound to an organization.
 */
export function assertOrganizationAccess(user, targetOrgId) {
  if (!user || typeof user !== 'object') {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (user.role === 'developer') return true;
  const userOrg = user.organizationId == null ? null : String(user.organizationId);
  const target = targetOrgId == null ? null : String(targetOrgId);
  if (!userOrg || !target || userOrg !== target) {
    throw new AuthorizationError(403, 'organization-access-denied', 'Cannot access another organization');
  }
  return true;
}

/**
 * Parent-child guard. Requires `role === 'parent'` and an approved link
 * either on `user.linkedStudentIds` (or legacy `childIds`) or in
 * `db.parentChildLinks`.
 */
export function assertParentChildAccess(user, targetStudentId, db) {
  if (!user || typeof user !== 'object') {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (user.role !== 'parent') {
    throw new AuthorizationError(403, 'parent-access-denied', 'Parent access required');
  }
  const target = targetStudentId == null ? '' : String(targetStudentId);
  if (!target) {
    throw new AuthorizationError(403, 'parent-child-access-denied', 'Student is not linked to this parent');
  }
  const linked = Array.isArray(user.linkedStudentIds) ? user.linkedStudentIds.map(String) : [];
  const childIds = Array.isArray(user.childIds) ? user.childIds.map(String) : [];
  if (linked.includes(target) || childIds.includes(target)) return true;

  const rawLinks = db?.parentChildLinks;
  const links = Array.isArray(rawLinks)
    ? rawLinks
    : rawLinks && typeof rawLinks === 'object'
      ? Object.values(rawLinks)
      : [];
  for (const link of links) {
    if (!link || typeof link !== 'object') continue;
    const parentId = link.parentId ?? link.parentUserId ?? link.userId ?? link.guardianId;
    const studentId = link.studentId ?? link.childId ?? link.studentUserId;
    if (String(parentId ?? '') !== String(user.id ?? '')) continue;
    if (String(studentId ?? '') !== target) continue;
    const status = link.status ?? null;
    const approved =
      link.approved === true ||
      link.active === true ||
      status == null ||
      status === 'approved' ||
      status === 'active';
    if (approved) return true;
  }
  throw new AuthorizationError(403, 'parent-child-access-denied', 'Student is not linked to this parent');
}

const SENSITIVE_SYNC_COLLECTIONS = new Set([
  'user',
  'users',
  'session',
  'sessions',
  'authtoken',
  'authtokens',
  'audit',
  'auditlog',
  'auditlogs',
  'organization',
  'organizations',
  'parentchildlink',
  'parentchildlinks',
]);

const SYNC_COLLECTION_MAP = Object.freeze({
  lesson: 'lessons',
  lessons: 'lessons',
  student: 'students',
  students: 'students',
  progress: 'progress',
  outbox: 'outbox',
  media: 'media',
  languagepack: 'languagePacks',
  languagepacks: 'languagePacks',
  feedback: 'feedback',
});

function normalizeKey(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, '');
}

export function isSensitiveSyncEntity(entity) {
  return SENSITIVE_SYNC_COLLECTIONS.has(normalizeKey(entity));
}

export function isSensitiveSyncCollection(collection) {
  return SENSITIVE_SYNC_COLLECTIONS.has(normalizeKey(collection));
}

function lookupRecord(collection, id) {
  if (!collection || id == null) return null;
  if (Array.isArray(collection)) {
    return collection.find((item) => item && String(item.id) === String(id)) ?? null;
  }
  if (typeof collection === 'object') {
    return collection[String(id)] ?? null;
  }
  return null;
}

function applySchoolScope(user, payload, { requireSchool = true } = {}) {
  if (user.role === 'developer') return;
  const userSchool = user.schoolId == null ? null : String(user.schoolId);
  if (!userSchool) {
    if (requireSchool) {
      throw new AuthorizationError(403, 'school-scope-required', 'A school scope is required');
    }
    return;
  }
  if (payload.schoolId != null && String(payload.schoolId) !== userSchool) {
    throw new AuthorizationError(403, 'school-access-denied', 'Cannot write to another school');
  }
  payload.schoolId = user.schoolId;
}

function enforceProgressAccess(user, payload, db) {
  if (!hasPermission(user, 'progress:write')) {
    throw new AuthorizationError(403, 'forbidden', 'Role cannot write progress');
  }
  if (user.role === 'student') {
    const hasStudentIdentity = payload.studentId != null && user.studentId != null;
    const studentMatches = hasStudentIdentity && String(payload.studentId) === String(user.studentId);
    const userMatches = payload.userId != null && String(payload.userId) === String(user.id ?? '');
    if (payload.studentId != null && !studentMatches) {
      throw new AuthorizationError(403, 'cross-student-access-denied', 'Cannot write another student\'s progress');
    }
    if (payload.userId != null && !userMatches) {
      throw new AuthorizationError(403, 'cross-student-access-denied', 'Cannot write another student\'s progress');
    }
    if (!studentMatches && !userMatches) {
      throw new AuthorizationError(403, 'cross-student-access-denied', 'Progress record is not owned by this student');
    }
    applySchoolScope(user, payload, { requireSchool: false });
    return;
  }
  // School staff: progress must stay inside their school.
  applySchoolScope(user, payload, { requireSchool: true });
  if (payload.studentId != null) {
    const student = lookupRecord(db?.students, payload.studentId);
    if (
      student &&
      student.schoolId != null &&
      String(student.schoolId) !== String(user.schoolId ?? '')
    ) {
      throw new AuthorizationError(403, 'school-access-denied', 'Cannot write progress for another school\'s student');
    }
  }
}

/**
 * Validates and scopes every item of a `/api/sync` payload.
 *
 * - Blocks server-only collections with 403.
 * - Enforces role + school ownership per collection.
 * - Stamps the server-verified `schoolId` onto the returned payload copies.
 *
 * Returns the scoped items array, or throws an `AuthorizationError`.
 */
export function validateAndScopeSyncItems(user, items, db) {
  if (!user || typeof user !== 'object' || !user.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  const list = Array.isArray(items) ? items : [];
  const scopedItems = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const entityKey = normalizeKey(item.entity);
    if (!entityKey) continue;

    if (SENSITIVE_SYNC_COLLECTIONS.has(entityKey)) {
      throw new AuthorizationError(403, 'sync-collection-forbidden', `Sync writes to ${item.entity} are forbidden`);
    }
    const collection = SYNC_COLLECTION_MAP[entityKey];
    if (!collection) {
      throw new AuthorizationError(403, 'sync-collection-forbidden', `Sync writes to ${item.entity} are forbidden`);
    }
    if (!item.payload || typeof item.payload !== 'object') continue;

    const payload = { ...item.payload };

    if (collection === 'lessons') {
      if (!hasPermission(user, 'lessons:write')) {
        throw new AuthorizationError(403, 'forbidden', 'Role cannot write lessons');
      }
      applySchoolScope(user, payload, { requireSchool: true });
    } else if (collection === 'students') {
      if (!hasPermission(user, 'students:write')) {
        throw new AuthorizationError(403, 'forbidden', 'Role cannot write students');
      }
      applySchoolScope(user, payload, { requireSchool: true });
    } else if (collection === 'progress') {
      enforceProgressAccess(user, payload, db);
    } else if (collection === 'languagePacks') {
      if (!SCHOOL_STAFF_ROLES.has(user.role)) {
        throw new AuthorizationError(403, 'forbidden', 'Role cannot write language packs');
      }
      applySchoolScope(user, payload, { requireSchool: true });
    } else if (collection === 'media') {
      if (!SCHOOL_STAFF_ROLES.has(user.role) && user.role !== 'student') {
        throw new AuthorizationError(403, 'forbidden', 'Role cannot write media');
      }
      applySchoolScope(user, payload, { requireSchool: SCHOOL_STAFF_ROLES.has(user.role) });
    } else if (collection === 'feedback' || collection === 'outbox') {
      applySchoolScope(user, payload, { requireSchool: false });
    }

    scopedItems.push({ ...item, payload });
  }

  return scopedItems;
}

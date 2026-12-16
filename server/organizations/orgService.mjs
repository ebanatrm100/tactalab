/**
 * Education Organization Registry & Reporting Service.
 *
 * Organization scope always resolves from the authenticated server session.
 * Reports aggregate strictly across the organization's linked schools and
 * suppress small learner counts (< 5) to prevent re-identification.
 */
import { AuthorizationError, assertOrganizationAccess } from '../auth/authorize.mjs';
import { createProvisionedUser, listUsers, toSafeUser } from '../auth/authService.mjs';

export const ORGANIZATION_CATEGORIES = Object.freeze([
  'national_institution',
  'inclusive_education_org',
  'disability_org',
  'development_partner',
  'research_partner',
  'implementation_partner',
]);

export const ORGANIZATION_ROLES = Object.freeze(['org_admin', 'org_member']);

export const ACCESSIBLE_FORMATS = Object.freeze([
  'Braille',
  'Audio',
  'Captions',
  'Easy-Read',
  'Tactile',
]);

/** Counts from 1 to MIN_CELL_SIZE - 1 are suppressed for privacy. */
export const MIN_CELL_SIZE = 5;

const ORG_ROLE_SET = new Set(ORGANIZATION_ROLES);
const ORG_ADMIN_ROLE = 'org_admin';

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

function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

function cleanString(value, max = 120) {
  return String(value ?? '').trim().slice(0, max);
}

function normalizeIdList(values) {
  const ids = [];
  for (const value of Array.isArray(values) ? values : []) {
    const id = cleanString(value, 160);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function requireOrgUser(actor) {
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (!ORG_ROLE_SET.has(actor.role)) {
    throw new AuthorizationError(403, 'forbidden', 'Organization workspace access requires an organization role');
  }
  const organizationId = actor.organizationId == null ? '' : String(actor.organizationId).trim();
  if (!organizationId) {
    throw new AuthorizationError(403, 'organization-scope-required', 'An organization scope is required');
  }
  return organizationId;
}

function findOrganization(db, organizationId) {
  return (
    listOf(db?.organizations).find((org) => org && sameId(org.id, organizationId)) ?? null
  );
}

function resolveVerifiedOrganization(db, actor) {
  const organizationId = requireOrgUser(actor);
  const org = findOrganization(db, organizationId);
  if (!org) {
    throw new AuthorizationError(403, 'organization-not-found', 'Organization not found');
  }
  if (org.verificationStatus !== 'verified') {
    throw new AuthorizationError(
      403,
      'organization-not-verified',
      'Organization is not verified',
    );
  }
  return org;
}

function resolveVerifiedAdminOrganization(db, actor) {
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (actor.role !== ORG_ADMIN_ROLE) {
    throw new AuthorizationError(403, 'forbidden', 'Organization administrator access required');
  }
  return resolveVerifiedOrganization(db, actor);
}

function safeOrganization(org) {
  return {
    id: org.id,
    name: org.name ?? '',
    category: org.category ?? null,
    verificationStatus: org.verificationStatus ?? 'pending',
    approvedProgrammes: normalizeIdList(org.approvedProgrammes),
    linkedSchoolIds: normalizeIdList(org.linkedSchoolIds),
    createdAt: org.createdAt ?? null,
  };
}

/** Wraps a count in a privacy-safe cell. Non-zero counts below 5 are masked. */
export function suppressCell(count) {
  const numeric = Number.isFinite(Number(count)) ? Math.max(0, Math.trunc(Number(count))) : 0;
  if (numeric > 0 && numeric < MIN_CELL_SIZE) {
    return { count: null, suppressed: true, displayValue: `< ${MIN_CELL_SIZE}` };
  }
  return { count: numeric, suppressed: false, displayValue: String(numeric) };
}

function normalizeFormatName(value) {
  const key = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, '');
  if (key === 'braille') return 'Braille';
  if (key === 'audio') return 'Audio';
  if (key === 'captions' || key === 'caption') return 'Captions';
  if (key === 'easyread') return 'Easy-Read';
  if (key === 'tactile') return 'Tactile';
  return null;
}

function mediaByLesson(db) {
  const map = new Map();
  for (const clip of listOf(db?.media)) {
    if (!clip || clip.lessonId == null) continue;
    const key = String(clip.lessonId);
    const list = map.get(key) ?? [];
    list.push(clip);
    map.set(key, list);
  }
  return map;
}

function formatsForLesson(lesson, mediaMap) {
  const formats = new Set();
  const declared = Array.isArray(lesson.accessibleFormats)
    ? lesson.accessibleFormats
    : Array.isArray(lesson.formats)
      ? lesson.formats
      : [];
  for (const value of declared) {
    const normalized = normalizeFormatName(value);
    if (normalized) formats.add(normalized);
  }
  for (const clip of mediaMap.get(String(lesson.id)) ?? []) {
    if (clip.kind === 'audio' || String(clip.mimeType ?? '').startsWith('audio/')) {
      formats.add('Audio');
    }
    if (clip.kind === 'video' || String(clip.mimeType ?? '').startsWith('video/')) {
      formats.add('Captions');
    }
  }
  return formats;
}

function groupCounts(items, keyOf) {
  const counts = new Map();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export function getOrganizationOverview(db, actor) {
  const org = resolveVerifiedOrganization(db, actor);
  const linkedSchoolIds = normalizeIdList(org.linkedSchoolIds);
  const members = listUsers(db).filter(
    (user) => user && sameId(user.organizationId, org.id),
  );
  return {
    ok: true,
    organization: safeOrganization(org),
    approvedProgrammes: normalizeIdList(org.approvedProgrammes),
    linkedSchoolCount: linkedSchoolIds.length,
    memberCount: members.length,
  };
}

export function getOrganizationReport(db, actor) {
  const org = resolveVerifiedOrganization(db, actor);
  const linkedSchoolIds = normalizeIdList(org.linkedSchoolIds);
  const linkedSchoolSet = new Set(linkedSchoolIds);

  const students = listOf(db?.students).filter(
    (student) => student && linkedSchoolSet.has(String(student.schoolId ?? '')),
  );
  const linkedStudentIds = new Set(students.map((student) => String(student.id)));

  const lessons = listOf(db?.lessons).filter(
    (lesson) => lesson && linkedSchoolSet.has(String(lesson.schoolId ?? '')),
  );
  const mediaMap = mediaByLesson(db);

  const formatCounts = Object.fromEntries(ACCESSIBLE_FORMATS.map((format) => [format, 0]));
  for (const lesson of lessons) {
    const formats = formatsForLesson(lesson, mediaMap);
    for (const format of formats) {
      if (Object.prototype.hasOwnProperty.call(formatCounts, format)) {
        formatCounts[format] += 1;
      }
    }
  }

  const learnersBySchoolCounts = groupCounts(students, (student) =>
    String(student.schoolId ?? ''),
  );
  const learnersBySchool = linkedSchoolIds.map((schoolId) => ({
    schoolId,
    ...suppressCell(learnersBySchoolCounts.get(schoolId) ?? 0),
  }));

  const learnersByClassLevelCounts = groupCounts(students, (student) => {
    const label = cleanString(
      student.gradeLevel ?? student.classLevel ?? student.classId ?? '',
      60,
    );
    return label || 'Unspecified';
  });
  const learnersByClassLevel = Array.from(learnersByClassLevelCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, count]) => ({ label, ...suppressCell(count) }));

  const progressRecords = listOf(db?.progress).filter(
    (record) => record && linkedStudentIds.has(String(record.studentId ?? '')),
  );
  const completedCount = progressRecords.filter((record) => record.completed === true).length;
  const inProgressCount = progressRecords.length - completedCount;

  return {
    ok: true,
    organization: {
      id: org.id,
      name: org.name ?? '',
      verificationStatus: org.verificationStatus ?? 'verified',
    },
    generatedAt: new Date().toISOString(),
    participatingSchools: linkedSchoolIds.length,
    participatingSchoolIds: linkedSchoolIds,
    enrolledLearners: suppressCell(students.length),
    totalLessons: lessons.length,
    accessibleFormats: formatCounts,
    learnersBySchool,
    learnersByClassLevel,
    progressCompletion: {
      completed: suppressCell(completedCount),
      inProgress: suppressCell(inProgressCount),
      totalRecords: suppressCell(progressRecords.length),
    },
    privacy: {
      minimumCellSize: MIN_CELL_SIZE,
      includesPersonalData: false,
      suppressionNote:
        'Counts from 1 to 4 are shown as "< 5" to prevent learner re-identification. No learner names, learner IDs, or personal records are included.',
    },
  };
}

export function getOrganizationMembers(db, actor) {
  const org = resolveVerifiedAdminOrganization(db, actor);
  const members = listUsers(db)
    .filter((user) => user && sameId(user.organizationId, org.id))
    .map((user) => toSafeUser(user));
  return {
    ok: true,
    organizationId: org.id,
    members,
  };
}

export function provisionOrganizationMember(db, actor, input = {}, options = {}) {
  const org = resolveVerifiedAdminOrganization(db, actor);
  const requestedOrgId =
    input.organizationId == null ? '' : String(input.organizationId).trim();
  if (requestedOrgId && !sameId(requestedOrgId, org.id)) {
    assertOrganizationAccess(actor, requestedOrgId);
  }

  const requestedRole =
    input.role == null || String(input.role).trim() === ''
      ? 'org_member'
      : String(input.role).trim();
  if (requestedRole !== 'org_member' && requestedRole !== 'org_admin') {
    return {
      ok: false,
      status: 403,
      error: 'role-not-allowed',
      message: 'Organization administrators can only provision org_member or org_admin accounts.',
    };
  }

  const result = createProvisionedUser(
    db,
    {
      name: input.name,
      email: input.email,
      username: input.username,
      avatar: input.avatar,
      role: requestedRole,
      portal: 'organization',
      organizationId: org.id,
    },
    {
      actorId: actor.id,
      actorName: actor.name,
      ip: options.ip ?? null,
    },
  );
  if (!result.ok) return result;

  return {
    ok: true,
    status: result.status || 201,
    organizationId: org.id,
    member: result.user,
    activationToken: result.activationToken,
    expiresAt: result.expiresAt,
  };
}

/**
 * Parent-child verified linking and parent family workspace.
 *
 * Links are created and removed only by school administrators for their own
 * school. Parents can only read children explicitly linked to them.
 */
import crypto from 'node:crypto';
import {
  AuthorizationError,
  assertParentChildAccess,
  assertSchoolAccess,
} from '../auth/authorize.mjs';

const ADMIN_ROLES = new Set(['director', 'sneco']);

const HOME_SUPPORT_GUIDES = [
  {
    id: 'guide-reading-together',
    type: 'guide',
    title: 'Reading together at home',
    subject: 'Home support',
    summary: 'Short daily reading steps for caregivers using large text and audio.',
    formats: ['Braille', 'Audio', 'Easy-Read'],
  },
  {
    id: 'guide-study-routine',
    type: 'guide',
    title: 'A calm study routine',
    subject: 'Home support',
    summary: 'A simple 5-minute routine with breaks, praise, and repetition.',
    formats: ['Easy-Read', 'Audio'],
  },
  {
    id: 'guide-accessibility-tools',
    type: 'guide',
    title: 'Using TACTALAB accessibility tools',
    subject: 'Home support',
    summary: 'How to turn on captions, high contrast, large targets, and read-aloud.',
    formats: ['Easy-Read', 'Captions'],
  },
];

function randomId(prefix = 'pcl') {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function listOf(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection.filter(Boolean);
  if (typeof collection === 'object') return Object.values(collection).filter(Boolean);
  return [];
}

function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

function cleanString(value, max = 120) {
  return String(value ?? '').trim().slice(0, max);
}

function requireAdmin(actor) {
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (!ADMIN_ROLES.has(actor.role)) {
    throw new AuthorizationError(403, 'forbidden', 'Only school administrators can manage family links');
  }
  if (!actor.schoolId) {
    throw new AuthorizationError(403, 'school-scope-required', 'A school scope is required');
  }
  return String(actor.schoolId);
}

function requireParent(actor) {
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (actor.role !== 'parent') {
    throw new AuthorizationError(403, 'parent-access-denied', 'Parent access required');
  }
}

function findUser(db, userId) {
  if (!userId) return null;
  if (db?.users && !Array.isArray(db.users) && typeof db.users === 'object' && db.users[userId]) {
    return db.users[userId];
  }
  return listOf(db?.users).find((user) => user && sameId(user.id, userId)) ?? null;
}

function findStudent(db, studentId) {
  if (!studentId) return null;
  if (db?.students && !Array.isArray(db.students) && typeof db.students === 'object' && db.students[studentId]) {
    const direct = db.students[studentId];
    if (direct.id == null) direct.id = String(studentId);
    return direct;
  }
  return listOf(db?.students).find((student) => student && sameId(student.id, studentId)) ?? null;
}

function ensureParentLinks(db) {
  if (!db || typeof db !== 'object') throw new Error('invalid-database');
  if (!Array.isArray(db.parentChildLinks)) {
    db.parentChildLinks = listOf(db.parentChildLinks);
  }
  return db.parentChildLinks;
}

function linkedIdsOf(user) {
  const ids = [];
  for (const value of [
    ...(Array.isArray(user?.linkedStudentIds) ? user.linkedStudentIds : []),
    ...(Array.isArray(user?.childIds) ? user.childIds : []),
  ]) {
    const id = String(value ?? '').trim();
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function verifySchoolParent(actor, schoolId, parentUser) {
  if (!parentUser) {
    return { ok: false, status: 404, error: 'parent-not-found', message: 'Parent account not found.' };
  }
  if (parentUser.role !== 'parent') {
    return { ok: false, status: 400, error: 'not-a-parent', message: 'Selected account is not a parent.' };
  }
  if (parentUser.schoolId != null && !sameId(parentUser.schoolId, schoolId)) {
    // Cross-school linking is forbidden.
    assertSchoolAccess(actor, parentUser.schoolId);
  }
  return { ok: true };
}

function verifySchoolStudent(actor, schoolId, student) {
  if (!student) {
    return { ok: false, status: 404, error: 'student-not-found', message: 'Student not found.' };
  }
  if (!sameId(student.schoolId, schoolId)) {
    assertSchoolAccess(actor, student.schoolId ?? 'unknown-school');
  }
  return { ok: true };
}

export function linkParentToStudent(db, actor, input = {}) {
  const schoolId = requireAdmin(actor);
  if (input.schoolId != null) assertSchoolAccess(actor, input.schoolId);

  const parentUserId = cleanString(input.parentUserId ?? input.parentId ?? input.userId, 120);
  const studentId = cleanString(input.studentId ?? input.childId, 120);
  const relationship = cleanString(input.relationship ?? 'guardian', 60) || 'guardian';
  if (!parentUserId || !studentId) {
    return { ok: false, status: 400, error: 'invalid-input', message: 'parentUserId and studentId are required.' };
  }

  const parentUser = findUser(db, parentUserId);
  const parentCheck = verifySchoolParent(actor, schoolId, parentUser);
  if (!parentCheck.ok) return parentCheck;

  const student = findStudent(db, studentId);
  const studentCheck = verifySchoolStudent(actor, schoolId, student);
  if (!studentCheck.ok) return studentCheck;

  const now = Date.now();
  const parentLinks = ensureParentLinks(db);
  let link = parentLinks.find(
    (entry) => entry && sameId(entry.parentUserId, parentUser.id) && sameId(entry.studentId, student.id),
  );
  if (link) {
    link.schoolId = actor.schoolId;
    link.relationship = relationship;
    link.verifiedBy = actor.id;
    link.verifiedAt = now;
  } else {
    link = {
      id: randomId('pcl'),
      schoolId: actor.schoolId,
      parentUserId: String(parentUser.id),
      studentId: String(student.id),
      relationship,
      verifiedBy: actor.id,
      verifiedAt: now,
    };
    parentLinks.push(link);
  }

  const existingIds = linkedIdsOf(parentUser);
  if (!existingIds.includes(String(student.id))) existingIds.push(String(student.id));
  parentUser.linkedStudentIds = existingIds;
  parentUser.updatedAt = now;

  return {
    ok: true,
    link: {
      id: link.id,
      schoolId: link.schoolId,
      parentUserId: link.parentUserId,
      studentId: link.studentId,
      relationship: link.relationship,
      verifiedBy: link.verifiedBy,
      verifiedAt: link.verifiedAt,
    },
    parent: {
      id: parentUser.id,
      name: parentUser.name ?? '',
      email: parentUser.email ?? '',
      role: parentUser.role,
      schoolId: parentUser.schoolId ?? null,
      linkedStudentIds: [...parentUser.linkedStudentIds],
    },
    studentId: String(student.id),
  };
}

export function unlinkParentFromStudent(db, actor, input = {}) {
  const schoolId = requireAdmin(actor);
  if (input.schoolId != null) assertSchoolAccess(actor, input.schoolId);

  const parentUserId = cleanString(input.parentUserId ?? input.parentId ?? input.userId, 120);
  const studentId = cleanString(input.studentId ?? input.childId, 120);
  if (!parentUserId || !studentId) {
    return { ok: false, status: 400, error: 'invalid-input', message: 'parentUserId and studentId are required.' };
  }

  const parentUser = findUser(db, parentUserId);
  const parentCheck = verifySchoolParent(actor, schoolId, parentUser);
  if (!parentCheck.ok) return parentCheck;

  const student = findStudent(db, studentId);
  const studentCheck = verifySchoolStudent(actor, schoolId, student);
  if (!studentCheck.ok) return studentCheck;

  const parentLinks = ensureParentLinks(db);
  db.parentChildLinks = parentLinks.filter(
    (entry) => !(entry && sameId(entry.parentUserId, parentUser.id) && sameId(entry.studentId, student.id)),
  );

  const remaining = linkedIdsOf(parentUser).filter((id) => !sameId(id, student.id));
  parentUser.linkedStudentIds = remaining;
  if (Array.isArray(parentUser.childIds)) {
    parentUser.childIds = parentUser.childIds.map(String).filter((id) => !sameId(id, student.id));
  }
  parentUser.updatedAt = Date.now();

  return {
    ok: true,
    unlinked: true,
    parentUserId: String(parentUser.id),
    studentId: String(student.id),
    parent: {
      id: parentUser.id,
      name: parentUser.name ?? '',
      email: parentUser.email ?? '',
      role: parentUser.role,
      schoolId: parentUser.schoolId ?? null,
      linkedStudentIds: [...parentUser.linkedStudentIds],
    },
  };
}

function safeChild(student) {
  return {
    id: student.id,
    name: student.name ?? '',
    schoolId: student.schoolId ?? null,
    academicYear: student.academicYear ?? '',
    classId: student.classId ?? null,
    gradeLevel: student.gradeLevel ?? student.classLevel ?? '',
    classLevel: student.classLevel ?? student.gradeLevel ?? '',
    enrolmentStatus: student.enrolmentStatus ?? 'active',
    effectiveDate: student.effectiveDate ?? null,
  };
}

function linkedStudentIdsFor(db, actor) {
  const ids = linkedIdsOf(actor);
  const parentLinks = ensureParentLinks(db);
  for (const entry of parentLinks) {
    if (!entry || !sameId(entry.parentUserId ?? entry.parentId, actor.id)) continue;
    if (entry.status && !['approved', 'active'].includes(entry.status)) continue;
    if (entry.approved === false) continue;
    const id = String(entry.studentId ?? entry.childId ?? '').trim();
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function getLinkedChildrenSummary(db, actor) {
  requireParent(actor);
  const children = [];
  for (const studentId of linkedStudentIdsFor(db, actor)) {
    const student = findStudent(db, studentId);
    if (student) children.push(safeChild(student));
  }
  return { ok: true, children };
}

function accessibleFormatsFor(db, lesson) {
  const formats = new Set(['Braille', 'Easy-Read']);
  const declared = Array.isArray(lesson.accessibleFormats)
    ? lesson.accessibleFormats
    : Array.isArray(lesson.formats)
      ? lesson.formats
      : [];
  for (const value of declared) {
    const text = String(value ?? '').trim();
    if (text) formats.add(text);
  }
  for (const clip of listOf(db.media)) {
    if (!clip || !sameId(clip.lessonId, lesson.id)) continue;
    if (clip.kind === 'audio' || String(clip.mimeType ?? '').startsWith('audio/')) formats.add('Audio');
    if (clip.kind === 'video' || String(clip.mimeType ?? '').startsWith('video/')) {
      formats.add('Video');
      formats.add('Captions');
    }
  }
  return Array.from(formats);
}

function schoolUpdatesFor(db, schoolId) {
  const rawUpdates = listOf(db.schoolUpdates ?? db.announcements);
  return rawUpdates
    .filter((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      if (entry.schoolId != null && !sameId(entry.schoolId, schoolId)) return false;
      if (entry.confidential === true || entry.confidentiality === 'confidential') return false;
      if (entry.visibility === 'staff' || entry.audience === 'staff') return false;
      if (entry.approved === false) return false;
      return true;
    })
    .map((entry) => ({
      id: entry.id ?? null,
      title: entry.title ?? entry.subject ?? 'School update',
      message: entry.message ?? entry.body ?? entry.summary ?? '',
      date: entry.date ?? entry.publishedAt ?? entry.at ?? entry.createdAt ?? null,
    }));
}

export function getLinkedChildDetail(db, actor, studentId) {
  requireParent(actor);
  assertParentChildAccess(actor, studentId, db);
  const student = findStudent(db, studentId);
  if (!student) {
    return { ok: false, status: 404, error: 'student-not-found', message: 'Student not found.' };
  }

  const lessons = listOf(db.lessons);
  const lessonTitleById = new Map(lessons.map((lesson) => [String(lesson.id), lesson.title ?? '']));
  const records = listOf(db.progress).filter(
    (record) => record && sameId(record.studentId, student.id),
  );
  const completedCount = records.filter((record) => record.completed === true).length;
  const inProgressCount = records.filter((record) => record.completed !== true).length;
  const recent = [...records]
    .sort((a, b) => {
      const timeA = Number(a.lastAt ?? a.updatedAt ?? a.at ?? 0);
      const timeB = Number(b.lastAt ?? b.updatedAt ?? b.at ?? 0);
      return timeB - timeA;
    })
    .slice(0, 10)
    .map((record) => ({
      id: record.id ?? null,
      lessonId: record.lessonId ?? null,
      lessonTitle: lessonTitleById.get(String(record.lessonId)) ?? '',
      completed: record.completed === true,
      score: typeof record.score === 'number' ? record.score : 0,
      total: typeof record.total === 'number' ? record.total : 0,
      minutes: typeof record.minutes === 'number' ? record.minutes : 0,
      mode: record.mode ?? null,
      lastAt: record.lastAt ?? record.updatedAt ?? null,
    }));

  const schoolId = student.schoolId ?? null;
  const classId = student.classId ?? null;
  const assignedLessons = lessons
    .filter((lesson) => {
      if (!lesson || lesson.published === false) return false;
      if (lesson.schoolId != null && !sameId(lesson.schoolId, schoolId)) return false;
      if (lesson.classId != null && (!classId || !sameId(lesson.classId, classId))) return false;
      return true;
    })
    .map((lesson) => ({
      id: lesson.id,
      type: 'lesson',
      title: lesson.title ?? '',
      subject: lesson.subject ?? '',
      language: lesson.language ?? null,
      summary: lesson.summary ?? '',
      formats: accessibleFormatsFor(db, lesson),
    }));

  const accessibleResources = [
    ...assignedLessons,
    ...HOME_SUPPORT_GUIDES.map((guide) => ({ ...guide, formats: [...guide.formats] })),
  ];

  return {
    ok: true,
    child: safeChild(student),
    progressSummary: {
      completedLessons: completedCount,
      inProgressLessons: inProgressCount,
      totalRecords: records.length,
      recentProgress: recent,
    },
    accessibleResources,
    schoolUpdates: schoolUpdatesFor(db, schoolId),
  };
}

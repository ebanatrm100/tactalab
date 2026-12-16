/**
 * School-scoped management service for directors, SNECO officers and teachers.
 *
 * Every function trusts the server-authenticated actor and never accepts a
 * school id from the request body as authority.
 */
import crypto from 'node:crypto';
import { AuthorizationError, assertSchoolAccess } from '../auth/authorize.mjs';

const SCHOOL_ROLES = new Set(['teacher', 'director', 'sneco']);
const ADMIN_ROLES = new Set(['director', 'sneco']);
const VALID_STATUSES = new Set(['active', 'suspended']);

function randomId(prefix = 'cls') {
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

function requireActor(actor, roles) {
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (!roles.has(actor.role)) {
    throw new AuthorizationError(403, 'forbidden', 'Role cannot access this school workflow');
  }
  if (!actor.schoolId) {
    throw new AuthorizationError(403, 'school-scope-required', 'A school scope is required');
  }
  return String(actor.schoolId);
}

function ensureSchoolClasses(db) {
  if (!db || typeof db !== 'object') throw new Error('invalid-database');
  if (!Array.isArray(db.schoolClasses)) {
    db.schoolClasses = listOf(db.schoolClasses);
  }
  return db.schoolClasses;
}

function sanitizeStringList(value) {
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\n,]+/)
      : [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const text = String(item ?? '').trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    result.push(text);
  }
  return result;
}

function teacherIdsForSchool(db, schoolId) {
  return new Set(
    listOf(db.users)
      .filter((user) => user.role === 'teacher' && sameId(user.schoolId, schoolId))
      .map((user) => String(user.id)),
  );
}

function schoolClassesOf(db, schoolId) {
  return ensureSchoolClasses(db).filter((cls) => cls && sameId(cls.schoolId, schoolId));
}

function teacherCanSeeClass(cls, actor) {
  if (actor.role !== 'teacher') return true;
  const assigned = Array.isArray(cls.assignedTeacherIds) ? cls.assignedTeacherIds.map(String) : [];
  // A teacher sees classes assigned to them, plus classes no teacher has claimed yet.
  return assigned.length === 0 || assigned.includes(String(actor.id));
}

function publicClass(cls) {
  return {
    id: cls.id,
    schoolId: cls.schoolId,
    name: cls.name,
    gradeLevel: cls.gradeLevel ?? '',
    academicYear: cls.academicYear ?? '',
    subjects: Array.isArray(cls.subjects) ? [...cls.subjects] : [],
    assignedTeacherIds: Array.isArray(cls.assignedTeacherIds) ? [...cls.assignedTeacherIds] : [],
    createdAt: cls.createdAt ?? null,
    updatedAt: cls.updatedAt ?? null,
  };
}

function schoolLessons(db, schoolId) {
  return listOf(db.lessons).filter((lesson) => {
    if (!lesson) return false;
    if (lesson.schoolId != null) return sameId(lesson.schoolId, schoolId);
    return false;
  });
}

export function getSchoolOverview(db, actor) {
  const schoolId = requireActor(actor, SCHOOL_ROLES);
  const users = listOf(db.users);
  const classes = schoolClassesOf(db, schoolId);
  const lessons = schoolLessons(db, schoolId);
  const lessonIds = new Set(lessons.map((lesson) => String(lesson.id)));
  const students = listOf(db.students).filter((student) => sameId(student.schoolId, schoolId));
  const media = listOf(db.media).filter((clip) => {
    if (!clip) return false;
    if (clip.schoolId != null) return sameId(clip.schoolId, schoolId);
    return clip.lessonId != null && lessonIds.has(String(clip.lessonId));
  });

  const visibleClasses = classes.filter((cls) => teacherCanSeeClass(cls, actor));

  return {
    ok: true,
    schoolId: actor.schoolId,
    counts: {
      teachers: users.filter((user) => user.role === 'teacher' && sameId(user.schoolId, schoolId)).length,
      students: students.length,
      classes: visibleClasses.length,
      lessons: lessons.length,
      accessibleFormats: media.length,
    },
    classes: visibleClasses.map(publicClass),
    students: students.map((student) => ({
      id: student.id,
      name: student.name ?? '',
      schoolId: student.schoolId ?? null,
      classId: student.classId ?? null,
      classLevel: student.classLevel ?? '',
      gradeLevel: student.gradeLevel ?? student.classLevel ?? '',
      academicYear: student.academicYear ?? '',
      enrolmentStatus: student.enrolmentStatus ?? 'active',
      effectiveDate: student.effectiveDate ?? null,
    })),
  };
}

export function listSchoolClasses(db, actor) {
  const schoolId = requireActor(actor, SCHOOL_ROLES);
  const classes = schoolClassesOf(db, schoolId).filter((cls) => teacherCanSeeClass(cls, actor));
  return {
    ok: true,
    schoolId: actor.schoolId,
    classes: classes.map(publicClass),
  };
}

export function upsertSchoolClass(db, actor, input = {}) {
  const schoolId = requireActor(actor, ADMIN_ROLES);
  if (input.schoolId != null) assertSchoolAccess(actor, input.schoolId);

  const name = String(input.name ?? '').trim().slice(0, 120);
  if (!name) {
    return { ok: false, status: 400, error: 'invalid-class-name', message: 'A class name is required.' };
  }

  const classes = ensureSchoolClasses(db);
  const requestedId = input.id != null && String(input.id).trim() ? String(input.id).trim() : null;
  let existing = null;
  if (requestedId) {
    existing = classes.find((cls) => cls && sameId(cls.id, requestedId)) ?? null;
    if (existing && !sameId(existing.schoolId, schoolId)) {
      throw new AuthorizationError(403, 'school-access-denied', 'Cannot modify another school class');
    }
  }

  const validTeacherIds = teacherIdsForSchool(db, schoolId);
  let assignedTeacherIds;
  if (input.assignedTeacherIds !== undefined) {
    const providerIds = sanitizeStringList(input.assignedTeacherIds);
    for (const teacherId of providerIds) {
      if (!validTeacherIds.has(teacherId)) {
        throw new AuthorizationError(
          403,
          'teacher-access-denied',
          'Teacher does not belong to this school',
        );
      }
    }
    assignedTeacherIds = providerIds;
  } else if (existing) {
    assignedTeacherIds = Array.isArray(existing.assignedTeacherIds)
      ? existing.assignedTeacherIds.map(String)
      : [];
  } else {
    assignedTeacherIds = [];
  }

  const now = Date.now();
  const gradeLevel = String(input.gradeLevel ?? input.grade ?? existing?.gradeLevel ?? '')
    .trim()
    .slice(0, 60);
  const academicYear = String(input.academicYear ?? input.year ?? existing?.academicYear ?? '')
    .trim()
    .slice(0, 40);
  const subjects =
    input.subjects !== undefined
      ? sanitizeStringList(input.subjects)
      : Array.isArray(existing?.subjects)
        ? [...existing.subjects]
        : [];

  if (existing) {
    existing.name = name;
    existing.gradeLevel = gradeLevel;
    existing.academicYear = academicYear;
    existing.subjects = subjects;
    existing.assignedTeacherIds = assignedTeacherIds;
    existing.updatedAt = now;
    return { ok: true, created: false, class: publicClass(existing) };
  }

  const cls = {
    id: requestedId || randomId('cls'),
    schoolId: actor.schoolId,
    name,
    gradeLevel,
    academicYear,
    subjects,
    assignedTeacherIds,
    createdAt: now,
    updatedAt: now,
  };
  classes.push(cls);
  return { ok: true, created: true, class: publicClass(cls) };
}

export function assignTeacherToClass(db, actor, input = {}) {
  const schoolId = requireActor(actor, ADMIN_ROLES);
  if (input.schoolId != null) assertSchoolAccess(actor, input.schoolId);

  const classId = String(input.classId ?? '').trim();
  const teacherId = String(input.teacherId ?? '').trim();
  if (!classId || !teacherId) {
    return { ok: false, status: 400, error: 'invalid-input', message: 'classId and teacherId are required.' };
  }

  const classes = ensureSchoolClasses(db);
  const cls = classes.find((item) => item && sameId(item.id, classId)) ?? null;
  if (!cls) {
    return { ok: false, status: 404, error: 'class-not-found', message: 'Class not found.' };
  }
  if (!sameId(cls.schoolId, schoolId)) {
    throw new AuthorizationError(403, 'school-access-denied', 'Cannot modify another school class');
  }

  const teacher = listOf(db.users).find((user) => user && sameId(user.id, teacherId)) ?? null;
  if (!teacher || teacher.role !== 'teacher' || !sameId(teacher.schoolId, schoolId)) {
    throw new AuthorizationError(403, 'teacher-access-denied', 'Teacher does not belong to this school');
  }

  const subjects = sanitizeStringList(
    input.subjects !== undefined ? input.subjects : cls.subjects,
  );

  cls.assignedTeacherIds = Array.from(
    new Set([...(Array.isArray(cls.assignedTeacherIds) ? cls.assignedTeacherIds.map(String) : []), String(teacher.id)]),
  );
  if (subjects.length > 0) {
    cls.subjects = Array.from(new Set([...(Array.isArray(cls.subjects) ? cls.subjects : []), ...subjects]));
  }
  cls.updatedAt = Date.now();

  teacher.assignedClassIds = Array.from(
    new Set([...(Array.isArray(teacher.assignedClassIds) ? teacher.assignedClassIds.map(String) : []), String(cls.id)]),
  );
  if (subjects.length > 0) {
    teacher.assignedSubjects = Array.from(
      new Set([...(Array.isArray(teacher.assignedSubjects) ? teacher.assignedSubjects : []), ...subjects]),
    );
  }
  teacher.updatedAt = Date.now();

  return {
    ok: true,
    class: publicClass(cls),
    teacher: {
      id: teacher.id,
      name: teacher.name ?? '',
      email: teacher.email ?? '',
      role: teacher.role,
      schoolId: teacher.schoolId,
      assignedClassIds: [...teacher.assignedClassIds],
      assignedSubjects: Array.isArray(teacher.assignedSubjects) ? [...teacher.assignedSubjects] : [],
    },
  };
}

function publicStudent(student) {
  return {
    id: student.id,
    name: student.name ?? '',
    schoolId: student.schoolId ?? null,
    classId: student.classId ?? null,
    classLevel: student.classLevel ?? '',
    gradeLevel: student.gradeLevel ?? student.classLevel ?? '',
    academicYear: student.academicYear ?? '',
    enrolmentStatus: student.enrolmentStatus ?? 'active',
    effectiveDate: student.effectiveDate ?? null,
  };
}

export function listSchoolStudents(db, actor, options = {}) {
  const schoolId = requireActor(actor, SCHOOL_ROLES);
  const page = Math.max(1, Number(options.page ?? options.pageNumber ?? 1) || 1);
  const limit = Math.min(200, Math.max(1, Number(options.limit ?? options.pageSize ?? 50) || 50));
  const q = String(options.q ?? options.query ?? '').trim().toLowerCase();
  const gradeLevel = String(options.gradeLevel ?? options.grade ?? '').trim().toLowerCase();

  let students = listOf(db.students).filter((student) => sameId(student.schoolId, schoolId));
  if (q) {
    students = students.filter((student) => {
      const haystack = [student.id, student.name, student.classLevel, student.gradeLevel]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }
  if (gradeLevel) {
    students = students.filter((student) => {
      const value = String(student.gradeLevel ?? student.classLevel ?? '').toLowerCase();
      return value === gradeLevel;
    });
  }
  const total = students.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const items = students.slice(start, start + limit).map(publicStudent);
  return {
    ok: true,
    schoolId: actor.schoolId,
    items,
    total,
    page: safePage,
    limit,
    totalPages,
  };
}

export function updateSchoolUserStatus(db, actor, input = {}) {
  const schoolId = requireActor(actor, ADMIN_ROLES);
  if (input.schoolId != null) assertSchoolAccess(actor, input.schoolId);

  const userId = String(input.userId ?? input.id ?? '').trim();
  const status = String(input.status ?? '').trim();
  if (!userId) {
    return { ok: false, status: 400, error: 'invalid-input', message: 'userId is required.' };
  }
  if (!VALID_STATUSES.has(status)) {
    return { ok: false, status: 400, error: 'invalid-status', message: 'Status must be active or suspended.' };
  }
  if (sameId(userId, actor.id)) {
    throw new AuthorizationError(403, 'cannot-modify-self', 'Administrators cannot change their own status');
  }

  const user = listOf(db.users).find((item) => item && sameId(item.id, userId)) ?? null;
  if (!user) {
    return { ok: false, status: 404, error: 'user-not-found', message: 'User not found.' };
  }
  if (!sameId(user.schoolId, schoolId)) {
    throw new AuthorizationError(403, 'school-access-denied', 'Cannot modify a user in another school');
  }

  user.status = status;
  user.updatedAt = Date.now();

  if (status === 'suspended' && Array.isArray(db.sessions)) {
    const revokedAt = new Date().toISOString();
    for (const session of db.sessions) {
      if (session && sameId(session.userId, user.id) && !session.revokedAt) {
        session.revokedAt = revokedAt;
      }
    }
  }

  return {
    ok: true,
    user: {
      id: user.id,
      name: user.name ?? '',
      email: user.email ?? '',
      role: user.role ?? null,
      schoolId: user.schoolId ?? null,
      status: user.status,
    },
  };
}

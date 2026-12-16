/**
 * Student self-scoped workspace and auditable academic progression.
 *
 * Every function trusts the server-authenticated actor and never accepts a
 * school id or student id from the client as authority.
 */
import crypto from 'node:crypto';
import { AuthorizationError } from '../auth/authorize.mjs';

const ADMIN_ROLES = new Set(['director', 'sneco']);
const ENROLMENT_STATUSES = new Set(['active', 'promoted', 'graduated', 'transferred']);

function randomId(prefix = 'promo') {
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
    throw new AuthorizationError(403, 'forbidden', 'Only directors can manage academic promotions');
  }
  if (!actor.schoolId) {
    throw new AuthorizationError(403, 'school-scope-required', 'A school scope is required');
  }
  return String(actor.schoolId);
}

function findStudent(db, studentId) {
  const collection = db?.students;
  if (!studentId) return null;
  if (Array.isArray(collection)) {
    return collection.find((student) => student && sameId(student.id, studentId)) ?? null;
  }
  if (collection && typeof collection === 'object') {
    if (collection[studentId] && typeof collection[studentId] === 'object') {
      const direct = collection[studentId];
      if (direct.id == null) direct.id = String(studentId);
      return direct;
    }
    for (const [key, value] of Object.entries(collection)) {
      if (value && typeof value === 'object' && sameId(value.id, studentId)) {
        if (value.id == null) value.id = String(key);
        return value;
      }
    }
  }
  return null;
}

function normalizeHistory(student) {
  const history = Array.isArray(student?.promotionHistory) ? student.promotionHistory : [];
  return history
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => ({
      id: entry.id ?? null,
      fromAcademicYear: entry.fromAcademicYear ?? null,
      toAcademicYear: entry.toAcademicYear ?? null,
      fromClassId: entry.fromClassId ?? null,
      toClassId: entry.toClassId ?? null,
      fromGradeLevel: entry.fromGradeLevel ?? null,
      toGradeLevel: entry.toGradeLevel ?? null,
      effectiveDate: entry.effectiveDate ?? null,
      promotedBy: entry.promotedBy ?? null,
      recordedAt: entry.recordedAt ?? null,
    }));
}

function publicStudent(student) {
  const copy = { ...student };
  // Sensitive disability data is never part of the personal workspace payload.
  delete copy.sensitive;
  return copy;
}

function placementOf(db, student) {
  const classes = listOf(db.schoolClasses);
  const classId = student.classId ?? null;
  const classRecord = classId
    ? classes.find((cls) => cls && sameId(cls.id, classId)) ?? null
    : null;
  return {
    schoolId: student.schoolId ?? null,
    academicYear: student.academicYear ?? '',
    classId: classId,
    className: classRecord?.name ?? null,
    gradeLevel: student.gradeLevel ?? student.classLevel ?? '',
    enrolmentStatus: ENROLMENT_STATUSES.has(student.enrolmentStatus)
      ? student.enrolmentStatus
      : 'active',
    effectiveDate: student.effectiveDate ?? null,
  };
}

function publicLesson(lesson) {
  return {
    id: lesson.id ?? null,
    title: lesson.title ?? '',
    titleRw: lesson.titleRw ?? '',
    subject: lesson.subject ?? '',
    language: lesson.language ?? null,
    summary: lesson.summary ?? '',
    summaryRw: lesson.summaryRw ?? '',
    published: lesson.published !== false,
    schoolId: lesson.schoolId ?? null,
    classId: lesson.classId ?? null,
    gradeLevel: lesson.gradeLevel ?? null,
  };
}

export function getStudentWorkspace(db, actor) {
  if (!actor || typeof actor !== 'object' || !actor.role) {
    throw new AuthorizationError(401, 'unauthenticated', 'Authentication required');
  }
  if (actor.role !== 'student') {
    throw new AuthorizationError(403, 'forbidden', 'Only students can open the student workspace');
  }
  if (!actor.schoolId) {
    throw new AuthorizationError(403, 'school-scope-required', 'A school scope is required');
  }
  const schoolId = String(actor.schoolId);
  // Never trust a client-supplied student id; resolve strictly from the session.
  const studentKey = actor.studentId || actor.id;
  const found = findStudent(db, studentKey);
  const student =
    found && sameId(found.schoolId, schoolId) ? found : null;

  if (!student) {
    return {
      ok: true,
      student: null,
      placement: null,
      promotionHistory: [],
      assignedLessons: [],
      personalProgress: [],
    };
  }

  const classId = student.classId ?? null;
  const assignedLessons = listOf(db.lessons)
    .filter((lesson) => {
      if (!lesson || lesson.published === false) return false;
      if (lesson.schoolId != null && !sameId(lesson.schoolId, schoolId)) return false;
      if (lesson.classId != null && (!classId || !sameId(lesson.classId, classId))) return false;
      return true;
    })
    .map(publicLesson);

  const personalProgress = listOf(db.progress)
    .filter((record) => record && sameId(record.studentId, student.id))
    .map((record) => ({ ...record }));

  return {
    ok: true,
    student: publicStudent(student),
    placement: placementOf(db, student),
    promotionHistory: normalizeHistory(student),
    assignedLessons,
    personalProgress,
  };
}

function validatePromotionInput(actor, input = {}) {
  const schoolId = requireAdmin(actor);
  const studentIds = Array.isArray(input.studentIds)
    ? Array.from(new Set(input.studentIds.map((value) => String(value ?? '').trim()).filter(Boolean)))
    : [];
  const targetAcademicYear = cleanString(input.targetAcademicYear, 40);
  const targetClassId = cleanString(input.targetClassId, 120);
  const targetGradeLevel = cleanString(input.targetGradeLevel, 60);
  const effectiveDate = cleanString(input.effectiveDate, 40);

  if (studentIds.length === 0) {
    return { ok: false, status: 400, error: 'invalid-input', message: 'Select at least one student.' };
  }
  if (!targetAcademicYear || !targetClassId || !targetGradeLevel || !effectiveDate) {
    return {
      ok: false,
      status: 400,
      error: 'invalid-input',
      message: 'Target academic year, class, grade level and effective date are required.',
    };
  }

  return {
    ok: true,
    schoolId,
    studentIds,
    targetAcademicYear,
    targetClassId,
    targetGradeLevel,
    effectiveDate,
  };
}

function buildPreview(db, actor, input = {}) {
  const validated = validatePromotionInput(actor, input);
  if (!validated.ok) return validated;
  const { schoolId, studentIds, targetAcademicYear, targetClassId, targetGradeLevel, effectiveDate } =
    validated;

  const classes = listOf(db.schoolClasses);
  const targetClass = classes.find((cls) => cls && sameId(cls.id, targetClassId)) ?? null;
  if (targetClass && !sameId(targetClass.schoolId, schoolId)) {
    throw new AuthorizationError(403, 'school-access-denied', 'Cannot promote into another school class');
  }

  const eligible = [];
  const skippedDuplicates = [];
  const invalid = [];

  for (const studentId of studentIds) {
    const student = findStudent(db, studentId);
    if (!student) {
      invalid.push({ studentId, reason: 'student-not-found' });
      continue;
    }
    if (!sameId(student.schoolId, schoolId)) {
      throw new AuthorizationError(403, 'school-access-denied', 'Cannot promote a student in another school');
    }
    const studentIdResolved = String(student.id ?? studentId);
    const history = normalizeHistory(student);
    const currentYear = student.academicYear ?? null;
    const currentClassId = student.classId ?? null;
    const sameYearSameClass =
      currentYear != null &&
      currentClassId != null &&
      String(currentYear) === targetAcademicYear &&
      String(currentClassId) === targetClassId;
    const alreadyPromotedForYear = history.some(
      (entry) => entry.toAcademicYear != null && String(entry.toAcademicYear) === targetAcademicYear,
    );
    if (sameYearSameClass || alreadyPromotedForYear) {
      skippedDuplicates.push({
        studentId: studentIdResolved,
        duplicate: true,
        reason: alreadyPromotedForYear ? 'already-promoted-for-year' : 'already-in-target-placement',
        name: student.name ?? '',
        currentAcademicYear: currentYear,
        currentClassId,
        currentGradeLevel: student.gradeLevel ?? student.classLevel ?? null,
      });
      continue;
    }
    eligible.push({
      studentId: studentIdResolved,
      duplicate: false,
      name: student.name ?? '',
      fromAcademicYear: currentYear,
      fromClassId: currentClassId,
      fromGradeLevel: student.gradeLevel ?? student.classLevel ?? null,
    });
  }

  return {
    ok: true,
    target: {
      targetAcademicYear,
      targetClassId,
      targetGradeLevel,
      effectiveDate,
    },
    eligible,
    skippedDuplicates,
    invalid,
  };
}

export function previewPromotions(db, actor, input = {}) {
  const result = buildPreview(db, actor, input);
  if (!result.ok) return result;
  return {
    ok: true,
    eligible: result.eligible,
    skippedDuplicates: result.skippedDuplicates,
    invalid: result.invalid,
    target: result.target,
  };
}

export function commitPromotions(db, actor, input = {}) {
  const preview = previewPromotions(db, actor, input);
  if (!preview.ok) return preview;
  const { schoolId, target } = { schoolId: String(actor.schoolId), target: preview.target };
  const now = Date.now();
  const promotions = [];
  const users = listOf(db.users);

  for (const item of preview.eligible) {
    const student = findStudent(db, item.studentId);
    if (!student) continue;
    if (!sameId(student.schoolId, schoolId)) {
      throw new AuthorizationError(403, 'school-access-denied', 'Cannot promote a student in another school');
    }
    const history = Array.isArray(student.promotionHistory) ? student.promotionHistory : [];
    const entry = {
      id: randomId('promo'),
      fromAcademicYear: student.academicYear ?? null,
      toAcademicYear: target.targetAcademicYear,
      fromClassId: student.classId ?? null,
      toClassId: target.targetClassId,
      fromGradeLevel: student.gradeLevel ?? student.classLevel ?? null,
      toGradeLevel: target.targetGradeLevel,
      effectiveDate: target.effectiveDate,
      promotedBy: actor.id,
      recordedAt: now,
    };
    history.push(entry);
    student.promotionHistory = history;
    student.academicYear = target.targetAcademicYear;
    student.classId = target.targetClassId;
    student.gradeLevel = target.targetGradeLevel;
    student.enrolmentStatus = 'active';
    student.effectiveDate = target.effectiveDate;
    student.updatedAt = now;

    // Keep a linked user account in sync with the new placement.
    const linkedUser = users.find(
      (user) =>
        user &&
        sameId(user.schoolId, schoolId) &&
        (sameId(user.studentId, student.id) || sameId(user.id, student.id)),
    );
    if (linkedUser) {
      linkedUser.academicYear = target.targetAcademicYear;
      linkedUser.classId = target.targetClassId;
      linkedUser.gradeLevel = target.targetGradeLevel;
      linkedUser.enrolmentStatus = 'active';
      linkedUser.effectiveDate = target.effectiveDate;
      linkedUser.updatedAt = now;
    }

    promotions.push({ studentId: String(student.id), ...entry });
  }

  return {
    ok: true,
    promotedCount: promotions.length,
    skippedCount: preview.skippedDuplicates.length + preview.invalid.length,
    promotions,
    target,
  };
}

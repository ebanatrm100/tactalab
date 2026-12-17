export interface SchoolClass {
  id: string;
  schoolId: string;
  name: string;
  gradeLevel: string;
  academicYear: string;
  subjects: string[];
  assignedTeacherIds: string[];
  createdAt?: number | null;
  updatedAt?: number | null;
}

export interface SchoolCounts {
  teachers: number;
  students: number;
  classes: number;
  lessons: number;
  accessibleFormats: number;
}

export interface SchoolStudentSummary {
  id: string;
  name: string;
  schoolId: string | null;
  classId: string | null;
  classLevel: string;
  gradeLevel: string;
  academicYear: string;
  enrolmentStatus: string;
  effectiveDate: string | null;
}

export interface SchoolOverview {
  ok: true;
  schoolId: string;
  counts: SchoolCounts;
  classes: SchoolClass[];
  students?: SchoolStudentSummary[];
}

export interface PromotionInput {
  studentIds: string[];
  targetAcademicYear: string;
  targetClassId: string;
  targetGradeLevel: string;
  effectiveDate: string;
}

export interface PromotionPreviewEligible {
  studentId: string;
  duplicate: boolean;
  name: string;
  fromAcademicYear: string | null;
  fromClassId: string | null;
  fromGradeLevel: string | null;
}

export interface PromotionPreviewDuplicate {
  studentId: string;
  duplicate: true;
  reason: string;
  name: string;
  currentAcademicYear: string | null;
  currentClassId: string | null;
  currentGradeLevel: string | null;
}

export interface PromotionPreviewResult {
  ok: true;
  eligible: PromotionPreviewEligible[];
  skippedDuplicates: PromotionPreviewDuplicate[];
  invalid: Array<{ studentId: string; reason: string }>;
  target: {
    targetAcademicYear: string;
    targetClassId: string;
    targetGradeLevel: string;
    effectiveDate: string;
  };
}

export interface PromotionCommitResult {
  ok: true;
  promotedCount: number;
  skippedCount: number;
  promotions: Array<Record<string, unknown>>;
}

export interface SchoolUser {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  role: string;
  status: string;
  schoolId: string | null;
  linkedStudentIds?: string[];
  assignedClassIds?: string[];
  assignedSubjects?: string[];
}

export interface ProvisionUserInput {
  name: string;
  email: string;
  role: 'teacher' | 'student' | 'parent';
  gradeLevel?: string;
  classId?: string;
  linkedStudentIds?: string[];
}

export interface ProvisionUserResult {
  ok: true;
  user: SchoolUser;
  activationToken: string;
  expiresAt: string;
}

export interface ClassInput {
  id?: string;
  name: string;
  gradeLevel: string;
  academicYear: string;
  subjects?: string[];
  assignedTeacherIds?: string[];
}

export interface AssignTeacherInput {
  classId: string;
  teacherId: string;
  subjects?: string[];
}

interface ApiFailure {
  ok?: false;
  error?: string;
  message?: string;
}

export class SchoolApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message?: string) {
    super(message || code || 'school-api-error');
    this.name = 'SchoolApiError';
    this.status = status;
    this.code = code;
  }
}

import { loadValidOfflineSession } from '../../../lib/authClient';
import { loadWorkspaceSnapshot, saveWorkspaceSnapshot } from '../../../lib/offlineWorkspaceCache';

function currentUserId(): string | null {
  return loadValidOfflineSession()?.user?.id ?? null;
}

async function requestJson<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const failure = (data ?? {}) as ApiFailure;
    throw new SchoolApiError(
      response.status,
      failure.error || 'request-failed',
      failure.message || failure.error || `Request failed (${response.status})`,
    );
  }
  return data as T;
}

const PUBLIC_USER_FIELDS = ['id', 'name', 'role', 'status', 'schoolId'] as const;

function safeSchoolUsers(users: SchoolUser[]): SchoolUser[] {
  return users.map((user) => {
    const safe: Partial<SchoolUser> = {};
    for (const field of PUBLIC_USER_FIELDS) {
      const value = user[field];
      if (value === undefined) continue;
      (safe as Record<string, unknown>)[field] = value;
    }
    return safe as SchoolUser;
  });
}

export async function fetchSchoolOverview(): Promise<SchoolOverview & { fromOfflineCache?: boolean }> {
  const endpointKey = '/api/school/overview';
  try {
    const result = await requestJson<SchoolOverview>(endpointKey);
    const userId = currentUserId();
    if (userId) {
        // Counts, class names and student names are safe offline. Emails and
      // private user records stay out of IndexedDB and are shown when online.
      void saveWorkspaceSnapshot(userId, endpointKey, result);
    }
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<SchoolOverview>(userId, endpointKey);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}

export function fetchSchoolClasses(): Promise<{ ok: true; schoolId: string; classes: SchoolClass[] } & { fromOfflineCache?: boolean }> {
  const endpointKey = '/api/school/classes';
  return (async () => {
    try {
      const result = await requestJson<{ ok: true; schoolId: string; classes: SchoolClass[] }>(endpointKey);
      const userId = currentUserId();
      if (userId) void saveWorkspaceSnapshot(userId, endpointKey, result);
      return result;
    } catch (error) {
      const userId = currentUserId();
      if (userId) {
        const cached = await loadWorkspaceSnapshot<{ ok: true; schoolId: string; classes: SchoolClass[] }>(userId, endpointKey);
        if (cached) return { ...cached, fromOfflineCache: true };
      }
      throw error;
    }
  })();
}

export function saveSchoolClass(input: ClassInput): Promise<{ ok: true; class: SchoolClass }> {
  return requestJson('/api/school/classes', { method: 'POST', body: input });
}

export function assignSchoolTeacher(input: AssignTeacherInput): Promise<{
  ok: true;
  class: SchoolClass;
  teacher: SchoolUser;
}> {
  return requestJson('/api/school/assign-teacher', { method: 'POST', body: input });
}

export function updateSchoolUserStatus(
  userId: string,
  status: 'active' | 'suspended',
): Promise<{ ok: true; user: SchoolUser }> {
  return requestJson('/api/school/user-status', { method: 'POST', body: { userId, status } });
}

export async function fetchSchoolUsers(): Promise<{ ok: true; schoolId: string; users: SchoolUser[] } & { fromOfflineCache?: boolean }> {
  const endpointKey = '/api/users/school';
  try {
    const result = await requestJson<{ ok: true; schoolId: string; users: SchoolUser[] }>(endpointKey);
    const userId = currentUserId();
    if (userId) {
      // Names and roles are safe offline. Emails and private user records are
      // never written to IndexedDB and refresh on the next online request.
      void saveWorkspaceSnapshot(userId, endpointKey, { ...result, users: safeSchoolUsers(result.users) });
    }
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<{ ok: true; schoolId: string; users: SchoolUser[] }>(userId, endpointKey);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}

export function provisionSchoolUser(input: ProvisionUserInput): Promise<ProvisionUserResult> {
  return requestJson<ProvisionUserResult>('/api/users/provision', { method: 'POST', body: input });
}

export function previewSchoolPromotions(input: PromotionInput): Promise<PromotionPreviewResult> {
  return requestJson<PromotionPreviewResult>('/api/school/promotions/preview', {
    method: 'POST',
    body: input,
  });
}

export function commitSchoolPromotions(input: PromotionInput): Promise<PromotionCommitResult> {
  return requestJson<PromotionCommitResult>('/api/school/promotions/commit', {
    method: 'POST',
    body: input,
  });
}

export function linkParentChild(input: {
  parentUserId: string;
  studentId: string;
  relationship?: string;
}): Promise<{ ok: true; link: Record<string, unknown>; parent: SchoolUser }> {
  return requestJson('/api/school/link-parent-child', { method: 'POST', body: input });
}

export function unlinkParentChild(input: {
  parentUserId: string;
  studentId: string;
}): Promise<{ ok: true; unlinked: boolean; parent: SchoolUser }> {
  return requestJson('/api/school/unlink-parent-child', { method: 'POST', body: input });
}

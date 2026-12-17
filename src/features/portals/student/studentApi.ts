export interface StudentPlacement {
  schoolId: string | null;
  academicYear: string;
  classId: string | null;
  className: string | null;
  gradeLevel: string;
  enrolmentStatus: string;
  effectiveDate: string | null;
}

export interface StudentPromotionEntry {
  id: string | null;
  fromAcademicYear: string | null;
  toAcademicYear: string | null;
  fromClassId: string | null;
  toClassId: string | null;
  fromGradeLevel: string | null;
  toGradeLevel: string | null;
  effectiveDate: string | null;
  promotedBy: string | null;
  recordedAt: number | null;
}

export interface StudentWorkspaceLesson {
  id: string | null;
  title: string;
  titleRw: string;
  subject: string;
  language: string | null;
  summary: string;
  summaryRw: string;
  published: boolean;
}

export interface StudentWorkspaceData {
  ok: true;
  student: Record<string, unknown> | null;
  placement: StudentPlacement | null;
  promotionHistory: StudentPromotionEntry[];
  assignedLessons: StudentWorkspaceLesson[];
  personalProgress: Array<Record<string, unknown>>;
}

import { loadValidOfflineSession } from '../../../lib/authClient';
import { loadWorkspaceSnapshot, saveWorkspaceSnapshot } from '../../../lib/offlineWorkspaceCache';

const ENDPOINT_KEY = '/api/student/me';

function currentUserId(): string | null {
  return loadValidOfflineSession()?.user?.id ?? null;
}

export async function fetchStudentWorkspace(): Promise<StudentWorkspaceData & { fromOfflineCache?: boolean }> {
  try {
    const response = await fetch('/api/student/me', {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      const failure = (data ?? {}) as { error?: string; message?: string };
      throw new Error(failure.message || failure.error || `Request failed (${response.status})`);
    }
    const result = data as StudentWorkspaceData;
    const userId = currentUserId();
    // Only placement and identity are stored; lesson and progress data stay out of IndexedDB.
    if (userId) {
      const safe = {
        ok: true as const,
        student: result.student,
        placement: result.placement,
        promotionHistory: [],
        assignedLessons: [],
        personalProgress: [],
      };
      void saveWorkspaceSnapshot(userId, ENDPOINT_KEY, safe);
    }
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<StudentWorkspaceData>(userId, ENDPOINT_KEY);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}
export interface LinkedChildSummary {
  id: string;
  name: string;
  schoolId: string | null;
  academicYear: string;
  classId: string | null;
  gradeLevel: string;
  classLevel: string;
  enrolmentStatus: string;
  effectiveDate: string | null;
}

export interface ParentProgressItem {
  id: string | null;
  lessonId: string | null;
  lessonTitle: string;
  completed: boolean;
  score: number;
  total: number;
  minutes: number;
  mode: string | null;
  lastAt: number | string | null;
}

export interface ParentProgressSummary {
  completedLessons: number;
  inProgressLessons: number;
  totalRecords: number;
  recentProgress: ParentProgressItem[];
}

export interface ParentResource {
  id: string;
  type?: string;
  title: string;
  subject: string;
  language?: string | null;
  summary: string;
  formats: string[];
}

export interface ParentSchoolUpdate {
  id: string | null;
  title: string;
  message: string;
  date: string | number | null;
}

export interface LinkedChildDetail {
  ok: true;
  child: LinkedChildSummary;
  progressSummary: ParentProgressSummary;
  accessibleResources: ParentResource[];
  schoolUpdates: ParentSchoolUpdate[];
}

export class ParentApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message?: string) {
    super(message || code || 'parent-api-error');
    this.name = 'ParentApiError';
    this.status = status;
    this.code = code;
  }
}

import { loadValidOfflineSession } from '../../../lib/authClient';
import { loadWorkspaceSnapshot, saveWorkspaceSnapshot } from '../../../lib/offlineWorkspaceCache';

function currentUserId(): string | null {
  return loadValidOfflineSession()?.user?.id ?? null;
}

async function requestJson<T>(path: string): Promise<T> {
  const response = await fetch(path, {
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
    throw new ParentApiError(
      response.status,
      failure.error || 'request-failed',
      failure.message || failure.error || `Request failed (${response.status})`,
    );
  }
  return data as T;
}

export async function fetchLinkedChildren(): Promise<{ ok: true; children: LinkedChildSummary[] } & { fromOfflineCache?: boolean }> {
  const endpointKey = '/api/parent/children';
  try {
    const result = await requestJson<{ ok: true; children: LinkedChildSummary[] }>(endpointKey);
    const userId = currentUserId();
    if (userId) void saveWorkspaceSnapshot(userId, endpointKey, result);
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<{ ok: true; children: LinkedChildSummary[] }>(userId, endpointKey);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}

export async function fetchLinkedChildDetail(studentId: string): Promise<LinkedChildDetail & { fromOfflineCache?: boolean }> {
  const endpointKey = `/api/parent/child/${encodeURIComponent(studentId)}`;
  try {
    const result = await requestJson<LinkedChildDetail>(endpointKey);
    const userId = currentUserId();
    if (userId) void saveWorkspaceSnapshot(userId, endpointKey, result);
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<LinkedChildDetail>(userId, endpointKey);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}

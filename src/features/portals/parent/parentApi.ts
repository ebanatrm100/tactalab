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

export function fetchLinkedChildren(): Promise<{ ok: true; children: LinkedChildSummary[] }> {
  return requestJson('/api/parent/children');
}

export function fetchLinkedChildDetail(studentId: string): Promise<LinkedChildDetail> {
  return requestJson(`/api/parent/child/${encodeURIComponent(studentId)}`);
}

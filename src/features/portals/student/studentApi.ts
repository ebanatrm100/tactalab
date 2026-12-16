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

export async function fetchStudentWorkspace(): Promise<StudentWorkspaceData> {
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
  return data as StudentWorkspaceData;
}

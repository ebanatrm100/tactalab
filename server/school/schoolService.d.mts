/* eslint-disable @typescript-eslint/no-explicit-any */
export interface SchoolServiceResult {
  ok: boolean;
  status?: number;
  error?: string;
  message?: string;
  [key: string]: any;
}

export function getSchoolOverview(db: any, actor: any): SchoolServiceResult;
export function listSchoolClasses(db: any, actor: any): SchoolServiceResult;
export function upsertSchoolClass(db: any, actor: any, input?: any): SchoolServiceResult;
export function assignTeacherToClass(db: any, actor: any, input?: any): SchoolServiceResult;
export function updateSchoolUserStatus(db: any, actor: any, input?: any): SchoolServiceResult;

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ParentServiceResult {
  ok: boolean;
  status?: number;
  error?: string;
  message?: string;
  [key: string]: any;
}

export function linkParentToStudent(db: any, actor: any, input?: any): ParentServiceResult;
export function unlinkParentFromStudent(db: any, actor: any, input?: any): ParentServiceResult;
export function getLinkedChildrenSummary(db: any, actor: any): ParentServiceResult;
export function getLinkedChildDetail(db: any, actor: any, studentId: string): ParentServiceResult;

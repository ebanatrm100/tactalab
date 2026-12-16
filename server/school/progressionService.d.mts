/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ProgressionResult {
  ok: boolean;
  status?: number;
  error?: string;
  message?: string;
  [key: string]: any;
}

export function getStudentWorkspace(db: any, actor: any): ProgressionResult;
export function previewPromotions(db: any, actor: any, input?: any): ProgressionResult;
export function commitPromotions(db: any, actor: any, input?: any): ProgressionResult;

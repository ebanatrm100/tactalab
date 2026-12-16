/* eslint-disable @typescript-eslint/no-explicit-any */
export interface TactaResult {
  ok: boolean;
  status?: number;
  error?: string;
  message?: string;
  [key: string]: any;
}

export const MAX_DEVELOPER_ACCOUNTS: number;
export const DEVELOPER_ROLES: readonly string[];

export function getTactaOverview(db: any, actor: any, options?: any): TactaResult;
export function getTactaTeam(db: any, actor: any): TactaResult;
export function provisionDeveloper(db: any, actor: any, input?: any, options?: any): TactaResult;
export function updateDeveloper(db: any, actor: any, input?: any, options?: any): TactaResult;
export function getTactaAuditLogs(db: any, actor: any): TactaResult;

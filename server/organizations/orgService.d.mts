/* eslint-disable @typescript-eslint/no-explicit-any */
export interface OrgServiceResult {
  ok: boolean;
  status?: number;
  error?: string;
  message?: string;
  [key: string]: any;
}

export const ORGANIZATION_CATEGORIES: readonly string[];
export const ORGANIZATION_ROLES: readonly string[];
export const ACCESSIBLE_FORMATS: readonly string[];
export const MIN_CELL_SIZE: number;

export function suppressCell(count: number): {
  count: number | null;
  suppressed: boolean;
  displayValue: string;
};
export function getOrganizationOverview(db: any, actor: any): OrgServiceResult;
export function getOrganizationReport(db: any, actor: any): OrgServiceResult;
export function getOrganizationMembers(db: any, actor: any): OrgServiceResult;
export function provisionOrganizationMember(
  db: any,
  actor: any,
  input?: any,
  options?: any,
): OrgServiceResult;

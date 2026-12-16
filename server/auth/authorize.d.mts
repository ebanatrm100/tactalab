/* eslint-disable @typescript-eslint/no-explicit-any */
export class AuthorizationError extends Error {
  status: number;
  statusCode: number;
  code: string;
  error: string;
  constructor(status: number, code: string, message?: string);
}

export const PERMISSIONS: Readonly<Record<string, ReadonlyArray<string>>>;

export function hasPermission(user: any, permission: string): boolean;
export function assertSchoolAccess(user: any, targetSchoolId: any): true;
export function assertOrganizationAccess(user: any, targetOrgId: any): true;
export function assertParentChildAccess(user: any, targetStudentId: any, db?: any): true;
export function isSensitiveSyncEntity(entity: any): boolean;
export function isSensitiveSyncCollection(collection: any): boolean;
export function validateAndScopeSyncItems(user: any, items: any, db?: any): any[];

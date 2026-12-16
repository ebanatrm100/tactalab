/* eslint-disable @typescript-eslint/no-explicit-any */
export const SESSION_TTL_MS: number;
export const ACTIVATION_TTL_MS: number;
export const RECOVERY_TTL_MS: number;

export function listUsers(db: any): any[];
export function toSafeUser(user: any): any;
export function bootstrapStatus(db: any): { needsBootstrap: boolean };
export function bootstrapInitialDirector(db: any, input?: any, options?: any): any;
export function createProvisionedUser(db: any, input?: any, options?: any): any;
export function activateAccount(db: any, token: any, newPassword: any, options?: any): any;
export function loginUser(db: any, params?: any, options?: any): any;
export function authenticateRequest(db: any, reqOrToken: any, options?: any): any;
export function logoutSession(db: any, reqOrToken: any, options?: any): any;
export function requestPasswordRecovery(db: any, params?: any, options?: any): any;
export function confirmPasswordRecovery(db: any, token: any, newPassword: any, options?: any): any;

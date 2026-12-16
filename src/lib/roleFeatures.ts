import type { Role } from '../types';

export type RoleFeatureGroup =
  | 'student'
  | 'teacher'
  | 'director'
  | 'sneco'
  | 'parent'
  | 'org_admin'
  | 'org_member'
  | 'developer';

/** Workspace tools and routes each role is meant to see. */
export const ROLE_FEATURES: Record<Role, string[]> = {
  student: ['/portal/student/workspace', '/lessons', '/toolkit', '/progress', '/settings'],
  teacher: [
    '/portal/school/classes',
    '/studio',
    '/lessons',
    '/students',
    '/exams',
    '/progress',
    '/settings',
  ],
  director: [
    '/portal/school/admin',
    '/audit',
    '/impact',
    '/devices',
    '/screening',
    '/cpd',
    '/language-packs',
    '/licensing',
    '/studio',
    '/lessons',
    '/students',
    '/exams',
    '/progress',
    '/settings',
  ],
  sneco: [
    '/portal/school/admin',
    '/audit',
    '/impact',
    '/devices',
    '/screening',
    '/cpd',
    '/language-packs',
    '/licensing',
    '/studio',
    '/lessons',
    '/students',
    '/exams',
    '/progress',
    '/settings',
  ],
  parent: ['/portal/parent/workspace', '/progress', '/settings'],
  org_admin: ['/portal/organization/workspace', '/impact', '/progress', '/settings'],
  org_member: ['/portal/organization/workspace', '/impact', '/progress', '/settings'],
  developer: ['/portal/tacta/workspace', '/audit', '/impact', '/progress', '/settings'],
};

export function getRoleFeatures(role: Role | null | undefined): string[] {
  if (!role) return [];
  return ROLE_FEATURES[role] ?? [];
}

export const getRoleWorkspaceTools = getRoleFeatures;
export const roleFeatures = getRoleFeatures;
export const ROLE_WORKSPACE_TOOLS = ROLE_FEATURES;
export const roleWorkspaceTools = ROLE_FEATURES;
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
  student: ['/lessons', '/toolkit', '/progress', '/settings', '/portal/student/workspace'],
  teacher: [
    '/studio',
    '/lessons',
    '/students',
    '/exams',
    '/progress',
    '/portal/school/classes',
  ],
  director: [
    '/portal/school/admin',
    '/audit',
    '/devices',
    '/screening',
    '/cpd',
    '/language-packs',
    '/licensing',
  ],
  sneco: [
    '/portal/school/admin',
    '/audit',
    '/devices',
    '/screening',
    '/cpd',
    '/language-packs',
    '/licensing',
  ],
  parent: ['/portal/parent/workspace', '/progress'],
  org_admin: ['/portal/organization/workspace'],
  org_member: ['/portal/organization/workspace', '/progress'],
  developer: ['/portal/tacta/workspace'],
};

export function getRoleFeatures(role: Role | null | undefined): string[] {
  if (!role) return [];
  return ROLE_FEATURES[role] ?? [];
}

export const getRoleWorkspaceTools = getRoleFeatures;
export const roleFeatures = getRoleFeatures;
export const ROLE_WORKSPACE_TOOLS = ROLE_FEATURES;
export const roleWorkspaceTools = ROLE_FEATURES;

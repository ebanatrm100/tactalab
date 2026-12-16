import { describe, expect, it } from 'vitest';
import {
  appRoleOf,
  canRoleAccessRoute,
  getDefaultWorkspacePath,
  getPortalForRole,
  getPortalRoute,
  portalIdFromPath,
  ROUTE_PERMISSION_MATRIX,
  type UserRole,
} from './portals';

const ALL_ROLES: UserRole[] = [
  'teacher',
  'director',
  'student',
  'org_admin',
  'org_member',
  'developer',
  'parent',
  'sneco',
];

describe('portal mapping for every role', () => {
  it('maps each role to its portal', () => {
    expect(getPortalForRole('teacher')).toBe('school');
    expect(getPortalForRole('director')).toBe('school');
    expect(getPortalForRole('sneco')).toBe('school');
    expect(getPortalForRole('student')).toBe('student');
    expect(getPortalForRole('org_admin')).toBe('organization');
    expect(getPortalForRole('org_member')).toBe('organization');
    expect(getPortalForRole('developer')).toBe('tacta');
    expect(getPortalForRole('parent')).toBe('parent');
  });

  it('keeps sneco on the school portal with legacy privileges', () => {
    expect(getPortalForRole('sneco')).toBe('school');
    expect(canRoleAccessRoute('sneco', '/studio')).toBe(true);
    expect(canRoleAccessRoute('sneco', '/students')).toBe(true);
  });

  it('returns a portal route for every portal id', () => {
    expect(getPortalRoute('school')).toBe('/portal/school');
    expect(getPortalRoute('student')).toBe('/portal/student');
    expect(getPortalRoute('organization')).toBe('/portal/organization');
    expect(getPortalRoute('tacta')).toBe('/portal/tacta');
    expect(getPortalRoute('parent')).toBe('/portal/parent');
  });
});

describe('route authorization', () => {
  it('denies students from school administration and developer routes', () => {
    for (const route of ['/studio', '/students', '/exams', '/language-packs', '/licensing', '/screening', '/cpd', '/audit', '/devices', '/impact']) {
      expect(canRoleAccessRoute('student', route), route).toBe(false);
    }
    expect(canRoleAccessRoute('student', '/dashboard')).toBe(true);
    expect(canRoleAccessRoute('student', '/lessons')).toBe(true);
    expect(canRoleAccessRoute('student', '/lesson/s-aline')).toBe(true);
    expect(canRoleAccessRoute('student', '/progress')).toBe(true);
    expect(canRoleAccessRoute('student', '/settings')).toBe(true);
    expect(canRoleAccessRoute('student', '/toolkit')).toBe(true);
  });

  it('denies parents from teacher, director and developer routes', () => {
    for (const route of ['/studio', '/students', '/exams', '/language-packs', '/licensing', '/screening', '/cpd', '/audit', '/devices', '/impact', '/toolkit']) {
      expect(canRoleAccessRoute('parent', route), route).toBe(false);
    }
    expect(canRoleAccessRoute('parent', '/dashboard')).toBe(true);
    expect(canRoleAccessRoute('parent', '/progress')).toBe(true);
    expect(canRoleAccessRoute('parent', '/settings')).toBe(true);
  });

  it('allows teachers on school workflows and toolkit', () => {
    expect(canRoleAccessRoute('teacher', '/studio')).toBe(true);
    expect(canRoleAccessRoute('teacher', '/lessons')).toBe(true);
    expect(canRoleAccessRoute('teacher', '/students')).toBe(true);
    expect(canRoleAccessRoute('teacher', '/audit')).toBe(true);
    expect(canRoleAccessRoute('teacher', '/toolkit')).toBe(true);
    expect(canRoleAccessRoute('teacher', '/licensing')).toBe(true);
  });

  it('allows directors on school administration', () => {
    expect(canRoleAccessRoute('director', '/audit')).toBe(true);
    expect(canRoleAccessRoute('director', '/toolkit')).toBe(true);
    expect(canRoleAccessRoute('director', '/studio')).toBe(true);
    expect(canRoleAccessRoute('director', '/students')).toBe(true);
  });

  it('scopes organization admins and members to organization workflows', () => {
    expect(canRoleAccessRoute('org_admin', '/progress')).toBe(true);
    expect(canRoleAccessRoute('org_member', '/settings')).toBe(true);
    expect(canRoleAccessRoute('org_admin', '/studio')).toBe(false);
    expect(canRoleAccessRoute('org_member', '/students')).toBe(false);
    expect(canRoleAccessRoute('org_admin', '/audit')).toBe(false);
  });

  it('scopes developers to TACTA developer workflows', () => {
    expect(canRoleAccessRoute('developer', '/portal/tacta')).toBe(true);
    expect(canRoleAccessRoute('developer', '/audit')).toBe(true);
    expect(canRoleAccessRoute('developer', '/impact')).toBe(true);
    expect(canRoleAccessRoute('org_admin', '/impact')).toBe(true);
    expect(canRoleAccessRoute('org_member', '/impact')).toBe(true);
    expect(canRoleAccessRoute('developer', '/toolkit')).toBe(false);
    expect(canRoleAccessRoute('developer', '/students')).toBe(false);
    expect(canRoleAccessRoute('developer', '/language-packs')).toBe(false);
    expect(canRoleAccessRoute('developer', '/studio')).toBe(false);
  });

  it('keeps public and auth-only routes reachable without a role', () => {
    expect(canRoleAccessRoute('student', '/')).toBe(true);
    expect(canRoleAccessRoute('student', '/login')).toBe(true);
    expect(canRoleAccessRoute('student', '/portal/tacta')).toBe(false);
    expect(canRoleAccessRoute('student', '/unauthorized')).toBe(true);
  });

  it('matches the static permission matrix', () => {
    for (const row of ROUTE_PERMISSION_MATRIX) {
      expect(canRoleAccessRoute(row.role, row.pathname), `${row.role} ${row.pathname}`).toBe(row.allowed);
    }
  });
});

describe('default workspace paths', () => {
  it('resolves a default workspace per role', () => {
    expect(getDefaultWorkspacePath('teacher')).toBe('/dashboard');
    expect(getDefaultWorkspacePath('director')).toBe('/dashboard');
    expect(getDefaultWorkspacePath('student')).toBe('/dashboard');
    expect(getDefaultWorkspacePath('parent')).toBe('/dashboard');
    expect(getDefaultWorkspacePath('org_admin')).toBe('/dashboard');
    expect(getDefaultWorkspacePath('org_member')).toBe('/dashboard');
    expect(getDefaultWorkspacePath('developer')).toBe('/dashboard');
    expect(getDefaultWorkspacePath('sneco')).toBe('/dashboard');
    expect(getDefaultWorkspacePath(null)).toBe('/');
    expect(getDefaultWorkspacePath(undefined)).toBe('/');
  });
});

describe('role normalization', () => {
  it('maps stored roles to app roles', () => {
    expect(appRoleOf('teacher')).toBe('teacher');
    expect(appRoleOf('sneco')).toBe('sneco');
    expect(appRoleOf('org_admin')).toBe('org_admin');
    expect(appRoleOf(undefined)).toBeNull();
    expect(appRoleOf('unknown')).toBeNull();
  });
});

describe('path helpers', () => {
  it('reads portal ids from paths', () => {
    expect(portalIdFromPath('/portal/school')).toBe('school');
    expect(portalIdFromPath('/portal/organization/settings')).toBe('organization');
    expect(portalIdFromPath('/login?portal=student')).toBeNull();
    expect(portalIdFromPath('/dashboard')).toBeNull();
  });
});

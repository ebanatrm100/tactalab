import { describe, expect, it } from 'vitest';
import {
  canRoleAccessRoute,
  getDefaultWorkspacePath,
  getPortalForRole,
  type UserRole,
} from './portals';
import type { Role } from '../types';

const ALL_ROLES: Role[] = [
  'teacher',
  'director',
  'student',
  'org_admin',
  'org_member',
  'developer',
  'parent',
  'sneco',
];

const SCHOOL_STAFF_ROUTES = [
  '/studio',
  '/students',
  '/exams',
  '/language-packs',
  '/licensing',
  '/screening',
  '/cpd',
  '/audit',
  '/devices',
  '/impact',
];

describe('getPortalForRole', () => {
  it('maps every role to the correct portal', () => {
    const expected: Record<Role, ReturnType<typeof getPortalForRole>> = {
      teacher: 'school',
      director: 'school',
      sneco: 'school',
      student: 'student',
      org_admin: 'organization',
      org_member: 'organization',
      developer: 'tacta',
      parent: 'parent',
    };
    for (const role of ALL_ROLES) {
      expect(getPortalForRole(role), role).toBe(expected[role]);
    }
  });
});

describe('getDefaultWorkspacePath', () => {
  it('returns /dashboard for every valid role', () => {
    for (const role of ALL_ROLES) {
      expect(getDefaultWorkspacePath(role), role).toBe('/dashboard');
    }
  });

  it('returns / when no role is present', () => {
    expect(getDefaultWorkspacePath(null)).toBe('/');
    expect(getDefaultWorkspacePath(undefined)).toBe('/');
  });
});

describe('canRoleAccessRoute', () => {
  it('allows common signed-in routes for every role', () => {
    for (const role of ALL_ROLES) {
      for (const route of ['/dashboard', '/settings', '/progress', '/unauthorized']) {
        expect(canRoleAccessRoute(role, route), `${role} ${route}`).toBe(true);
      }
    }
  });

  it('normalizes queries and trailing slashes', () => {
    expect(canRoleAccessRoute('student', '/settings/?tab=profile')).toBe(true);
    expect(canRoleAccessRoute('student', '/progress?from=home')).toBe(true);
    expect(canRoleAccessRoute('student', '/studio/')).toBe(false);
    expect(canRoleAccessRoute('teacher', '/studio/?tab=lessons')).toBe(true);
    expect(canRoleAccessRoute('teacher', '/students/?q=aline')).toBe(true);
  });

  it('allows lessons and lesson reading for school staff and students only', () => {
    for (const role of ['teacher', 'director', 'sneco', 'student'] as Role[]) {
      expect(canRoleAccessRoute(role, '/lessons'), role).toBe(true);
      expect(canRoleAccessRoute(role, '/lesson/s-aline'), role).toBe(true);
      expect(canRoleAccessRoute(role, '/lesson/s-aline/quiz'), role).toBe(true);
    }
    for (const role of ['parent', 'org_admin', 'org_member', 'developer'] as Role[]) {
      expect(canRoleAccessRoute(role, '/lessons'), role).toBe(false);
      expect(canRoleAccessRoute(role, '/lesson/s-aline'), role).toBe(false);
    }
  });

  it('allows the toolkit for students and school staff only', () => {
    for (const role of ['student', 'teacher', 'director', 'sneco'] as Role[]) {
      expect(canRoleAccessRoute(role, '/toolkit'), role).toBe(true);
    }
    for (const role of ['parent', 'org_admin', 'org_member', 'developer'] as Role[]) {
      expect(canRoleAccessRoute(role, '/toolkit'), role).toBe(false);
    }
  });

  it('allows school staff routes only for teacher, director and sneco', () => {
    for (const role of ['teacher', 'director', 'sneco'] as Role[]) {
      for (const route of SCHOOL_STAFF_ROUTES) {
        expect(canRoleAccessRoute(role, route), `${role} ${route}`).toBe(true);
        expect(canRoleAccessRoute(role, `${route}/detail`), `${role} ${route}/detail`).toBe(true);
      }
    }
    for (const role of ['student', 'parent', 'org_admin', 'org_member', 'developer'] as Role[]) {
      for (const route of SCHOOL_STAFF_ROUTES) {
        expect(canRoleAccessRoute(role, route), `${role} ${route}`).toBe(false);
      }
    }
  });

  it('scopes each portal route to its owning roles', () => {
    const portalRoles: Array<[string, Role[]]> = [
      ['/portal/school', ['teacher', 'director', 'sneco']],
      ['/portal/student', ['student']],
      ['/portal/organization', ['org_admin', 'org_member']],
      ['/portal/tacta', ['developer']],
      ['/portal/parent', ['parent']],
    ];

    for (const [base, allowedRoles] of portalRoles) {
      for (const role of ALL_ROLES) {
        const allowed = allowedRoles.includes(role);
        expect(canRoleAccessRoute(role, base), `${role} ${base}`).toBe(allowed);
        expect(canRoleAccessRoute(role, `${base}/settings`), `${role} ${base}/settings`).toBe(
          allowed,
        );
      }
    }
  });

  it('explicitly denies the key cross-role routes', () => {
    for (const route of ['/studio', '/students', '/audit', '/licensing', '/exams', '/screening', '/cpd', '/devices', '/impact']) {
      expect(canRoleAccessRoute('student', route), `student ${route}`).toBe(false);
    }
    for (const route of ['/studio', '/students', '/audit', '/toolkit']) {
      expect(canRoleAccessRoute('parent', route), `parent ${route}`).toBe(false);
    }
    expect(canRoleAccessRoute('student', '/portal/tacta')).toBe(false);
    expect(canRoleAccessRoute('developer', '/portal/school')).toBe(false);
    expect(canRoleAccessRoute('org_admin', '/portal/tacta')).toBe(false);
  });

  it('denies unknown routes', () => {
    expect(canRoleAccessRoute('teacher', '/does-not-exist')).toBe(false);
    expect(canRoleAccessRoute('student', '/portal/unknown')).toBe(false);
  });
});

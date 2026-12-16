import type { Role } from '../types';

export type PortalId = 'school' | 'student' | 'organization' | 'tacta' | 'parent';
export type UserRole = Role;

const PORTAL_IDS: PortalId[] = ['school', 'student', 'organization', 'tacta', 'parent'];

const PORTAL_ROUTES: Record<PortalId, string> = {
  school: '/portal/school',
  student: '/portal/student',
  organization: '/portal/organization',
  tacta: '/portal/tacta',
  parent: '/portal/parent',
};

export const PORTAL_ROUTE_BY_ID = PORTAL_ROUTES;
export const ROUTES_BY_PORTAL = PORTAL_ROUTES;

const ROLES: UserRole[] = [
  'teacher',
  'director',
  'student',
  'org_admin',
  'org_member',
  'developer',
  'parent',
  'sneco',
];

export function isPortalId(value: string): value is PortalId {
  return (PORTAL_IDS as string[]).includes(value);
}

export function getPortalRoute(portalId: PortalId): string {
  return PORTAL_ROUTES[portalId];
}

export function appRoleOf(value: string | null | undefined): UserRole | null {
  if (!value) return null;
  return (ROLES as string[]).includes(value) ? (value as UserRole) : null;
}

function isUserRole(value: string): value is UserRole {
  return (ROLES as string[]).includes(value);
}

function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/)[0] ?? '';
  const withLeadingSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  const withoutTrailing = withLeadingSlash.replace(/\/+$/, '');
  return withoutTrailing === '' ? '/' : withoutTrailing;
}

/** Reads `/portal/<id>` or `/portal/<id>/...` and returns the portal id. */
export function portalIdFromPath(pathname: string): PortalId | null {
  const route = normalizePath(pathname);
  const match = /^\/portal\/(school|student|organization|tacta|parent)(\/|$)/.exec(route);
  return match ? (match[1] as PortalId) : null;
}

export function getPortalForRole(role: Role): PortalId {
  switch (role) {
    case 'student':
      return 'student';
    case 'org_admin':
    case 'org_member':
      return 'organization';
    case 'developer':
      return 'tacta';
    case 'parent':
      return 'parent';
    case 'teacher':
    case 'director':
    case 'sneco':
    default:
      return 'school';
  }
}

export function getDefaultWorkspacePath(role: Role | null | undefined): string {
  if (!role) return '/';
  return '/dashboard';
}

/** Routes that every valid signed-in role may open. */
const COMMON_ROUTES = new Set([
  '/',
  '/login',
  '/dashboard',
  '/settings',
  '/progress',
  '/unauthorized',
]);

const LESSON_ROLES = new Set<UserRole>(['teacher', 'director', 'sneco', 'student']);
const TOOLKIT_ROLES = new Set<UserRole>(['student', 'teacher', 'director', 'sneco']);
const SCHOOL_STAFF_ROLES = new Set<UserRole>(['teacher', 'director', 'sneco']);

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

const PORTAL_ROLES: Record<PortalId, Set<UserRole>> = {
  school: new Set<UserRole>(['teacher', 'director', 'sneco']),
  student: new Set<UserRole>(['student']),
  organization: new Set<UserRole>(['org_admin', 'org_member']),
  tacta: new Set<UserRole>(['developer']),
  parent: new Set<UserRole>(['parent']),
};

function isPathOrChild(route: string, base: string): boolean {
  return route === base || route.startsWith(`${base}/`);
}

/**
 * Returns true when a role may open a pathname.
 *
 * Common signed-in routes are open to every valid role. Lessons are open to
 * school staff and students; the toolkit is open to students and school staff;
 * school staff routes are open only to `teacher`, `director` and `sneco`.
 * Portal routes are scoped to the roles that own that portal.
 */
export function canRoleAccessRoute(role: Role, pathname: string): boolean {
  if (!isUserRole(role)) return false;
  const route = normalizePath(pathname);

  if (COMMON_ROUTES.has(route)) return true;

  if (route === '/lessons' || route === '/lesson' || route.startsWith('/lesson/')) {
    return LESSON_ROLES.has(role);
  }

  if (route === '/toolkit') return TOOLKIT_ROLES.has(role);

  if (route === '/audit') {
    return role === 'teacher' || role === 'director' || role === 'sneco' || role === 'developer';
  }

  if (route === '/impact') {
    return (
      role === 'teacher' ||
      role === 'director' ||
      role === 'sneco' ||
      role === 'developer' ||
      role === 'org_admin' ||
      role === 'org_member'
    );
  }

  if (SCHOOL_STAFF_ROUTES.some((base) => isPathOrChild(route, base))) {
    return SCHOOL_STAFF_ROLES.has(role);
  }

  // School portal sub-workspaces have stricter role rules than the portal base.
  if (isPathOrChild(route, '/portal/school/admin')) {
    return role === 'director' || role === 'sneco';
  }
  if (isPathOrChild(route, '/portal/school/classes')) {
    return SCHOOL_STAFF_ROLES.has(role);
  }
  if (isPathOrChild(route, '/portal/student/workspace')) {
    return role === 'student';
  }
  if (isPathOrChild(route, '/portal/parent/workspace')) {
    return role === 'parent';
  }
  if (isPathOrChild(route, '/portal/organization/workspace')) {
    return role === 'org_admin' || role === 'org_member';
  }
  if (isPathOrChild(route, '/portal/tacta/workspace')) {
    return role === 'developer';
  }

  for (const portalId of PORTAL_IDS) {
    if (isPathOrChild(route, `/portal/${portalId}`)) {
      return PORTAL_ROLES[portalId].has(role);
    }
  }

  return false;
}

/** Static sample matrix used by tests to document the permission rules. */
export const ROUTE_PERMISSION_MATRIX: ReadonlyArray<{
  role: UserRole;
  pathname: string;
  allowed: boolean;
}> = [
  { role: 'teacher', pathname: '/studio', allowed: true },
  { role: 'teacher', pathname: '/audit', allowed: true },
  { role: 'teacher', pathname: '/toolkit', allowed: true },
  { role: 'teacher', pathname: '/portal/school/classes', allowed: true },
  { role: 'teacher', pathname: '/portal/school/admin', allowed: false },
  { role: 'director', pathname: '/portal/school/admin', allowed: true },
  { role: 'sneco', pathname: '/portal/school/admin', allowed: true },
  { role: 'student', pathname: '/portal/school/admin', allowed: false },
  { role: 'org_admin', pathname: '/portal/school/admin', allowed: false },
  { role: 'org_member', pathname: '/portal/school/admin', allowed: false },
  { role: 'parent', pathname: '/portal/school/admin', allowed: false },
  { role: 'developer', pathname: '/portal/school/admin', allowed: false },
  { role: 'teacher', pathname: '/portal/student', allowed: false },
  { role: 'director', pathname: '/licensing', allowed: true },
  { role: 'director', pathname: '/screening', allowed: true },
  { role: 'sneco', pathname: '/students', allowed: true },
  { role: 'sneco', pathname: '/portal/school', allowed: true },
  { role: 'student', pathname: '/lessons', allowed: true },
  { role: 'student', pathname: '/lesson/s-aline', allowed: true },
  { role: 'student', pathname: '/toolkit', allowed: true },
  { role: 'student', pathname: '/studio', allowed: false },
  { role: 'student', pathname: '/audit', allowed: false },
  { role: 'student', pathname: '/portal/student', allowed: true },
  { role: 'student', pathname: '/portal/student/workspace', allowed: true },
  { role: 'teacher', pathname: '/portal/student/workspace', allowed: false },
  { role: 'student', pathname: '/portal/school', allowed: false },
  { role: 'parent', pathname: '/progress', allowed: true },
  { role: 'parent', pathname: '/studio', allowed: false },
  { role: 'parent', pathname: '/toolkit', allowed: false },
  { role: 'parent', pathname: '/portal/parent', allowed: true },
  { role: 'parent', pathname: '/portal/parent/workspace', allowed: true },
  { role: 'teacher', pathname: '/portal/parent/workspace', allowed: false },
  { role: 'org_admin', pathname: '/settings', allowed: true },
  { role: 'org_admin', pathname: '/studio', allowed: false },
  { role: 'org_admin', pathname: '/portal/organization', allowed: true },
  { role: 'org_admin', pathname: '/portal/organization/workspace', allowed: true },
  { role: 'org_member', pathname: '/portal/organization/workspace', allowed: true },
  { role: 'teacher', pathname: '/portal/organization/workspace', allowed: false },
  { role: 'director', pathname: '/portal/organization/workspace', allowed: false },
  { role: 'student', pathname: '/portal/organization/workspace', allowed: false },
  { role: 'parent', pathname: '/portal/organization/workspace', allowed: false },
  { role: 'developer', pathname: '/portal/organization/workspace', allowed: false },
  { role: 'org_member', pathname: '/progress', allowed: true },
  { role: 'org_member', pathname: '/students', allowed: false },
  { role: 'developer', pathname: '/audit', allowed: true },
  { role: 'developer', pathname: '/impact', allowed: true },
  { role: 'org_admin', pathname: '/impact', allowed: true },
  { role: 'org_member', pathname: '/impact', allowed: true },
  { role: 'developer', pathname: '/progress', allowed: true },
  { role: 'developer', pathname: '/portal/tacta', allowed: true },
  { role: 'developer', pathname: '/portal/tacta/workspace', allowed: true },
  { role: 'teacher', pathname: '/portal/tacta/workspace', allowed: false },
  { role: 'director', pathname: '/portal/tacta/workspace', allowed: false },
  { role: 'student', pathname: '/portal/tacta/workspace', allowed: false },
  { role: 'parent', pathname: '/portal/tacta/workspace', allowed: false },
  { role: 'org_admin', pathname: '/portal/tacta/workspace', allowed: false },
  { role: 'org_member', pathname: '/portal/tacta/workspace', allowed: false },
  { role: 'developer', pathname: '/portal/school', allowed: false },
];

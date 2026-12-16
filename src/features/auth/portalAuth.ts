import type { Role } from '../../types';
import { isPortalId, type PortalId } from '../../lib/portals';

export interface PortalMeta {
  id: PortalId;
  badge: string;
  title: string;
  subtitle: string;
}

export const PORTAL_META: Record<PortalId, PortalMeta> = {
  school: {
    id: 'school',
    badge: 'SCHOOL',
    title: 'SCHOOL',
    subtitle: 'Sign in as a teacher or director with your registered school.',
  },
  student: {
    id: 'student',
    badge: 'STUDENT',
    title: 'STUDENT',
    subtitle: 'Sign in with your student account to open your learning workspace.',
  },
  organization: {
    id: 'organization',
    badge: 'EDUCATION ORGANIZATIONS',
    title: 'EDUCATION ORGANIZATIONS',
    subtitle: 'Sign in with a verified organization account for institutions and education partners.',
  },
  tacta: {
    id: 'tacta',
    badge: 'TACTA',
    title: 'TACTA',
    subtitle: 'Protected sign-in for authorized TACTALAB developers.',
  },
  parent: {
    id: 'parent',
    badge: 'PARENTS & CAREGIVERS',
    title: 'PARENTS & CAREGIVERS',
    subtitle: 'Sign in to follow your linked child’s learning journey.',
  },
};

export const PORTAL_ORDER: PortalId[] = ['school', 'student', 'organization', 'tacta', 'parent'];

export interface PortalAccent {
  accent: string;
  iconTint: string;
  iconInk: string;
  hoverBorder: string;
}

export const PORTAL_ACCENTS: Record<PortalId, PortalAccent> = {
  school: { accent: '#142E40', iconTint: '#EBF1F5', iconInk: '#142E40', hoverBorder: '#142E40' },
  student: { accent: '#0D8278', iconTint: '#E6F5F3', iconInk: '#0D8278', hoverBorder: '#0D8278' },
  organization: { accent: '#1D4E89', iconTint: '#EAF1FA', iconInk: '#1D4E89', hoverBorder: '#1D4E89' },
  tacta: { accent: '#0F5C6E', iconTint: '#E7F4F6', iconInk: '#0F5C6E', hoverBorder: '#0F5C6E' },
  parent: { accent: '#D99B26', iconTint: '#FDF6EA', iconInk: '#8C5319', hoverBorder: '#B87A1E' },
};

const PORTAL_ROLES: Record<PortalId, Role[]> = {
  school: ['teacher', 'director', 'sneco'],
  student: ['student'],
  organization: ['org_admin', 'org_member'],
  tacta: ['developer'],
  parent: ['parent'],
};

/** Normalizes and validates a portal identifier from a URL or query string. */
export function validatePortalId(value: string | null | undefined): PortalId | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return isPortalId(normalized) ? normalized : null;
}

/** Returns true when the account role is allowed to sign in through that portal. */
export function canRoleEnterPortal(portalId: PortalId, role: Role): boolean {
  return PORTAL_ROLES[portalId].includes(role);
}

/** Clear message shown when an account signs in through the wrong portal. */
export function portalMismatchMessage(portalId: PortalId): string {
  const meta = PORTAL_META[portalId];
  return `Portal mismatch: this account is not registered for the ${meta.badge} portal. Sign out and use the portal that matches your account.`;
}

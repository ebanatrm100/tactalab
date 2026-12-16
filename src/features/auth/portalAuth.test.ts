import { describe, expect, it } from 'vitest';
import type { Role } from '../../types';
import type { PortalId } from '../../lib/portals';
import { canRoleEnterPortal, portalMismatchMessage, validatePortalId } from './portalAuth';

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

describe('portal ID validation', () => {
  it('accepts the five valid portal IDs', () => {
    const valid: PortalId[] = ['school', 'student', 'organization', 'tacta', 'parent'];
    for (const id of valid) {
      expect(validatePortalId(id), id).toBe(id);
    }
  });

  it('normalizes case and whitespace', () => {
    expect(validatePortalId(' School ')).toBe('school');
    expect(validatePortalId('TACTA')).toBe('tacta');
  });

  it('rejects invalid or missing portal IDs', () => {
    expect(validatePortalId('admin')).toBeNull();
    expect(validatePortalId('parents')).toBeNull();
    expect(validatePortalId('')).toBeNull();
    expect(validatePortalId(null)).toBeNull();
    expect(validatePortalId(undefined)).toBeNull();
  });
});

describe('portal-role matching', () => {
  it('allows only the roles that belong to each portal', () => {
    const allowed: Record<PortalId, Role[]> = {
      school: ['teacher', 'director', 'sneco'],
      student: ['student'],
      organization: ['org_admin', 'org_member'],
      tacta: ['developer'],
      parent: ['parent'],
    };

    for (const portalId of Object.keys(allowed) as PortalId[]) {
      for (const role of ALL_ROLES) {
        expect(canRoleEnterPortal(portalId, role), `${portalId} + ${role}`).toBe(
          allowed[portalId].includes(role),
        );
      }
    }
  });

  it('rejects a student signing in through the school or TACTA portal', () => {
    expect(canRoleEnterPortal('school', 'student')).toBe(false);
    expect(canRoleEnterPortal('tacta', 'student')).toBe(false);
  });

  it('returns a clear portal mismatch message', () => {
    expect(portalMismatchMessage('school')).toMatch(/portal mismatch/i);
    expect(portalMismatchMessage('school')).toContain('SCHOOL');
    expect(portalMismatchMessage('tacta')).toContain('TACTA');
  });
});

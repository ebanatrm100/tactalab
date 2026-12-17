export interface OrganizationRecord {
  id: string;
  name: string;
  category: string | null;
  verificationStatus: 'verified' | 'pending' | 'suspended' | string;
  approvedProgrammes: string[];
  linkedSchoolIds: string[];
  createdAt: string | number | null;
}

export interface SuppressedCell {
  count: number | null;
  suppressed: boolean;
  displayValue: string;
}

export interface OrganizationOverview {
  ok: true;
  organization: OrganizationRecord;
  approvedProgrammes: string[];
  linkedSchoolCount: number;
  memberCount: number;
}

export interface OrganizationReport {
  ok: true;
  organization: {
    id: string;
    name: string;
    verificationStatus: string;
  };
  generatedAt: string;
  participatingSchools: number;
  participatingSchoolIds: string[];
  enrolledLearners: SuppressedCell;
  totalLessons: number;
  accessibleFormats: {
    Braille: number;
    Audio: number;
    Captions: number;
    'Easy-Read': number;
    Tactile: number;
  };
  learnersBySchool: Array<SuppressedCell & { schoolId: string }>;
  learnersByClassLevel: Array<SuppressedCell & { label: string }>;
  progressCompletion: {
    completed: SuppressedCell;
    inProgress: SuppressedCell;
    totalRecords: SuppressedCell;
  };
  privacy: {
    minimumCellSize: number;
    includesPersonalData: boolean;
    suppressionNote: string;
  };
}

export interface OrganizationMember {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: string;
  portal?: string | null;
  organizationId: string | null;
  status: string;
  createdAt?: string | number | null;
}

export interface OrganizationMembersResponse {
  ok: true;
  organizationId: string;
  members: OrganizationMember[];
}

export interface ProvisionMemberInput {
  name: string;
  email: string;
  username?: string;
  role?: 'org_member' | 'org_admin';
}

export interface ProvisionMemberResult {
  ok: true;
  organizationId: string;
  member: OrganizationMember;
  activationToken: string;
  expiresAt: string;
}

export class OrgApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message?: string) {
    super(message || code || 'organization-api-error');
    this.name = 'OrgApiError';
    this.status = status;
    this.code = code;
  }
}

import { loadValidOfflineSession } from '../../../lib/authClient';
import { loadWorkspaceSnapshot, saveWorkspaceSnapshot } from '../../../lib/offlineWorkspaceCache';

function currentUserId(): string | null {
  return loadValidOfflineSession()?.user?.id ?? null;
}

async function requestJson<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: options.body == null ? undefined : JSON.stringify(options.body),
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const failure = (data ?? {}) as { error?: string; message?: string };
    throw new OrgApiError(
      response.status,
      failure.error || 'request-failed',
      failure.message || failure.error || `Request failed (${response.status})`,
    );
  }
  return data as T;
}

export async function fetchOrganizationOverview(): Promise<OrganizationOverview & { fromOfflineCache?: boolean }> {
  const endpointKey = '/api/organizations/overview';
  try {
    const result = await requestJson<OrganizationOverview>(endpointKey);
    const userId = currentUserId();
    if (userId) {
      // Organisation metadata and aggregate counts are safe offline.
      void saveWorkspaceSnapshot(userId, endpointKey, result);
    }
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<OrganizationOverview>(userId, endpointKey);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}

export async function fetchOrganizationReport(): Promise<OrganizationReport & { fromOfflineCache?: boolean }> {
  const endpointKey = '/api/organizations/reports';
  try {
    const result = await requestJson<OrganizationReport>(endpointKey);
    const userId = currentUserId();
    if (userId) void saveWorkspaceSnapshot(userId, endpointKey, result);
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<OrganizationReport>(userId, endpointKey);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}

export async function fetchOrganizationMembers(): Promise<OrganizationMembersResponse & { fromOfflineCache?: boolean }> {
  const endpointKey = '/api/organizations/members';
  try {
    const result = await requestJson<OrganizationMembersResponse>(endpointKey);
    const userId = currentUserId();
    // Member records include names, emails and roles: do not write them offline.
    if (userId) void saveWorkspaceSnapshot(userId, endpointKey, result, { persist: false });
    return result;
  } catch (error) {
    const userId = currentUserId();
    if (userId) {
      const cached = await loadWorkspaceSnapshot<OrganizationMembersResponse>(userId, endpointKey);
      if (cached) return { ...cached, fromOfflineCache: true };
    }
    throw error;
  }
}

export function provisionOrganizationMember(
  input: ProvisionMemberInput,
): Promise<ProvisionMemberResult> {
  return requestJson('/api/organizations/members/provision', {
    method: 'POST',
    body: input,
  });
}

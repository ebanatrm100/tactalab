export type DeveloperRole =
  | 'platform_admin'
  | 'frontend_eng'
  | 'backend_eng'
  | 'qa_accessibility'
  | 'partnerships_compliance'
  | 'infra_deploy';

export interface TactaOverview {
  ok: true;
  service: string;
  nodeVersion: string;
  uptimeSeconds: number;
  storageMode: 'postgres' | 'json-file' | string;
  environment: 'production' | 'development' | string;
  counts: {
    users: number;
    activeSessions: number;
    schools: number;
    organizations: number;
    lessons: number;
    students: number;
    auditLogs: number;
  };
  securityStatus: {
    serverSessions: boolean;
    csrfProtection: boolean;
    rateLimiting: boolean;
    tenantIsolation: boolean;
  };
  generatedAt?: string;
}

export interface TactaDeveloper {
  id: string;
  name: string;
  email: string;
  developerRole: DeveloperRole | string | null;
  developerTitle?: string | null;
  developerDomain?: string | null;
  status: string;
  createdAt: string | number | null;
  lastLoginAt: string | null;
}

export interface TactaTeam {
  ok: true;
  viewer: {
    id: string;
    developerRole: DeveloperRole | string | null;
  };
  developers: TactaDeveloper[];
  maxAccounts: number;
  remainingSlots: number;
}

export interface ProvisionDeveloperInput {
  name: string;
  email: string;
  username?: string;
  developerRole: DeveloperRole;
}

export interface ProvisionDeveloperResult {
  ok: true;
  developer: TactaDeveloper;
  activationToken: string;
  expiresAt: string;
  maxAccounts: number;
  remainingSlots: number;
}

export interface UpdateDeveloperInput {
  developerId: string;
  developerRole?: DeveloperRole;
  status?: 'active' | 'suspended';
}

export interface UpdateDeveloperResult {
  ok: true;
  developer: TactaDeveloper;
}

export interface TactaAuditLog {
  id: string | null;
  action: string;
  actorId: string | null;
  actorName: string | null;
  role: string | null;
  portal: string | null;
  entityType: string | null;
  entityId: string | null;
  detail: string | null;
  status: string;
  at: string | number | null;
}

export interface TactaAuditLogsResponse {
  ok: true;
  count: number;
  limit: number;
  logs: TactaAuditLog[];
}

export class TactaApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message?: string) {
    super(message || code || 'tacta-api-error');
    this.name = 'TactaApiError';
    this.status = status;
    this.code = code;
  }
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
    throw new TactaApiError(
      response.status,
      failure.error || 'request-failed',
      failure.message || failure.error || `Request failed (${response.status})`,
    );
  }
  return data as T;
}

export function fetchTactaOverview(): Promise<TactaOverview> {
  return requestJson('/api/tacta/overview');
}

export function fetchTactaTeam(): Promise<TactaTeam> {
  return requestJson('/api/tacta/team');
}

export function provisionTactaDeveloper(
  input: ProvisionDeveloperInput,
): Promise<ProvisionDeveloperResult> {
  return requestJson('/api/tacta/developers/provision', { method: 'POST', body: input });
}

export function updateTactaDeveloper(
  input: UpdateDeveloperInput,
): Promise<UpdateDeveloperResult> {
  return requestJson('/api/tacta/developers/update', { method: 'POST', body: input });
}

export function fetchTactaAuditLogs(): Promise<TactaAuditLogsResponse> {
  return requestJson('/api/tacta/audit-logs');
}

export interface SchoolRecord { id: string; name: string; province?: string; district?: string; sector?: string; schoolCode?: string; }
export interface OrganizationRecord { id: string; name: string; category?: string; verificationStatus?: string; approvedProgrammes?: string[]; linkedSchoolIds?: string[]; }

export function fetchTactaSchools(): Promise<{ ok: true; schools: SchoolRecord[] }> {
  return requestJson('/api/tacta/schools');
}
export function createTactaSchool(body: Record<string, unknown>): Promise<{ ok: true; school: SchoolRecord; activationToken?: string | null; expiresAt?: string | null }> {
  return requestJson('/api/tacta/schools', { method: 'POST', body });
}
export function fetchTactaOrganizations(): Promise<{ ok: true; organizations: OrganizationRecord[] }> {
  return requestJson('/api/tacta/organizations');
}
export function createTactaOrganization(body: Record<string, unknown>): Promise<{ ok: true; organization: OrganizationRecord; activationToken?: string | null; expiresAt?: string | null }> {
  return requestJson('/api/tacta/organizations', { method: 'POST', body });
}

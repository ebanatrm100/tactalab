import type { Role } from '../types';
import { clearUserWorkspaceCache } from './offlineWorkspaceCache';

export interface ServerUser {
  id: string;
  name?: string;
  email?: string;
  username?: string | null;
  role: Role | string;
  portal?: string | null;
  schoolId?: string | null;
  schoolCode?: string | null;
  organizationId?: string | null;
  status?: string;
  avatar?: string | null;
  studentId?: string;
  childIds?: string[];
  createdAt?: number | string | null;
  updatedAt?: number | string | null;
  [key: string]: unknown;
}

export interface OfflineSessionRecord {
  user: ServerUser;
  cachedAt: number;
  offlineExpiresAt: number;
  sharedDevice?: boolean;
}

export type AuthFailure = {
  ok: false;
  status: number;
  error: string;
  message: string;
  locked?: boolean;
  retryAfterSeconds?: number;
};

export type AuthSuccess<T extends object = object> = { ok: true } & T;

export const OFFLINE_SESSION_KEY = 'tactalab.offlineSession.v1';
export const OFFLINE_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const SHARED_DEVICE_OFFLINE_TTL_MS = 2 * 60 * 60 * 1000;

const SAFE_USER_FIELDS = [
  'id',
  'name',
  'email',
  'username',
  'role',
  'portal',
  'schoolId',
  'schoolCode',
  'organizationId',
  'status',
  'avatar',
  'studentId',
  'childIds',
  'createdAt',
  'updatedAt',
] as const;

const memoryFallback = new Map<string, string>();

function getStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    const candidate = (globalThis as unknown as { localStorage?: Storage }).localStorage;
    if (candidate && typeof candidate.getItem === 'function') {
      return candidate;
    }
  } catch {
    /* fall through to memory fallback */
  }
  return {
    getItem: (key) => memoryFallback.get(key) ?? null,
    setItem: (key, value) => {
      memoryFallback.set(key, value);
    },
    removeItem: (key) => {
      memoryFallback.delete(key);
    },
  };
}

function sanitizeUser(raw: unknown): ServerUser {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const safe: Record<string, unknown> = {};
  for (const field of SAFE_USER_FIELDS) {
    const value = source[field];
    if (value === undefined) continue;
    if (field === 'childIds') {
      if (Array.isArray(value)) safe.childIds = value.filter((item) => typeof item === 'string');
      continue;
    }
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      value === null
    ) {
      safe[field] = value;
    }
  }
  safe.id = typeof safe.id === 'string' ? safe.id : '';
  safe.role = typeof safe.role === 'string' ? safe.role : '';
  return safe as ServerUser;
}

/** Persists only a safe user projection for at most 24 hours (2 hours on a shared device). */
export function saveOfflineSession(
  user: unknown,
  optionsOrNow?: { sharedDevice?: boolean; now?: number } | number,
  nowArg?: number,
): OfflineSessionRecord {
  let sharedDevice = false;
  let now = Date.now();
  if (typeof optionsOrNow === 'number') {
    now = optionsOrNow;
  } else if (optionsOrNow && typeof optionsOrNow === 'object') {
    sharedDevice = Boolean(optionsOrNow.sharedDevice);
    if (typeof optionsOrNow.now === 'number') now = optionsOrNow.now;
  }
  if (typeof nowArg === 'number') now = nowArg;
  const ttl = sharedDevice ? SHARED_DEVICE_OFFLINE_TTL_MS : OFFLINE_SESSION_TTL_MS;
  const record: OfflineSessionRecord = {
    user: sanitizeUser(user),
    cachedAt: now,
    offlineExpiresAt: now + ttl,
    ...(sharedDevice ? { sharedDevice: true } : {}),
  };
  try {
    getStorage().setItem(OFFLINE_SESSION_KEY, JSON.stringify(record));
  } catch {
    /* storage can be full or blocked; offline cache is best-effort */
  }
  return record;
}

/** Loads the cached session when it is valid and not older than 24 hours. */
export function loadValidOfflineSession(now = Date.now()): OfflineSessionRecord | null {
  let raw: string | null = null;
  try {
    raw = getStorage().getItem(OFFLINE_SESSION_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    clearOfflineSession();
    return null;
  }
  if (!parsed || typeof parsed !== 'object') {
    clearOfflineSession();
    return null;
  }
  const record = parsed as Partial<OfflineSessionRecord>;
  const cachedAt = Number(record.cachedAt);
  const offlineExpiresAt = Number(record.offlineExpiresAt);
  if (
    !record.user ||
    typeof record.user !== 'object' ||
    !Number.isFinite(cachedAt) ||
    !Number.isFinite(offlineExpiresAt)
  ) {
    clearOfflineSession();
    return null;
  }
  const sharedDevice = record.sharedDevice === true;
  const maxTtl = sharedDevice ? SHARED_DEVICE_OFFLINE_TTL_MS : OFFLINE_SESSION_TTL_MS;
  const maxAllowedExpiry = cachedAt + maxTtl;
  if (now > offlineExpiresAt || now > maxAllowedExpiry) {
    clearOfflineSession();
    return null;
  }
  return {
    user: sanitizeUser(record.user),
    cachedAt,
    offlineExpiresAt: Math.min(offlineExpiresAt, maxAllowedExpiry),
    ...(sharedDevice ? { sharedDevice: true } : {}),
  };
}

export function clearOfflineSession(): void {
  let cachedUserId: string | null = null;
  try {
    const raw = getStorage().getItem(OFFLINE_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { user?: { id?: unknown } };
      if (typeof parsed?.user?.id === 'string') cachedUserId = parsed.user.id;
    }
  } catch {
    /* ignore malformed session data */
  }
  try {
    const storage = getStorage();
    storage.removeItem(OFFLINE_SESSION_KEY);
    // Clear transient session/auth tokens without touching unrelated device data.
    const keysToRemove: string[] = [];
    const storageWithKeys = storage as Storage & { keys?: () => string[] };
    if (typeof (storage as any).length === 'number' && typeof (storage as any).key === 'function') {
      for (let i = 0; i < (storage as any).length; i += 1) {
        const key = (storage as any).key(i);
        if (!key) continue;
        if (key.startsWith('tactalab.') && /session|token|auth|offline/i.test(key)) {
          keysToRemove.push(key);
        }
      }
    }
    for (const key of keysToRemove) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore storage errors */
      }
    }
  } catch {
    /* ignore storage errors */
  }
  if (cachedUserId) void clearUserWorkspaceCache(cachedUserId);
  memoryFallback.delete(OFFLINE_SESSION_KEY);
  for (const key of Array.from(memoryFallback.keys())) {
    if (key.startsWith('tactalab.') && /session|token|auth|offline/i.test(key)) {
      memoryFallback.delete(key);
    }
  }
}

interface JsonRequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
}

async function requestJson(path: string, options: JsonRequestOptions = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = options.timeoutMs ?? 10000;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(path, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller?.signal,
    });
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { response, data };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

function failureFrom(status: number, data: any, fallbackMessage: string): AuthFailure {
  return {
    ok: false,
    status,
    error: typeof data?.error === 'string' ? data.error : 'auth-failed',
    message: typeof data?.message === 'string' && data.message ? data.message : fallbackMessage,
    ...(data?.locked ? { locked: true as const } : {}),
    ...(typeof data?.retryAfterSeconds === 'number'
      ? { retryAfterSeconds: data.retryAfterSeconds }
      : {}),
  };
}

export async function fetchBootstrapStatus(): Promise<{ needsBootstrap: boolean }> {
  const { response, data } = await requestJson('/api/auth/bootstrap-status', { method: 'GET' });
  if (!response.ok) throw new Error('bootstrap-status-failed');
  return { needsBootstrap: Boolean(data?.needsBootstrap) };
}

export async function submitBootstrap(payload: {
  name: string;
  email: string;
  password: string;
  role: 'director' | 'developer';
  schoolId?: string;
}): Promise<AuthSuccess<{ user: ServerUser }> | AuthFailure> {
  try {
    const { response, data } = await requestJson('/api/auth/bootstrap', {
      method: 'POST',
      body: payload,
    });
    if (response.ok && data?.user) return { ok: true, user: data.user as ServerUser };
    return failureFrom(
      response.status,
      data,
      response.status === 409 ? 'Bootstrap is already completed.' : 'Could not create the first account.',
    );
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'network-error',
      message: 'Cannot reach the TACTALAB server. Check your connection and try again.',
    };
  }
}

export async function loginWithServer(payload: {
  identifier: string;
  password: string;
  portal?: string;
  schoolCode?: string;
}): Promise<
  AuthSuccess<{ user: ServerUser; expiresAt?: string }> | AuthFailure
> {
  try {
    const { response, data } = await requestJson('/api/auth/login', {
      method: 'POST',
      body: payload,
    });
    if (response.ok && data?.user) {
      return { ok: true, user: data.user as ServerUser, expiresAt: data.expiresAt };
    }
    const fallback =
      response.status === 429
        ? 'Too many failed attempts. Try again later.'
        : response.status === 403
          ? 'This account cannot sign in here.'
          : 'Invalid credentials';
    return failureFrom(response.status, data, fallback);
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'network-error',
      message: 'Cannot reach the TACTALAB server. Check your connection and try again.',
    };
  }
}

export async function fetchServerSession(): Promise<
  | { authenticated: true; user: ServerUser; expiresAt?: string }
  | { authenticated: false }
  | { offline: true }
> {
  try {
    const { response, data } = await requestJson('/api/auth/session', {
      method: 'GET',
      timeoutMs: 6000,
    });
    if (response.status === 401 || response.status === 403) {
      clearOfflineSession();
      return { authenticated: false };
    }
    if (response.status === 503 || response.status >= 500) {
      return { offline: true };
    }
    if (!response.ok) {
      return { offline: true };
    }
    if (data?.authenticated && data?.user) {
      return {
        authenticated: true,
        user: data.user as ServerUser,
        expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
      };
    }
    clearOfflineSession();
    return { authenticated: false };
  } catch {
    return { offline: true };
  }
}

export async function logoutFromServer(): Promise<{ ok: true }> {
  clearOfflineSession();
  try {
    await requestJson('/api/auth/logout', { method: 'POST', body: {} });
  } catch {
    /* local sign-out still succeeds when the server is unreachable */
  }
  return { ok: true };
}

export async function activateAccount(payload: {
  token: string;
  password: string;
}): Promise<AuthSuccess<{ user: ServerUser }> | AuthFailure> {
  try {
    const { response, data } = await requestJson('/api/auth/activate', {
      method: 'POST',
      body: payload,
    });
    if (response.ok && data?.user) return { ok: true, user: data.user as ServerUser };
    return failureFrom(
      response.status,
      data,
      'Activation link is invalid or expired.',
    );
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'network-error',
      message: 'Cannot reach the TACTALAB server. Check your connection and try again.',
    };
  }
}

export async function requestAccountRecovery(payload: {
  email: string;
}): Promise<AuthSuccess<{ message: string; recoveryToken?: string }> | AuthFailure> {
  try {
    const { response, data } = await requestJson('/api/auth/recovery/request', {
      method: 'POST',
      body: payload,
    });
    if (response.ok) {
      return {
        ok: true,
        message:
          typeof data?.message === 'string'
            ? data.message
            : 'If an account exists for that identifier, recovery instructions have been sent.',
        ...(typeof data?.recoveryToken === 'string'
          ? { recoveryToken: data.recoveryToken }
          : {}),
      };
    }
    return failureFrom(response.status, data, 'Could not request account recovery.');
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'network-error',
      message: 'Cannot reach the TACTALAB server. Check your connection and try again.',
    };
  }
}

export type PortalSetupKey =
  | 'school_director'
  | 'school_teacher'
  | 'student'
  | 'organization'
  | 'tacta'
  | 'parent';

export type PortalSetupStatus = Record<PortalSetupKey, boolean>;

export async function fetchPortalSetupStatus(): Promise<{ status: PortalSetupStatus }> {
  const { response, data } = await requestJson('/api/auth/portal-setup-status', { method: 'GET' });
  if (!response.ok) throw new Error('portal-setup-status-failed');
  const source = data && typeof data.status === 'object' && data.status ? data.status : {};
  return {
    status: {
      school_director: Boolean(source.school_director),
      school_teacher: Boolean(source.school_teacher),
      student: Boolean(source.student),
      organization: Boolean(source.organization),
      tacta: Boolean(source.tacta),
      parent: Boolean(source.parent),
    },
  };
}

export async function submitPortalInitialSetup(payload: {
  portalKey: PortalSetupKey;
  name: string;
  email: string;
  password: string;
  schoolId?: string;
  organizationId?: string;
}): Promise<AuthSuccess<{ user: ServerUser }> | AuthFailure> {
  try {
    const { response, data } = await requestJson('/api/auth/portal-setup', {
      method: 'POST',
      body: payload,
    });
    if (response.ok && data?.user) return { ok: true, user: data.user as ServerUser };
    return failureFrom(response.status, data, 'Could not set the initial password.');
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'network-error',
      message: 'Cannot reach the TACTALAB server. Check your connection and try again.',
    };
  }
}

export async function changePasswordOnServer(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<AuthSuccess<object> | AuthFailure> {
  try {
    const { response, data } = await requestJson('/api/auth/change-password', {
      method: 'POST',
      body: payload,
    });
    if (response.ok) return { ok: true };
    return failureFrom(response.status, data, 'Could not change your password.');
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'network-error',
      message: 'Cannot reach the TACTALAB server. Check your connection and try again.',
    };
  }
}

export async function confirmAccountRecovery(payload: {
  token: string;
  password: string;
}): Promise<AuthSuccess<{ user: ServerUser }> | AuthFailure> {
  try {
    const { response, data } = await requestJson('/api/auth/recovery/confirm', {
      method: 'POST',
      body: payload,
    });
    if (response.ok && data?.user) return { ok: true, user: data.user as ServerUser };
    return failureFrom(response.status, data, 'Recovery link is invalid or expired.');
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'network-error',
      message: 'Cannot reach the TACTALAB server. Check your connection and try again.',
    };
  }
}

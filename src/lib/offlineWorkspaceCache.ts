import { idbDelete, idbGet, idbGetAll, idbPut } from './idb';

export interface WorkspaceSnapshot<T = unknown> {
  userId: string;
  endpointKey: string;
  data: T;
  cachedAt: number;
}

const PREFIX = 'offline-ws:';

export function workspaceCacheKey(userId: string, endpointKey: string): string {
  return `${PREFIX}${userId}:${endpointKey}`;
}

export function isWorkspaceCacheKeyForUser(key: string, userId: string): boolean {
  return key.startsWith(`${PREFIX}${userId}:`);
}

export type WorkspaceSnapshotOptions = { persist?: boolean };

/**
 * Save a successful GET result so it can be read when offline.
 * Sensitive or generated data passes { persist: false } and is never written.
 */
export async function saveWorkspaceSnapshot<T>(
  userId: string,
  endpointKey: string,
  data: T,
  options: WorkspaceSnapshotOptions = {},
): Promise<void> {
  if (!userId || !endpointKey) return;
  if (options?.persist === false) return;
  await idbPut('kv', {
    key: workspaceCacheKey(userId, endpointKey),
    value: {
      userId,
      endpointKey,
      data,
      cachedAt: Date.now(),
    } satisfies WorkspaceSnapshot<T>,
  });
}

export async function loadWorkspaceSnapshot<T = unknown>(
  userId: string,
  endpointKey: string,
): Promise<T | undefined> {
  if (!userId || !endpointKey) return undefined;
  const entry = await idbGet<{ key: string; value: WorkspaceSnapshot<T> }>(
    'kv',
    workspaceCacheKey(userId, endpointKey),
  );
  return entry?.value?.data;
}

export async function clearUserWorkspaceCache(userId: string): Promise<void> {
  if (!userId) return;
  const entries = await idbGetAll<{ key: string; value: unknown }>('kv');
  await Promise.all(
    entries
      .filter((entry) => isWorkspaceCacheKeyForUser(entry.key, userId))
      .map((entry) => idbDelete('kv', entry.key)),
  );
}

export async function listUserWorkspaceKeys(userId: string): Promise<string[]> {
  if (!userId) return [];
  const entries = await idbGetAll<{ key: string; value: unknown }>('kv');
  return entries
    .filter((entry) => isWorkspaceCacheKeyForUser(entry.key, userId))
    .map((entry) => entry.key);
}

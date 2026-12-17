/**
 * Tiny IndexedDB wrapper with a localStorage fallback.
 *
 * TACTALAB is local-first: lessons, profiles, progress and the sync outbox all
 * live here so the app keeps working with no network at all.
 */
export const DB_NAME = 'tactalab';
export const DB_VERSION = 2;
const STORES = ['kv', 'users', 'students', 'lessons', 'progress', 'outbox', 'keys', 'media', 'auditLog'] as const;
export type StoreName = (typeof STORES)[number];

const LS_PREFIX = 'tactalab.fallback.';

function getLocalStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> | null {
  try {
    const candidate = (globalThis as unknown as { localStorage?: Storage }).localStorage;
    if (candidate && typeof candidate.getItem === 'function') return candidate;
  } catch {
    /* ignore */
  }
  return null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function supported(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  if (!supported()) return Promise.reject(new Error('indexeddb-unavailable'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: store === 'kv' || store === 'keys' ? 'key' : 'id' });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexeddb-open-failed'));
    request.onblocked = () => reject(new Error('indexeddb-blocked'));
  }).catch((error) => {
    dbPromise = null;
    throw error;
  }) as Promise<IDBDatabase>;
  return dbPromise as Promise<IDBDatabase>;
}

export async function idbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  try {
    const db = await openDb();
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const request = tx.objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => reject(request.error);
    });
  } catch {
    const storage = getLocalStorage();
    if (!storage) return undefined;
    const raw = storage.getItem(LS_PREFIX + store + ':' + key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  }
}

export async function idbGetAll<T>(store: StoreName): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const request = tx.objectStore(store).getAll();
      request.onsuccess = () => resolve((request.result as T[]) ?? []);
      request.onerror = () => reject(request.error);
    });
  } catch {
    const storage = getLocalStorage();
    if (!storage) return [];
    const out: T[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(LS_PREFIX + store + ':')) {
        try {
          out.push(JSON.parse(localStorage.getItem(key) ?? 'null') as T);
        } catch {
          /* ignore corrupt fallback entry */
        }
      }
    }
    return out;
  }
}

export async function idbPut<T extends { id?: string; key?: string }>(
  store: StoreName,
  value: T,
): Promise<void> {
  const key = value.key ?? value.id;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const storage = getLocalStorage();
    if (!storage) return;
    if (!key) throw new Error('idb-put-requires-key');
    storage.setItem(LS_PREFIX + store + ':' + key, JSON.stringify(value));
  }
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const storage = getLocalStorage();
    if (!storage) return;
    storage.removeItem(LS_PREFIX + store + ':' + key);
  }
}

export async function idbClear(store: StoreName): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const storage = getLocalStorage();
    if (!storage) return;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(LS_PREFIX + store + ':')) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  }
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return { usage: est.usage ?? 0, quota: est.quota ?? 0 };
    }
  } catch {
    /* ignore */
  }
  return null;
}

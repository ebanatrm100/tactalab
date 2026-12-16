const DEFAULT_MAX_ATTEMPTS = 5;
const limiters = new Set();
const DEFAULT_LOCK_DURATION_MS = 15 * 60 * 1000;

function entryKey(ip, identifier) {
  return `${String(ip || 'unknown')}:${String(identifier || '').trim().toLowerCase()}`;
}

/**
 * Creates a dedicated login brute-force limiter.
 * The key combines the client IP and the normalized login identifier.
 */
export function createLoginRateLimiter(options = {}) {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const lockDurationMs = options.lockDurationMs ?? DEFAULT_LOCK_DURATION_MS;
  const windowMs = options.windowMs ?? lockDurationMs;
  const clock = typeof options.now === 'function' ? options.now : () => options.now ?? Date.now();
  const entries = new Map();

  function cleanup() {
    const current = clock();
    for (const [key, entry] of entries) {
      if (entry.lockedUntil) {
        if (entry.lockedUntil <= current) entries.delete(key);
      } else if (entry.expiresAt <= current) {
        entries.delete(key);
      }
    }
  }

  function check(ip, identifier) {
    cleanup();
    const key = entryKey(ip, identifier);
    const entry = entries.get(key);
    const current = clock();
    if (entry && entry.lockedUntil && entry.lockedUntil > current) {
      return {
        locked: true,
        attempts: entry.attempts,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - current) / 1000)),
        lockedUntil: new Date(entry.lockedUntil).toISOString(),
      };
    }
    const attempts = entry?.attempts ?? 0;
    return {
      locked: false,
      attempts,
      remaining: Math.max(0, maxAttempts - attempts),
      retryAfterSeconds: 0,
    };
  }

  function recordFailure(ip, identifier) {
    cleanup();
    const key = entryKey(ip, identifier);
    const current = clock();
    let entry = entries.get(key);
    if (!entry) {
      entry = { attempts: 0, expiresAt: current + windowMs, lockedUntil: null };
    }
    if (entry.lockedUntil && entry.lockedUntil > current) {
      return check(ip, identifier);
    }
    entry.attempts += 1;
    entry.expiresAt = current + windowMs;
    if (entry.attempts >= maxAttempts) {
      entry.lockedUntil = current + lockDurationMs;
    }
    entries.set(key, entry);
    return check(ip, identifier);
  }

  function reset(ip, identifier) {
    entries.delete(entryKey(ip, identifier));
  }

  function clearRateLimitsForIdentifier(identifier) {
    const normalized = String(identifier ?? '').trim().toLowerCase();
    if (!normalized) return;
    const suffix = `:${normalized}`;
    for (const key of [...entries.keys()]) {
      if (key.endsWith(suffix)) entries.delete(key);
    }
  }

  function clear() {
    entries.clear();
  }

  function size() {
    cleanup();
    return entries.size;
  }

  const limiter = {
    check,
    recordFailure,
    reset,
    cleanup,
    clear,
    size,
    maxAttempts,
    lockDurationMs,
    clearRateLimitsForIdentifier,
  };
  limiters.add(limiter);
  return limiter;
}

export const defaultLoginRateLimiter = createLoginRateLimiter();

export function clearRateLimitsForIdentifier(identifier) {
  for (const limiter of limiters) {
    if (limiter && typeof limiter.clearRateLimitsForIdentifier === 'function') {
      limiter.clearRateLimitsForIdentifier(identifier);
    }
  }
}

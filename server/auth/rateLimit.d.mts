export interface RateLimitResult {
  locked: boolean;
  attempts: number;
  remaining: number;
  retryAfterSeconds: number;
  lockedUntil?: string;
}

export interface LoginRateLimiter {
  check(ip: string, identifier: string): RateLimitResult;
  recordFailure(ip: string, identifier: string): RateLimitResult;
  reset(ip: string, identifier: string): void;
  clearRateLimitsForIdentifier(identifier: string): void;
  cleanup(): void;
  clear(): void;
  size(): number;
  maxAttempts: number;
  lockDurationMs: number;
}

export interface LoginRateLimiterOptions {
  maxAttempts?: number;
  lockDurationMs?: number;
  windowMs?: number;
  now?: number | (() => number);
}

export function createLoginRateLimiter(options?: LoginRateLimiterOptions): LoginRateLimiter;
export const defaultLoginRateLimiter: LoginRateLimiter;
export function clearRateLimitsForIdentifier(identifier: string): void;

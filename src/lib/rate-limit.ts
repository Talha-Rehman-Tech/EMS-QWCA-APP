/**
 * Lightweight zero-cost in-memory sliding-window rate limiter for login protection.
 * Note: In multi-instance serverless hosting, each warm instance tracks its own window,
 * which still blunts rapid single-instance brute-force attacks without paid Redis.
 */

interface Bucket {
  attempts: number[];
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 2000;

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - params.windowMs;

  // Prevent unbounded memory growth
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets.entries()) {
      const fresh = b.attempts.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(k);
      else b.attempts = fresh;
    }
  }

  const bucket = buckets.get(params.key) ?? { attempts: [] };
  const recent = bucket.attempts.filter((t) => t > cutoff);
  if (recent.length >= params.limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + params.windowMs - now) / 1000)
    );
    buckets.set(params.key, { attempts: recent });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  buckets.set(params.key, { attempts: recent });
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

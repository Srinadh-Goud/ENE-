/**
 * Sliding-window in-memory rate limiter for protecting Live API sessions
 * against guest or per-client abuse.
 */
export class SlidingWindowRateLimiter {
  constructor({ maxRequests = 5, windowMs = 60 * 60 * 1000 } = {}) {
    this.maxRequests = Math.max(1, Number(maxRequests) || 5);
    this.windowMs = Math.max(1000, Number(windowMs) || 3600000);
    this.buckets = new Map();
  }

  prune(key, now = Date.now()) {
    const timestamps = this.buckets.get(key) || [];
    const cutoff = now - this.windowMs;
    const recent = timestamps.filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      this.buckets.delete(key);
    } else {
      this.buckets.set(key, recent);
    }
    return recent;
  }

  checkAndConsume(key, now = Date.now()) {
    const safeKey = String(key || 'anonymous');
    const recent = this.prune(safeKey, now);
    if (recent.length >= this.maxRequests) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }
    recent.push(now);
    this.buckets.set(safeKey, recent);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }
}

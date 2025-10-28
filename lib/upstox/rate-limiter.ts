/**
 * Advanced Rate Limiter for Upstox API
 * Implements sliding window algorithm with Redis backend
 * Supports: 500 req/min and 2000 req/30min limits
 */

import { redis } from '@/lib/cache/redis';
import { RateLimitExceededError, RateLimitInfo } from './types';

// ============================================================================
// CONFIGURATION
// ============================================================================

export const RATE_LIMIT_CONFIG = {
  // Per-minute limit
  MINUTE: {
    limit: 500,
    windowMs: 60 * 1000, // 1 minute
    keyPrefix: 'upstox:ratelimit:minute:',
  },
  // Per-30-minute limit
  HALF_HOUR: {
    limit: 2000,
    windowMs: 30 * 60 * 1000, // 30 minutes
    keyPrefix: 'upstox:ratelimit:halfhour:',
  },
} as const;

// ============================================================================
// RATE LIMITER CLASS
// ============================================================================

export class UpstoxRateLimiter {
  private identifier: string;

  constructor(identifier: string = 'global') {
    this.identifier = identifier;
  }

  /**
   * Check if request can proceed (checks both limits)
   * Returns rate limit info or throws RateLimitExceededError
   */
  async checkLimit(): Promise<RateLimitInfo> {
    const minuteCheck = await this.checkSlidingWindow(
      RATE_LIMIT_CONFIG.MINUTE.limit,
      RATE_LIMIT_CONFIG.MINUTE.windowMs,
      RATE_LIMIT_CONFIG.MINUTE.keyPrefix
    );

    if (!minuteCheck.allowed) {
      throw new RateLimitExceededError(
        `Rate limit exceeded: ${RATE_LIMIT_CONFIG.MINUTE.limit} requests per minute`,
        minuteCheck.retryAfter || 60,
        RATE_LIMIT_CONFIG.MINUTE.limit,
        minuteCheck.remaining
      );
    }

    const halfHourCheck = await this.checkSlidingWindow(
      RATE_LIMIT_CONFIG.HALF_HOUR.limit,
      RATE_LIMIT_CONFIG.HALF_HOUR.windowMs,
      RATE_LIMIT_CONFIG.HALF_HOUR.keyPrefix
    );

    if (!halfHourCheck.allowed) {
      throw new RateLimitExceededError(
        `Rate limit exceeded: ${RATE_LIMIT_CONFIG.HALF_HOUR.limit} requests per 30 minutes`,
        halfHourCheck.retryAfter || 1800,
        RATE_LIMIT_CONFIG.HALF_HOUR.limit,
        halfHourCheck.remaining
      );
    }

    // Return the most restrictive limit info
    return {
      limit: minuteCheck.limit,
      remaining: Math.min(minuteCheck.remaining, halfHourCheck.remaining),
      reset: new Date(Math.min(minuteCheck.resetAt, halfHourCheck.resetAt)),
    };
  }

  /**
   * Consume a token (record request)
   * Returns updated rate limit info
   */
  async consume(): Promise<RateLimitInfo> {
    // Check limits first
    await this.checkLimit();

    // Record request in both windows
    await Promise.all([
      this.recordRequest(
        RATE_LIMIT_CONFIG.MINUTE.keyPrefix,
        RATE_LIMIT_CONFIG.MINUTE.windowMs
      ),
      this.recordRequest(
        RATE_LIMIT_CONFIG.HALF_HOUR.keyPrefix,
        RATE_LIMIT_CONFIG.HALF_HOUR.windowMs
      ),
    ]);

    // Return updated rate limit info
    return this.getRateLimitInfo();
  }

  /**
   * Get current rate limit status without consuming
   */
  async getRateLimitInfo(): Promise<RateLimitInfo> {
    const minuteCount = await this.getRequestCount(
      RATE_LIMIT_CONFIG.MINUTE.keyPrefix,
      RATE_LIMIT_CONFIG.MINUTE.windowMs
    );

    const halfHourCount = await this.getRequestCount(
      RATE_LIMIT_CONFIG.HALF_HOUR.keyPrefix,
      RATE_LIMIT_CONFIG.HALF_HOUR.windowMs
    );

    const minuteRemaining = Math.max(
      0,
      RATE_LIMIT_CONFIG.MINUTE.limit - minuteCount
    );
    const halfHourRemaining = Math.max(
      0,
      RATE_LIMIT_CONFIG.HALF_HOUR.limit - halfHourCount
    );

    return {
      limit: RATE_LIMIT_CONFIG.MINUTE.limit,
      remaining: Math.min(minuteRemaining, halfHourRemaining),
      reset: new Date(Date.now() + RATE_LIMIT_CONFIG.MINUTE.windowMs),
    };
  }

  /**
   * Reset rate limits (for testing or emergency)
   */
  async reset(): Promise<void> {
    const keys = [
      this.getKey(RATE_LIMIT_CONFIG.MINUTE.keyPrefix),
      this.getKey(RATE_LIMIT_CONFIG.HALF_HOUR.keyPrefix),
    ];

    await Promise.all(keys.map((key) => redis.del(key)));
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Sliding window rate limit check
   */
  private async checkSlidingWindow(
    limit: number,
    windowMs: number,
    keyPrefix: string
  ): Promise<{
    allowed: boolean;
    remaining: number;
    limit: number;
    resetAt: number;
    retryAfter?: number;
  }> {
    const key = this.getKey(keyPrefix);
    const now = Date.now();
    const windowStart = now - windowMs;

    try {
      // Get all requests in the current window
      const requests = await this.getRequestsInWindow(key, windowStart, now);
      const count = requests.length;

      const remaining = Math.max(0, limit - count);
      const allowed = count < limit;

      const resetAt = now + windowMs;
      let retryAfter: number | undefined;

      if (!allowed && requests.length > 0) {
        // Calculate when the oldest request will expire
        const oldestRequest = Math.min(...requests);
        retryAfter = Math.ceil((oldestRequest + windowMs - now) / 1000);
      }

      return {
        allowed,
        remaining,
        limit,
        resetAt,
        retryAfter,
      };
    } catch (error) {
      console.error('Rate limit check error:', error);
      // On error, allow the request (fail open)
      return {
        allowed: true,
        remaining: limit,
        limit,
        resetAt: now + windowMs,
      };
    }
  }

  /**
   * Record a request timestamp
   */
  private async recordRequest(keyPrefix: string, windowMs: number): Promise<void> {
    const key = this.getKey(keyPrefix);
    const now = Date.now();
    const windowStart = now - windowMs;

    try {
      // Use sorted set to store timestamps
      await redis.zadd(key, { score: now, member: `${now}-${Math.random()}` });

      // Remove old entries outside the window
      await redis.zremrangebyscore(key, 0, windowStart);

      // Set expiry on the key
      await redis.expire(key, Math.ceil(windowMs / 1000));
    } catch (error) {
      console.error('Record request error:', error);
    }
  }

  /**
   * Get request count in current window
   */
  private async getRequestCount(
    keyPrefix: string,
    windowMs: number
  ): Promise<number> {
    const key = this.getKey(keyPrefix);
    const now = Date.now();
    const windowStart = now - windowMs;

    try {
      const count = await redis.zcount(key, windowStart, now);
      return count;
    } catch (error) {
      console.error('Get request count error:', error);
      return 0;
    }
  }

  /**
   * Get all request timestamps in window
   */
  private async getRequestsInWindow(
    key: string,
    start: number,
    end: number
  ): Promise<number[]> {
    try {
      // Use zrange with BYSCORE option for Upstash Redis
      const members = await redis.zrange(key, start, end, { byScore: true }) as string[];

      // Extract timestamps from members (format: "timestamp-random")
      return members.map((member) => {
        const timestamp = member.split('-')[0];
        return parseInt(timestamp, 10);
      });
    } catch (error) {
      console.error('Get requests in window error:', error);
      return [];
    }
  }

  /**
   * Generate Redis key
   */
  private getKey(prefix: string): string {
    return `${prefix}${this.identifier}`;
  }
}

// ============================================================================
// REQUEST QUEUE
// ============================================================================

export class RequestQueue {
  private queue: Array<{
    execute: () => Promise<any>;
    resolve: (value: any) => void;
    reject: (error: any) => void;
  }> = [];

  private processing = false;
  private rateLimiter: UpstoxRateLimiter;

  constructor(identifier: string = 'global') {
    this.rateLimiter = new UpstoxRateLimiter(identifier);
  }

  /**
   * Add request to queue
   */
  async enqueue<T>(execute: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push({ execute, resolve, reject });
      this.processQueue();
    });
  }

  /**
   * Process queue with rate limiting
   */
  private async processQueue(): Promise<void> {
    if (this.processing || this.queue.length === 0) {
      return;
    }

    this.processing = true;

    while (this.queue.length > 0) {
      const item = this.queue.shift();
      if (!item) break;

      try {
        // Check rate limit
        await this.rateLimiter.consume();

        // Execute request
        const result = await item.execute();
        item.resolve(result);
      } catch (error) {
        if (error instanceof RateLimitExceededError) {
          // Put item back at front of queue
          this.queue.unshift(item);

          // Wait for retry period
          console.log(`Rate limit hit, waiting ${error.retryAfter}s...`);
          await this.sleep(error.retryAfter * 1000);
        } else {
          item.reject(error);
        }
      }
    }

    this.processing = false;
  }

  /**
   * Get queue size
   */
  getQueueSize(): number {
    return this.queue.length;
  }

  /**
   * Clear queue
   */
  clear(): void {
    this.queue.forEach((item) => {
      item.reject(new Error('Queue cleared'));
    });
    this.queue = [];
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// ============================================================================
// RETRY LOGIC WITH EXPONENTIAL BACKOFF
// ============================================================================

export interface RetryOptions {
  maxRetries?: number;
  initialDelay?: number;
  maxDelay?: number;
  backoffMultiplier?: number;
  shouldRetry?: (error: any) => boolean;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 8000,
    backoffMultiplier = 2,
    shouldRetry = (error) => {
      // Retry on network errors and 5xx errors
      return (
        error.statusCode >= 500 ||
        error.name === 'NetworkError' ||
        error.code === 'ECONNRESET'
      );
    },
  } = options;

  let lastError: any;
  let delay = initialDelay;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      // Don't retry if this is the last attempt
      if (attempt === maxRetries) {
        break;
      }

      // Check if we should retry this error
      if (!shouldRetry(error)) {
        throw error;
      }

      // Calculate delay with exponential backoff
      const currentDelay = Math.min(delay, maxDelay);
      console.log(
        `Attempt ${attempt + 1}/${maxRetries + 1} failed, retrying in ${
          currentDelay / 1000
        }s...`
      );

      await sleep(currentDelay);
      delay *= backoffMultiplier;
    }
  }

  throw lastError;
}

/**
 * Sleep utility
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// MONITORING
// ============================================================================

export class RateLimitMonitor {
  private rateLimiter: UpstoxRateLimiter;
  private metrics = {
    totalRequests: 0,
    rateLimitHits: 0,
    queuedRequests: 0,
  };

  constructor(identifier: string = 'global') {
    this.rateLimiter = new UpstoxRateLimiter(identifier);
  }

  async recordRequest(): Promise<void> {
    this.metrics.totalRequests++;
  }

  recordRateLimitHit(): void {
    this.metrics.rateLimitHits++;
  }

  recordQueuedRequest(): void {
    this.metrics.queuedRequests++;
  }

  async getStatus(): Promise<{
    rateLimitInfo: RateLimitInfo;
    metrics: {
      totalRequests: number;
      rateLimitHits: number;
      queuedRequests: number;
    };
    hitRate: string;
  }> {
    const rateLimitInfo = await this.rateLimiter.getRateLimitInfo();

    const hitRate =
      this.metrics.totalRequests > 0
        ? `${((this.metrics.rateLimitHits / this.metrics.totalRequests) * 100).toFixed(
            2
          )}%`
        : '0%';

    return {
      rateLimitInfo,
      metrics: { ...this.metrics },
      hitRate,
    };
  }

  resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      rateLimitHits: 0,
      queuedRequests: 0,
    };
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

export { sleep };

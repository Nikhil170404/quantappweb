import { redis, CachePrefix } from '@/lib/cache/redis';
import { RateLimitError, RateLimitInfo } from '@/types';

export interface RateLimiterOptions {
  identifier: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: Date;
  retryAfter?: number;
}

/**
 * Token bucket rate limiter using Redis
 */
export class RateLimiter {
  private identifier: string;
  private limit: number;
  private windowMs: number;

  constructor(options: RateLimiterOptions) {
    this.identifier = options.identifier;
    this.limit = options.limit;
    this.windowMs = options.windowMs;
  }

  /**
   * Get the Redis key for this rate limiter
   */
  private getKey(): string {
    return `${CachePrefix.RATE_LIMIT}${this.identifier}`;
  }

  /**
   * Check if request is allowed and consume a token
   */
  async consume(): Promise<RateLimitResult> {
    const key = this.getKey();
    const now = Date.now();
    const windowStart = now - this.windowMs;

    try {
      // Get current count
      const currentCount = await redis.get<number>(key);
      const count = currentCount || 0;

      if (count >= this.limit) {
        // Rate limit exceeded
        const ttl = await redis.ttl(key);
        const resetTime = new Date(now + ttl * 1000);
        const retryAfter = Math.ceil(ttl);

        return {
          success: false,
          limit: this.limit,
          remaining: 0,
          reset: resetTime,
          retryAfter,
        };
      }

      // Increment counter
      const newCount = await redis.incr(key);

      // Set expiry on first request in window
      if (newCount === 1) {
        await redis.expire(key, Math.ceil(this.windowMs / 1000));
      }

      const ttl = await redis.ttl(key);
      const resetTime = new Date(now + ttl * 1000);

      return {
        success: true,
        limit: this.limit,
        remaining: Math.max(0, this.limit - newCount),
        reset: resetTime,
      };
    } catch (error) {
      console.error('Rate limiter error:', error);
      // On error, allow the request (fail open)
      return {
        success: true,
        limit: this.limit,
        remaining: this.limit,
        reset: new Date(now + this.windowMs),
      };
    }
  }

  /**
   * Check rate limit without consuming a token
   */
  async check(): Promise<RateLimitResult> {
    const key = this.getKey();
    const now = Date.now();

    try {
      const currentCount = await redis.get<number>(key);
      const count = currentCount || 0;

      const ttl = await redis.ttl(key);
      const resetTime = ttl > 0 ? new Date(now + ttl * 1000) : new Date(now + this.windowMs);

      if (count >= this.limit) {
        return {
          success: false,
          limit: this.limit,
          remaining: 0,
          reset: resetTime,
          retryAfter: Math.ceil(ttl),
        };
      }

      return {
        success: true,
        limit: this.limit,
        remaining: Math.max(0, this.limit - count),
        reset: resetTime,
      };
    } catch (error) {
      console.error('Rate limiter check error:', error);
      return {
        success: true,
        limit: this.limit,
        remaining: this.limit,
        reset: new Date(now + this.windowMs),
      };
    }
  }

  /**
   * Reset the rate limit for this identifier
   */
  async reset(): Promise<void> {
    const key = this.getKey();
    await redis.del(key);
  }

  /**
   * Get current rate limit status
   */
  async status(): Promise<RateLimitInfo> {
    const key = this.getKey();
    const now = Date.now();

    try {
      const currentCount = await redis.get<number>(key);
      const count = currentCount || 0;

      const ttl = await redis.ttl(key);
      const resetTime = ttl > 0 ? new Date(now + ttl * 1000) : new Date(now + this.windowMs);

      return {
        identifier: this.identifier,
        limit: this.limit,
        remaining: Math.max(0, this.limit - count),
        reset: resetTime,
        retryAfter: count >= this.limit ? Math.ceil(ttl) : undefined,
      };
    } catch (error) {
      console.error('Rate limiter status error:', error);
      return {
        identifier: this.identifier,
        limit: this.limit,
        remaining: this.limit,
        reset: new Date(now + this.windowMs),
      };
    }
  }
}

/**
 * Rate limiter configurations for different services
 */
export const RateLimiterConfig = {
  UPSTOX: {
    limit: parseInt(process.env.RATE_LIMIT_UPSTOX || '500'),
    windowMs: 60 * 1000, // 1 minute
  },
  GEMINI: {
    limit: parseInt(process.env.RATE_LIMIT_GEMINI || '15'),
    windowMs: 60 * 1000, // 1 minute
  },
  API: {
    limit: parseInt(process.env.RATE_LIMIT_API || '60'),
    windowMs: 60 * 1000, // 1 minute
  },
} as const;

/**
 * Create a rate limiter for Upstox API
 */
export function createUpstoxRateLimiter(userId?: string): RateLimiter {
  const identifier = `upstox:${userId || 'global'}`;
  return new RateLimiter({
    identifier,
    limit: RateLimiterConfig.UPSTOX.limit,
    windowMs: RateLimiterConfig.UPSTOX.windowMs,
  });
}

/**
 * Create a rate limiter for Gemini API
 */
export function createGeminiRateLimiter(userId?: string): RateLimiter {
  const identifier = `gemini:${userId || 'global'}`;
  return new RateLimiter({
    identifier,
    limit: RateLimiterConfig.GEMINI.limit,
    windowMs: RateLimiterConfig.GEMINI.windowMs,
  });
}

/**
 * Create a rate limiter for general API requests
 */
export function createAPIRateLimiter(identifier: string): RateLimiter {
  return new RateLimiter({
    identifier: `api:${identifier}`,
    limit: RateLimiterConfig.API.limit,
    windowMs: RateLimiterConfig.API.windowMs,
  });
}

/**
 * Middleware function to apply rate limiting
 */
export async function applyRateLimit(
  identifier: string,
  limit: number,
  windowMs: number
): Promise<void> {
  const rateLimiter = new RateLimiter({ identifier, limit, windowMs });
  const result = await rateLimiter.consume();

  if (!result.success) {
    throw new RateLimitError(
      `Rate limit exceeded. Try again in ${result.retryAfter} seconds`,
      result.retryAfter
    );
  }
}

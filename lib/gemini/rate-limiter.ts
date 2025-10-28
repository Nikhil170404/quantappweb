/**
 * Gemini API Rate Limiter with Daily Quota Tracking
 * Limits: 15 RPM, 1000 RPD (Requests Per Day)
 */

import { redis } from '@/lib/cache/redis';

// ============================================================================
// CONFIGURATION
// ============================================================================

export const GEMINI_LIMITS = {
  RPM: 15, // Requests per minute
  RPD: 1000, // Requests per day
  MINUTE_WINDOW: 60 * 1000, // 1 minute
  DAY_WINDOW: 24 * 60 * 60 * 1000, // 24 hours
} as const;

const REDIS_KEYS = {
  MINUTE: 'gemini:ratelimit:minute',
  DAY: 'gemini:ratelimit:day',
  DAILY_RESET: 'gemini:ratelimit:daily_reset',
} as const;

// ============================================================================
// TYPES
// ============================================================================

export interface GeminiQuotaInfo {
  minuteLimit: number;
  minuteRemaining: number;
  minuteResetAt: Date;
  dailyLimit: number;
  dailyRemaining: number;
  dailyResetAt: Date;
  quotaExhausted: boolean;
}

export class QuotaExhaustedError extends Error {
  constructor(
    message: string,
    public resetAt: Date,
    public remaining: number
  ) {
    super(message);
    this.name = 'QuotaExhaustedError';
  }
}

// ============================================================================
// RATE LIMITER CLASS
// ============================================================================

export class GeminiRateLimiter {
  /**
   * Check if request can proceed (checks both minute and daily limits)
   */
  async checkQuota(): Promise<GeminiQuotaInfo> {
    const [minuteCount, dailyCount] = await Promise.all([
      this.getMinuteCount(),
      this.getDailyCount(),
    ]);

    const now = Date.now();
    const minuteRemaining = Math.max(0, GEMINI_LIMITS.RPM - minuteCount);
    const dailyRemaining = Math.max(0, GEMINI_LIMITS.RPD - dailyCount);

    const dailyResetAt = await this.getDailyResetTime();
    const minuteResetAt = new Date(now + GEMINI_LIMITS.MINUTE_WINDOW);

    const quotaInfo: GeminiQuotaInfo = {
      minuteLimit: GEMINI_LIMITS.RPM,
      minuteRemaining,
      minuteResetAt,
      dailyLimit: GEMINI_LIMITS.RPD,
      dailyRemaining,
      dailyResetAt,
      quotaExhausted: minuteRemaining === 0 || dailyRemaining === 0,
    };

    return quotaInfo;
  }

  /**
   * Consume quota (record request)
   * Throws QuotaExhaustedError if limits exceeded
   */
  async consume(count: number = 1): Promise<GeminiQuotaInfo> {
    // Check quota first
    const quotaInfo = await this.checkQuota();

    if (quotaInfo.minuteRemaining < count) {
      throw new QuotaExhaustedError(
        `Minute quota exhausted. ${quotaInfo.minuteRemaining} remaining, ${count} requested.`,
        quotaInfo.minuteResetAt,
        quotaInfo.minuteRemaining
      );
    }

    if (quotaInfo.dailyRemaining < count) {
      throw new QuotaExhaustedError(
        `Daily quota exhausted. ${quotaInfo.dailyRemaining} remaining, ${count} requested.`,
        quotaInfo.dailyResetAt,
        quotaInfo.dailyRemaining
      );
    }

    // Record requests
    await Promise.all([
      this.incrementMinuteCount(count),
      this.incrementDailyCount(count),
    ]);

    // Return updated quota info
    return this.checkQuota();
  }

  /**
   * Reset counters (for testing or emergency)
   */
  async reset(): Promise<void> {
    await Promise.all([
      redis.del(REDIS_KEYS.MINUTE),
      redis.del(REDIS_KEYS.DAY),
      redis.del(REDIS_KEYS.DAILY_RESET),
    ]);
  }

  /**
   * Get current quota status
   */
  async getQuotaStatus(): Promise<{
    quota: GeminiQuotaInfo;
    usagePercent: {
      minute: string;
      daily: string;
    };
  }> {
    const quota = await this.checkQuota();

    const minuteUsed = GEMINI_LIMITS.RPM - quota.minuteRemaining;
    const dailyUsed = GEMINI_LIMITS.RPD - quota.dailyRemaining;

    return {
      quota,
      usagePercent: {
        minute: `${((minuteUsed / GEMINI_LIMITS.RPM) * 100).toFixed(2)}%`,
        daily: `${((dailyUsed / GEMINI_LIMITS.RPD) * 100).toFixed(2)}%`,
      },
    };
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Get minute request count
   */
  private async getMinuteCount(): Promise<number> {
    try {
      const count = await redis.get<number>(REDIS_KEYS.MINUTE);
      return count || 0;
    } catch (error) {
      console.error('Error getting minute count:', error);
      return 0;
    }
  }

  /**
   * Get daily request count (with automatic reset at midnight IST)
   */
  private async getDailyCount(): Promise<number> {
    try {
      // Check if we need to reset daily counter
      await this.checkDailyReset();

      const count = await redis.get<number>(REDIS_KEYS.DAY);
      return count || 0;
    } catch (error) {
      console.error('Error getting daily count:', error);
      return 0;
    }
  }

  /**
   * Increment minute counter
   */
  private async incrementMinuteCount(count: number = 1): Promise<void> {
    try {
      const current = await redis.incr(REDIS_KEYS.MINUTE);

      // Set expiry on first request
      if (current === count) {
        await redis.expire(REDIS_KEYS.MINUTE, 60); // 60 seconds
      }
    } catch (error) {
      console.error('Error incrementing minute count:', error);
    }
  }

  /**
   * Increment daily counter
   */
  private async incrementDailyCount(count: number = 1): Promise<void> {
    try {
      const current = await redis.get<number>(REDIS_KEYS.DAY);
      await redis.set(REDIS_KEYS.DAY, (current || 0) + count);

      // Set reset time on first request of the day
      if (!current) {
        const resetTime = this.getNextMidnightIST();
        await redis.set(REDIS_KEYS.DAILY_RESET, resetTime.getTime().toString());
      }
    } catch (error) {
      console.error('Error incrementing daily count:', error);
    }
  }

  /**
   * Check if daily counter should be reset (midnight IST)
   */
  private async checkDailyReset(): Promise<void> {
    try {
      const resetTimeStr = await redis.get<string>(REDIS_KEYS.DAILY_RESET);

      if (!resetTimeStr) {
        // No reset time set, initialize
        const resetTime = this.getNextMidnightIST();
        await redis.set(REDIS_KEYS.DAILY_RESET, resetTime.getTime().toString());
        return;
      }

      const resetTime = parseInt(resetTimeStr, 10);
      const now = Date.now();

      // If past reset time, reset counter
      if (now >= resetTime) {
        await redis.del(REDIS_KEYS.DAY);
        const nextResetTime = this.getNextMidnightIST();
        await redis.set(REDIS_KEYS.DAILY_RESET, nextResetTime.getTime().toString());

        console.log('✅ Daily Gemini quota reset at', new Date(now).toISOString());
      }
    } catch (error) {
      console.error('Error checking daily reset:', error);
    }
  }

  /**
   * Get daily reset time (midnight IST)
   */
  private async getDailyResetTime(): Promise<Date> {
    try {
      const resetTimeStr = await redis.get<string>(REDIS_KEYS.DAILY_RESET);

      if (!resetTimeStr) {
        return this.getNextMidnightIST();
      }

      return new Date(parseInt(resetTimeStr, 10));
    } catch (error) {
      console.error('Error getting daily reset time:', error);
      return this.getNextMidnightIST();
    }
  }

  /**
   * Calculate next midnight IST
   */
  private getNextMidnightIST(): Date {
    // IST is UTC+5:30
    const now = new Date();

    // Convert to IST
    const istOffset = 5.5 * 60 * 60 * 1000; // 5:30 in milliseconds
    const istTime = new Date(now.getTime() + istOffset);

    // Get next midnight IST
    const nextMidnight = new Date(istTime);
    nextMidnight.setUTCHours(0, 0, 0, 0);
    nextMidnight.setUTCDate(nextMidnight.getUTCDate() + 1);

    // Convert back to UTC
    return new Date(nextMidnight.getTime() - istOffset);
  }
}

// ============================================================================
// QUOTA MONITOR
// ============================================================================

export class QuotaMonitor {
  private rateLimiter: GeminiRateLimiter;
  private metrics = {
    totalRequests: 0,
    quotaExhaustedCount: 0,
    fallbackUsed: 0,
    lastRequestTime: new Date(),
  };

  constructor() {
    this.rateLimiter = new GeminiRateLimiter();
  }

  /**
   * Record a request
   */
  recordRequest(): void {
    this.metrics.totalRequests++;
    this.metrics.lastRequestTime = new Date();
  }

  /**
   * Record quota exhausted event
   */
  recordQuotaExhausted(): void {
    this.metrics.quotaExhaustedCount++;
  }

  /**
   * Record fallback usage
   */
  recordFallback(): void {
    this.metrics.fallbackUsed++;
  }

  /**
   * Get comprehensive dashboard data
   */
  async getDashboard(): Promise<{
    quota: GeminiQuotaInfo;
    usage: {
      minuteUsed: number;
      minutePercent: string;
      dailyUsed: number;
      dailyPercent: string;
    };
    metrics: {
      totalRequests: number;
      quotaExhaustedCount: number;
      fallbackUsed: number;
      lastRequestTime: Date;
    };
    projections: {
      estimatedDailyUsage: number;
      willExceedQuota: boolean;
      recommendBatching: boolean;
    };
    health: {
      status: 'healthy' | 'warning' | 'critical';
      message: string;
    };
  }> {
    const status = await this.rateLimiter.getQuotaStatus();
    const quota = status.quota;

    const minuteUsed = GEMINI_LIMITS.RPM - quota.minuteRemaining;
    const dailyUsed = GEMINI_LIMITS.RPD - quota.dailyRemaining;

    // Calculate projections
    const hoursElapsed = this.getHoursElapsedToday();
    const estimatedDailyUsage = hoursElapsed > 0
      ? Math.round((dailyUsed / hoursElapsed) * 24)
      : dailyUsed;

    const willExceedQuota = estimatedDailyUsage > GEMINI_LIMITS.RPD;
    const recommendBatching = dailyUsed > GEMINI_LIMITS.RPD * 0.7; // 70% used

    // Health status
    let health: { status: 'healthy' | 'warning' | 'critical'; message: string };

    if (quota.dailyRemaining < 50) {
      health = {
        status: 'critical',
        message: `Only ${quota.dailyRemaining} requests remaining today. Use fallback sentiment.`,
      };
    } else if (quota.dailyRemaining < 200) {
      health = {
        status: 'warning',
        message: `${quota.dailyRemaining} requests remaining. Increase batching.`,
      };
    } else {
      health = {
        status: 'healthy',
        message: 'Quota is healthy.',
      };
    }

    return {
      quota,
      usage: {
        minuteUsed,
        minutePercent: `${((minuteUsed / GEMINI_LIMITS.RPM) * 100).toFixed(2)}%`,
        dailyUsed,
        dailyPercent: `${((dailyUsed / GEMINI_LIMITS.RPD) * 100).toFixed(2)}%`,
      },
      metrics: { ...this.metrics },
      projections: {
        estimatedDailyUsage,
        willExceedQuota,
        recommendBatching,
      },
      health,
    };
  }

  /**
   * Reset metrics
   */
  resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      quotaExhaustedCount: 0,
      fallbackUsed: 0,
      lastRequestTime: new Date(),
    };
  }

  /**
   * Get hours elapsed today (IST)
   */
  private getHoursElapsedToday(): number {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istTime = new Date(now.getTime() + istOffset);

    const startOfDay = new Date(istTime);
    startOfDay.setUTCHours(0, 0, 0, 0);

    const elapsed = istTime.getTime() - startOfDay.getTime();
    return elapsed / (60 * 60 * 1000);
  }
}

// ============================================================================
// SINGLETON INSTANCES
// ============================================================================

let rateLimiterInstance: GeminiRateLimiter | null = null;
let quotaMonitorInstance: QuotaMonitor | null = null;

export function getGeminiRateLimiter(): GeminiRateLimiter {
  if (!rateLimiterInstance) {
    rateLimiterInstance = new GeminiRateLimiter();
  }
  return rateLimiterInstance;
}

export function getQuotaMonitor(): QuotaMonitor {
  if (!quotaMonitorInstance) {
    quotaMonitorInstance = new QuotaMonitor();
  }
  return quotaMonitorInstance;
}

// All classes are already exported inline with 'export class'

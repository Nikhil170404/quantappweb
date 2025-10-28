/**
 * Intelligent Caching Layer for Upstox API
 * Implements TTL strategies based on data volatility
 */

import { redis } from '@/lib/cache/redis';
import { CachedResponse } from './types';

// ============================================================================
// CACHE CONFIGURATION
// ============================================================================

export const CACHE_TTL = {
  // Real-time data - very short TTL
  LTP: 15, // 15 seconds for last traded price
  MARKET_QUOTE: 15, // 15 seconds for full quotes
  ORDER_BOOK: 5, // 5 seconds for order book depth

  // Semi-static data - medium TTL
  OHLC_1MIN: 60, // 1 minute candles cached for 60 seconds
  OHLC_5MIN: 300, // 5 minute candles cached for 5 minutes
  OHLC_15MIN: 900, // 15 minute candles cached for 15 minutes
  OHLC_1HOUR: 3600, // 1 hour candles cached for 1 hour
  OHLC_1DAY: 86400, // 1 day candles cached for 24 hours

  // Static data - long TTL
  INSTRUMENT_METADATA: 86400, // 24 hours
  USER_PROFILE: 3600, // 1 hour
  HOLDINGS: 300, // 5 minutes
  POSITIONS: 60, // 1 minute
} as const;

const CACHE_KEY_PREFIX = 'upstox:cache:';

// ============================================================================
// CACHE MANAGER CLASS
// ============================================================================

export class UpstoxCacheManager {
  /**
   * Get cached data
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const cacheKey = this.buildKey(key);
      const cached = await redis.get<string>(cacheKey);

      if (!cached) {
        return null;
      }

      const parsedData: CachedResponse<T> = JSON.parse(cached);

      // Double-check expiration
      if (new Date(parsedData.expiresAt) < new Date()) {
        await this.delete(key);
        return null;
      }

      return parsedData.data;
    } catch (error) {
      console.error('Cache get error:', error);
      return null;
    }
  }

  /**
   * Set cached data with TTL
   */
  async set<T>(key: string, data: T, ttl: number): Promise<void> {
    try {
      const cacheKey = this.buildKey(key);
      const now = new Date();

      const cachedResponse: CachedResponse<T> = {
        data,
        cachedAt: now,
        expiresAt: new Date(now.getTime() + ttl * 1000),
      };

      await redis.setex(cacheKey, ttl, JSON.stringify(cachedResponse));
    } catch (error) {
      console.error('Cache set error:', error);
      // Don't throw - caching is optional
    }
  }

  /**
   * Delete cached data
   */
  async delete(key: string): Promise<void> {
    try {
      const cacheKey = this.buildKey(key);
      await redis.del(cacheKey);
    } catch (error) {
      console.error('Cache delete error:', error);
    }
  }

  /**
   * Delete multiple keys matching pattern
   */
  async deletePattern(pattern: string): Promise<number> {
    try {
      const cachePattern = this.buildKey(pattern);
      const keys = await redis.keys(cachePattern);

      if (keys.length === 0) {
        return 0;
      }

      await redis.del(...keys);
      return keys.length;
    } catch (error) {
      console.error('Cache delete pattern error:', error);
      return 0;
    }
  }

  /**
   * Check if key exists in cache
   */
  async exists(key: string): Promise<boolean> {
    try {
      const cacheKey = this.buildKey(key);
      const result = await redis.exists(cacheKey);
      return result === 1;
    } catch (error) {
      console.error('Cache exists error:', error);
      return false;
    }
  }

  /**
   * Get multiple keys in batch
   */
  async mget<T>(keys: string[]): Promise<Map<string, T>> {
    const results = new Map<string, T>();

    try {
      const cacheKeys = keys.map((key) => this.buildKey(key));
      const pipeline = redis.pipeline();

      cacheKeys.forEach((key) => pipeline.get(key));
      const values = await pipeline.exec();

      values.forEach((value, index) => {
        if (value) {
          try {
            const parsedData: CachedResponse<T> = JSON.parse(value as string);

            // Check expiration
            if (new Date(parsedData.expiresAt) >= new Date()) {
              results.set(keys[index], parsedData.data);
            }
          } catch (error) {
            console.error('Parse error for key:', keys[index], error);
          }
        }
      });
    } catch (error) {
      console.error('Cache mget error:', error);
    }

    return results;
  }

  /**
   * Set multiple keys in batch
   */
  async mset<T>(entries: Array<{ key: string; value: T; ttl: number }>): Promise<void> {
    try {
      const pipeline = redis.pipeline();
      const now = new Date();

      entries.forEach(({ key, value, ttl }) => {
        const cacheKey = this.buildKey(key);

        const cachedResponse: CachedResponse<T> = {
          data: value,
          cachedAt: now,
          expiresAt: new Date(now.getTime() + ttl * 1000),
        };

        pipeline.setex(cacheKey, ttl, JSON.stringify(cachedResponse));
      });

      await pipeline.exec();
    } catch (error) {
      console.error('Cache mset error:', error);
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<{
    totalKeys: number;
    memoryUsed?: string;
    hitRate?: string;
  }> {
    try {
      const pattern = this.buildKey('*');
      const keys = await redis.keys(pattern);

      return {
        totalKeys: keys.length,
      };
    } catch (error) {
      console.error('Cache stats error:', error);
      return {
        totalKeys: 0,
      };
    }
  }

  /**
   * Clear all Upstox cache
   */
  async clearAll(): Promise<number> {
    return this.deletePattern('*');
  }

  /**
   * Build cache key with prefix
   */
  private buildKey(key: string): string {
    return `${CACHE_KEY_PREFIX}${key}`;
  }
}

// ============================================================================
// CACHE KEY BUILDERS
// ============================================================================

export class CacheKeyBuilder {
  /**
   * Build key for LTP quote
   */
  static ltp(symbols: string[]): string {
    // Sort symbols for consistent key
    const sortedSymbols = [...symbols].sort().join(',');
    return `ltp:${sortedSymbols}`;
  }

  /**
   * Build key for market quote
   */
  static marketQuote(symbol: string): string {
    return `quote:${symbol}`;
  }

  /**
   * Build key for OHLC data
   */
  static ohlc(
    symbol: string,
    interval: string,
    fromDate: string,
    toDate: string
  ): string {
    return `ohlc:${symbol}:${interval}:${fromDate}:${toDate}`;
  }

  /**
   * Build key for order book
   */
  static orderBook(userId: string): string {
    return `orders:${userId}`;
  }

  /**
   * Build key for positions
   */
  static positions(userId: string): string {
    return `positions:${userId}`;
  }

  /**
   * Build key for holdings
   */
  static holdings(userId: string): string {
    return `holdings:${userId}`;
  }

  /**
   * Build key for user profile
   */
  static userProfile(userId: string): string {
    return `profile:${userId}`;
  }

  /**
   * Build key for instrument metadata
   */
  static instrument(instrumentKey: string): string {
    return `instrument:${instrumentKey}`;
  }

  /**
   * Build key for trade book
   */
  static tradeBook(userId: string): string {
    return `trades:${userId}`;
  }
}

// ============================================================================
// SMART CACHE WRAPPER
// ============================================================================

export class SmartCache {
  private cache: UpstoxCacheManager;
  private hits = 0;
  private misses = 0;

  constructor() {
    this.cache = new UpstoxCacheManager();
  }

  /**
   * Get or fetch data with automatic caching
   */
  async getOrFetch<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttl: number
  ): Promise<{ data: T; fromCache: boolean }> {
    // Try cache first
    const cached = await this.cache.get<T>(key);

    if (cached !== null) {
      this.hits++;
      return { data: cached, fromCache: true };
    }

    // Cache miss - fetch data
    this.misses++;
    const data = await fetchFn();

    // Cache the result
    await this.cache.set(key, data, ttl);

    return { data, fromCache: false };
  }

  /**
   * Invalidate cache for specific key
   */
  async invalidate(key: string): Promise<void> {
    await this.cache.delete(key);
  }

  /**
   * Invalidate cache for pattern
   */
  async invalidatePattern(pattern: string): Promise<number> {
    return await this.cache.deletePattern(pattern);
  }

  /**
   * Get cache hit rate
   */
  getCacheHitRate(): number {
    const total = this.hits + this.misses;
    return total > 0 ? (this.hits / total) * 100 : 0;
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    hits: number;
    misses: number;
    hitRate: string;
    total: number;
  } {
    const total = this.hits + this.misses;
    const hitRate = total > 0 ? ((this.hits / total) * 100).toFixed(2) : '0.00';

    return {
      hits: this.hits,
      misses: this.misses,
      hitRate: `${hitRate}%`,
      total,
    };
  }

  /**
   * Reset statistics
   */
  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
  }
}

// ============================================================================
// TIME-BUCKETED CACHE
// ============================================================================

/**
 * Create time bucket for cache keys
 * Groups requests by time interval to improve cache hit rate
 */
export function getTimeBucket(ttl: number): string {
  const now = Date.now();
  const bucketSize = ttl * 1000; // Convert to milliseconds
  const bucket = Math.floor(now / bucketSize);
  return bucket.toString();
}

/**
 * Build cache key with time bucket
 * Example: "ltp:RELIANCE:12345" where 12345 is the time bucket
 */
export function buildTimeBucketedKey(baseKey: string, ttl: number): string {
  const bucket = getTimeBucket(ttl);
  return `${baseKey}:${bucket}`;
}

// ============================================================================
// CACHE WARMING
// ============================================================================

export class CacheWarmer {
  private cache: UpstoxCacheManager;

  constructor() {
    this.cache = new UpstoxCacheManager();
  }

  /**
   * Pre-warm cache with frequently accessed data
   */
  async warmCache<T>(
    keys: Array<{
      key: string;
      fetchFn: () => Promise<T>;
      ttl: number;
    }>
  ): Promise<void> {
    console.log(`Warming cache with ${keys.length} entries...`);

    // Fetch data in parallel
    const promises = keys.map(async ({ key, fetchFn, ttl }) => {
      try {
        // Check if already cached
        const exists = await this.cache.exists(key);
        if (exists) {
          return;
        }

        // Fetch and cache
        const data = await fetchFn();
        await this.cache.set(key, data, ttl);
      } catch (error) {
        console.error(`Failed to warm cache for key ${key}:`, error);
      }
    });

    await Promise.all(promises);
    console.log('Cache warming completed');
  }
}

// ============================================================================
// SINGLETON INSTANCES
// ============================================================================

let cacheManagerInstance: UpstoxCacheManager | null = null;
let smartCacheInstance: SmartCache | null = null;

export function getCacheManager(): UpstoxCacheManager {
  if (!cacheManagerInstance) {
    cacheManagerInstance = new UpstoxCacheManager();
  }
  return cacheManagerInstance;
}

export function getSmartCache(): SmartCache {
  if (!smartCacheInstance) {
    smartCacheInstance = new SmartCache();
  }
  return smartCacheInstance;
}

// All exports are already declared inline with 'export class' and 'export function'

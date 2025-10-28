import { Redis } from '@upstash/redis';
import { CacheError, CacheEntry } from '@/types';

if (!process.env.UPSTASH_REDIS_REST_URL) {
  throw new Error('UPSTASH_REDIS_REST_URL environment variable is not defined');
}

if (!process.env.UPSTASH_REDIS_REST_TOKEN) {
  throw new Error('UPSTASH_REDIS_REST_TOKEN environment variable is not defined');
}

// Initialize Upstash Redis client
export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

// Cache key prefixes for organization
export const CachePrefix = {
  MARKET_DATA: 'market:',
  SENTIMENT: 'sentiment:',
  PORTFOLIO: 'portfolio:',
  HISTORICAL: 'historical:',
  RATE_LIMIT: 'ratelimit:',
  USER: 'user:',
  WATCHLIST: 'watchlist:',
  ALERT: 'alert:',
} as const;

// Default TTL values (in seconds)
export const CacheTTL = {
  MARKET_DATA: parseInt(process.env.CACHE_TTL_MARKET_DATA || '60'), // 1 minute
  SENTIMENT: parseInt(process.env.CACHE_TTL_SENTIMENT || '300'), // 5 minutes
  PORTFOLIO: parseInt(process.env.CACHE_TTL_PORTFOLIO || '30'), // 30 seconds
  HISTORICAL: parseInt(process.env.CACHE_TTL_HISTORICAL || '3600'), // 1 hour
  RATE_LIMIT_WINDOW: 60, // 1 minute window for rate limiting
} as const;

/**
 * Set a value in cache with TTL
 */
export async function setCache<T>(
  key: string,
  value: T,
  ttl: number = 60
): Promise<void> {
  try {
    const cacheEntry: CacheEntry<T> = {
      data: value,
      cachedAt: new Date(),
      expiresAt: new Date(Date.now() + ttl * 1000),
      key,
    };

    await redis.setex(key, ttl, JSON.stringify(cacheEntry));
  } catch (error) {
    console.error('Redis set error:', error);
    throw new CacheError(
      `Failed to set cache for key ${key}: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Get a value from cache
 */
export async function getCache<T>(key: string): Promise<T | null> {
  try {
    const cached = await redis.get<string>(key);

    if (!cached) {
      return null;
    }

    const cacheEntry = JSON.parse(cached) as CacheEntry<T>;

    // Check if cache entry has expired (double-check)
    if (new Date(cacheEntry.expiresAt) < new Date()) {
      await deleteCache(key);
      return null;
    }

    return cacheEntry.data;
  } catch (error) {
    console.error('Redis get error:', error);
    // Return null instead of throwing to allow fallback to source
    return null;
  }
}

/**
 * Delete a value from cache
 */
export async function deleteCache(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch (error) {
    console.error('Redis delete error:', error);
    throw new CacheError(
      `Failed to delete cache for key ${key}: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Delete multiple keys matching a pattern
 */
export async function deleteCachePattern(pattern: string): Promise<void> {
  try {
    // Note: Upstash Redis doesn't support SCAN, so we need to track keys manually
    // For patterns, we'll use a simple implementation
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (error) {
    console.error('Redis delete pattern error:', error);
    throw new CacheError(
      `Failed to delete cache pattern ${pattern}: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Check if a key exists in cache
 */
export async function existsCache(key: string): Promise<boolean> {
  try {
    const result = await redis.exists(key);
    return result === 1;
  } catch (error) {
    console.error('Redis exists error:', error);
    return false;
  }
}

/**
 * Get remaining TTL for a key
 */
export async function getTTL(key: string): Promise<number> {
  try {
    const ttl = await redis.ttl(key);
    return ttl;
  } catch (error) {
    console.error('Redis TTL error:', error);
    return -1;
  }
}

/**
 * Increment a counter (useful for rate limiting)
 */
export async function incrementCounter(
  key: string,
  ttl?: number
): Promise<number> {
  try {
    const count = await redis.incr(key);

    // Set expiry only on first increment
    if (count === 1 && ttl) {
      await redis.expire(key, ttl);
    }

    return count;
  } catch (error) {
    console.error('Redis increment error:', error);
    throw new CacheError(
      `Failed to increment counter for key ${key}: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Get counter value
 */
export async function getCounter(key: string): Promise<number> {
  try {
    const count = await redis.get<number>(key);
    return count || 0;
  } catch (error) {
    console.error('Redis get counter error:', error);
    return 0;
  }
}

/**
 * Set multiple values in cache (batch operation)
 */
export async function setBatch<T>(
  entries: Array<{ key: string; value: T; ttl?: number }>
): Promise<void> {
  try {
    // Use pipeline for batch operations
    const pipeline = redis.pipeline();

    for (const entry of entries) {
      const ttl = entry.ttl || 60;
      const cacheEntry: CacheEntry<T> = {
        data: entry.value,
        cachedAt: new Date(),
        expiresAt: new Date(Date.now() + ttl * 1000),
        key: entry.key,
      };

      pipeline.setex(entry.key, ttl, JSON.stringify(cacheEntry));
    }

    await pipeline.exec();
  } catch (error) {
    console.error('Redis batch set error:', error);
    throw new CacheError(
      `Failed to set batch cache: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Get multiple values from cache (batch operation)
 */
export async function getBatch<T>(keys: string[]): Promise<Array<T | null>> {
  try {
    if (keys.length === 0) return [];

    const pipeline = redis.pipeline();
    keys.forEach((key) => pipeline.get(key));

    const results = await pipeline.exec();

    return results.map((result) => {
      if (!result) return null;

      try {
        const cacheEntry = JSON.parse(result as string) as CacheEntry<T>;

        if (new Date(cacheEntry.expiresAt) < new Date()) {
          return null;
        }

        return cacheEntry.data;
      } catch {
        return null;
      }
    });
  } catch (error) {
    console.error('Redis batch get error:', error);
    return keys.map(() => null);
  }
}

/**
 * Health check for Redis connection
 */
export async function checkCacheHealth(): Promise<boolean> {
  try {
    const result = await redis.ping();
    return result === 'PONG';
  } catch (error) {
    console.error('Redis health check failed:', error);
    return false;
  }
}

/**
 * Get cache statistics
 */
export async function getCacheStats(): Promise<{
  dbsize: number;
  memoryUsed?: string;
}> {
  try {
    const dbsize = await redis.dbsize();
    return { dbsize };
  } catch (error) {
    console.error('Redis stats error:', error);
    return { dbsize: 0 };
  }
}

/**
 * Clear all cache (use with caution)
 */
export async function clearAllCache(): Promise<void> {
  try {
    await redis.flushdb();
    console.log('All cache cleared');
  } catch (error) {
    console.error('Redis flush error:', error);
    throw new CacheError(
      `Failed to clear all cache: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

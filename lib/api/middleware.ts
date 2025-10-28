/**
 * API Middleware
 *
 * Production-ready middleware for Next.js API routes:
 * - Rate limiting with Upstash Redis
 * - Smart caching with timestamp bucketing
 * - Request validation with Zod
 * - Error handling and logging
 * - CORS headers
 */

import { NextRequest, NextResponse } from 'next/server';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { z } from 'zod';
import crypto from 'crypto';

// ============================================================================
// Redis Client
// ============================================================================

const REDIS_ENABLED = Boolean(
  process.env.UPSTASH_REDIS_REST_URL &&
  process.env.UPSTASH_REDIS_REST_TOKEN
);

const redis = REDIS_ENABLED
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null;

// ============================================================================
// Rate Limiters
// ============================================================================

const rateLimiters = redis ? {
  // High frequency routes (100 req/min)
  high: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(100, '1 m'),
    analytics: true,
    prefix: 'ratelimit:high',
  }),

  // Medium frequency routes (50 req/min)
  medium: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(50, '1 m'),
    analytics: true,
    prefix: 'ratelimit:medium',
  }),

  // Low frequency routes (20 req/min)
  low: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, '1 m'),
    analytics: true,
    prefix: 'ratelimit:low',
  }),

  // Very low frequency routes (5 req/min)
  veryLow: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, '1 m'),
    analytics: true,
    prefix: 'ratelimit:verylow',
  }),
} : null;

export type RateLimitTier = 'high' | 'medium' | 'low' | 'veryLow';

// ============================================================================
// Rate Limiting Middleware
// ============================================================================

export async function applyRateLimit(
  request: NextRequest,
  tier: RateLimitTier = 'medium'
): Promise<{ success: boolean; headers: HeadersInit; remaining?: number; reset?: number }> {
  // Skip rate limiting if Redis is not configured (development mode)
  if (!rateLimiters) {
    console.warn('[Rate Limit] Redis not configured - skipping rate limiting');
    return {
      success: true,
      headers: {
        'X-RateLimit-Limit': '1000',
        'X-RateLimit-Remaining': '999',
        'X-RateLimit-Reset': (Date.now() + 60000).toString(),
      },
    };
  }

  // Get client identifier (IP address)
  const ip = request.ip ?? request.headers.get('x-forwarded-for') ?? 'anonymous';
  const identifier = `ip:${ip}`;

  const limiter = rateLimiters[tier];
  const { success, limit, remaining, reset } = await limiter.limit(identifier);

  const headers: HeadersInit = {
    'X-RateLimit-Limit': limit.toString(),
    'X-RateLimit-Remaining': remaining.toString(),
    'X-RateLimit-Reset': reset.toString(),
  };

  if (!success) {
    headers['Retry-After'] = Math.ceil((reset - Date.now()) / 1000).toString();
  }

  return { success, headers, remaining, reset };
}

// ============================================================================
// Caching Middleware
// ============================================================================

export interface CacheOptions {
  ttl: number; // seconds
  key: string;
  tags?: string[];
  revalidate?: boolean;
}

/**
 * Round timestamp to nearest bucket for cache key
 * This ensures multiple requests within the same time bucket share the cache
 */
function getTimestampBucket(ttl: number): number {
  const now = Date.now();
  return Math.floor(now / (ttl * 1000)) * ttl;
}

/**
 * Generate cache key with timestamp bucket
 */
export function generateCacheKey(route: string, params: Record<string, any>, ttl: number): string {
  const bucket = getTimestampBucket(ttl);
  const paramsHash = crypto
    .createHash('md5')
    .update(JSON.stringify(params))
    .digest('hex')
    .substring(0, 8);

  return `cache:${route}:${paramsHash}:${bucket}`;
}

/**
 * Get cached response
 */
export async function getCachedResponse<T>(cacheKey: string): Promise<T | null> {
  if (!redis) {
    return null; // Skip caching if Redis not configured
  }

  try {
    const cached = await redis.get<T>(cacheKey);
    return cached;
  } catch (error) {
    console.error('Cache get error:', error);
    return null;
  }
}

/**
 * Set cached response
 */
export async function setCachedResponse<T>(
  cacheKey: string,
  data: T,
  ttl: number
): Promise<void> {
  if (!redis) {
    return; // Skip caching if Redis not configured
  }

  try {
    await redis.set(cacheKey, data, { ex: ttl });
  } catch (error) {
    console.error('Cache set error:', error);
  }
}

/**
 * Invalidate cache by pattern
 */
export async function invalidateCache(pattern: string): Promise<void> {
  if (!redis) {
    return; // Skip cache invalidation if Redis not configured
  }

  try {
    // Note: Redis SCAN pattern matching
    // In production, consider using cache tags for better invalidation
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (error) {
    console.error('Cache invalidation error:', error);
  }
}

// ============================================================================
// Request Validation Middleware
// ============================================================================

export async function validateRequest<T>(
  request: NextRequest,
  schema: z.ZodSchema<T>
): Promise<{ success: true; data: T } | { success: false; error: z.ZodError }> {
  try {
    const body = await request.json();
    const data = schema.parse(body);
    return { success: true, data };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { success: false, error };
    }
    throw error;
  }
}

export function validateQueryParams<T>(
  searchParams: URLSearchParams,
  schema: z.ZodSchema<T>
): { success: true; data: T } | { success: false; error: z.ZodError } {
  try {
    const params = Object.fromEntries(searchParams.entries());
    const data = schema.parse(params);
    return { success: true, data };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { success: false, error };
    }
    throw error;
  }
}

// ============================================================================
// Error Handling
// ============================================================================

export interface APIError {
  error: string;
  code: string;
  requestId: string;
  details?: any;
}

export function generateRequestId(): string {
  return `req_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
}

export function createErrorResponse(
  message: string,
  code: string,
  status: number,
  requestId: string,
  details?: any
): NextResponse<APIError> {
  const errorResponse: APIError = {
    error: message,
    code,
    requestId,
    ...(details && { details }),
  };

  return NextResponse.json(errorResponse, { status });
}

export function handleZodError(error: z.ZodError, requestId: string): NextResponse<APIError> {
  const details = error.errors.map((err) => ({
    field: err.path.join('.'),
    message: err.message,
  }));

  return createErrorResponse(
    'Validation error',
    'VALIDATION_ERROR',
    400,
    requestId,
    details
  );
}

export function handleAPIError(error: unknown, requestId: string): NextResponse<APIError> {
  console.error(`[${requestId}] API Error:`, error);

  if (error instanceof z.ZodError) {
    return handleZodError(error, requestId);
  }

  if (error instanceof Error) {
    // Check for specific error types
    if (error.name === 'InsufficientDataError') {
      return createErrorResponse(error.message, 'INSUFFICIENT_DATA', 400, requestId);
    }

    if (error.name === 'InvalidRiskRewardError') {
      return createErrorResponse(error.message, 'INVALID_RISK_REWARD', 400, requestId);
    }

    // Generic error
    return createErrorResponse(
      'Internal server error',
      'INTERNAL_ERROR',
      500,
      requestId,
      { message: error.message }
    );
  }

  return createErrorResponse('Unknown error', 'UNKNOWN_ERROR', 500, requestId);
}

// ============================================================================
// CORS Headers
// ============================================================================

export function getCORSHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': process.env.NEXT_PUBLIC_APP_URL || '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
    'Access-Control-Max-Age': '86400',
  };
}

// ============================================================================
// Request Logger
// ============================================================================

export interface RequestLog {
  requestId: string;
  method: string;
  url: string;
  ip: string;
  userAgent: string;
  timestamp: number;
  duration?: number;
  status?: number;
  cacheHit?: boolean;
}

export function logRequest(request: NextRequest, requestId: string): RequestLog {
  return {
    requestId,
    method: request.method,
    url: request.url,
    ip: request.ip ?? request.headers.get('x-forwarded-for') ?? 'unknown',
    userAgent: request.headers.get('user-agent') ?? 'unknown',
    timestamp: Date.now(),
  };
}

export function logResponse(log: RequestLog, status: number, cacheHit: boolean = false): void {
  const duration = Date.now() - log.timestamp;
  console.log(
    `[${log.requestId}] ${log.method} ${log.url} - ${status} - ${duration}ms ${cacheHit ? '(cache)' : ''}`
  );
}

// ============================================================================
// Complete Middleware Wrapper
// ============================================================================

export interface MiddlewareConfig {
  rateLimit?: RateLimitTier;
  cache?: {
    ttl: number;
    keyParams?: string[];
  };
  auth?: boolean;
  cors?: boolean;
}

export async function withMiddleware<T>(
  request: NextRequest,
  handler: (request: NextRequest, requestId: string) => Promise<T>,
  config: MiddlewareConfig = {}
): Promise<NextResponse> {
  const requestId = generateRequestId();
  const log = logRequest(request, requestId);

  try {
    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new NextResponse(null, {
        status: 200,
        headers: config.cors !== false ? getCORSHeaders() : {},
      });
    }

    // Rate limiting
    if (config.rateLimit) {
      const rateLimitResult = await applyRateLimit(request, config.rateLimit);

      if (!rateLimitResult.success) {
        logResponse(log, 429);
        return createErrorResponse(
          'Rate limit exceeded',
          'RATE_LIMIT_EXCEEDED',
          429,
          requestId
        ).headers.set('Retry-After', rateLimitResult.headers['Retry-After'] as string);
      }
    }

    // Authentication (placeholder - implement based on your auth system)
    if (config.auth) {
      const apiKey = request.headers.get('x-api-key');
      if (!apiKey || apiKey !== process.env.API_SECRET_KEY) {
        logResponse(log, 401);
        return createErrorResponse('Unauthorized', 'UNAUTHORIZED', 401, requestId);
      }
    }

    // Cache check
    if (config.cache) {
      const params = Object.fromEntries(request.nextUrl.searchParams.entries());
      const cacheKey = generateCacheKey(
        request.nextUrl.pathname,
        config.cache.keyParams
          ? Object.fromEntries(
              Object.entries(params).filter(([key]) => config.cache!.keyParams!.includes(key))
            )
          : params,
        config.cache.ttl
      );

      const cached = await getCachedResponse<T>(cacheKey);
      if (cached) {
        logResponse(log, 200, true);
        return NextResponse.json(cached, {
          status: 200,
          headers: {
            ...(config.cors !== false ? getCORSHeaders() : {}),
            'X-Cache': 'HIT',
            'X-Request-Id': requestId,
          },
        });
      }

      // Execute handler
      const result = await handler(request, requestId);

      // Cache result
      await setCachedResponse(cacheKey, result, config.cache.ttl);

      logResponse(log, 200, false);
      return NextResponse.json(result, {
        status: 200,
        headers: {
          ...(config.cors !== false ? getCORSHeaders() : {}),
          'X-Cache': 'MISS',
          'X-Request-Id': requestId,
        },
      });
    }

    // No cache - execute handler directly
    const result = await handler(request, requestId);

    logResponse(log, 200, false);
    return NextResponse.json(result, {
      status: 200,
      headers: {
        ...(config.cors !== false ? getCORSHeaders() : {}),
        'X-Request-Id': requestId,
      },
    });
  } catch (error) {
    return handleAPIError(error, requestId);
  }
}

// ============================================================================
// Utility: Parse JSON body safely
// ============================================================================

export async function parseJSONBody<T>(request: NextRequest): Promise<T | null> {
  try {
    return await request.json();
  } catch (error) {
    return null;
  }
}

// ============================================================================
// Utility: Performance monitoring
// ============================================================================

export class PerformanceMonitor {
  private startTime: number;
  private checkpoints: Map<string, number>;

  constructor() {
    this.startTime = Date.now();
    this.checkpoints = new Map();
  }

  checkpoint(name: string): void {
    this.checkpoints.set(name, Date.now() - this.startTime);
  }

  getMetrics(): Record<string, number> {
    return Object.fromEntries(this.checkpoints);
  }

  getTotalDuration(): number {
    return Date.now() - this.startTime;
  }
}

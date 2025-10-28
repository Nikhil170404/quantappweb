/**
 * Upstox API Client - Main Export File
 * Production-grade client for Upstox API integration
 */

// Main client
export { UpstoxClient, createUpstoxClient, getUpstoxClient } from './client';

// WebSocket client
export { UpstoxWebSocketClient, createWebSocketClient, getWebSocketClient } from './websocket';

// Rate limiting
export {
  UpstoxRateLimiter,
  RequestQueue,
  RateLimitMonitor,
  withRetry,
  RATE_LIMIT_CONFIG,
} from './rate-limiter';

// Caching
export {
  UpstoxCacheManager,
  SmartCache,
  CacheKeyBuilder,
  CacheWarmer,
  getCacheManager,
  getSmartCache,
  CACHE_TTL,
  getTimeBucket,
  buildTimeBucketedKey,
} from './cache';

// Types
export * from './types';

// ============================================================================
// QUICK START EXAMPLES
// ============================================================================

/**
 * Example 1: Basic Market Data
 *
 * ```typescript
 * import { createUpstoxClient } from '@/lib/upstox';
 *
 * const client = createUpstoxClient({
 *   apiKey: process.env.UPSTOX_API_KEY!,
 *   apiSecret: process.env.UPSTOX_API_SECRET!,
 *   accessToken: process.env.UPSTOX_ACCESS_TOKEN!,
 * });
 *
 * // Get live prices
 * const ltps = await client.getLTP(['NSE_EQ|INE002A01018']);
 * console.log('RELIANCE LTP:', ltps['NSE_EQ|INE002A01018'].lastPrice);
 *
 * // Get historical data
 * const candles = await client.getHistoricalData({
 *   instrumentKey: 'NSE_EQ|INE002A01018',
 *   interval: '1minute',
 *   fromDate: '2024-01-15',
 *   toDate: '2024-01-16',
 * });
 * ```
 */

/**
 * Example 2: Place Orders
 *
 * ```typescript
 * import { createUpstoxClient, OrderType, TransactionType, ProductType, Validity } from '@/lib/upstox';
 *
 * const client = createUpstoxClient({ ... });
 *
 * // Place market order
 * const order = await client.placeOrder({
 *   instrumentToken: 'NSE_EQ|INE002A01018',
 *   quantity: 10,
 *   price: 0,
 *   product: ProductType.INTRADAY,
 *   validity: Validity.DAY,
 *   orderType: OrderType.MARKET,
 *   transactionType: TransactionType.BUY,
 * });
 *
 * console.log('Order ID:', order.orderId);
 * ```
 */

/**
 * Example 3: WebSocket Streaming
 *
 * ```typescript
 * import { createWebSocketClient, Mode } from '@/lib/upstox';
 *
 * const wsClient = createWebSocketClient({
 *   accessToken: process.env.UPSTOX_ACCESS_TOKEN!,
 *   apiKey: process.env.UPSTOX_API_KEY!,
 * });
 *
 * await wsClient.connect();
 *
 * await wsClient.subscribe([
 *   'NSE_EQ|INE002A01018',
 *   'NSE_EQ|INE467B01029',
 * ], Mode.LTP);
 *
 * wsClient.on('data', (feed) => {
 *   console.log('Real-time data:', feed);
 * });
 * ```
 */

/**
 * Example 4: Rate Limiting
 *
 * ```typescript
 * import { createUpstoxClient, RateLimitExceededError } from '@/lib/upstox';
 *
 * const client = createUpstoxClient({ ... });
 *
 * try {
 *   const data = await client.getLTP(['NSE_EQ|INE002A01018']);
 * } catch (error) {
 *   if (error instanceof RateLimitExceededError) {
 *     console.log(`Wait ${error.retryAfter} seconds`);
 *     // Handle rate limit
 *   }
 * }
 *
 * // Check rate limit status
 * const rateLimit = await client.getRateLimitInfo();
 * console.log(`Remaining requests: ${rateLimit.remaining}`);
 * ```
 */

/**
 * Example 5: Monitoring & Metrics
 *
 * ```typescript
 * import { createUpstoxClient } from '@/lib/upstox';
 *
 * const client = createUpstoxClient({ ... });
 *
 * // Get API metrics
 * const metrics = client.getMetrics();
 * console.log('Total requests:', metrics.totalRequests);
 * console.log('Success rate:', (metrics.successfulRequests / metrics.totalRequests * 100).toFixed(2) + '%');
 * console.log('Avg response time:', metrics.averageResponseTime + 'ms');
 *
 * // Get cache stats
 * const cacheStats = client.getCacheStats();
 * console.log('Cache hit rate:', cacheStats.hitRate);
 *
 * // Health check
 * const health = await client.healthCheck();
 * console.log('API healthy:', health.healthy);
 * console.log('Latency:', health.latency + 'ms');
 * ```
 */

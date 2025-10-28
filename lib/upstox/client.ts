/**
 * Upstox API Client
 * Production-grade client with rate limiting, caching, and error handling
 */

import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios';
import {
  UpstoxClientConfig,
  UpstoxAPIResponse,
  UpstoxAPIError,
  NetworkError,
  AuthenticationError,
  MarketQuoteRequest,
  HistoricalDataRequest,
  OrderRequest,
  ModifyOrderRequest,
  LTPResponse,
  OHLCResponse,
  FullMarketQuoteResponse,
  HistoricalData,
  OrderResponse,
  OrderBook,
  TradeBook,
  PositionBook,
  HoldingsBook,
  UserProfile,
  Funds,
  RateLimitInfo,
  APIMetrics,
  HealthCheckResult,
  BatchRequest,
  BatchResponse,
  InstrumentKey,
} from './types';
import { UpstoxRateLimiter, RequestQueue, withRetry } from './rate-limiter';
import {
  getSmartCache,
  getCacheManager,
  CacheKeyBuilder,
  CACHE_TTL,
  buildTimeBucketedKey,
} from './cache';

// ============================================================================
// CONFIGURATION
// ============================================================================

const DEFAULT_CONFIG: Partial<UpstoxClientConfig> = {
  baseUrl: 'https://api.upstox.com/v2',
  timeout: 10000,
  maxRetries: 3,
  retryDelay: 1000,
  enableCache: true,
  enableRateLimit: true,
};

// ============================================================================
// MAIN CLIENT CLASS
// ============================================================================

export class UpstoxClient {
  private config: UpstoxClientConfig;
  private client: AxiosInstance;
  private rateLimiter: UpstoxRateLimiter;
  private requestQueue: RequestQueue;
  private smartCache = getSmartCache();
  private cacheManager = getCacheManager();

  // Metrics
  private metrics: APIMetrics = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    cachedRequests: 0,
    rateLimitHits: 0,
    averageResponseTime: 0,
    lastRequestTime: new Date(),
  };

  constructor(config: UpstoxClientConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    if (!this.config.accessToken) {
      throw new Error('Access token is required');
    }

    // Initialize HTTP client
    this.client = axios.create({
      baseURL: this.config.baseUrl,
      timeout: this.config.timeout,
      headers: {
        'Authorization': `Bearer ${this.config.accessToken}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });

    // Initialize rate limiter and queue
    this.rateLimiter = new UpstoxRateLimiter('global');
    this.requestQueue = new RequestQueue('global');

    // Setup interceptors
    this.setupInterceptors();
  }

  // ============================================================================
  // MARKET DATA ENDPOINTS
  // ============================================================================

  /**
   * Get last traded price (LTP) for symbols
   * Rate Limited: Yes | Cached: 15s
   */
  async getLTP(symbols: string[]): Promise<LTPResponse> {
    if (symbols.length === 0) {
      throw new Error('At least one symbol is required');
    }

    if (symbols.length > 100) {
      throw new Error('Maximum 100 symbols allowed per request');
    }

    const cacheKey = buildTimeBucketedKey(
      CacheKeyBuilder.ltp(symbols),
      CACHE_TTL.LTP
    );

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const params = { instrument_key: symbols.join(',') };
        const response = await this.request<LTPResponse>('GET', '/market-quote/ltp', {
          params,
        });
        return response.data;
      },
      CACHE_TTL.LTP
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get OHLC (Open, High, Low, Close) data for symbols
   * Rate Limited: Yes | Cached: 15s
   */
  async getOHLC(symbols: string[]): Promise<OHLCResponse> {
    if (symbols.length === 0) {
      throw new Error('At least one symbol is required');
    }

    if (symbols.length > 100) {
      throw new Error('Maximum 100 symbols allowed per request');
    }

    const cacheKey = buildTimeBucketedKey(
      `ohlc:${symbols.sort().join(',')}`,
      CACHE_TTL.MARKET_QUOTE
    );

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const params = { instrument_key: symbols.join(',') };
        const response = await this.request<OHLCResponse>('GET', '/market-quote/ohlc', {
          params,
        });
        return response.data;
      },
      CACHE_TTL.MARKET_QUOTE
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get full market quote with depth
   * Rate Limited: Yes | Cached: 15s
   */
  async getFullMarketQuote(symbols: string[]): Promise<FullMarketQuoteResponse> {
    if (symbols.length === 0) {
      throw new Error('At least one symbol is required');
    }

    if (symbols.length > 100) {
      throw new Error('Maximum 100 symbols allowed per request');
    }

    const cacheKey = buildTimeBucketedKey(
      `quote:full:${symbols.sort().join(',')}`,
      CACHE_TTL.MARKET_QUOTE
    );

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const params = { instrument_key: symbols.join(',') };
        const response = await this.request<FullMarketQuoteResponse>(
          'GET',
          '/market-quote/quotes',
          { params }
        );
        return response.data;
      },
      CACHE_TTL.MARKET_QUOTE
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get historical candle data
   * Rate Limited: Yes | Cached: Based on interval
   */
  async getHistoricalData(
    request: HistoricalDataRequest
  ): Promise<HistoricalData> {
    const { instrumentKey, interval, toDate, fromDate } = request;

    // Determine cache TTL based on interval
    let cacheTTL: number = CACHE_TTL.OHLC_1MIN;
    if (interval.includes('5minute')) cacheTTL = CACHE_TTL.OHLC_5MIN;
    else if (interval.includes('15minute')) cacheTTL = CACHE_TTL.OHLC_15MIN;
    else if (interval.includes('60minute')) cacheTTL = CACHE_TTL.OHLC_1HOUR;
    else if (interval.includes('1day')) cacheTTL = CACHE_TTL.OHLC_1DAY;

    const cacheKey = CacheKeyBuilder.ohlc(instrumentKey, interval, fromDate, toDate);

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const endpoint = `/historical-candle/${instrumentKey}/${interval}/${toDate}/${fromDate}`;
        const response = await this.request<{
          candles: Array<[string, number, number, number, number, number, number]>;
        }>('GET', endpoint);

        // Transform response to proper format
        const candles = response.data.candles.map(
          ([timestamp, open, high, low, close, volume, oi]) => ({
            timestamp,
            open,
            high,
            low,
            close,
            volume,
            openInterest: oi,
          })
        );

        return {
          instrumentKey,
          candles,
        };
      },
      cacheTTL
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  // ============================================================================
  // ORDER MANAGEMENT ENDPOINTS
  // ============================================================================

  /**
   * Place a new order
   * Rate Limited: Yes | Cached: No
   */
  async placeOrder(orderRequest: OrderRequest): Promise<OrderResponse> {
    // Orders are never cached
    const response = await this.request<OrderResponse>('POST', '/order/place', {
      data: orderRequest,
    });

    // Invalidate order book cache
    await this.smartCache.invalidatePattern('orders:*');

    return response.data;
  }

  /**
   * Modify an existing order
   * Rate Limited: Yes | Cached: No
   */
  async modifyOrder(modifyRequest: ModifyOrderRequest): Promise<OrderResponse> {
    const response = await this.request<OrderResponse>('PUT', '/order/modify', {
      data: modifyRequest,
    });

    // Invalidate order book cache
    await this.smartCache.invalidatePattern('orders:*');

    return response.data;
  }

  /**
   * Cancel an order
   * Rate Limited: Yes | Cached: No
   */
  async cancelOrder(orderId: string): Promise<OrderResponse> {
    const response = await this.request<OrderResponse>(
      'DELETE',
      `/order/cancel/${orderId}`
    );

    // Invalidate order book cache
    await this.smartCache.invalidatePattern('orders:*');

    return response.data;
  }

  /**
   * Get order book
   * Rate Limited: Yes | Cached: 5s
   */
  async getOrderBook(): Promise<OrderBook> {
    const cacheKey = 'orders:book';

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const response = await this.request<OrderBook>('GET', '/order/retrieve-all');
        return response.data;
      },
      CACHE_TTL.ORDER_BOOK
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get order status
   * Rate Limited: Yes | Cached: 5s
   */
  async getOrderStatus(orderId: string): Promise<OrderResponse> {
    const cacheKey = `order:status:${orderId}`;

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const response = await this.request<OrderResponse>(
          'GET',
          `/order/details`,
          { params: { order_id: orderId } }
        );
        return response.data;
      },
      CACHE_TTL.ORDER_BOOK
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get trade book
   * Rate Limited: Yes | Cached: 60s
   */
  async getTradeBook(): Promise<TradeBook> {
    const cacheKey = 'trades:book';

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const response = await this.request<TradeBook>('GET', '/trade/retrieve-all');
        return response.data;
      },
      CACHE_TTL.POSITIONS
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  // ============================================================================
  // PORTFOLIO ENDPOINTS
  // ============================================================================

  /**
   * Get positions
   * Rate Limited: Yes | Cached: 60s
   */
  async getPositions(): Promise<PositionBook> {
    const cacheKey = 'positions:book';

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const response = await this.request<PositionBook>('GET', '/portfolio/short-term-positions');
        return response.data;
      },
      CACHE_TTL.POSITIONS
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get holdings
   * Rate Limited: Yes | Cached: 5min
   */
  async getHoldings(): Promise<HoldingsBook> {
    const cacheKey = 'holdings:book';

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const response = await this.request<HoldingsBook>('GET', '/portfolio/long-term-holdings');
        return response.data;
      },
      CACHE_TTL.HOLDINGS
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get user profile
   * Rate Limited: Yes | Cached: 1 hour
   */
  async getUserProfile(): Promise<UserProfile> {
    const cacheKey = 'user:profile';

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const response = await this.request<UserProfile>('GET', '/user/profile');
        return response.data;
      },
      CACHE_TTL.USER_PROFILE
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  /**
   * Get available funds and margins
   * Rate Limited: Yes | Cached: 60s
   */
  async getFunds(): Promise<Funds> {
    const cacheKey = 'user:funds';

    const { data, fromCache } = await this.smartCache.getOrFetch(
      cacheKey,
      async () => {
        const response = await this.request<Funds>('GET', '/user/get-funds-and-margin');
        return response.data;
      },
      CACHE_TTL.POSITIONS
    );

    if (fromCache) {
      this.metrics.cachedRequests++;
    }

    return data;
  }

  // ============================================================================
  // BATCH OPERATIONS
  // ============================================================================

  /**
   * Get LTP for multiple symbols in batches
   */
  async getLTPBatch(symbols: string[], batchSize: number = 100): Promise<LTPResponse> {
    const batches = this.createBatches(symbols, batchSize);
    const results: LTPResponse = {};

    for (const batch of batches) {
      const batchResult = await this.getLTP(batch);
      Object.assign(results, batchResult);

      // Small delay between batches
      if (batches.length > 1) {
        await this.sleep(100);
      }
    }

    return results;
  }

  /**
   * Get OHLC for multiple symbols in batches
   */
  async getOHLCBatch(symbols: string[], batchSize: number = 100): Promise<OHLCResponse> {
    const batches = this.createBatches(symbols, batchSize);
    const results: OHLCResponse = {};

    for (const batch of batches) {
      const batchResult = await this.getOHLC(batch);
      Object.assign(results, batchResult);

      if (batches.length > 1) {
        await this.sleep(100);
      }
    }

    return results;
  }

  // ============================================================================
  // UTILITY METHODS
  // ============================================================================

  /**
   * Health check - verify API connectivity
   */
  async healthCheck(): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      await this.getUserProfile();
      const latency = Date.now() - startTime;

      const rateLimit = await this.rateLimiter.getRateLimitInfo();

      return {
        healthy: true,
        latency,
        rateLimit,
      };
    } catch (error) {
      return {
        healthy: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get API metrics
   */
  getMetrics(): APIMetrics {
    return { ...this.metrics };
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return this.smartCache.getStats();
  }

  /**
   * Get rate limit information
   */
  async getRateLimitInfo(): Promise<RateLimitInfo> {
    return this.rateLimiter.getRateLimitInfo();
  }

  /**
   * Clear all cache
   */
  async clearCache(): Promise<void> {
    await this.cacheManager.clearAll();
    this.smartCache.resetStats();
  }

  /**
   * Reset metrics
   */
  resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      cachedRequests: 0,
      rateLimitHits: 0,
      averageResponseTime: 0,
      lastRequestTime: new Date(),
    };
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Make HTTP request with rate limiting and retry logic
   */
  private async request<T>(
    method: string,
    endpoint: string,
    config: AxiosRequestConfig = {}
  ): Promise<UpstoxAPIResponse<T>> {
    return withRetry(
      async () => {
        // Wait for rate limit
        if (this.config.enableRateLimit) {
          try {
            await this.rateLimiter.consume();
          } catch (error) {
            this.metrics.rateLimitHits++;
            throw error;
          }
        }

        const startTime = Date.now();
        this.metrics.totalRequests++;

        try {
          const response = await this.client.request<UpstoxAPIResponse<T>>({
            method,
            url: endpoint,
            ...config,
          });

          // Update metrics
          this.metrics.successfulRequests++;
          const responseTime = Date.now() - startTime;
          this.metrics.averageResponseTime =
            (this.metrics.averageResponseTime *
              (this.metrics.successfulRequests - 1) +
              responseTime) /
            this.metrics.successfulRequests;
          this.metrics.lastRequestTime = new Date();

          return response.data;
        } catch (error) {
          this.metrics.failedRequests++;
          throw error;
        }
      },
      {
        maxRetries: this.config.maxRetries,
        initialDelay: this.config.retryDelay,
      }
    );
  }

  /**
   * Setup axios interceptors
   */
  private setupInterceptors(): void {
    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response) {
          const { status, data } = error.response;

          if (status === 401 || status === 403) {
            throw new AuthenticationError('Invalid or expired access token');
          }

          if (status === 429) {
            const retryAfter = parseInt(
              error.response.headers['retry-after'] || '60',
              10
            );
            throw new UpstoxAPIError(
              'Rate limit exceeded',
              429,
              'RATE_LIMIT_EXCEEDED'
            );
          }

          const apiError = data as any;
          throw new UpstoxAPIError(
            apiError.message || 'API request failed',
            status,
            apiError.errorCode,
            apiError.errors
          );
        }

        if (error.request) {
          throw new NetworkError('Network request failed', error);
        }

        throw error;
      }
    );
  }

  /**
   * Create batches from array
   */
  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];

    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }

    return batches;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// ============================================================================
// FACTORY FUNCTION
// ============================================================================

let clientInstance: UpstoxClient | null = null;

export function createUpstoxClient(config: UpstoxClientConfig): UpstoxClient {
  return new UpstoxClient(config);
}

export function getUpstoxClient(): UpstoxClient {
  if (!clientInstance) {
    const config: UpstoxClientConfig = {
      apiKey: process.env.UPSTOX_API_KEY || '',
      apiSecret: process.env.UPSTOX_API_SECRET || '',
      accessToken: process.env.UPSTOX_ACCESS_TOKEN || '',
      redirectUri: process.env.UPSTOX_REDIRECT_URI,
    };

    clientInstance = new UpstoxClient(config);
  }

  return clientInstance;
}

// All exports are already declared inline with 'export class' and 'export function'

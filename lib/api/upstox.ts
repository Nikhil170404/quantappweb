import axios, { AxiosInstance, AxiosError } from 'axios';
import { APIError, UpstoxMarketQuote, UpstoxHistoricalData, OHLCData } from '@/types';
import { createUpstoxRateLimiter } from '@/lib/rate-limiter';
import { getCache, setCache, CachePrefix, CacheTTL } from '@/lib/cache/redis';

const UPSTOX_API_BASE_URL = 'https://api.upstox.com/v2';

export class UpstoxClient {
  private client: AxiosInstance;
  private accessToken: string;
  private rateLimiter;

  constructor(accessToken?: string) {
    this.accessToken = accessToken || process.env.UPSTOX_ACCESS_TOKEN || '';
    this.rateLimiter = createUpstoxRateLimiter();

    this.client = axios.create({
      baseURL: UPSTOX_API_BASE_URL,
      timeout: 10000,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });

    // Add request interceptor for authentication
    this.client.interceptors.request.use(
      (config) => {
        if (this.accessToken) {
          config.headers.Authorization = `Bearer ${this.accessToken}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response) {
          const status = error.response.status;
          const data = error.response.data as any;

          if (status === 429) {
            throw new APIError('Upstox rate limit exceeded', 429, 'upstox');
          }

          if (status === 401) {
            throw new APIError('Upstox authentication failed', 401, 'upstox');
          }

          throw new APIError(
            data?.message || 'Upstox API request failed',
            status,
            'upstox'
          );
        }

        throw new APIError('Upstox API network error', 500, 'upstox');
      }
    );
  }

  /**
   * Get market quote for a symbol
   */
  async getMarketQuote(symbol: string): Promise<UpstoxMarketQuote> {
    const cacheKey = `${CachePrefix.MARKET_DATA}${symbol}`;

    // Check cache first
    const cached = await getCache<UpstoxMarketQuote>(cacheKey);
    if (cached) {
      return cached;
    }

    // Check rate limit
    const rateLimitResult = await this.rateLimiter.consume();
    if (!rateLimitResult.success) {
      throw new APIError(
        `Upstox rate limit exceeded. Retry after ${rateLimitResult.retryAfter}s`,
        429,
        'upstox'
      );
    }

    try {
      const response = await this.client.get(`/market-quote/quotes`, {
        params: { symbol },
      });

      const data = response.data.data[symbol];

      const quote: UpstoxMarketQuote = {
        symbol,
        ltp: data.last_price,
        open: data.ohlc.open,
        high: data.ohlc.high,
        low: data.ohlc.low,
        close: data.ohlc.close,
        volume: data.volume,
        lastTradeTime: data.last_trade_time,
        oi: data.oi,
        bidPrice: data.depth?.buy?.[0]?.price,
        askPrice: data.depth?.sell?.[0]?.price,
        bidQty: data.depth?.buy?.[0]?.quantity,
        askQty: data.depth?.sell?.[0]?.quantity,
      };

      // Cache the result
      await setCache(cacheKey, quote, CacheTTL.MARKET_DATA);

      return quote;
    } catch (error) {
      if (error instanceof APIError) throw error;

      throw new APIError(
        `Failed to fetch market quote: ${error instanceof Error ? error.message : 'Unknown error'}`,
        500,
        'upstox'
      );
    }
  }

  /**
   * Get historical data for a symbol
   */
  async getHistoricalData(
    symbol: string,
    interval: '1minute' | '5minute' | '15minute' | '30minute' | '1hour' | '1day',
    fromDate: string,
    toDate: string
  ): Promise<UpstoxHistoricalData> {
    const cacheKey = `${CachePrefix.HISTORICAL}${symbol}:${interval}:${fromDate}:${toDate}`;

    // Check cache first
    const cached = await getCache<UpstoxHistoricalData>(cacheKey);
    if (cached) {
      return cached;
    }

    // Check rate limit
    const rateLimitResult = await this.rateLimiter.consume();
    if (!rateLimitResult.success) {
      throw new APIError(
        `Upstox rate limit exceeded. Retry after ${rateLimitResult.retryAfter}s`,
        429,
        'upstox'
      );
    }

    try {
      const response = await this.client.get(`/historical-candle/${symbol}/${interval}/${toDate}/${fromDate}`);

      const candles = response.data.data.candles;

      const ohlcData: OHLCData[] = candles.map((candle: any[]) => ({
        time: candle[0],
        open: candle[1],
        high: candle[2],
        low: candle[3],
        close: candle[4],
        volume: candle[5],
      }));

      const historicalData: UpstoxHistoricalData = {
        symbol,
        interval,
        from: fromDate,
        to: toDate,
        data: ohlcData,
      };

      // Cache the result
      await setCache(cacheKey, historicalData, CacheTTL.HISTORICAL);

      return historicalData;
    } catch (error) {
      if (error instanceof APIError) throw error;

      throw new APIError(
        `Failed to fetch historical data: ${error instanceof Error ? error.message : 'Unknown error'}`,
        500,
        'upstox'
      );
    }
  }

  /**
   * Get multiple market quotes in batch
   */
  async getMarketQuoteBatch(symbols: string[]): Promise<UpstoxMarketQuote[]> {
    // Check rate limit
    const rateLimitResult = await this.rateLimiter.consume();
    if (!rateLimitResult.success) {
      throw new APIError(
        `Upstox rate limit exceeded. Retry after ${rateLimitResult.retryAfter}s`,
        429,
        'upstox'
      );
    }

    try {
      const symbolsParam = symbols.join(',');
      const response = await this.client.get(`/market-quote/quotes`, {
        params: { symbol: symbolsParam },
      });

      const data = response.data.data;

      const quotes: UpstoxMarketQuote[] = symbols.map((symbol) => {
        const quoteData = data[symbol];

        return {
          symbol,
          ltp: quoteData.last_price,
          open: quoteData.ohlc.open,
          high: quoteData.ohlc.high,
          low: quoteData.ohlc.low,
          close: quoteData.ohlc.close,
          volume: quoteData.volume,
          lastTradeTime: quoteData.last_trade_time,
          oi: quoteData.oi,
          bidPrice: quoteData.depth?.buy?.[0]?.price,
          askPrice: quoteData.depth?.sell?.[0]?.price,
          bidQty: quoteData.depth?.buy?.[0]?.quantity,
          askQty: quoteData.depth?.sell?.[0]?.quantity,
        };
      });

      // Cache each quote
      for (const quote of quotes) {
        const cacheKey = `${CachePrefix.MARKET_DATA}${quote.symbol}`;
        await setCache(cacheKey, quote, CacheTTL.MARKET_DATA);
      }

      return quotes;
    } catch (error) {
      if (error instanceof APIError) throw error;

      throw new APIError(
        `Failed to fetch market quotes batch: ${error instanceof Error ? error.message : 'Unknown error'}`,
        500,
        'upstox'
      );
    }
  }

  /**
   * Get user portfolio
   */
  async getPortfolio(): Promise<any> {
    // Check rate limit
    const rateLimitResult = await this.rateLimiter.consume();
    if (!rateLimitResult.success) {
      throw new APIError(
        `Upstox rate limit exceeded. Retry after ${rateLimitResult.retryAfter}s`,
        429,
        'upstox'
      );
    }

    try {
      const response = await this.client.get('/portfolio/long-term-holdings');
      return response.data.data;
    } catch (error) {
      if (error instanceof APIError) throw error;

      throw new APIError(
        `Failed to fetch portfolio: ${error instanceof Error ? error.message : 'Unknown error'}`,
        500,
        'upstox'
      );
    }
  }

  /**
   * Get user profile
   */
  async getUserProfile(): Promise<any> {
    // Check rate limit
    const rateLimitResult = await this.rateLimiter.consume();
    if (!rateLimitResult.success) {
      throw new APIError(
        `Upstox rate limit exceeded. Retry after ${rateLimitResult.retryAfter}s`,
        429,
        'upstox'
      );
    }

    try {
      const response = await this.client.get('/user/profile');
      return response.data.data;
    } catch (error) {
      if (error instanceof APIError) throw error;

      throw new APIError(
        `Failed to fetch user profile: ${error instanceof Error ? error.message : 'Unknown error'}`,
        500,
        'upstox'
      );
    }
  }
}

/**
 * Get OAuth authorization URL
 */
export function getUpstoxAuthURL(): string {
  const apiKey = process.env.UPSTOX_API_KEY;
  const redirectUri = process.env.UPSTOX_REDIRECT_URI;

  if (!apiKey || !redirectUri) {
    throw new APIError('Upstox API key or redirect URI not configured', 500, 'upstox');
  }

  return `https://api.upstox.com/v2/login/authorization/dialog?client_id=${apiKey}&redirect_uri=${redirectUri}&response_type=code`;
}

/**
 * Exchange authorization code for access token
 */
export async function exchangeUpstoxCode(code: string): Promise<string> {
  const apiKey = process.env.UPSTOX_API_KEY;
  const apiSecret = process.env.UPSTOX_API_SECRET;
  const redirectUri = process.env.UPSTOX_REDIRECT_URI;

  if (!apiKey || !apiSecret || !redirectUri) {
    throw new APIError('Upstox credentials not configured', 500, 'upstox');
  }

  try {
    const response = await axios.post(
      'https://api.upstox.com/v2/login/authorization/token',
      {
        code,
        client_id: apiKey,
        client_secret: apiSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      },
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
      }
    );

    return response.data.access_token;
  } catch (error) {
    throw new APIError(
      `Failed to exchange Upstox code: ${error instanceof Error ? error.message : 'Unknown error'}`,
      500,
      'upstox'
    );
  }
}

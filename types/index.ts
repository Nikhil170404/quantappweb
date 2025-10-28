// Core Type Definitions for QuantWebApp

export interface MarketDataPoint {
  symbol: string;
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ltp: number; // Last Traded Price
  change: number;
  changePercent: number;
}

export interface OHLCData {
  time: string | number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface SentimentData {
  symbol: string;
  timestamp: Date;
  score: number; // -1 to 1 scale
  magnitude: number; // 0 to 1 scale
  label: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  sources: string[];
  keywords: string[];
}

export interface PortfolioPosition {
  symbol: string;
  quantity: number;
  averagePrice: number;
  currentPrice: number;
  investedValue: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
  dayChange: number;
  dayChangePercent: number;
}

export interface Portfolio {
  userId: string;
  positions: PortfolioPosition[];
  totalInvested: number;
  totalCurrent: number;
  totalPnl: number;
  totalPnlPercent: number;
  dayChange: number;
  dayChangePercent: number;
  lastUpdated: Date;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  upstoxUserId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpstoxAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: Date;
}

export interface UpstoxMarketQuote {
  symbol: string;
  ltp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  lastTradeTime: string;
  oi?: number; // Open Interest for derivatives
  bidPrice?: number;
  askPrice?: number;
  bidQty?: number;
  askQty?: number;
}

export interface UpstoxHistoricalData {
  symbol: string;
  interval: '1minute' | '5minute' | '15minute' | '30minute' | '1hour' | '1day';
  from: string;
  to: string;
  data: OHLCData[];
}

export interface GeminiSentimentRequest {
  text: string;
  symbol?: string;
}

export interface GeminiSentimentResponse {
  score: number;
  magnitude: number;
  label: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  reasoning?: string;
}

export interface CacheEntry<T> {
  data: T;
  cachedAt: Date;
  expiresAt: Date;
  key: string;
}

export interface RateLimitInfo {
  identifier: string;
  limit: number;
  remaining: number;
  reset: Date;
  retryAfter?: number;
}

export interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: Date;
  cached?: boolean;
  rateLimitInfo?: RateLimitInfo;
}

export interface ChartConfig {
  symbol: string;
  interval: '1m' | '5m' | '15m' | '30m' | '1h' | '1d';
  range: '1D' | '5D' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
}

export interface Watchlist {
  userId: string;
  symbols: string[];
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Alert {
  id: string;
  userId: string;
  symbol: string;
  condition: 'above' | 'below' | 'change_percent';
  value: number;
  triggered: boolean;
  createdAt: Date;
  triggeredAt?: Date;
}

export interface TradeSignal {
  symbol: string;
  type: 'buy' | 'sell' | 'hold';
  confidence: number;
  price: number;
  targetPrice?: number;
  stopLoss?: number;
  reasons: string[];
  timestamp: Date;
}

export interface TimeSeriesDataPoint {
  timestamp: Date;
  value: number;
  metadata?: Record<string, any>;
}

// Database Models
export interface DBMarketData {
  _id?: string;
  symbol: string;
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  metadata?: Record<string, any>;
}

export interface DBSentiment {
  _id?: string;
  symbol: string;
  timestamp: Date;
  score: number;
  magnitude: number;
  label: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  sources: string[];
  keywords: string[];
  rawText?: string;
}

export interface DBPortfolio {
  _id?: string;
  userId: string;
  positions: PortfolioPosition[];
  totalInvested: number;
  totalCurrent: number;
  totalPnl: number;
  totalPnlPercent: number;
  lastUpdated: Date;
}

// Error Types
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public code?: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class RateLimitError extends AppError {
  constructor(
    message: string = 'Rate limit exceeded',
    public retryAfter?: number
  ) {
    super(message, 429, 'RATE_LIMIT_EXCEEDED');
    this.name = 'RateLimitError';
  }
}

export class CacheError extends AppError {
  constructor(message: string = 'Cache operation failed') {
    super(message, 500, 'CACHE_ERROR');
    this.name = 'CacheError';
  }
}

export class DatabaseError extends AppError {
  constructor(message: string = 'Database operation failed') {
    super(message, 500, 'DATABASE_ERROR');
    this.name = 'DatabaseError';
  }
}

export class APIError extends AppError {
  constructor(
    message: string = 'API request failed',
    statusCode: number = 500,
    public provider?: string
  ) {
    super(message, statusCode, 'API_ERROR');
    this.name = 'APIError';
  }
}

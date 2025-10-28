/**
 * MongoDB Database Schemas and TypeScript Interfaces
 * Optimized for time-series financial data
 */

import { ObjectId } from 'mongodb';

// ============================================================================
// TIME-SERIES COLLECTIONS
// ============================================================================

/**
 * Stock Ticks - Real-time tick data (7-day TTL)
 * Time-series optimized for sub-second queries
 */
export interface StockTick {
  _id?: ObjectId;
  symbol: string; // metaField
  timestamp: Date; // timeField
  ltp: number; // Last Traded Price
  volume: number;
  bid: number;
  ask: number;
  bidQty: number;
  askQty: number;
  oi?: number; // Open Interest (derivatives)
  exchange: 'NSE' | 'BSE' | 'NFO' | 'MCX';
}

/**
 * Stock OHLC - Candlestick data for multiple timeframes (90-day TTL)
 * Supports 1m, 5m, 15m, 30m, 1h, 1d intervals
 */
export interface StockOHLC {
  _id?: ObjectId;
  symbol: string; // metaField
  timestamp: Date; // timeField (candle start time)
  interval: '1m' | '5m' | '15m' | '30m' | '1h' | '1d';
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades?: number; // Number of trades in interval
  vwap?: number; // Volume Weighted Average Price
  exchange: 'NSE' | 'BSE' | 'NFO' | 'MCX';
}

/**
 * Stock Signals - Trading signals with AI reasoning (90-day TTL)
 */
export interface StockSignal {
  _id?: ObjectId;
  symbol: string; // metaField
  timestamp: Date; // timeField
  type: 'buy' | 'sell' | 'hold';
  strength: number; // 0-100 confidence score
  price: number; // Price at signal generation
  targetPrice?: number;
  stopLoss?: number;
  reasoning: {
    technical: string[];
    fundamental: string[];
    sentiment: string[];
  };
  indicators: {
    rsi?: number;
    macd?: number;
    sma20?: number;
    sma50?: number;
    sma200?: number;
    bollingerBands?: {
      upper: number;
      middle: number;
      lower: number;
    };
  };
  sentimentScore: number; // -1 to 1
  risk: 'low' | 'medium' | 'high';
  timeframe: '1m' | '5m' | '15m' | '1h' | '1d' | 'swing';
  status: 'active' | 'triggered' | 'expired' | 'cancelled';
  expiresAt?: Date;
}

/**
 * Stock News - News articles with sentiment (30-day TTL)
 */
export interface StockNews {
  _id?: ObjectId;
  symbol: string; // metaField
  timestamp: Date; // timeField (publish time)
  headline: string;
  summary: string;
  source: string;
  url?: string;
  sentiment: {
    score: number; // -1 to 1
    magnitude: number; // 0 to 1
    label: 'bullish' | 'bearish' | 'neutral';
    confidence: number; // 0 to 1
  };
  keywords: string[];
  category: 'earnings' | 'merger' | 'regulatory' | 'analyst' | 'general';
  impact: 'high' | 'medium' | 'low';
  language: string;
}

// ============================================================================
// REGULAR COLLECTIONS
// ============================================================================

/**
 * Stock Metadata - Fundamental data and company information
 * No TTL - persistent reference data
 */
export interface StockMetadata {
  _id?: ObjectId;
  symbol: string; // Unique identifier
  isin: string;
  name: string;
  exchange: 'NSE' | 'BSE' | 'NFO' | 'MCX';
  segment: 'EQ' | 'FUT' | 'OPT' | 'COMMODITY';
  sector: string;
  industry: string;
  fundamentals: {
    marketCap: number;
    pe: number; // Price to Earnings
    pb: number; // Price to Book
    eps: number; // Earnings Per Share
    dividendYield: number;
    faceValue: number;
    bookValue: number;
    roe: number; // Return on Equity
    roce: number; // Return on Capital Employed
    debtToEquity: number;
  };
  companyInfo: {
    ceo: string;
    founded: string;
    website: string;
    employees: number;
    headquarters: string;
    description: string;
  };
  tradingInfo: {
    lotSize: number;
    tickSize: number;
    upperCircuit: number;
    lowerCircuit: number;
    isin: string;
    listingDate: Date;
  };
  isActive: boolean;
  lastUpdated: Date;
  createdAt: Date;
}

/**
 * Portfolios - User portfolio and positions
 */
export interface Portfolio {
  _id?: ObjectId;
  userId: string; // Unique user identifier
  name: string; // Portfolio name (e.g., "Main", "Swing Trading")
  positions: Position[];
  cash: number; // Available cash
  totalInvested: number;
  totalCurrent: number;
  totalPnl: number;
  totalPnlPercent: number;
  dayPnl: number;
  dayPnlPercent: number;
  holdings: number; // Number of holdings
  metrics: {
    sharpeRatio?: number;
    maxDrawdown?: number;
    winRate?: number;
    avgWin?: number;
    avgLoss?: number;
    totalTrades?: number;
  };
  lastUpdated: Date;
  createdAt: Date;
}

export interface Position {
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
  exchange: 'NSE' | 'BSE' | 'NFO' | 'MCX';
  segment: 'EQ' | 'FUT' | 'OPT' | 'COMMODITY';
  buyDate: Date;
  lastUpdated: Date;
}

/**
 * Backtest Results - Strategy performance metrics
 */
export interface BacktestResult {
  _id?: ObjectId;
  userId: string;
  strategyName: string;
  strategyConfig: Record<string, any>; // Strategy parameters
  symbols: string[];
  period: {
    start: Date;
    end: Date;
  };
  results: {
    totalTrades: number;
    winningTrades: number;
    losingTrades: number;
    winRate: number;
    totalReturn: number;
    totalReturnPercent: number;
    annualizedReturn: number;
    sharpeRatio: number;
    sortinoRatio: number;
    maxDrawdown: number;
    maxDrawdownPercent: number;
    profitFactor: number;
    avgWin: number;
    avgLoss: number;
    avgWinPercent: number;
    avgLossPercent: number;
    largestWin: number;
    largestLoss: number;
    avgHoldingPeriod: number; // in hours
    totalCommission: number;
  };
  trades: BacktestTrade[];
  equityCurve: EquityCurvePoint[];
  drawdownCurve: DrawdownPoint[];
  status: 'running' | 'completed' | 'failed';
  error?: string;
  executionTime: number; // milliseconds
  createdAt: Date;
  completedAt?: Date;
}

export interface BacktestTrade {
  symbol: string;
  entryDate: Date;
  exitDate: Date;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  direction: 'long' | 'short';
  pnl: number;
  pnlPercent: number;
  commission: number;
  holdingPeriod: number; // hours
  signalType?: string;
}

export interface EquityCurvePoint {
  timestamp: Date;
  equity: number;
  drawdown: number;
  trades: number;
}

export interface DrawdownPoint {
  timestamp: Date;
  drawdown: number;
  drawdownPercent: number;
}

/**
 * User Preferences - Watchlists and alert settings
 */
export interface UserPreferences {
  _id?: ObjectId;
  userId: string; // Unique user identifier
  watchlists: Watchlist[];
  alerts: PriceAlert[];
  settings: {
    defaultExchange: 'NSE' | 'BSE' | 'NFO' | 'MCX';
    defaultTimeframe: '1m' | '5m' | '15m' | '30m' | '1h' | '1d';
    theme: 'light' | 'dark' | 'system';
    notifications: {
      email: boolean;
      push: boolean;
      sms: boolean;
    };
    chartPreferences: {
      chartType: 'candlestick' | 'line' | 'area' | 'heikinashi';
      indicators: string[];
      overlays: string[];
    };
  };
  lastUpdated: Date;
  createdAt: Date;
}

export interface Watchlist {
  id: string;
  name: string;
  symbols: string[];
  color?: string;
  sortOrder: number;
  createdAt: Date;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: 'above' | 'below' | 'change_percent' | 'volume_spike';
  value: number;
  currentValue?: number;
  triggered: boolean;
  triggeredAt?: Date;
  notificationSent: boolean;
  expiresAt?: Date;
  message?: string;
  createdAt: Date;
}

// ============================================================================
// DATABASE CONFIGURATION
// ============================================================================

/**
 * Collection names enum for type safety
 */
export enum Collections {
  STOCK_TICKS = 'stock_ticks',
  STOCK_OHLC = 'stock_ohlc',
  STOCK_SIGNALS = 'stock_signals',
  STOCK_NEWS = 'stock_news',
  STOCK_METADATA = 'stock_metadata',
  PORTFOLIOS = 'portfolios',
  BACKTEST_RESULTS = 'backtest_results',
  USER_PREFERENCES = 'user_preferences',
}

/**
 * Time-series collection configurations
 */
export const TimeSeriesConfig = {
  [Collections.STOCK_TICKS]: {
    timeField: 'timestamp',
    metaField: 'symbol',
    granularity: 'seconds' as const,
    expireAfterSeconds: 604800, // 7 days
  },
  [Collections.STOCK_OHLC]: {
    timeField: 'timestamp',
    metaField: 'symbol',
    granularity: 'minutes' as const,
    expireAfterSeconds: 7776000, // 90 days
  },
  [Collections.STOCK_SIGNALS]: {
    timeField: 'timestamp',
    metaField: 'symbol',
    granularity: 'minutes' as const,
    expireAfterSeconds: 7776000, // 90 days
  },
  [Collections.STOCK_NEWS]: {
    timeField: 'timestamp',
    metaField: 'symbol',
    granularity: 'hours' as const,
    expireAfterSeconds: 2592000, // 30 days
  },
} as const;

/**
 * Index configurations for optimal query performance
 */
export const IndexConfig = {
  [Collections.STOCK_TICKS]: [
    { key: { symbol: 1, timestamp: -1 } },
    { key: { timestamp: -1 } },
    { key: { exchange: 1, timestamp: -1 } },
  ],
  [Collections.STOCK_OHLC]: [
    { key: { symbol: 1, interval: 1, timestamp: -1 } },
    { key: { timestamp: -1 } },
    { key: { symbol: 1, interval: 1 }, unique: false },
  ],
  [Collections.STOCK_SIGNALS]: [
    { key: { symbol: 1, timestamp: -1 } },
    { key: { type: 1, timestamp: -1 } },
    { key: { status: 1, timestamp: -1 } },
    { key: { strength: -1 } },
  ],
  [Collections.STOCK_NEWS]: [
    { key: { symbol: 1, timestamp: -1 } },
    { key: { timestamp: -1 } },
    { key: { 'sentiment.label': 1, timestamp: -1 } },
    { key: { category: 1, timestamp: -1 } },
  ],
  [Collections.STOCK_METADATA]: [
    { key: { symbol: 1 }, unique: true },
    { key: { isin: 1 }, unique: true },
    { key: { sector: 1 } },
    { key: { exchange: 1, segment: 1 } },
    { key: { isActive: 1 } },
  ],
  [Collections.PORTFOLIOS]: [
    { key: { userId: 1, name: 1 }, unique: true },
    { key: { userId: 1 } },
    { key: { lastUpdated: -1 } },
    { key: { 'positions.symbol': 1 } },
  ],
  [Collections.BACKTEST_RESULTS]: [
    { key: { userId: 1, strategyName: 1 } },
    { key: { createdAt: -1 } },
    { key: { status: 1 } },
    { key: { 'results.totalReturnPercent': -1 } },
  ],
  [Collections.USER_PREFERENCES]: [
    { key: { userId: 1 }, unique: true },
    { key: { 'watchlists.symbols': 1 } },
    { key: { 'alerts.symbol': 1 } },
    { key: { 'alerts.triggered': 1 } },
  ],
} as const;

/**
 * Validation schemas for MongoDB (using JSON Schema)
 */
export const ValidationSchemas = {
  [Collections.STOCK_METADATA]: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['symbol', 'name', 'exchange', 'isActive'],
      properties: {
        symbol: {
          bsonType: 'string',
          pattern: '^[A-Z0-9&-]{1,20}$',
          description: 'Must be a valid stock symbol',
        },
        isin: {
          bsonType: 'string',
          pattern: '^[A-Z]{2}[A-Z0-9]{10}$',
          description: 'Must be a valid ISIN code',
        },
        exchange: {
          enum: ['NSE', 'BSE', 'NFO', 'MCX'],
        },
        segment: {
          enum: ['EQ', 'FUT', 'OPT', 'COMMODITY'],
        },
        isActive: {
          bsonType: 'bool',
        },
      },
    },
  },
  [Collections.PORTFOLIOS]: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'name', 'positions', 'cash'],
      properties: {
        userId: {
          bsonType: 'string',
          minLength: 1,
        },
        name: {
          bsonType: 'string',
          minLength: 1,
          maxLength: 100,
        },
        cash: {
          bsonType: 'number',
          minimum: 0,
        },
        positions: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: ['symbol', 'quantity', 'averagePrice'],
            properties: {
              quantity: {
                bsonType: 'number',
                minimum: 0,
              },
              averagePrice: {
                bsonType: 'number',
                minimum: 0,
              },
            },
          },
        },
      },
    },
  },
} as const;

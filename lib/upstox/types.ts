/**
 * Upstox API TypeScript Type Definitions
 * Complete type safety for all Upstox API endpoints
 */

// ============================================================================
// ENUMS
// ============================================================================

export enum Exchange {
  NSE = 'NSE_EQ',
  BSE = 'BSE_EQ',
  NFO = 'NSE_FO',
  MCX = 'MCX_FO',
  CDS = 'CDS_FO',
  BFO = 'BSE_FO',
}

export enum Interval {
  ONE_MINUTE = '1minute',
  FIVE_MINUTE = '5minute',
  FIFTEEN_MINUTE = '15minute',
  THIRTY_MINUTE = '30minute',
  ONE_HOUR = '60minute',
  ONE_DAY = '1day',
  ONE_WEEK = '1week',
  ONE_MONTH = '1month',
}

export enum OrderType {
  MARKET = 'MARKET',
  LIMIT = 'LIMIT',
  SL = 'SL',
  SL_M = 'SL-M',
}

export enum TransactionType {
  BUY = 'BUY',
  SELL = 'SELL',
}

export enum ProductType {
  INTRADAY = 'I',
  DELIVERY = 'D',
  CO = 'CO',
  OCO = 'OCO',
}

export enum OrderStatus {
  PENDING = 'pending',
  OPEN = 'open',
  COMPLETE = 'complete',
  CANCELLED = 'cancelled',
  REJECTED = 'rejected',
  TRIGGER_PENDING = 'trigger pending',
}

export enum Validity {
  DAY = 'DAY',
  IOC = 'IOC',
}

export enum Mode {
  FULL = 'full',
  OHLC = 'ohlc',
  LTP = 'ltpc',
}

// ============================================================================
// REQUEST TYPES
// ============================================================================

export interface MarketQuoteRequest {
  symbols: string[]; // Array of instrument keys
}

export interface HistoricalDataRequest {
  instrumentKey: string;
  interval: Interval;
  toDate: string; // YYYY-MM-DD
  fromDate: string; // YYYY-MM-DD
}

export interface OrderRequest {
  quantity: number;
  product: ProductType;
  validity: Validity;
  price: number;
  tag?: string;
  instrumentToken: string;
  orderType: OrderType;
  transactionType: TransactionType;
  disclosedQuantity?: number;
  triggerPrice?: number;
  isAmo?: boolean;
}

export interface ModifyOrderRequest {
  quantity?: number;
  validity?: Validity;
  price?: number;
  orderId: string;
  orderType?: OrderType;
  triggerPrice?: number;
}

export interface WebSocketSubscription {
  symbols: string[];
  mode?: Mode;
}

// ============================================================================
// RESPONSE TYPES
// ============================================================================

export interface UpstoxAPIResponse<T> {
  status: 'success' | 'error';
  data: T;
  errors?: UpstoxError[];
}

export interface UpstoxError {
  errorCode: string;
  message: string;
  propertyPath?: string;
  invalidValue?: any;
}

// Market Quote Response
export interface MarketQuote {
  instrumentKey: string;
  symbol: string;
  lastPrice: number;
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  closePrice: number;
  volume: number;
  lastTradeTime: string;
  oi?: number; // Open Interest
  oiDayHigh?: number;
  oiDayLow?: number;
  bidPrice: number;
  bidQty: number;
  askPrice: number;
  askQty: number;
  lowerCircuit: number;
  upperCircuit: number;
  netChange: number;
  percentChange: number;
  averagePrice: number;
  tradedVolume: number;
  tradedValue: number;
  totalBuyQty: number;
  totalSellQty: number;
  depth?: MarketDepth;
}

export interface MarketDepth {
  buy: DepthItem[];
  sell: DepthItem[];
}

export interface DepthItem {
  price: number;
  quantity: number;
  orders: number;
}

// LTP (Last Traded Price) Response
export interface LTPQuote {
  instrumentKey: string;
  lastPrice: number;
  lastTradeTime: string;
}

export interface LTPResponse {
  [instrumentKey: string]: LTPQuote;
}

// OHLC Response
export interface OHLCQuote {
  instrumentKey: string;
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  closePrice: number;
  lastPrice: number;
  lastTradeTime: string;
}

export interface OHLCResponse {
  [instrumentKey: string]: OHLCQuote;
}

// Full Market Quote Response
export interface FullMarketQuote {
  instrumentKey: string;
  lastPrice: number;
  lastTradeQty: number;
  lastTradeTime: string;
  averagePrice: number;
  volume: number;
  openInterest: number;
  netChange: number;
  totalBuyQty: number;
  totalSellQty: number;
  lowerCircuit: number;
  upperCircuit: number;
  ohlc: {
    open: number;
    high: number;
    low: number;
    close: number;
  };
  depth: MarketDepth;
}

export interface FullMarketQuoteResponse {
  [instrumentKey: string]: FullMarketQuote;
}

// Historical Data Response
export interface Candle {
  timestamp: string; // ISO 8601
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  openInterest?: number;
}

export interface HistoricalData {
  instrumentKey: string;
  candles: Candle[];
}

// Order Response
export interface OrderResponse {
  orderId: string;
  status: OrderStatus;
  statusMessage: string;
  averagePrice: number;
  quantity: number;
  filledQuantity: number;
  pendingQuantity: number;
  price: number;
  triggerPrice?: number;
  instrumentToken: string;
  orderType: OrderType;
  transactionType: TransactionType;
  product: ProductType;
  validity: Validity;
  orderTimestamp: string;
  exchangeTimestamp?: string;
  tag?: string;
  exchange: string;
  tradingSymbol: string;
}

// Order Book Response
export interface OrderBook {
  orders: OrderResponse[];
}

// Trade Response
export interface Trade {
  tradeId: string;
  orderId: string;
  exchangeOrderId: string;
  instrumentToken: string;
  tradingSymbol: string;
  exchange: string;
  transactionType: TransactionType;
  quantity: number;
  price: number;
  tradeTimestamp: string;
}

// Trade Book Response
export interface TradeBook {
  trades: Trade[];
}

// Position Response
export interface Position {
  instrumentToken: string;
  tradingSymbol: string;
  exchange: string;
  product: ProductType;
  quantity: number;
  overnightQuantity: number;
  buyQuantity: number;
  buyPrice: number;
  buyValue: number;
  sellQuantity: number;
  sellPrice: number;
  sellValue: number;
  netQuantity: number;
  netPrice: number;
  netValue: number;
  realizedProfit: number;
  unrealizedProfit: number;
  totalProfit: number;
  closePrice: number;
  lastPrice: number;
  dayChange: number;
  dayChangePercent: number;
}

export interface PositionBook {
  positions: Position[];
}

// Holdings Response
export interface Holding {
  isin: string;
  tradingSymbol: string;
  exchange: string;
  quantity: number;
  t1Quantity: number;
  averagePrice: number;
  lastPrice: number;
  closePrice: number;
  pnl: number;
  dayChange: number;
  dayChangePercent: number;
  collateralQuantity: number;
  collateralType: string;
}

export interface HoldingsBook {
  holdings: Holding[];
}

// User Profile Response
export interface UserProfile {
  userId: string;
  userName: string;
  email: string;
  userType: string;
  broker: string;
  exchanges: string[];
  products: string[];
  orderTypes: string[];
}

// Funds Response
export interface Funds {
  equity: {
    availableMargin: number;
    usedMargin: number;
    payin: number;
    spanMargin: number;
    adhocMargin: number;
    notionalCash: number;
  };
  commodity: {
    availableMargin: number;
    usedMargin: number;
    payin: number;
    spanMargin: number;
    adhocMargin: number;
    notionalCash: number;
  };
}

// ============================================================================
// WEBSOCKET TYPES
// ============================================================================

export interface WebSocketMessage {
  type: 'subscribe' | 'unsubscribe' | 'data' | 'error';
  data?: any;
}

export interface WebSocketFeed {
  feeds: {
    [instrumentKey: string]: WebSocketFeedData;
  };
}

export interface WebSocketFeedData {
  ltpc?: {
    ltp: number;
    ltt: string; // Last trade time
    ltq: number; // Last trade quantity
    cp: number; // Close price
  };
  ff?: {
    // Full feed
    marketFF: {
      ltpc: {
        ltp: number;
        ltt: string;
        ltq: number;
        cp: number;
      };
      marketOHLC: {
        ohlc: {
          open: number;
          high: number;
          low: number;
          close: number;
        };
      };
      marketLevel: {
        bidAskQuote: DepthItem[];
      };
      eFeedDetails: {
        atp: number; // Average trade price
        cp: number; // Close price
        oi: number; // Open interest
        high: number;
        low: number;
        ltt: string;
        ltp: number;
        ltq: number;
        tbq: number; // Total buy quantity
        tsq: number; // Total sell quantity
        volume: number;
      };
    };
  };
}

// ============================================================================
// RATE LIMIT TYPES
// ============================================================================

export interface RateLimitHeaders {
  'x-ratelimit-limit': string;
  'x-ratelimit-remaining': string;
  'x-ratelimit-reset': string;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: Date;
  retryAfter?: number;
}

// ============================================================================
// CACHE TYPES
// ============================================================================

export interface CacheOptions {
  ttl: number; // Time to live in seconds
  key: string;
}

export interface CachedResponse<T> {
  data: T;
  cachedAt: Date;
  expiresAt: Date;
}

// ============================================================================
// CLIENT CONFIGURATION
// ============================================================================

export interface UpstoxClientConfig {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  redirectUri?: string;
  baseUrl?: string;
  timeout?: number;
  maxRetries?: number;
  retryDelay?: number;
  enableCache?: boolean;
  enableRateLimit?: boolean;
}

// ============================================================================
// ERROR TYPES
// ============================================================================

export class UpstoxAPIError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errorCode?: string,
    public errors?: UpstoxError[]
  ) {
    super(message);
    this.name = 'UpstoxAPIError';
  }
}

export class RateLimitExceededError extends Error {
  constructor(
    message: string,
    public retryAfter: number,
    public limit: number,
    public remaining: number
  ) {
    super(message);
    this.name = 'RateLimitExceededError';
  }
}

export class NetworkError extends Error {
  constructor(message: string, public originalError: Error) {
    super(message);
    this.name = 'NetworkError';
  }
}

export class AuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

// ============================================================================
// UTILITY TYPES
// ============================================================================

export type InstrumentKey = string; // Format: {exchange}|{token}

export interface InstrumentInfo {
  instrumentKey: InstrumentKey;
  exchange: string;
  token: string;
  tradingSymbol: string;
  name: string;
  isin?: string;
  lotSize: number;
  tickSize: number;
  instrumentType: 'EQ' | 'FUT' | 'OPT' | 'INDEX';
  optionType?: 'CE' | 'PE';
  strikePrice?: number;
  expiry?: string;
}

export interface BatchRequest<T> {
  requests: T[];
  batchSize?: number;
  delayBetweenBatches?: number;
}

export interface BatchResponse<T> {
  success: T[];
  failed: Array<{
    request: any;
    error: Error;
  }>;
  totalRequests: number;
  successCount: number;
  failedCount: number;
}

// ============================================================================
// MONITORING TYPES
// ============================================================================

export interface APIMetrics {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  cachedRequests: number;
  rateLimitHits: number;
  averageResponseTime: number;
  lastRequestTime: Date;
}

export interface HealthCheckResult {
  healthy: boolean;
  latency?: number;
  rateLimit?: RateLimitInfo;
  error?: string;
}

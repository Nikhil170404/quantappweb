/**
 * Technical Indicators - Type Definitions
 * Complete type safety for all indicator calculations
 */

// ============================================================================
// BASE TYPES
// ============================================================================

export interface OHLCV {
  timestamp: Date | string | number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorValue {
  timestamp: Date | string | number;
  value: number;
}

export interface IndicatorConfig {
  period?: number;
  smoothing?: number;
  source?: 'open' | 'high' | 'low' | 'close' | 'hl2' | 'hlc3' | 'ohlc4';
}

// ============================================================================
// INDICATOR RESULT TYPES
// ============================================================================

export interface RSIResult {
  timestamp: Date | string | number;
  rsi: number;
  overbought: boolean; // RSI > 70
  oversold: boolean; // RSI < 30
}

export interface MACDResult {
  timestamp: Date | string | number;
  macd: number;
  signal: number;
  histogram: number;
  bullishCrossover: boolean;
  bearishCrossover: boolean;
}

export interface BollingerBandsResult {
  timestamp: Date | string | number;
  upper: number;
  middle: number; // SMA
  lower: number;
  bandwidth: number;
  percentB: number; // Position within bands
}

export interface StochasticResult {
  timestamp: Date | string | number;
  k: number; // Fast stochastic
  d: number; // Slow stochastic
  overbought: boolean; // K > 80
  oversold: boolean; // K < 20
}

export interface ATRResult {
  timestamp: Date | string | number;
  atr: number;
  trueRange: number;
}

export interface ADXResult {
  timestamp: Date | string | number;
  adx: number;
  plusDI: number;
  minusDI: number;
  trending: boolean; // ADX > 25
}

export interface VWAPResult {
  timestamp: Date | string | number;
  vwap: number;
  deviation: number;
}

export interface IchimokuResult {
  timestamp: Date | string | number;
  conversionLine: number; // Tenkan-sen
  baseLine: number; // Kijun-sen
  leadingSpanA: number; // Senkou Span A
  leadingSpanB: number; // Senkou Span B
  laggingSpan: number; // Chikou Span
  inCloud: boolean;
  bullish: boolean;
}

export interface FibonacciResult {
  level: number; // 0, 23.6, 38.2, 50, 61.8, 100
  price: number;
  label: string;
}

export interface VolumeProfileResult {
  priceLevel: number;
  volume: number;
  percentage: number;
}

// ============================================================================
// SIGNAL TYPES
// ============================================================================

export type SignalType = 'BUY' | 'SELL' | 'HOLD';

export interface TradingSignal {
  type: SignalType;
  strength: number; // 0-100
  confidence: number; // 0-100
  reasoning: string[];
  indicators: {
    name: string;
    value: number;
    signal: string;
  }[];
  timestamp: Date;
}

export interface SignalStrength {
  strong: number; // 80-100
  moderate: number; // 50-79
  weak: number; // 0-49
}

// ============================================================================
// DIVERGENCE DETECTION
// ============================================================================

export interface Divergence {
  type: 'bullish' | 'bearish' | 'hidden_bullish' | 'hidden_bearish';
  strength: 'regular' | 'strong';
  startIndex: number;
  endIndex: number;
  priceStart: number;
  priceEnd: number;
  indicatorStart: number;
  indicatorEnd: number;
}

// ============================================================================
// CROSSOVER DETECTION
// ============================================================================

export interface Crossover {
  type: 'bullish' | 'bearish';
  timestamp: Date | string | number;
  value1: number;
  value2: number;
  index: number;
}

// ============================================================================
// TREND ANALYSIS
// ============================================================================

export interface TrendAnalysis {
  direction: 'uptrend' | 'downtrend' | 'sideways';
  strength: number; // 0-100
  duration: number; // bars
  confidence: number; // 0-100
  support?: number;
  resistance?: number;
}

// ============================================================================
// INDICATOR CONFIGURATIONS
// ============================================================================

export interface RSIConfig extends IndicatorConfig {
  period?: number; // Default: 14
  overbought?: number; // Default: 70
  oversold?: number; // Default: 30
}

export interface MACDConfig {
  fastPeriod?: number; // Default: 12
  slowPeriod?: number; // Default: 26
  signalPeriod?: number; // Default: 9
  source?: 'close' | 'open' | 'high' | 'low';
}

export interface BollingerBandsConfig extends IndicatorConfig {
  period?: number; // Default: 20
  stdDev?: number; // Default: 2
}

export interface StochasticConfig {
  kPeriod?: number; // Default: 14
  dPeriod?: number; // Default: 3
  smooth?: number; // Default: 3
  overbought?: number; // Default: 80
  oversold?: number; // Default: 20
}

export interface ATRConfig extends IndicatorConfig {
  period?: number; // Default: 14
}

export interface ADXConfig extends IndicatorConfig {
  period?: number; // Default: 14
  trendingThreshold?: number; // Default: 25
}

export interface IchimokuConfig {
  conversionPeriod?: number; // Default: 9
  basePeriod?: number; // Default: 26
  spanBPeriod?: number; // Default: 52
  displacement?: number; // Default: 26
}

export interface VWAPConfig {
  period?: 'day' | 'week' | 'month' | 'session';
}

export interface FibonacciConfig {
  start: number; // Start price
  end: number; // End price
  levels?: number[]; // Custom levels
}

// ============================================================================
// STREAMING STATE
// ============================================================================

export interface StreamingState {
  period: number;
  values: number[];
  lastValue: number;
  lastTimestamp: Date | number;
  initialized: boolean;
}

export interface RSIStreamingState extends StreamingState {
  avgGain: number;
  avgLoss: number;
  prevClose: number;
}

export interface EMAStreamingState extends StreamingState {
  ema: number;
  multiplier: number;
}

export interface MACDStreamingState {
  fastEMA: EMAStreamingState;
  slowEMA: EMAStreamingState;
  signalEMA: EMAStreamingState;
}

// ============================================================================
// PERFORMANCE METRICS
// ============================================================================

export interface IndicatorPerformance {
  indicator: string;
  executionTime: number; // milliseconds
  dataPoints: number;
  complexity: string; // O(n), O(n log n), etc.
  memory: number; // bytes
}

// ============================================================================
// BATCH CALCULATION
// ============================================================================

export interface BatchIndicatorRequest {
  indicators: string[];
  data: OHLCV[];
  configs: Record<string, any>;
}

export interface BatchIndicatorResult {
  [indicatorName: string]: IndicatorValue[];
}

// ============================================================================
// HELPERS
// ============================================================================

export type PriceSource = (candle: OHLCV) => number;

export const getPriceSource = (
  source: 'open' | 'high' | 'low' | 'close' | 'hl2' | 'hlc3' | 'ohlc4'
): PriceSource => {
  switch (source) {
    case 'open':
      return (c) => c.open;
    case 'high':
      return (c) => c.high;
    case 'low':
      return (c) => c.low;
    case 'close':
      return (c) => c.close;
    case 'hl2':
      return (c) => (c.high + c.low) / 2;
    case 'hlc3':
      return (c) => (c.high + c.low + c.close) / 3;
    case 'ohlc4':
      return (c) => (c.open + c.high + c.low + c.close) / 4;
    default:
      return (c) => c.close;
  }
};

// ============================================================================
// VALIDATION
// ============================================================================

export function validateOHLCV(data: OHLCV[]): void {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('Data must be a non-empty array');
  }

  for (let i = 0; i < data.length; i++) {
    const candle = data[i];

    if (
      typeof candle.open !== 'number' ||
      typeof candle.high !== 'number' ||
      typeof candle.low !== 'number' ||
      typeof candle.close !== 'number' ||
      typeof candle.volume !== 'number'
    ) {
      throw new Error(`Invalid OHLCV data at index ${i}`);
    }

    if (isNaN(candle.open) || isNaN(candle.high) || isNaN(candle.low) || isNaN(candle.close)) {
      throw new Error(`NaN values found at index ${i}`);
    }

    if (!isFinite(candle.open) || !isFinite(candle.high) || !isFinite(candle.low) || !isFinite(candle.close)) {
      throw new Error(`Infinite values found at index ${i}`);
    }

    if (candle.high < candle.low) {
      throw new Error(`High < Low at index ${i}`);
    }
  }
}

export function validatePeriod(period: number, minPeriod: number = 2): void {
  if (!Number.isInteger(period) || period < minPeriod) {
    throw new Error(`Period must be an integer >= ${minPeriod}`);
  }
}

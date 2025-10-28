/**
 * Streaming Technical Indicators
 *
 * Efficiently update indicators with new data points without full recalculation.
 * Optimized for real-time market data processing.
 *
 * Complexity: O(1) for each update
 */

import type {
  OHLCV,
  RSIResult,
  MACDResult,
  BollingerBandsResult,
  StochasticResult,
  ATRResult,
  ADXResult,
  VWAPResult,
} from './types';

// ============================================================================
// Streaming State Interfaces
// ============================================================================

export interface StreamingRSIState {
  period: number;
  avgGain: number;
  avgLoss: number;
  lastPrice: number;
  lastRSI: number;
  dataPoints: number;
}

export interface StreamingMACDState {
  fastEMA: number;
  slowEMA: number;
  signalEMA: number;
  lastMACD: number;
  lastSignal: number;
  dataPoints: number;
}

export interface StreamingBBState {
  period: number;
  prices: number[]; // Circular buffer
  currentIndex: number;
  sum: number;
  sumSquares: number;
  dataPoints: number;
}

export interface StreamingATRState {
  period: number;
  atr: number;
  lastClose: number;
  dataPoints: number;
}

export interface StreamingVWAPState {
  cumulativePV: number; // Price × Volume
  cumulativeVolume: number;
  sessionStart: Date;
}

// ============================================================================
// Streaming RSI
// ============================================================================

/**
 * Initialize streaming RSI state
 */
export function initStreamingRSI(
  initialPrices: number[],
  period: number = 14
): StreamingRSIState {
  if (initialPrices.length < period + 1) {
    throw new Error(`Need at least ${period + 1} prices to initialize RSI`);
  }

  // Calculate initial average gain/loss using Wilder's method
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = initialPrices[i] - initialPrices[i - 1];
    if (change > 0) {
      gains += change;
    } else {
      losses += Math.abs(change);
    }
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;
  const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);

  return {
    period,
    avgGain,
    avgLoss,
    lastPrice: initialPrices[initialPrices.length - 1],
    lastRSI: rsi,
    dataPoints: initialPrices.length,
  };
}

/**
 * Update RSI with new price (O(1) complexity)
 */
export function updateStreamingRSI(
  state: StreamingRSIState,
  newPrice: number,
  timestamp?: Date | string | number
): { state: StreamingRSIState; result: RSIResult } {
  const change = newPrice - state.lastPrice;
  const gain = change > 0 ? change : 0;
  const loss = change < 0 ? Math.abs(change) : 0;

  // Wilder's smoothing
  const avgGain = (state.avgGain * (state.period - 1) + gain) / state.period;
  const avgLoss = (state.avgLoss * (state.period - 1) + loss) / state.period;

  const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);

  const newState: StreamingRSIState = {
    period: state.period,
    avgGain,
    avgLoss,
    lastPrice: newPrice,
    lastRSI: rsi,
    dataPoints: state.dataPoints + 1,
  };

  const result: RSIResult = {
    timestamp: timestamp || new Date(),
    rsi,
    overbought: rsi > 70,
    oversold: rsi < 30,
  };

  return { state: newState, result };
}

// ============================================================================
// Streaming MACD
// ============================================================================

/**
 * Initialize streaming MACD state
 */
export function initStreamingMACD(
  initialPrices: number[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): StreamingMACDState {
  if (initialPrices.length < slowPeriod) {
    throw new Error(`Need at least ${slowPeriod} prices to initialize MACD`);
  }

  // Calculate initial EMAs
  const fastMultiplier = 2 / (fastPeriod + 1);
  const slowMultiplier = 2 / (slowPeriod + 1);
  const signalMultiplier = 2 / (signalPeriod + 1);

  // Fast EMA
  let fastEMA = initialPrices.slice(0, fastPeriod).reduce((a, b) => a + b, 0) / fastPeriod;
  for (let i = fastPeriod; i < initialPrices.length; i++) {
    fastEMA = (initialPrices[i] - fastEMA) * fastMultiplier + fastEMA;
  }

  // Slow EMA
  let slowEMA = initialPrices.slice(0, slowPeriod).reduce((a, b) => a + b, 0) / slowPeriod;
  for (let i = slowPeriod; i < initialPrices.length; i++) {
    slowEMA = (initialPrices[i] - slowEMA) * slowMultiplier + slowEMA;
  }

  const macd = fastEMA - slowEMA;
  const signalEMA = macd; // Initial signal is MACD itself

  return {
    fastEMA,
    slowEMA,
    signalEMA,
    lastMACD: macd,
    lastSignal: signalEMA,
    dataPoints: initialPrices.length,
  };
}

/**
 * Update MACD with new price (O(1) complexity)
 */
export function updateStreamingMACD(
  state: StreamingMACDState,
  newPrice: number,
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9,
  timestamp?: Date | string | number
): { state: StreamingMACDState; result: MACDResult } {
  const fastMultiplier = 2 / (fastPeriod + 1);
  const slowMultiplier = 2 / (slowPeriod + 1);
  const signalMultiplier = 2 / (signalPeriod + 1);

  // Update EMAs
  const fastEMA = (newPrice - state.fastEMA) * fastMultiplier + state.fastEMA;
  const slowEMA = (newPrice - state.slowEMA) * slowMultiplier + state.slowEMA;
  const macd = fastEMA - slowEMA;
  const signalEMA = (macd - state.signalEMA) * signalMultiplier + state.signalEMA;
  const histogram = macd - signalEMA;

  // Detect crossovers
  const bullishCrossover = state.lastMACD <= state.lastSignal && macd > signalEMA;
  const bearishCrossover = state.lastMACD >= state.lastSignal && macd < signalEMA;

  const newState: StreamingMACDState = {
    fastEMA,
    slowEMA,
    signalEMA,
    lastMACD: macd,
    lastSignal: signalEMA,
    dataPoints: state.dataPoints + 1,
  };

  const result: MACDResult = {
    timestamp: timestamp || new Date(),
    macd,
    signal: signalEMA,
    histogram,
    bullishCrossover,
    bearishCrossover,
  };

  return { state: newState, result };
}

// ============================================================================
// Streaming Bollinger Bands
// ============================================================================

/**
 * Initialize streaming Bollinger Bands state
 */
export function initStreamingBB(
  initialPrices: number[],
  period: number = 20
): StreamingBBState {
  if (initialPrices.length < period) {
    throw new Error(`Need at least ${period} prices to initialize Bollinger Bands`);
  }

  const prices = initialPrices.slice(-period);
  const sum = prices.reduce((a, b) => a + b, 0);
  const sumSquares = prices.reduce((a, b) => a + b * b, 0);

  return {
    period,
    prices,
    currentIndex: 0,
    sum,
    sumSquares,
    dataPoints: initialPrices.length,
  };
}

/**
 * Update Bollinger Bands with new price (O(1) complexity)
 */
export function updateStreamingBB(
  state: StreamingBBState,
  newPrice: number,
  stdDev: number = 2,
  timestamp?: Date | string | number
): { state: StreamingBBState; result: BollingerBandsResult } {
  const { period, prices, currentIndex } = state;

  // Remove oldest price if buffer is full
  let sum = state.sum;
  let sumSquares = state.sumSquares;

  if (prices.length === period) {
    const oldPrice = prices[currentIndex];
    sum -= oldPrice;
    sumSquares -= oldPrice * oldPrice;
    prices[currentIndex] = newPrice;
  } else {
    prices.push(newPrice);
  }

  // Add new price
  sum += newPrice;
  sumSquares += newPrice * newPrice;

  // Calculate middle band (SMA)
  const middle = sum / prices.length;

  // Calculate standard deviation
  const variance = sumSquares / prices.length - middle * middle;
  const std = Math.sqrt(Math.max(0, variance));

  // Calculate bands
  const upper = middle + stdDev * std;
  const lower = middle - stdDev * std;
  const bandwidth = ((upper - lower) / middle) * 100;
  const percentB = upper === lower ? 0.5 : (newPrice - lower) / (upper - lower);

  const newState: StreamingBBState = {
    period,
    prices,
    currentIndex: (currentIndex + 1) % period,
    sum,
    sumSquares,
    dataPoints: state.dataPoints + 1,
  };

  const result: BollingerBandsResult = {
    timestamp: timestamp || new Date(),
    upper,
    middle,
    lower,
    bandwidth,
    percentB,
  };

  return { state: newState, result };
}

// ============================================================================
// Streaming ATR
// ============================================================================

/**
 * Initialize streaming ATR state
 */
export function initStreamingATR(
  initialCandles: OHLCV[],
  period: number = 14
): StreamingATRState {
  if (initialCandles.length < period + 1) {
    throw new Error(`Need at least ${period + 1} candles to initialize ATR`);
  }

  // Calculate initial TR values
  let trSum = 0;
  for (let i = 1; i <= period; i++) {
    const high = initialCandles[i].high;
    const low = initialCandles[i].low;
    const prevClose = initialCandles[i - 1].close;

    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );
    trSum += tr;
  }

  const atr = trSum / period;
  const lastClose = initialCandles[initialCandles.length - 1].close;

  return {
    period,
    atr,
    lastClose,
    dataPoints: initialCandles.length,
  };
}

/**
 * Update ATR with new candle (O(1) complexity)
 */
export function updateStreamingATR(
  state: StreamingATRState,
  newCandle: OHLCV,
  timestamp?: Date | string | number
): { state: StreamingATRState; result: ATRResult } {
  const { high, low, close } = newCandle;

  // Calculate True Range
  const tr = Math.max(
    high - low,
    Math.abs(high - state.lastClose),
    Math.abs(low - state.lastClose)
  );

  // Wilder's smoothing
  const atr = (state.atr * (state.period - 1) + tr) / state.period;

  const newState: StreamingATRState = {
    period: state.period,
    atr,
    lastClose: close,
    dataPoints: state.dataPoints + 1,
  };

  const result: ATRResult = {
    timestamp: timestamp || newCandle.timestamp,
    atr,
    trueRange: tr,
  };

  return { state: newState, result };
}

// ============================================================================
// Streaming VWAP
// ============================================================================

/**
 * Initialize streaming VWAP state (resets at session start)
 */
export function initStreamingVWAP(sessionStart: Date = new Date()): StreamingVWAPState {
  return {
    cumulativePV: 0,
    cumulativeVolume: 0,
    sessionStart,
  };
}

/**
 * Update VWAP with new candle (O(1) complexity)
 */
export function updateStreamingVWAP(
  state: StreamingVWAPState,
  newCandle: OHLCV,
  resetSession: boolean = false
): { state: StreamingVWAPState; result: VWAPResult } {
  // Reset if new session
  if (resetSession) {
    state = initStreamingVWAP(new Date());
  }

  const typicalPrice = (newCandle.high + newCandle.low + newCandle.close) / 3;
  const pv = typicalPrice * newCandle.volume;

  const cumulativePV = state.cumulativePV + pv;
  const cumulativeVolume = state.cumulativeVolume + newCandle.volume;
  const vwap = cumulativeVolume === 0 ? typicalPrice : cumulativePV / cumulativeVolume;

  const newState: StreamingVWAPState = {
    cumulativePV,
    cumulativeVolume,
    sessionStart: state.sessionStart,
  };

  const result: VWAPResult = {
    timestamp: newCandle.timestamp,
    vwap,
    deviation: Math.abs(typicalPrice - vwap),
  };

  return { state: newState, result };
}

// ============================================================================
// Batch Streaming Updates
// ============================================================================

export interface StreamingIndicatorStates {
  rsi?: StreamingRSIState;
  macd?: StreamingMACDState;
  bb?: StreamingBBState;
  atr?: StreamingATRState;
  vwap?: StreamingVWAPState;
}

export interface StreamingIndicatorResults {
  rsi?: RSIResult;
  macd?: MACDResult;
  bb?: BollingerBandsResult;
  atr?: ATRResult;
  vwap?: VWAPResult;
}

/**
 * Update all streaming indicators with new data
 */
export function updateAllStreamingIndicators(
  states: StreamingIndicatorStates,
  newCandle: OHLCV
): {
  states: StreamingIndicatorStates;
  results: StreamingIndicatorResults;
} {
  const newStates: StreamingIndicatorStates = {};
  const results: StreamingIndicatorResults = {};

  if (states.rsi) {
    const { state, result } = updateStreamingRSI(states.rsi, newCandle.close, newCandle.timestamp);
    newStates.rsi = state;
    results.rsi = result;
  }

  if (states.macd) {
    const { state, result } = updateStreamingMACD(
      states.macd,
      newCandle.close,
      12,
      26,
      9,
      newCandle.timestamp
    );
    newStates.macd = state;
    results.macd = result;
  }

  if (states.bb) {
    const { state, result } = updateStreamingBB(states.bb, newCandle.close, 2, newCandle.timestamp);
    newStates.bb = state;
    results.bb = result;
  }

  if (states.atr) {
    const { state, result } = updateStreamingATR(states.atr, newCandle, newCandle.timestamp);
    newStates.atr = state;
    results.atr = result;
  }

  if (states.vwap) {
    const { state, result } = updateStreamingVWAP(states.vwap, newCandle);
    newStates.vwap = state;
    results.vwap = result;
  }

  return { states: newStates, results };
}

/**
 * Technical Indicators Library
 *
 * Complete technical analysis toolkit for quantitative trading.
 * All algorithms optimized for O(n) complexity.
 */

// ============================================================================
// Types
// ============================================================================

export type {
  // Core data types
  OHLCV,
  IndicatorValue,

  // Indicator results
  RSIResult,
  MACDResult,
  BollingerBandsResult,
  StochasticResult,
  ATRResult,
  ADXResult,
  VWAPResult,
  IchimokuResult,
  FibonacciResult,
  VolumeProfileResult,

  // Signal types
  TradingSignal,
  SignalType,
  SignalStrength,

  // Configuration types
  RSIConfig,
  MACDConfig,
  BollingerBandsConfig,
  StochasticConfig,
  ATRConfig,
  ADXConfig,
  IchimokuConfig,
  FibonacciConfig,
} from './types';

// ============================================================================
// Core Technical Indicators
// ============================================================================

export {
  // Moving Averages
  SMA,
  EMA,

  // Momentum Indicators
  RSI,
  MACD,
  Stochastic,

  // Volatility Indicators
  BollingerBands,
  ATR,

  // Trend Indicators
  ADX,

  // Volume Indicators
  OBV,
  VWAP,
  MFI,

  // Advanced Indicators
  Ichimoku,
  Fibonacci,
  VolumeProfile,
} from './technical';

// ============================================================================
// Signal Interpretation
// ============================================================================

export {
  // Individual signal interpreters
  interpretRSI,
  interpretMACD,
  interpretBollingerBands,
  interpretStochastic,
  interpretADX,

  // Combined signals
  combineSignals,
} from './signals';

// ============================================================================
// Streaming Indicators
// ============================================================================

export {
  // Streaming state types
  type StreamingRSIState,
  type StreamingMACDState,
  type StreamingBBState,
  type StreamingATRState,
  type StreamingVWAPState,
  type StreamingIndicatorStates,
  type StreamingIndicatorResults,

  // RSI streaming
  initStreamingRSI,
  updateStreamingRSI,

  // MACD streaming
  initStreamingMACD,
  updateStreamingMACD,

  // Bollinger Bands streaming
  initStreamingBB,
  updateStreamingBB,

  // ATR streaming
  initStreamingATR,
  updateStreamingATR,

  // VWAP streaming
  initStreamingVWAP,
  updateStreamingVWAP,

  // Batch updates
  updateAllStreamingIndicators,
} from './streaming';

// ============================================================================
// Convenience Functions
// ============================================================================

/**
 * Calculate multiple indicators at once for a given dataset
 */
export function calculateAllIndicators(candles: OHLCV[]): {
  rsi: RSIResult[];
  macd: MACDResult[];
  bollingerBands: BollingerBandsResult[];
  stochastic: StochasticResult[];
  atr: ATRResult[];
  adx: ADXResult[];
  obv: IndicatorValue[];
  vwap: VWAPResult[];
  mfi: IndicatorValue[];
} {
  const closes = candles.map((c) => c.close);

  return {
    rsi: RSI(closes),
    macd: MACD(closes),
    bollingerBands: BollingerBands(closes),
    stochastic: Stochastic(candles),
    atr: ATR(candles),
    adx: ADX(candles),
    obv: OBV(candles),
    vwap: VWAP(candles),
    mfi: MFI(candles),
  };
}

/**
 * Get trading signals from multiple indicators
 */
export function getMultiIndicatorSignals(candles: OHLCV[]): TradingSignal {
  const indicators = calculateAllIndicators(candles);
  const latestIndex = candles.length - 1;

  const signals: TradingSignal[] = [
    interpretRSI(indicators.rsi[latestIndex]),
    interpretMACD(indicators.macd[latestIndex]),
    interpretBollingerBands(indicators.bollingerBands[latestIndex], candles[latestIndex].close),
    interpretStochastic(indicators.stochastic[latestIndex]),
    interpretADX(indicators.adx[latestIndex]),
  ];

  return combineSignals(signals);
}

// ============================================================================
// Re-export everything for convenience
// ============================================================================

import type { OHLCV } from './types';
import { RSI, MACD, BollingerBands, Stochastic, ATR, ADX, OBV, VWAP, MFI } from './technical';
import {
  interpretRSI,
  interpretMACD,
  interpretBollingerBands,
  interpretStochastic,
  interpretADX,
  combineSignals,
} from './signals';
import type {
  RSIResult,
  MACDResult,
  BollingerBandsResult,
  StochasticResult,
  ATRResult,
  ADXResult,
  VWAPResult,
  TradingSignal,
  IndicatorValue,
} from './types';

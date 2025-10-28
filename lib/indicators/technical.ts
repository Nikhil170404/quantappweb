/**
 * Technical Indicators Library
 * All algorithms optimized to O(n) complexity
 * Production-grade implementations with mathematical rigor
 */

import {
  OHLCV,
  IndicatorValue,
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
  RSIConfig,
  MACDConfig,
  BollingerBandsConfig,
  StochasticConfig,
  ATRConfig,
  ADXConfig,
  IchimokuConfig,
  FibonacciConfig,
  getPriceSource,
  validateOHLCV,
  validatePeriod,
} from './types';

// ============================================================================
// MOVING AVERAGES
// ============================================================================

/**
 * Simple Moving Average (SMA)
 * Formula: SMA = (P1 + P2 + ... + Pn) / n
 * Complexity: O(n)
 */
export function SMA(data: number[], period: number): IndicatorValue[] {
  validatePeriod(period);

  const result: IndicatorValue[] = [];
  let sum = 0;

  for (let i = 0; i < data.length; i++) {
    sum += data[i];

    if (i >= period) {
      sum -= data[i - period];
    }

    if (i >= period - 1) {
      result.push({
        timestamp: i,
        value: sum / period,
      });
    }
  }

  return result;
}

/**
 * Exponential Moving Average (EMA)
 * Formula: EMA = Price(t) × k + EMA(y) × (1 − k)
 * where k = 2 / (period + 1)
 * Complexity: O(n)
 */
export function EMA(data: number[], period: number): IndicatorValue[] {
  validatePeriod(period);

  const result: IndicatorValue[] = [];
  const multiplier = 2 / (period + 1);

  // Start with SMA as seed
  let ema = data.slice(0, period).reduce((sum, val) => sum + val, 0) / period;

  for (let i = period - 1; i < data.length; i++) {
    ema = data[i] * multiplier + ema * (1 - multiplier);
    result.push({
      timestamp: i,
      value: ema,
    });
  }

  return result;
}

// ============================================================================
// RSI (RELATIVE STRENGTH INDEX)
// ============================================================================

/**
 * Relative Strength Index (RSI)
 * Formula: RSI = 100 - (100 / (1 + RS))
 * where RS = Average Gain / Average Loss
 * Complexity: O(n)
 *
 * @param prices - Array of closing prices
 * @param config - RSI configuration
 * @returns Array of RSI values with overbought/oversold signals
 */
export function RSI(prices: number[], config: RSIConfig = {}): RSIResult[] {
  const {
    period = 14,
    overbought = 70,
    oversold = 30,
  } = config;

  validatePeriod(period);

  const result: RSIResult[] = [];
  const changes: number[] = [];

  // Calculate price changes
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }

  // Initial averages (using SMA for first period)
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 0; i < period; i++) {
    if (changes[i] > 0) avgGain += changes[i];
    else avgLoss += Math.abs(changes[i]);
  }

  avgGain /= period;
  avgLoss /= period;

  // Calculate RSI
  for (let i = period; i < changes.length; i++) {
    const change = changes[i];

    // Wilder's smoothing
    avgGain = (avgGain * (period - 1) + (change > 0 ? change : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (change < 0 ? Math.abs(change) : 0)) / period;

    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    const rsi = 100 - 100 / (1 + rs);

    result.push({
      timestamp: i + 1,
      rsi,
      overbought: rsi > overbought,
      oversold: rsi < oversold,
    });
  }

  return result;
}

// ============================================================================
// MACD (MOVING AVERAGE CONVERGENCE DIVERGENCE)
// ============================================================================

/**
 * MACD Indicator
 * Formula:
 *   MACD Line = 12-period EMA - 26-period EMA
 *   Signal Line = 9-period EMA of MACD Line
 *   Histogram = MACD Line - Signal Line
 * Complexity: O(n)
 */
export function MACD(prices: number[], config: MACDConfig = {}): MACDResult[] {
  const {
    fastPeriod = 12,
    slowPeriod = 26,
    signalPeriod = 9,
  } = config;

  validatePeriod(fastPeriod);
  validatePeriod(slowPeriod);
  validatePeriod(signalPeriod);

  const result: MACDResult[] = [];

  // Calculate fast and slow EMAs
  const fastEMA = EMA(prices, fastPeriod);
  const slowEMA = EMA(prices, slowPeriod);

  // Calculate MACD line
  const macdLine: number[] = [];
  const startIndex = slowPeriod - 1;

  for (let i = 0; i < slowEMA.length; i++) {
    const fastIndex = i + (slowPeriod - fastPeriod);
    macdLine.push(fastEMA[fastIndex].value - slowEMA[i].value);
  }

  // Calculate signal line
  const signalLine = EMA(macdLine, signalPeriod);

  // Calculate histogram and detect crossovers
  let prevHistogram = 0;

  for (let i = 0; i < signalLine.length; i++) {
    const macdValue = macdLine[i + signalPeriod - 1];
    const signalValue = signalLine[i].value;
    const histogram = macdValue - signalValue;

    const bullishCrossover = prevHistogram <= 0 && histogram > 0;
    const bearishCrossover = prevHistogram >= 0 && histogram < 0;

    result.push({
      timestamp: startIndex + i + signalPeriod - 1,
      macd: macdValue,
      signal: signalValue,
      histogram,
      bullishCrossover,
      bearishCrossover,
    });

    prevHistogram = histogram;
  }

  return result;
}

// ============================================================================
// BOLLINGER BANDS
// ============================================================================

/**
 * Bollinger Bands
 * Formula:
 *   Middle Band = 20-period SMA
 *   Upper Band = Middle Band + (2 × σ)
 *   Lower Band = Middle Band - (2 × σ)
 *   %B = (Price - Lower Band) / (Upper Band - Lower Band)
 * Complexity: O(n)
 */
export function BollingerBands(
  prices: number[],
  config: BollingerBandsConfig = {}
): BollingerBandsResult[] {
  const { period = 20, stdDev = 2 } = config;

  validatePeriod(period);

  const result: BollingerBandsResult[] = [];
  const sma = SMA(prices, period);

  for (let i = 0; i < sma.length; i++) {
    const startIdx = i;
    const endIdx = i + period;
    const slice = prices.slice(startIdx, endIdx);
    const middle = sma[i].value;

    // Calculate standard deviation
    const variance = slice.reduce((sum, val) => sum + Math.pow(val - middle, 2), 0) / period;
    const std = Math.sqrt(variance);

    const upper = middle + stdDev * std;
    const lower = middle - stdDev * std;
    const bandwidth = ((upper - lower) / middle) * 100;
    const currentPrice = prices[endIdx - 1];
    const percentB = (currentPrice - lower) / (upper - lower);

    result.push({
      timestamp: period - 1 + i,
      upper,
      middle,
      lower,
      bandwidth,
      percentB,
    });
  }

  return result;
}

// ============================================================================
// STOCHASTIC OSCILLATOR
// ============================================================================

/**
 * Stochastic Oscillator
 * Formula:
 *   %K = ((C - L14) / (H14 - L14)) × 100
 *   %D = 3-period SMA of %K
 * Complexity: O(n)
 */
export function Stochastic(
  data: OHLCV[],
  config: StochasticConfig = {}
): StochasticResult[] {
  const {
    kPeriod = 14,
    dPeriod = 3,
    smooth = 3,
    overbought = 80,
    oversold = 20,
  } = config;

  validateOHLCV(data);
  validatePeriod(kPeriod);

  const result: StochasticResult[] = [];
  const kValues: number[] = [];

  for (let i = kPeriod - 1; i < data.length; i++) {
    const slice = data.slice(i - kPeriod + 1, i + 1);
    const highest = Math.max(...slice.map((c) => c.high));
    const lowest = Math.min(...slice.map((c) => c.low));
    const current = data[i].close;

    const k = lowest === highest ? 50 : ((current - lowest) / (highest - lowest)) * 100;
    kValues.push(k);
  }

  // Smooth %K
  const smoothedK = SMA(kValues, smooth);

  // Calculate %D
  const dValues = SMA(smoothedK.map((v) => v.value), dPeriod);

  for (let i = 0; i < dValues.length; i++) {
    const k = smoothedK[i + dPeriod - 1].value;
    const d = dValues[i].value;

    result.push({
      timestamp: kPeriod + smooth + dPeriod - 3 + i,
      k,
      d,
      overbought: k > overbought,
      oversold: k < oversold,
    });
  }

  return result;
}

// ============================================================================
// ATR (AVERAGE TRUE RANGE)
// ============================================================================

/**
 * Average True Range (ATR)
 * Formula:
 *   TR = max[(H - L), abs(H - Cp), abs(L - Cp)]
 *   ATR = EMA(TR, period)
 * Complexity: O(n)
 */
export function ATR(data: OHLCV[], config: ATRConfig = {}): ATRResult[] {
  const { period = 14 } = config;

  validateOHLCV(data);
  validatePeriod(period);

  const result: ATRResult[] = [];
  const trueRanges: number[] = [];

  for (let i = 0; i < data.length; i++) {
    const high = data[i].high;
    const low = data[i].low;
    const prevClose = i > 0 ? data[i - 1].close : data[i].close;

    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );

    trueRanges.push(tr);
  }

  // Use Wilder's smoothing (similar to EMA)
  let atr = trueRanges.slice(0, period).reduce((sum, val) => sum + val, 0) / period;

  for (let i = period - 1; i < trueRanges.length; i++) {
    if (i >= period) {
      atr = (atr * (period - 1) + trueRanges[i]) / period;
    }

    result.push({
      timestamp: i,
      atr,
      trueRange: trueRanges[i],
    });
  }

  return result;
}

// ============================================================================
// ADX (AVERAGE DIRECTIONAL INDEX)
// ============================================================================

/**
 * Average Directional Index (ADX)
 * Measures trend strength (0-100)
 * Formula: Complex multi-step calculation
 * Complexity: O(n)
 */
export function ADX(data: OHLCV[], config: ADXConfig = {}): ADXResult[] {
  const { period = 14, trendingThreshold = 25 } = config;

  validateOHLCV(data);
  validatePeriod(period);

  const result: ADXResult[] = [];
  const plusDM: number[] = [];
  const minusDM: number[] = [];
  const tr: number[] = [];

  // Calculate directional movements and true range
  for (let i = 1; i < data.length; i++) {
    const highDiff = data[i].high - data[i - 1].high;
    const lowDiff = data[i - 1].low - data[i].low;

    plusDM.push(highDiff > lowDiff && highDiff > 0 ? highDiff : 0);
    minusDM.push(lowDiff > highDiff && lowDiff > 0 ? lowDiff : 0);

    const high = data[i].high;
    const low = data[i].low;
    const prevClose = data[i - 1].close;

    tr.push(Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose)));
  }

  // Smooth using Wilder's smoothing
  let smoothPlusDM = plusDM.slice(0, period).reduce((a, b) => a + b, 0);
  let smoothMinusDM = minusDM.slice(0, period).reduce((a, b) => a + b, 0);
  let smoothTR = tr.slice(0, period).reduce((a, b) => a + b, 0);

  const dx: number[] = [];

  for (let i = period; i < plusDM.length; i++) {
    smoothPlusDM = smoothPlusDM - smoothPlusDM / period + plusDM[i];
    smoothMinusDM = smoothMinusDM - smoothMinusDM / period + minusDM[i];
    smoothTR = smoothTR - smoothTR / period + tr[i];

    const plusDI = (smoothPlusDM / smoothTR) * 100;
    const minusDI = (smoothMinusDM / smoothTR) * 100;

    const dxValue =
      plusDI + minusDI === 0 ? 0 : (Math.abs(plusDI - minusDI) / (plusDI + minusDI)) * 100;

    dx.push(dxValue);
  }

  // ADX is smoothed DX
  let adx = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;

  for (let i = period - 1; i < dx.length; i++) {
    if (i >= period) {
      adx = (adx * (period - 1) + dx[i]) / period;
    }

    const idx = i + period;
    const plusDI = (smoothPlusDM / smoothTR) * 100;
    const minusDI = (smoothMinusDM / smoothTR) * 100;

    result.push({
      timestamp: idx,
      adx,
      plusDI,
      minusDI,
      trending: adx > trendingThreshold,
    });
  }

  return result;
}

// ============================================================================
// VOLUME INDICATORS
// ============================================================================

/**
 * On-Balance Volume (OBV)
 * Formula: OBV = OBV_prev + volume × sign(close - close_prev)
 * Complexity: O(n)
 */
export function OBV(data: OHLCV[]): IndicatorValue[] {
  validateOHLCV(data);

  const result: IndicatorValue[] = [];
  let obv = 0;

  for (let i = 0; i < data.length; i++) {
    if (i > 0) {
      if (data[i].close > data[i - 1].close) {
        obv += data[i].volume;
      } else if (data[i].close < data[i - 1].close) {
        obv -= data[i].volume;
      }
    }

    result.push({
      timestamp: i,
      value: obv,
    });
  }

  return result;
}

/**
 * Volume Weighted Average Price (VWAP)
 * Formula: VWAP = Σ(Price × Volume) / Σ(Volume)
 * Complexity: O(n)
 */
export function VWAP(data: OHLCV[]): VWAPResult[] {
  validateOHLCV(data);

  const result: VWAPResult[] = [];
  let cumulativeTPV = 0; // Typical Price × Volume
  let cumulativeVolume = 0;

  for (let i = 0; i < data.length; i++) {
    const typicalPrice = (data[i].high + data[i].low + data[i].close) / 3;
    const tpv = typicalPrice * data[i].volume;

    cumulativeTPV += tpv;
    cumulativeVolume += data[i].volume;

    const vwap = cumulativeVolume === 0 ? typicalPrice : cumulativeTPV / cumulativeVolume;
    const deviation = Math.abs(data[i].close - vwap);

    result.push({
      timestamp: i,
      vwap,
      deviation,
    });
  }

  return result;
}

/**
 * Money Flow Index (MFI)
 * RSI for volume-weighted prices
 * Complexity: O(n)
 */
export function MFI(data: OHLCV[], period: number = 14): IndicatorValue[] {
  validateOHLCV(data);
  validatePeriod(period);

  const result: IndicatorValue[] = [];
  const moneyFlow: number[] = [];

  for (let i = 0; i < data.length; i++) {
    const typicalPrice = (data[i].high + data[i].low + data[i].close) / 3;
    moneyFlow.push(typicalPrice * data[i].volume);
  }

  for (let i = period; i < data.length; i++) {
    let positiveFlow = 0;
    let negativeFlow = 0;

    for (let j = i - period + 1; j <= i; j++) {
      if (j > 0) {
        const typicalPrice = (data[j].high + data[j].low + data[j].close) / 3;
        const prevTypicalPrice = (data[j - 1].high + data[j - 1].low + data[j - 1].close) / 3;

        if (typicalPrice > prevTypicalPrice) {
          positiveFlow += moneyFlow[j];
        } else if (typicalPrice < prevTypicalPrice) {
          negativeFlow += moneyFlow[j];
        }
      }
    }

    const moneyFlowRatio = negativeFlow === 0 ? 100 : positiveFlow / negativeFlow;
    const mfi = 100 - 100 / (1 + moneyFlowRatio);

    result.push({
      timestamp: i,
      value: mfi,
    });
  }

  return result;
}

// ============================================================================
// FIBONACCI RETRACEMENTS
// ============================================================================

/**
 * Fibonacci Retracement Levels
 * Common levels: 23.6%, 38.2%, 50%, 61.8%, 78.6%
 */
export function Fibonacci(config: FibonacciConfig): FibonacciResult[] {
  const { start, end, levels = [0, 23.6, 38.2, 50, 61.8, 100] } = config;

  const diff = end - start;

  return levels.map((level) => ({
    level,
    price: start + (diff * level) / 100,
    label: `${level.toFixed(1)}%`,
  }));
}

// ============================================================================
// ICHIMOKU CLOUD
// ============================================================================

/**
 * Ichimoku Cloud
 * Complete trend-following system
 * Complexity: O(n)
 */
export function Ichimoku(data: OHLCV[], config: IchimokuConfig = {}): IchimokuResult[] {
  const {
    conversionPeriod = 9,
    basePeriod = 26,
    spanBPeriod = 52,
    displacement = 26,
  } = config;

  validateOHLCV(data);

  const result: IchimokuResult[] = [];

  for (let i = spanBPeriod - 1; i < data.length; i++) {
    // Conversion Line (Tenkan-sen)
    const conversionSlice = data.slice(Math.max(0, i - conversionPeriod + 1), i + 1);
    const conversionHigh = Math.max(...conversionSlice.map((c) => c.high));
    const conversionLow = Math.min(...conversionSlice.map((c) => c.low));
    const conversionLine = (conversionHigh + conversionLow) / 2;

    // Base Line (Kijun-sen)
    const baseSlice = data.slice(Math.max(0, i - basePeriod + 1), i + 1);
    const baseHigh = Math.max(...baseSlice.map((c) => c.high));
    const baseLow = Math.min(...baseSlice.map((c) => c.low));
    const baseLine = (baseHigh + baseLow) / 2;

    // Leading Span A (Senkou Span A)
    const leadingSpanA = (conversionLine + baseLine) / 2;

    // Leading Span B (Senkou Span B)
    const spanBSlice = data.slice(Math.max(0, i - spanBPeriod + 1), i + 1);
    const spanBHigh = Math.max(...spanBSlice.map((c) => c.high));
    const spanBLow = Math.min(...spanBSlice.map((c) => c.low));
    const leadingSpanB = (spanBHigh + spanBLow) / 2;

    // Lagging Span (Chikou Span)
    const laggingSpan = data[i].close;

    const inCloud =
      data[i].close > Math.min(leadingSpanA, leadingSpanB) &&
      data[i].close < Math.max(leadingSpanA, leadingSpanB);

    const bullish = conversionLine > baseLine && leadingSpanA > leadingSpanB;

    result.push({
      timestamp: i,
      conversionLine,
      baseLine,
      leadingSpanA,
      leadingSpanB,
      laggingSpan,
      inCloud,
      bullish,
    });
  }

  return result;
}

// ============================================================================
// VOLUME PROFILE
// ============================================================================

/**
 * Volume Profile
 * Shows volume distribution at each price level
 * Complexity: O(n log n)
 */
export function VolumeProfile(data: OHLCV[], bins: number = 50): VolumeProfileResult[] {
  validateOHLCV(data);

  const minPrice = Math.min(...data.map((c) => c.low));
  const maxPrice = Math.max(...data.map((c) => c.high));
  const priceRange = maxPrice - minPrice;
  const binSize = priceRange / bins;

  const volumeByPrice = new Map<number, number>();

  // Distribute volume to price levels
  for (const candle of data) {
    const avgPrice = (candle.high + candle.low) / 2;
    const bin = Math.floor((avgPrice - minPrice) / binSize);
    const priceLevel = minPrice + bin * binSize;

    volumeByPrice.set(priceLevel, (volumeByPrice.get(priceLevel) || 0) + candle.volume);
  }

  const totalVolume = Array.from(volumeByPrice.values()).reduce((sum, vol) => sum + vol, 0);

  return Array.from(volumeByPrice.entries())
    .map(([priceLevel, volume]) => ({
      priceLevel,
      volume,
      percentage: (volume / totalVolume) * 100,
    }))
    .sort((a, b) => a.priceLevel - b.priceLevel);
}


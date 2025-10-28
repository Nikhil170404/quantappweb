/**
 * Individual Trading Strategies
 *
 * Each strategy is isolated and returns a standardized StrategyResult.
 * All strategies are production-ready with proper error handling.
 */

import type { OHLCV } from '../indicators/types';
import type {
  StrategyResult,
  MeanReversionResult,
  MomentumResult,
  RSIStrategyResult,
  MACDStrategyResult,
  VWAPStrategyResult,
  OrderFlowResult,
  VolumeProfileResult,
  SentimentDarkPoolResult,
  SentimentData,
  DarkPoolData,
  OrderBookData,
} from './types';
import { SMA } from '../indicators/technical';
import { RSI, MACD, VWAP } from '../indicators/technical';
import { InsufficientDataError } from './types';

// ============================================================================
// Strategy A: Mean Reversion Strategy (Weight: 15%)
// ============================================================================

/**
 * Mean Reversion Strategy
 *
 * Logic:
 * - Buy when price is 3%+ below 20-day SMA (oversold, expect bounce)
 * - Sell when price is 3%+ above 20-day SMA (overbought, expect pullback)
 * - Score: +30 for buy, -30 for sell
 *
 * This strategy profits from price returning to its average.
 */
export function meanReversionStrategy(
  candles: OHLCV[],
  threshold: number = 0.03 // 3%
): MeanReversionResult {
  const REQUIRED_PERIODS = 20;

  if (candles.length < REQUIRED_PERIODS) {
    throw new InsufficientDataError('MeanReversion', REQUIRED_PERIODS, candles.length);
  }

  const closes = candles.map((c) => c.close);
  const sma20Values = SMA(closes, 20);
  const currentPrice = closes[closes.length - 1];
  const sma20 = sma20Values[sma20Values.length - 1].value;

  // Calculate deviation percentage
  const deviation = (currentPrice - sma20) / sma20;

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  if (deviation <= -threshold) {
    // Price is 3%+ below SMA - oversold
    signal = 'BUY';
    score = 30;
    reasoning = `Price ${(Math.abs(deviation) * 100).toFixed(1)}% below 20-SMA. Mean reversion expected upward.`;
  } else if (deviation >= threshold) {
    // Price is 3%+ above SMA - overbought
    signal = 'SELL';
    score = -30;
    reasoning = `Price ${(deviation * 100).toFixed(1)}% above 20-SMA. Mean reversion expected downward.`;
  } else {
    reasoning = `Price within ${(threshold * 100).toFixed(0)}% of 20-SMA. No mean reversion signal.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      currentPrice,
      sma20,
      deviation,
      threshold,
    },
  };
}

// ============================================================================
// Strategy B: Momentum Strategy (Weight: 15%)
// ============================================================================

/**
 * Momentum Strategy
 *
 * Logic:
 * - Buy when price > 50 SMA AND volume > 1.5x average (strong uptrend)
 * - Sell when price < 50 SMA AND volume > 1.5x average (strong downtrend)
 * - Score: +35 for buy, -35 for sell
 *
 * Catches strong trending moves with volume confirmation.
 */
export function momentumStrategy(
  candles: OHLCV[],
  volumeMultiplier: number = 1.5
): MomentumResult {
  const REQUIRED_PERIODS = 50;

  if (candles.length < REQUIRED_PERIODS) {
    throw new InsufficientDataError('Momentum', REQUIRED_PERIODS, candles.length);
  }

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const sma50Values = SMA(closes, 50);

  const currentPrice = closes[closes.length - 1];
  const sma50 = sma50Values[sma50Values.length - 1].value;
  const currentVolume = volumes[volumes.length - 1];

  // Calculate average volume (last 20 periods)
  const recentVolumes = volumes.slice(-20);
  const avgVolume = recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length;
  const volumeRatio = currentVolume / avgVolume;

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  const priceAboveSMA = currentPrice > sma50;
  const priceBelowSMA = currentPrice < sma50;
  const highVolume = volumeRatio >= volumeMultiplier;

  if (priceAboveSMA && highVolume) {
    signal = 'BUY';
    score = 35;
    reasoning = `Strong uptrend: Price above 50-SMA with ${volumeRatio.toFixed(1)}x volume.`;
  } else if (priceBelowSMA && highVolume) {
    signal = 'SELL';
    score = -35;
    reasoning = `Strong downtrend: Price below 50-SMA with ${volumeRatio.toFixed(1)}x volume.`;
  } else if (priceAboveSMA) {
    reasoning = `Price above 50-SMA but volume only ${volumeRatio.toFixed(1)}x average.`;
  } else {
    reasoning = `Price below 50-SMA but volume only ${volumeRatio.toFixed(1)}x average.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      currentPrice,
      sma50,
      currentVolume,
      avgVolume,
      volumeRatio,
    },
  };
}

// ============================================================================
// Strategy C: RSI Strategy (Weight: 10%)
// ============================================================================

/**
 * RSI Strategy
 *
 * Logic:
 * - Buy when RSI < 30 (oversold, expect bounce)
 * - Sell when RSI > 70 (overbought, expect pullback)
 * - Score: +25 for buy, -25 for sell
 *
 * Classic momentum oscillator for reversal signals.
 */
export function rsiStrategy(candles: OHLCV[]): RSIStrategyResult {
  const REQUIRED_PERIODS = 15; // 14 for RSI + 1

  if (candles.length < REQUIRED_PERIODS) {
    throw new InsufficientDataError('RSI', REQUIRED_PERIODS, candles.length);
  }

  const closes = candles.map((c) => c.close);
  const rsiValues = RSI(closes);
  const latestRSI = rsiValues[rsiValues.length - 1];

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  if (latestRSI.oversold) {
    signal = 'BUY';
    score = 25;
    reasoning = `RSI oversold at ${latestRSI.rsi.toFixed(1)}. Potential bounce expected.`;
  } else if (latestRSI.overbought) {
    signal = 'SELL';
    score = -25;
    reasoning = `RSI overbought at ${latestRSI.rsi.toFixed(1)}. Potential pullback expected.`;
  } else {
    reasoning = `RSI neutral at ${latestRSI.rsi.toFixed(1)}. No extreme condition.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      rsi: latestRSI.rsi,
      overbought: latestRSI.overbought,
      oversold: latestRSI.oversold,
    },
  };
}

// ============================================================================
// Strategy D: MACD Strategy (Weight: 15%)
// ============================================================================

/**
 * MACD Strategy
 *
 * Logic:
 * - Buy on bullish crossover (MACD crosses above signal line)
 * - Sell on bearish crossover (MACD crosses below signal line)
 * - Score: +30 for buy, -30 for sell
 *
 * Trend-following momentum indicator.
 */
export function macdStrategy(candles: OHLCV[]): MACDStrategyResult {
  const REQUIRED_PERIODS = 35; // 26 for slow EMA + buffer

  if (candles.length < REQUIRED_PERIODS) {
    throw new InsufficientDataError('MACD', REQUIRED_PERIODS, candles.length);
  }

  const closes = candles.map((c) => c.close);
  const macdValues = MACD(closes);
  const latestMACD = macdValues[macdValues.length - 1];

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  if (latestMACD.bullishCrossover) {
    signal = 'BUY';
    score = 30;
    reasoning = `Bullish MACD crossover. Histogram: ${latestMACD.histogram.toFixed(2)}.`;
  } else if (latestMACD.bearishCrossover) {
    signal = 'SELL';
    score = -30;
    reasoning = `Bearish MACD crossover. Histogram: ${latestMACD.histogram.toFixed(2)}.`;
  } else if (latestMACD.histogram > 0) {
    reasoning = `MACD above signal (+${latestMACD.histogram.toFixed(2)}), but no fresh crossover.`;
  } else {
    reasoning = `MACD below signal (${latestMACD.histogram.toFixed(2)}), but no fresh crossover.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      macd: latestMACD.macd,
      signal: latestMACD.signal,
      histogram: latestMACD.histogram,
      bullishCrossover: latestMACD.bullishCrossover,
      bearishCrossover: latestMACD.bearishCrossover,
    },
  };
}

// ============================================================================
// Strategy E: VWAP Strategy (Weight: 10%)
// ============================================================================

/**
 * VWAP Strategy
 *
 * Logic:
 * - Buy when price < VWAP (undervalued, institutions buying below VWAP)
 * - Sell when price > VWAP (overvalued, institutions selling above VWAP)
 * - Score: +20 for buy, -20 for sell
 *
 * Institution trading benchmark.
 */
export function vwapStrategy(candles: OHLCV[]): VWAPStrategyResult {
  const REQUIRED_PERIODS = 1;

  if (candles.length < REQUIRED_PERIODS) {
    throw new InsufficientDataError('VWAP', REQUIRED_PERIODS, candles.length);
  }

  const vwapValues = VWAP(candles);
  const latestVWAP = vwapValues[vwapValues.length - 1];
  const currentPrice = candles[candles.length - 1].close;

  const deviation = (currentPrice - latestVWAP.vwap) / latestVWAP.vwap;

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  if (currentPrice < latestVWAP.vwap) {
    signal = 'BUY';
    score = 20;
    reasoning = `Price ${(Math.abs(deviation) * 100).toFixed(1)}% below VWAP. Undervalued.`;
  } else if (currentPrice > latestVWAP.vwap) {
    signal = 'SELL';
    score = -20;
    reasoning = `Price ${(deviation * 100).toFixed(1)}% above VWAP. Overvalued.`;
  } else {
    reasoning = `Price at VWAP. Fair value.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      currentPrice,
      vwap: latestVWAP.vwap,
      deviation,
    },
  };
}

// ============================================================================
// Strategy F: Order Flow Strategy (Weight: 15%)
// ============================================================================

/**
 * Order Flow Strategy
 *
 * Logic:
 * - Buy when cumulative delta is positive and increasing (aggressive buying)
 * - Sell when cumulative delta is negative and decreasing (aggressive selling)
 * - Score: +30 for buy, -30 for sell
 *
 * Tracks aggressive market orders to detect institutional flow.
 */
export function orderFlowStrategy(
  candles: OHLCV[],
  orderBook?: OrderBookData
): OrderFlowResult {
  const REQUIRED_PERIODS = 5;

  if (candles.length < REQUIRED_PERIODS) {
    throw new InsufficientDataError('OrderFlow', REQUIRED_PERIODS, candles.length);
  }

  // Calculate cumulative delta from price/volume action
  // Delta = volume on upticks - volume on downticks
  let cumulativeDelta = 0;
  const deltas: number[] = [];

  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    const currClose = candles[i].close;
    const volume = candles[i].volume;

    if (currClose > prevClose) {
      // Uptick - buying pressure
      cumulativeDelta += volume;
      deltas.push(volume);
    } else if (currClose < prevClose) {
      // Downtick - selling pressure
      cumulativeDelta -= volume;
      deltas.push(-volume);
    } else {
      deltas.push(0);
    }
  }

  // Calculate delta change (trend)
  const recentDeltas = deltas.slice(-5);
  const deltaChange = recentDeltas.reduce((a, b) => a + b, 0);

  // Calculate buy/sell volume ratio
  const buyVolume = deltas.filter((d) => d > 0).reduce((a, b) => a + b, 0);
  const sellVolume = Math.abs(deltas.filter((d) => d < 0).reduce((a, b) => a + b, 0));
  const imbalanceRatio = sellVolume === 0 ? buyVolume : buyVolume / sellVolume;

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  if (cumulativeDelta > 0 && deltaChange > 0) {
    signal = 'BUY';
    score = 30;
    reasoning = `Positive cumulative delta (${cumulativeDelta.toFixed(0)}) and increasing. Strong buying.`;
  } else if (cumulativeDelta < 0 && deltaChange < 0) {
    signal = 'SELL';
    score = -30;
    reasoning = `Negative cumulative delta (${cumulativeDelta.toFixed(0)}) and decreasing. Strong selling.`;
  } else if (cumulativeDelta > 0) {
    reasoning = `Positive delta but not increasing. Buy imbalance ratio: ${imbalanceRatio.toFixed(2)}.`;
  } else {
    reasoning = `Negative delta but not decreasing. Buy/sell ratio: ${imbalanceRatio.toFixed(2)}.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      cumulativeDelta,
      deltaChange,
      buyVolume,
      sellVolume,
      imbalanceRatio,
    },
  };
}

// ============================================================================
// Strategy G: Volume Profile Strategy (Weight: 10%)
// ============================================================================

/**
 * Volume Profile Strategy
 *
 * Logic:
 * - Buy when price approaches high-volume support node (buyers defended level)
 * - Sell when price approaches high-volume resistance node (sellers defended level)
 * - Score: +15 for buy, -15 for sell
 *
 * Identifies key price levels where most trading occurred.
 */
export function volumeProfileStrategy(candles: OHLCV[]): VolumeProfileResult {
  const REQUIRED_PERIODS = 20;

  if (candles.length < REQUIRED_PERIODS) {
    throw new InsufficientDataError('VolumeProfile', REQUIRED_PERIODS, candles.length);
  }

  // Build volume profile (price levels with most volume)
  const priceLevels = new Map<number, number>();

  for (const candle of candles) {
    // Round to 2 decimals to create price buckets
    const priceLevel = Math.round(candle.close * 100) / 100;
    const currentVolume = priceLevels.get(priceLevel) || 0;
    priceLevels.set(priceLevel, currentVolume + candle.volume);
  }

  // Sort by volume to find high-volume nodes
  const sortedLevels = Array.from(priceLevels.entries()).sort((a, b) => b[1] - a[1]);

  const currentPrice = candles[candles.length - 1].close;

  // Find nearest support (high-volume level below current price)
  const supportLevels = sortedLevels.filter(([price]) => price < currentPrice);
  const nearestSupport = supportLevels.length > 0 ? supportLevels[0][0] : currentPrice * 0.95;
  const supportVolume = supportLevels.length > 0 ? supportLevels[0][1] : 0;

  // Find nearest resistance (high-volume level above current price)
  const resistanceLevels = sortedLevels.filter(([price]) => price > currentPrice);
  const nearestResistance = resistanceLevels.length > 0 ? resistanceLevels[0][0] : currentPrice * 1.05;
  const resistanceVolume = resistanceLevels.length > 0 ? resistanceLevels[0][1] : 0;

  const supportDistance = Math.abs((currentPrice - nearestSupport) / currentPrice);
  const resistanceDistance = Math.abs((nearestResistance - currentPrice) / currentPrice);

  const volumeAtPrice = priceLevels.get(Math.round(currentPrice * 100) / 100) || 0;

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  // If within 1% of high-volume support
  if (supportDistance < 0.01 && supportVolume > 0) {
    signal = 'BUY';
    score = 15;
    reasoning = `Price near high-volume support at ${nearestSupport.toFixed(2)}. Bounce expected.`;
  }
  // If within 1% of high-volume resistance
  else if (resistanceDistance < 0.01 && resistanceVolume > 0) {
    signal = 'SELL';
    score = -15;
    reasoning = `Price near high-volume resistance at ${nearestResistance.toFixed(2)}. Rejection expected.`;
  } else {
    reasoning = `Support at ${nearestSupport.toFixed(2)} (${(supportDistance * 100).toFixed(1)}% away), resistance at ${nearestResistance.toFixed(2)}.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      currentPrice,
      nearestSupport,
      nearestResistance,
      supportDistance,
      resistanceDistance,
      volumeAtPrice,
    },
  };
}

// ============================================================================
// Strategy H: Sentiment + Dark Pool Strategy (Weight: 10%)
// ============================================================================

/**
 * Sentiment + Dark Pool Strategy
 *
 * Logic:
 * - Buy when sentiment > 0.6 AND dark pool buying detected
 * - Sell when sentiment < -0.6 AND dark pool selling detected
 * - Score: +25 for buy, -25 for sell
 *
 * Combines AI sentiment with institutional dark pool activity.
 */
export function sentimentDarkPoolStrategy(
  candles: OHLCV[],
  sentiment?: SentimentData,
  darkPool?: DarkPoolData
): SentimentDarkPoolResult {
  // This strategy can work with limited data, but needs at least sentiment OR dark pool
  if (!sentiment && !darkPool) {
    return {
      signal: 'NEUTRAL',
      score: 0,
      reasoning: 'No sentiment or dark pool data available.',
      metadata: {
        sentiment: 0,
        darkPoolBuying: false,
        darkPoolSelling: false,
        darkPoolVolume: 0,
        darkPoolRatio: 0,
      },
    };
  }

  const sentimentScore = sentiment?.score || 0;
  const darkPoolVolume = darkPool?.volume || 0;
  const darkPoolBuyVolume = darkPool?.buyVolume || 0;
  const darkPoolSellVolume = darkPool?.sellVolume || 0;

  // Calculate dark pool direction
  const darkPoolBuying = darkPoolBuyVolume > darkPoolSellVolume;
  const darkPoolSelling = darkPoolSellVolume > darkPoolBuyVolume;

  // Calculate dark pool as percentage of total volume
  const totalVolume = candles.reduce((sum, c) => sum + c.volume, 0);
  const darkPoolRatio = totalVolume === 0 ? 0 : darkPoolVolume / totalVolume;

  let signal: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  let score = 0;
  let reasoning = '';

  // Buy conditions: High positive sentiment + dark pool buying
  if (sentimentScore > 0.6 && darkPoolBuying) {
    signal = 'BUY';
    score = 25;
    reasoning = `Strong bullish sentiment (${sentimentScore.toFixed(2)}) + dark pool buying (${darkPoolRatio.toFixed(1)}% of volume).`;
  }
  // Sell conditions: High negative sentiment + dark pool selling
  else if (sentimentScore < -0.6 && darkPoolSelling) {
    signal = 'SELL';
    score = -25;
    reasoning = `Strong bearish sentiment (${sentimentScore.toFixed(2)}) + dark pool selling (${darkPoolRatio.toFixed(1)}% of volume).`;
  }
  // Partial signals
  else if (sentimentScore > 0.6) {
    reasoning = `Bullish sentiment (${sentimentScore.toFixed(2)}) but no dark pool confirmation.`;
  } else if (sentimentScore < -0.6) {
    reasoning = `Bearish sentiment (${sentimentScore.toFixed(2)}) but no dark pool confirmation.`;
  } else if (darkPoolBuying) {
    reasoning = `Dark pool buying detected but sentiment neutral (${sentimentScore.toFixed(2)}).`;
  } else if (darkPoolSelling) {
    reasoning = `Dark pool selling detected but sentiment neutral (${sentimentScore.toFixed(2)}).`;
  } else {
    reasoning = `Neutral sentiment (${sentimentScore.toFixed(2)}) and balanced dark pool activity.`;
  }

  return {
    signal,
    score,
    reasoning,
    metadata: {
      sentiment: sentimentScore,
      darkPoolBuying,
      darkPoolSelling,
      darkPoolVolume,
      darkPoolRatio,
    },
  };
}

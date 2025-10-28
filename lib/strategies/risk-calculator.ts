/**
 * Risk Calculator
 *
 * Calculates comprehensive risk metrics and position sizing.
 * Risk score determines trade viability and position size.
 */

import type { OHLCV } from '../indicators/types';
import type { RiskMetrics, RiskCalculationInput, PositionSizing, RiskLevel } from './types';
import { ATR } from '../indicators/technical';

// ============================================================================
// Risk Metrics Calculation
// ============================================================================

/**
 * Calculate comprehensive risk metrics
 *
 * Risk Score = weighted combination of:
 * - Volatility (40% weight) - based on standard deviation
 * - Volume Anomaly (30% weight) - current vs average volume
 * - Price Deviation (30% weight) - distance from moving average
 */
export function calculateRiskMetrics(input: RiskCalculationInput): RiskMetrics {
  const { candles, currentPrice, currentVolume, atr } = input;

  // 1. Volatility Score (0-100)
  const volatilityScore = calculateVolatilityScore(candles, atr);

  // 2. Volume Anomaly Score (0-100)
  const volumeAnomalyScore = calculateVolumeAnomalyScore(candles, currentVolume);

  // 3. Price Deviation Score (0-100)
  const priceDeviationScore = calculatePriceDeviationScore(candles, currentPrice);

  // Weighted combination
  const overallRiskScore =
    volatilityScore * 0.4 + volumeAnomalyScore * 0.3 + priceDeviationScore * 0.3;

  // Determine risk level
  const riskLevel = getRiskLevel(overallRiskScore);

  return {
    volatility: volatilityScore,
    volumeAnomaly: volumeAnomalyScore,
    priceDeviation: priceDeviationScore,
    overallRiskScore: Math.round(overallRiskScore),
    riskLevel,
  };
}

/**
 * Calculate Volatility Score (0-100)
 *
 * Based on 30-day standard deviation of returns.
 * Higher volatility = higher risk score.
 */
function calculateVolatilityScore(candles: OHLCV[], atr: number): number {
  const LOOKBACK_PERIOD = Math.min(30, candles.length);
  const recentCandles = candles.slice(-LOOKBACK_PERIOD);

  // Calculate daily returns
  const returns: number[] = [];
  for (let i = 1; i < recentCandles.length; i++) {
    const dailyReturn = (recentCandles[i].close - recentCandles[i - 1].close) / recentCandles[i - 1].close;
    returns.push(dailyReturn);
  }

  if (returns.length === 0) return 50; // Default medium risk

  // Calculate standard deviation
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);

  // Annualized volatility (assuming 252 trading days)
  const annualizedVolatility = stdDev * Math.sqrt(252);

  // Convert to 0-100 score
  // 0-10% annualized = low volatility (0-30 score)
  // 10-30% annualized = medium volatility (30-60 score)
  // 30%+ annualized = high volatility (60-100 score)
  const volatilityPercent = annualizedVolatility * 100;

  let score = 0;
  if (volatilityPercent <= 10) {
    score = (volatilityPercent / 10) * 30; // 0-30
  } else if (volatilityPercent <= 30) {
    score = 30 + ((volatilityPercent - 10) / 20) * 30; // 30-60
  } else {
    score = 60 + Math.min(((volatilityPercent - 30) / 50) * 40, 40); // 60-100
  }

  return Math.min(Math.max(score, 0), 100);
}

/**
 * Calculate Volume Anomaly Score (0-100)
 *
 * Compares current volume to 20-day average.
 * Extreme volume = higher risk (potential manipulation or news event).
 */
function calculateVolumeAnomalyScore(candles: OHLCV[], currentVolume: number): number {
  const LOOKBACK_PERIOD = Math.min(20, candles.length - 1);
  const recentCandles = candles.slice(-LOOKBACK_PERIOD - 1, -1); // Exclude current candle

  if (recentCandles.length === 0) return 50; // Default medium risk

  const avgVolume = recentCandles.reduce((sum, c) => sum + c.volume, 0) / recentCandles.length;

  if (avgVolume === 0) return 50; // No volume data, default medium risk

  const volumeRatio = currentVolume / avgVolume;

  // Calculate score based on deviation from normal
  // 0.5x-1.5x average = low risk (0-30 score)
  // 1.5x-3x average = medium risk (30-60 score)
  // 3x+ average = high risk (60-100 score)

  let score = 0;
  if (volumeRatio >= 0.5 && volumeRatio <= 1.5) {
    // Within normal range
    const deviation = Math.abs(volumeRatio - 1.0);
    score = deviation * 60; // 0-30
  } else if (volumeRatio > 1.5 && volumeRatio <= 3.0) {
    // Elevated volume
    score = 30 + ((volumeRatio - 1.5) / 1.5) * 30; // 30-60
  } else if (volumeRatio > 3.0) {
    // Extreme volume
    score = 60 + Math.min(((volumeRatio - 3.0) / 5.0) * 40, 40); // 60-100
  } else {
    // Very low volume (< 0.5x)
    score = 30 + ((0.5 - volumeRatio) / 0.5) * 30; // 30-60
  }

  return Math.min(Math.max(score, 0), 100);
}

/**
 * Calculate Price Deviation Score (0-100)
 *
 * Measures how far price is from 20-day moving average.
 * Large deviations = higher risk (overextended).
 */
function calculatePriceDeviationScore(candles: OHLCV[], currentPrice: number): number {
  const LOOKBACK_PERIOD = Math.min(20, candles.length - 1);
  const recentCandles = candles.slice(-LOOKBACK_PERIOD - 1, -1);

  if (recentCandles.length === 0) return 50; // Default medium risk

  const avgPrice = recentCandles.reduce((sum, c) => sum + c.close, 0) / recentCandles.length;

  const deviation = Math.abs((currentPrice - avgPrice) / avgPrice);

  // Calculate score based on deviation
  // 0-3% deviation = low risk (0-30 score)
  // 3-10% deviation = medium risk (30-60 score)
  // 10%+ deviation = high risk (60-100 score)

  const deviationPercent = deviation * 100;

  let score = 0;
  if (deviationPercent <= 3) {
    score = (deviationPercent / 3) * 30; // 0-30
  } else if (deviationPercent <= 10) {
    score = 30 + ((deviationPercent - 3) / 7) * 30; // 30-60
  } else {
    score = 60 + Math.min(((deviationPercent - 10) / 20) * 40, 40); // 60-100
  }

  return Math.min(Math.max(score, 0), 100);
}

/**
 * Determine risk level from risk score
 */
function getRiskLevel(riskScore: number): RiskLevel {
  if (riskScore <= 30) return 'LOW';
  if (riskScore <= 60) return 'MEDIUM';
  return 'HIGH';
}

// ============================================================================
// Position Sizing
// ============================================================================

/**
 * Calculate position sizing based on ATR
 *
 * Uses ATR (Average True Range) to set:
 * - Stop Loss: entry ± 1.5 * ATR
 * - Target: entry ± 3 * ATR
 * - Risk/Reward: 2:1 ratio
 */
export function calculatePositionSizing(
  entryPrice: number,
  atr: number,
  direction: 'BUY' | 'SELL',
  riskScore?: number
): PositionSizing {
  const stopMultiplier = 1.5;
  const targetMultiplier = 3.0;

  let stopLoss: number;
  let targetPrice: number;

  if (direction === 'BUY') {
    // Long position
    stopLoss = entryPrice - atr * stopMultiplier;
    targetPrice = entryPrice + atr * targetMultiplier;
  } else {
    // Short position
    stopLoss = entryPrice + atr * stopMultiplier;
    targetPrice = entryPrice - atr * targetMultiplier;
  }

  // Calculate risk/reward ratio
  const risk = Math.abs(entryPrice - stopLoss);
  const reward = Math.abs(targetPrice - entryPrice);
  const riskReward = risk === 0 ? 0 : reward / risk;

  // Calculate recommended position size based on risk score
  let recommendedPositionSize: number | undefined = undefined;

  if (riskScore !== undefined) {
    // Position size as percentage of capital
    // LOW risk (0-30): 100% allocation
    // MEDIUM risk (31-60): 50-100% allocation
    // HIGH risk (61-100): 25-50% allocation
    if (riskScore <= 30) {
      recommendedPositionSize = 100;
    } else if (riskScore <= 60) {
      recommendedPositionSize = 100 - ((riskScore - 30) / 30) * 50; // 100-50%
    } else {
      recommendedPositionSize = 50 - ((riskScore - 60) / 40) * 25; // 50-25%
    }
  }

  return {
    entryPrice,
    targetPrice,
    stopLoss,
    riskReward,
    atr,
    recommendedPositionSize,
  };
}

/**
 * Validate if trade meets minimum risk/reward requirements
 */
export function validateRiskReward(
  riskReward: number,
  minimumRR: number = 1.5
): { valid: boolean; reason?: string } {
  if (riskReward < minimumRR) {
    return {
      valid: false,
      reason: `Risk/Reward ${riskReward.toFixed(2)} below minimum ${minimumRR.toFixed(2)}`,
    };
  }
  return { valid: true };
}

// ============================================================================
// Kelly Criterion (Advanced Position Sizing)
// ============================================================================

/**
 * Calculate optimal position size using Kelly Criterion
 *
 * Kelly % = (Win Rate × Avg Win - Loss Rate × Avg Loss) / Avg Win
 *
 * Requires historical performance data.
 */
export function calculateKellyPositionSize(
  winRate: number, // 0-1 (e.g., 0.55 for 55% win rate)
  avgWin: number, // Average win percentage
  avgLoss: number // Average loss percentage (positive number)
): number {
  const lossRate = 1 - winRate;
  const kellyPercent = (winRate * avgWin - lossRate * avgLoss) / avgWin;

  // Use fractional Kelly (25% of full Kelly for safety)
  const fractionalKelly = kellyPercent * 0.25;

  // Clamp between 0% and 25% (never risk more than 25% of capital)
  return Math.max(0, Math.min(fractionalKelly * 100, 25));
}

// ============================================================================
// Drawdown Calculator
// ============================================================================

/**
 * Calculate maximum drawdown from price history
 *
 * Drawdown = (Peak - Trough) / Peak
 */
export function calculateMaxDrawdown(candles: OHLCV[]): {
  maxDrawdown: number;
  maxDrawdownPercent: number;
  peakPrice: number;
  troughPrice: number;
  peakDate: Date | string | number;
  troughDate: Date | string | number;
} {
  if (candles.length === 0) {
    return {
      maxDrawdown: 0,
      maxDrawdownPercent: 0,
      peakPrice: 0,
      troughPrice: 0,
      peakDate: new Date(),
      troughDate: new Date(),
    };
  }

  let peak = candles[0].close;
  let peakDate = candles[0].timestamp;
  let maxDrawdown = 0;
  let maxDrawdownPercent = 0;
  let troughPrice = peak;
  let troughDate = peakDate;

  for (const candle of candles) {
    if (candle.close > peak) {
      peak = candle.close;
      peakDate = candle.timestamp;
    }

    const drawdown = peak - candle.close;
    const drawdownPercent = (drawdown / peak) * 100;

    if (drawdownPercent > maxDrawdownPercent) {
      maxDrawdown = drawdown;
      maxDrawdownPercent = drawdownPercent;
      troughPrice = candle.close;
      troughDate = candle.timestamp;
    }
  }

  return {
    maxDrawdown,
    maxDrawdownPercent,
    peakPrice: peak,
    troughPrice,
    peakDate,
    troughDate,
  };
}

// ============================================================================
// Sharpe Ratio Calculator
// ============================================================================

/**
 * Calculate Sharpe Ratio
 *
 * Sharpe = (Average Return - Risk-Free Rate) / Standard Deviation of Returns
 *
 * Measures risk-adjusted returns.
 */
export function calculateSharpeRatio(
  candles: OHLCV[],
  riskFreeRate: number = 0.05 // 5% annual risk-free rate
): number {
  if (candles.length < 2) return 0;

  // Calculate daily returns
  const returns: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const dailyReturn = (candles[i].close - candles[i - 1].close) / candles[i - 1].close;
    returns.push(dailyReturn);
  }

  if (returns.length === 0) return 0;

  // Average return
  const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length;

  // Annualize average return (assuming 252 trading days)
  const annualizedReturn = avgReturn * 252;

  // Standard deviation of returns
  const variance = returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);

  // Annualize standard deviation
  const annualizedStdDev = stdDev * Math.sqrt(252);

  if (annualizedStdDev === 0) return 0;

  // Sharpe ratio
  const sharpeRatio = (annualizedReturn - riskFreeRate) / annualizedStdDev;

  return sharpeRatio;
}

// ============================================================================
// Monte Carlo Simulation (Advanced Risk Analysis)
// ============================================================================

/**
 * Run Monte Carlo simulation to estimate outcome distribution
 *
 * Simulates N random walks based on historical volatility
 * to estimate probability of reaching target vs stop loss.
 */
export function monteCarloSimulation(
  entryPrice: number,
  targetPrice: number,
  stopLoss: number,
  historicalReturns: number[],
  iterations: number = 1000,
  periods: number = 20
): {
  winProbability: number;
  lossProbability: number;
  expectedValue: number;
  avgWinSize: number;
  avgLossSize: number;
} {
  if (historicalReturns.length === 0) {
    return {
      winProbability: 0.5,
      lossProbability: 0.5,
      expectedValue: 0,
      avgWinSize: 0,
      avgLossSize: 0,
    };
  }

  // Calculate mean and std dev of returns
  const mean = historicalReturns.reduce((a, b) => a + b, 0) / historicalReturns.length;
  const variance =
    historicalReturns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / historicalReturns.length;
  const stdDev = Math.sqrt(variance);

  let wins = 0;
  let losses = 0;
  const winSizes: number[] = [];
  const lossSizes: number[] = [];

  // Run simulations
  for (let i = 0; i < iterations; i++) {
    let price = entryPrice;
    let hitTarget = false;
    let hitStop = false;

    // Simulate price path
    for (let p = 0; p < periods; p++) {
      // Random return from normal distribution
      const randomReturn = mean + stdDev * randomNormal();
      price = price * (1 + randomReturn);

      // Check if hit target or stop
      if (price >= targetPrice) {
        hitTarget = true;
        winSizes.push(targetPrice - entryPrice);
        break;
      }
      if (price <= stopLoss) {
        hitStop = true;
        lossSizes.push(entryPrice - stopLoss);
        break;
      }
    }

    if (hitTarget) wins++;
    if (hitStop) losses++;
  }

  const winProbability = wins / iterations;
  const lossProbability = losses / iterations;

  const avgWinSize = winSizes.length > 0 ? winSizes.reduce((a, b) => a + b, 0) / winSizes.length : 0;
  const avgLossSize = lossSizes.length > 0 ? lossSizes.reduce((a, b) => a + b, 0) / lossSizes.length : 0;

  const expectedValue = winProbability * avgWinSize - lossProbability * avgLossSize;

  return {
    winProbability,
    lossProbability,
    expectedValue,
    avgWinSize,
    avgLossSize,
  };
}

/**
 * Generate random number from standard normal distribution
 * Using Box-Muller transform
 */
function randomNormal(): number {
  const u1 = Math.random();
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

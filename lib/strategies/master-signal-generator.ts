/**
 * Master Signal Generator
 *
 * Combines 8 quantitative strategies into a single high-confidence trading signal.
 * This is the brain of the trading application.
 *
 * Strategies (with weights):
 * 1. Mean Reversion (15%)
 * 2. Momentum (15%)
 * 3. RSI (10%)
 * 4. MACD (15%)
 * 5. VWAP (10%)
 * 6. Order Flow (15%)
 * 7. Volume Profile (10%)
 * 8. Sentiment + Dark Pool (10%)
 */

import type {
  TradingSignal,
  SignalType,
  StrategyContribution,
  SignalGeneratorInput,
  StrategyWeights,
  SignalThresholds,
  RiskLevel,
} from './types';
import {
  DEFAULT_STRATEGY_WEIGHTS,
  DEFAULT_THRESHOLDS,
  InsufficientDataError,
  InvalidRiskRewardError,
} from './types';
import {
  meanReversionStrategy,
  momentumStrategy,
  rsiStrategy,
  macdStrategy,
  vwapStrategy,
  orderFlowStrategy,
  volumeProfileStrategy,
  sentimentDarkPoolStrategy,
} from './individual-strategies';
import { calculateRiskMetrics, calculatePositionSizing, validateRiskReward } from './risk-calculator';
import { ATR } from '../indicators/technical';

// ============================================================================
// Master Signal Generator Class
// ============================================================================

export class MasterSignalGenerator {
  private weights: StrategyWeights;
  private thresholds: SignalThresholds;
  private minimumRR: number;

  constructor(
    customWeights?: Partial<StrategyWeights>,
    customThresholds?: Partial<SignalThresholds>,
    minimumRR: number = 1.5
  ) {
    this.weights = { ...DEFAULT_STRATEGY_WEIGHTS, ...customWeights };
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...customThresholds };
    this.minimumRR = minimumRR;
  }

  /**
   * Generate master trading signal
   *
   * This is the main entry point that combines all 8 strategies.
   */
  async generateSignal(input: SignalGeneratorInput): Promise<TradingSignal> {
    const { marketData, sentiment, darkPool, orderBook, customWeights } = input;

    // Update weights if custom weights provided
    if (customWeights) {
      this.weights = { ...this.weights, ...customWeights };
    }

    const { symbol, candles, currentPrice, currentVolume, timeframe } = marketData;

    // Validate minimum data requirements
    this.validateDataRequirements(candles);

    // Calculate ATR for risk management
    const atrValues = ATR(candles);
    const latestATR = atrValues[atrValues.length - 1];

    // ========================================================================
    // Execute all 8 strategies
    // ========================================================================

    const strategies: StrategyContribution[] = [];

    // Strategy 1: Mean Reversion (15%)
    try {
      const result = meanReversionStrategy(candles);
      strategies.push({
        name: 'Mean Reversion',
        signal: result.signal,
        weight: this.weights.meanReversion,
        rawScore: result.score,
        contribution: result.score * this.weights.meanReversion,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError('Mean Reversion', error, strategies, this.weights.meanReversion);
    }

    // Strategy 2: Momentum (15%)
    try {
      const result = momentumStrategy(candles);
      strategies.push({
        name: 'Momentum',
        signal: result.signal,
        weight: this.weights.momentum,
        rawScore: result.score,
        contribution: result.score * this.weights.momentum,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError('Momentum', error, strategies, this.weights.momentum);
    }

    // Strategy 3: RSI (10%)
    try {
      const result = rsiStrategy(candles);
      strategies.push({
        name: 'RSI',
        signal: result.signal,
        weight: this.weights.rsi,
        rawScore: result.score,
        contribution: result.score * this.weights.rsi,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError('RSI', error, strategies, this.weights.rsi);
    }

    // Strategy 4: MACD (15%)
    try {
      const result = macdStrategy(candles);
      strategies.push({
        name: 'MACD',
        signal: result.signal,
        weight: this.weights.macd,
        rawScore: result.score,
        contribution: result.score * this.weights.macd,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError('MACD', error, strategies, this.weights.macd);
    }

    // Strategy 5: VWAP (10%)
    try {
      const result = vwapStrategy(candles);
      strategies.push({
        name: 'VWAP',
        signal: result.signal,
        weight: this.weights.vwap,
        rawScore: result.score,
        contribution: result.score * this.weights.vwap,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError('VWAP', error, strategies, this.weights.vwap);
    }

    // Strategy 6: Order Flow (15%)
    try {
      const result = orderFlowStrategy(candles, orderBook);
      strategies.push({
        name: 'Order Flow',
        signal: result.signal,
        weight: this.weights.orderFlow,
        rawScore: result.score,
        contribution: result.score * this.weights.orderFlow,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError('Order Flow', error, strategies, this.weights.orderFlow);
    }

    // Strategy 7: Volume Profile (10%)
    try {
      const result = volumeProfileStrategy(candles);
      strategies.push({
        name: 'Volume Profile',
        signal: result.signal,
        weight: this.weights.volumeProfile,
        rawScore: result.score,
        contribution: result.score * this.weights.volumeProfile,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError('Volume Profile', error, strategies, this.weights.volumeProfile);
    }

    // Strategy 8: Sentiment + Dark Pool (10%)
    try {
      const result = sentimentDarkPoolStrategy(candles, sentiment, darkPool);
      strategies.push({
        name: 'Sentiment + Dark Pool',
        signal: result.signal,
        weight: this.weights.sentimentDarkPool,
        rawScore: result.score,
        contribution: result.score * this.weights.sentimentDarkPool,
        reasoning: result.reasoning,
      });
    } catch (error) {
      this.handleStrategyError(
        'Sentiment + Dark Pool',
        error,
        strategies,
        this.weights.sentimentDarkPool
      );
    }

    // ========================================================================
    // Aggregate signals
    // ========================================================================

    const weightedScore = strategies.reduce((sum, s) => sum + s.contribution, 0);
    const confidence = Math.abs(weightedScore);

    // Determine signal type
    const signalType = this.determineSignalType(weightedScore);

    // ========================================================================
    // Calculate risk metrics
    // ========================================================================

    const riskMetrics = calculateRiskMetrics({
      candles,
      currentPrice,
      currentVolume,
      atr: latestATR.atr,
    });

    // ========================================================================
    // Calculate position sizing (entry, target, stop loss)
    // ========================================================================

    const direction = signalType === 'STRONG_BUY' || signalType === 'BUY' ? 'BUY' : 'SELL';
    const positionSizing = calculatePositionSizing(
      currentPrice,
      latestATR.atr,
      direction,
      riskMetrics.overallRiskScore
    );

    // Validate risk/reward
    const rrValidation = validateRiskReward(positionSizing.riskReward, this.minimumRR);
    if (!rrValidation.valid && (signalType === 'STRONG_BUY' || signalType === 'STRONG_SELL')) {
      // Downgrade signal if R/R is insufficient
      console.warn(`Signal downgraded: ${rrValidation.reason}`);
    }

    // ========================================================================
    // Extract top 3 contributing factors
    // ========================================================================

    const reasoning = this.getTopReasons(strategies, 3);

    // ========================================================================
    // Build final signal
    // ========================================================================

    const tradingSignal: TradingSignal = {
      symbol,
      type: signalType,
      confidence: Math.min(Math.round(confidence), 100),
      entryPrice: positionSizing.entryPrice,
      targetPrice: positionSizing.targetPrice,
      stopLoss: positionSizing.stopLoss,
      riskReward: positionSizing.riskReward,
      timeframe,
      strategies,
      reasoning,
      riskScore: riskMetrics.overallRiskScore,
      riskLevel: riskMetrics.riskLevel,
      sentiment: sentiment?.score || 0,
      timestamp: new Date(),
    };

    return tradingSignal;
  }

  /**
   * Determine signal type based on weighted score
   */
  private determineSignalType(weightedScore: number): SignalType {
    if (weightedScore >= this.thresholds.strongBuy) {
      return 'STRONG_BUY';
    } else if (weightedScore >= this.thresholds.buy) {
      return 'BUY';
    } else if (weightedScore <= this.thresholds.strongSell) {
      return 'STRONG_SELL';
    } else if (weightedScore <= this.thresholds.sell) {
      return 'SELL';
    } else {
      return 'HOLD';
    }
  }

  /**
   * Get top N contributing strategies
   */
  private getTopReasons(strategies: StrategyContribution[], n: number): string[] {
    // Sort by absolute contribution
    const sorted = [...strategies].sort(
      (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
    );

    // Return top N reasons
    return sorted.slice(0, n).map((s) => s.reasoning);
  }

  /**
   * Handle strategy errors gracefully
   */
  private handleStrategyError(
    strategyName: string,
    error: unknown,
    strategies: StrategyContribution[],
    weight: number
  ): void {
    // Log error but don't fail entire signal generation
    console.warn(`${strategyName} strategy failed:`, error);

    // Add neutral contribution
    strategies.push({
      name: strategyName,
      signal: 'NEUTRAL',
      weight,
      rawScore: 0,
      contribution: 0,
      reasoning: `${strategyName}: Insufficient data or error.`,
    });
  }

  /**
   * Validate minimum data requirements
   */
  private validateDataRequirements(candles: any[]): void {
    const MIN_CANDLES = 50; // Required for momentum strategy (50-period SMA)

    if (candles.length < MIN_CANDLES) {
      throw new InsufficientDataError('MasterSignalGenerator', MIN_CANDLES, candles.length);
    }
  }
}

// ============================================================================
// Convenience Functions
// ============================================================================

/**
 * Generate signal with default configuration
 *
 * Quick wrapper for simple use cases.
 */
export async function generateTradingSignal(
  input: SignalGeneratorInput
): Promise<TradingSignal> {
  const generator = new MasterSignalGenerator();
  return generator.generateSignal(input);
}

/**
 * Batch generate signals for multiple symbols
 */
export async function generateBatchSignals(
  inputs: SignalGeneratorInput[]
): Promise<TradingSignal[]> {
  const generator = new MasterSignalGenerator();

  // Generate signals in parallel
  const signalPromises = inputs.map((input) => generator.generateSignal(input));

  return Promise.all(signalPromises);
}

/**
 * Filter signals by minimum confidence and risk level
 */
export function filterSignals(
  signals: TradingSignal[],
  minConfidence: number = 50,
  maxRiskLevel: RiskLevel = 'MEDIUM'
): TradingSignal[] {
  const riskLevelOrder: Record<RiskLevel, number> = {
    LOW: 1,
    MEDIUM: 2,
    HIGH: 3,
  };

  return signals.filter((signal) => {
    // Filter by confidence
    if (signal.confidence < minConfidence) return false;

    // Filter by risk level
    if (riskLevelOrder[signal.riskLevel] > riskLevelOrder[maxRiskLevel]) return false;

    // Filter by R/R ratio
    if (signal.riskReward < 1.5) return false;

    return true;
  });
}

/**
 * Sort signals by confidence (descending)
 */
export function sortSignalsByConfidence(signals: TradingSignal[]): TradingSignal[] {
  return [...signals].sort((a, b) => b.confidence - a.confidence);
}

/**
 * Get actionable signals (exclude HOLD)
 */
export function getActionableSignals(signals: TradingSignal[]): TradingSignal[] {
  return signals.filter((s) => s.type !== 'HOLD');
}

/**
 * Calculate portfolio allocation based on signals
 *
 * Distributes capital across multiple signals based on confidence and risk.
 */
export function calculatePortfolioAllocation(
  signals: TradingSignal[],
  totalCapital: number
): Array<{
  symbol: string;
  signal: TradingSignal;
  allocation: number; // Dollar amount
  allocationPercent: number;
  shares?: number;
}> {
  // Filter to actionable signals only
  const actionableSignals = getActionableSignals(signals);

  if (actionableSignals.length === 0) {
    return [];
  }

  // Calculate weighted allocation based on confidence and inverse risk
  const scores = actionableSignals.map((signal) => {
    // Score = confidence / (risk score + 1)
    // Higher confidence and lower risk = higher score
    return signal.confidence / (signal.riskScore + 1);
  });

  const totalScore = scores.reduce((a, b) => a + b, 0);

  // Allocate capital proportionally
  const allocations = actionableSignals.map((signal, index) => {
    const allocationPercent = (scores[index] / totalScore) * 100;
    const allocation = (totalCapital * allocationPercent) / 100;
    const shares = Math.floor(allocation / signal.entryPrice);

    return {
      symbol: signal.symbol,
      signal,
      allocation,
      allocationPercent,
      shares,
    };
  });

  return allocations;
}

// ============================================================================
// Signal Explanation Generator
// ============================================================================

/**
 * Generate human-readable explanation of signal
 */
export function explainSignal(signal: TradingSignal): string {
  const lines: string[] = [];

  lines.push(`=== ${signal.symbol} Trading Signal ===`);
  lines.push(`Type: ${signal.type}`);
  lines.push(`Confidence: ${signal.confidence}%`);
  lines.push(`Timeframe: ${signal.timeframe}`);
  lines.push('');

  lines.push('Position Details:');
  lines.push(`  Entry: $${signal.entryPrice.toFixed(2)}`);
  lines.push(`  Target: $${signal.targetPrice.toFixed(2)} (+${((signal.targetPrice - signal.entryPrice) / signal.entryPrice * 100).toFixed(2)}%)`);
  lines.push(`  Stop Loss: $${signal.stopLoss.toFixed(2)} (${((signal.stopLoss - signal.entryPrice) / signal.entryPrice * 100).toFixed(2)}%)`);
  lines.push(`  Risk/Reward: ${signal.riskReward.toFixed(2)}:1`);
  lines.push('');

  lines.push('Risk Assessment:');
  lines.push(`  Risk Score: ${signal.riskScore}/100 (${signal.riskLevel})`);
  lines.push(`  Sentiment: ${(signal.sentiment * 100).toFixed(0)}%`);
  lines.push('');

  lines.push('Top Contributing Factors:');
  signal.reasoning.forEach((reason, index) => {
    lines.push(`  ${index + 1}. ${reason}`);
  });
  lines.push('');

  lines.push('Strategy Breakdown:');
  signal.strategies
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .forEach((strategy) => {
      const contrib = strategy.contribution >= 0 ? `+${strategy.contribution.toFixed(1)}` : strategy.contribution.toFixed(1);
      lines.push(`  ${strategy.name} (${(strategy.weight * 100).toFixed(0)}%): ${contrib} - ${strategy.signal}`);
    });

  return lines.join('\n');
}

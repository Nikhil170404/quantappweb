/**
 * Trading Strategies Module
 *
 * Complete signal generation system combining 8 quantitative strategies.
 * Export everything for easy access.
 */

// ============================================================================
// Types
// ============================================================================

export type {
  // Core signal types
  TradingSignal,
  SignalType,
  Timeframe,
  RiskLevel,
  StrategyContribution,

  // Configuration
  StrategyWeights,
  SignalThresholds,

  // Individual strategy results
  StrategyResult,
  MeanReversionResult,
  MomentumResult,
  RSIStrategyResult,
  MACDStrategyResult,
  VWAPStrategyResult,
  OrderFlowResult,
  VolumeProfileResult,
  SentimentDarkPoolResult,

  // Risk types
  RiskMetrics,
  RiskCalculationInput,
  PositionSizing,

  // Input data types
  MarketData,
  SentimentData,
  DarkPoolData,
  OrderBookData,
  SignalGeneratorInput,

  // Performance types
  StrategyPerformance,
  BacktestResult,
} from './types';

export {
  // Constants
  DEFAULT_STRATEGY_WEIGHTS,
  DEFAULT_THRESHOLDS,

  // Error classes
  InsufficientDataError,
  InvalidRiskRewardError,
} from './types';

// ============================================================================
// Individual Strategies
// ============================================================================

export {
  meanReversionStrategy,
  momentumStrategy,
  rsiStrategy,
  macdStrategy,
  vwapStrategy,
  orderFlowStrategy,
  volumeProfileStrategy,
  sentimentDarkPoolStrategy,
} from './individual-strategies';

// ============================================================================
// Risk Calculator
// ============================================================================

export {
  // Core risk functions
  calculateRiskMetrics,
  calculatePositionSizing,
  validateRiskReward,

  // Advanced risk functions
  calculateKellyPositionSize,
  calculateMaxDrawdown,
  calculateSharpeRatio,
  monteCarloSimulation,
} from './risk-calculator';

// ============================================================================
// Master Signal Generator
// ============================================================================

export {
  // Main class
  MasterSignalGenerator,

  // Convenience functions
  generateTradingSignal,
  generateBatchSignals,

  // Signal filtering and sorting
  filterSignals,
  sortSignalsByConfidence,
  getActionableSignals,

  // Portfolio management
  calculatePortfolioAllocation,

  // Explanation
  explainSignal,
} from './master-signal-generator';

// ============================================================================
// Usage Examples
// ============================================================================

/**
 * Example 1: Generate signal for a single stock
 *
 * ```typescript
 * import { generateTradingSignal } from '@/lib/strategies';
 *
 * const signal = await generateTradingSignal({
 *   marketData: {
 *     symbol: 'RELIANCE',
 *     candles: ohlcvData,
 *     currentPrice: 2500,
 *     currentVolume: 5000000,
 *     timeframe: '1HOUR'
 *   },
 *   sentiment: {
 *     symbol: 'RELIANCE',
 *     score: 0.75,
 *     confidence: 85,
 *     timestamp: new Date()
 *   }
 * });
 *
 * console.log(signal.type); // 'STRONG_BUY', 'BUY', 'HOLD', 'SELL', 'STRONG_SELL'
 * console.log(signal.confidence); // 0-100
 * console.log(signal.targetPrice); // Price target
 * console.log(signal.stopLoss); // Stop loss price
 * ```
 */

/**
 * Example 2: Generate signals for multiple stocks
 *
 * ```typescript
 * import { generateBatchSignals, filterSignals } from '@/lib/strategies';
 *
 * const inputs = [
 *   { marketData: { symbol: 'RELIANCE', candles: [...], currentPrice: 2500, currentVolume: 5000000, timeframe: '1HOUR' } },
 *   { marketData: { symbol: 'TCS', candles: [...], currentPrice: 3500, currentVolume: 3000000, timeframe: '1HOUR' } },
 *   { marketData: { symbol: 'INFY', candles: [...], currentPrice: 1500, currentVolume: 4000000, timeframe: '1HOUR' } }
 * ];
 *
 * const signals = await generateBatchSignals(inputs);
 *
 * // Filter high-confidence, low-risk signals
 * const highQualitySignals = filterSignals(signals, 70, 'MEDIUM');
 * ```
 */

/**
 * Example 3: Custom strategy weights
 *
 * ```typescript
 * import { MasterSignalGenerator } from '@/lib/strategies';
 *
 * const generator = new MasterSignalGenerator({
 *   meanReversion: 0.20,  // Increase mean reversion weight to 20%
 *   momentum: 0.20,       // Increase momentum weight to 20%
 *   rsi: 0.05,            // Decrease RSI weight to 5%
 *   macd: 0.20,
 *   vwap: 0.10,
 *   orderFlow: 0.10,
 *   volumeProfile: 0.10,
 *   sentimentDarkPool: 0.05
 * });
 *
 * const signal = await generator.generateSignal({ ... });
 * ```
 */

/**
 * Example 4: Portfolio allocation
 *
 * ```typescript
 * import { generateBatchSignals, calculatePortfolioAllocation } from '@/lib/strategies';
 *
 * const signals = await generateBatchSignals([...]);
 * const totalCapital = 1000000; // $1M
 *
 * const allocations = calculatePortfolioAllocation(signals, totalCapital);
 *
 * allocations.forEach(alloc => {
 *   console.log(`${alloc.symbol}: Invest $${alloc.allocation.toFixed(2)} (${alloc.allocationPercent.toFixed(1)}%)`);
 *   console.log(`  Buy ${alloc.shares} shares at $${alloc.signal.entryPrice}`);
 *   console.log(`  Target: $${alloc.signal.targetPrice}, Stop: $${alloc.signal.stopLoss}`);
 * });
 * ```
 */

/**
 * Example 5: Individual strategy testing
 *
 * ```typescript
 * import { meanReversionStrategy, rsiStrategy, macdStrategy } from '@/lib/strategies';
 *
 * // Test individual strategies
 * const mrResult = meanReversionStrategy(candles);
 * console.log(mrResult.signal); // 'BUY', 'SELL', or 'NEUTRAL'
 * console.log(mrResult.score); // +30 for buy, -30 for sell, 0 for neutral
 * console.log(mrResult.reasoning);
 *
 * const rsiResult = rsiStrategy(candles);
 * const macdResult = macdStrategy(candles);
 * ```
 */

/**
 * Example 6: Risk analysis
 *
 * ```typescript
 * import { calculateRiskMetrics, calculatePositionSizing } from '@/lib/strategies';
 *
 * const riskMetrics = calculateRiskMetrics({
 *   candles,
 *   currentPrice: 2500,
 *   currentVolume: 5000000,
 *   atr: 50
 * });
 *
 * console.log(riskMetrics.overallRiskScore); // 0-100
 * console.log(riskMetrics.riskLevel); // 'LOW', 'MEDIUM', 'HIGH'
 * console.log(riskMetrics.volatility);
 * console.log(riskMetrics.volumeAnomaly);
 * console.log(riskMetrics.priceDeviation);
 *
 * const positioning = calculatePositionSizing(2500, 50, 'BUY', riskMetrics.overallRiskScore);
 * console.log(`Entry: $${positioning.entryPrice}`);
 * console.log(`Target: $${positioning.targetPrice}`);
 * console.log(`Stop: $${positioning.stopLoss}`);
 * console.log(`R/R: ${positioning.riskReward}:1`);
 * console.log(`Recommended position size: ${positioning.recommendedPositionSize}%`);
 * ```
 */

/**
 * Example 7: Signal explanation
 *
 * ```typescript
 * import { generateTradingSignal, explainSignal } from '@/lib/strategies';
 *
 * const signal = await generateTradingSignal({ ... });
 * const explanation = explainSignal(signal);
 *
 * console.log(explanation);
 * // Output:
 * // === RELIANCE Trading Signal ===
 * // Type: STRONG_BUY
 * // Confidence: 85%
 * // Timeframe: 1HOUR
 * //
 * // Position Details:
 * //   Entry: $2500.00
 * //   Target: $2650.00 (+6.00%)
 * //   Stop Loss: $2425.00 (-3.00%)
 * //   Risk/Reward: 2.00:1
 * //
 * // Risk Assessment:
 * //   Risk Score: 35/100 (MEDIUM)
 * //   Sentiment: 75%
 * //
 * // Top Contributing Factors:
 * //   1. Strong uptrend: Price above 50-SMA with 2.1x volume.
 * //   2. Bullish MACD crossover. Histogram: 12.45.
 * //   3. Price 4.2% below 20-SMA. Mean reversion expected upward.
 * // ...
 * ```
 */

/**
 * Example 8: Advanced - Monte Carlo simulation
 *
 * ```typescript
 * import { monteCarloSimulation } from '@/lib/strategies';
 *
 * // Calculate historical returns
 * const returns = candles.slice(1).map((c, i) =>
 *   (c.close - candles[i].close) / candles[i].close
 * );
 *
 * const simulation = monteCarloSimulation(
 *   2500,  // entry price
 *   2650,  // target
 *   2425,  // stop loss
 *   returns,
 *   10000, // iterations
 *   20     // periods
 * );
 *
 * console.log(`Win probability: ${(simulation.winProbability * 100).toFixed(1)}%`);
 * console.log(`Loss probability: ${(simulation.lossProbability * 100).toFixed(1)}%`);
 * console.log(`Expected value: $${simulation.expectedValue.toFixed(2)}`);
 * console.log(`Avg win: $${simulation.avgWinSize.toFixed(2)}`);
 * console.log(`Avg loss: $${simulation.avgLossSize.toFixed(2)}`);
 * ```
 */

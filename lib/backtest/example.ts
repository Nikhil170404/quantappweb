/**
 * Backtesting System Usage Example
 * Complete example showing how to use the backtesting engine
 */

import { OHLCV } from '../indicators/types';
import { TradingSignal } from '../strategies/types';
import { MasterSignalGenerator } from '../strategies/master-signal-generator';
import { BacktestStrategy, BacktestConfig } from './types';
import { BacktestEngine, quickBacktest, printBacktestResults } from './engine';
import { generateAllCharts } from './visualizations';
import { RSI, MACD, BollingerBands } from '../indicators/technical';

// ============================================================================
// EXAMPLE STRATEGY 1: SIMPLE RSI STRATEGY
// ============================================================================

class RSIMeanReversionStrategy implements BacktestStrategy {
  name = 'RSI Mean Reversion';
  description = 'Buy when RSI < 30, sell when RSI > 70';

  generateSignal(data: OHLCV[], currentIndex: number): TradingSignal | null {
    // Need enough data for RSI calculation
    if (currentIndex < 14) return null;

    const closes = data.slice(0, currentIndex + 1).map((d) => d.close);
    const rsiValues = RSI(closes, { period: 14, overbought: 70, oversold: 30 });

    if (rsiValues.length === 0) return null;

    const latestRSI = rsiValues[rsiValues.length - 1];
    const currentBar = data[currentIndex];

    // Oversold - BUY signal
    if (latestRSI.oversold) {
      const stopLoss = currentBar.close * 0.95; // 5% stop loss
      const target = currentBar.close * 1.10; // 10% target (2:1 R:R)

      return {
        symbol: 'STOCK',
        type: 'BUY',
        confidence: Math.max(50, 100 - latestRSI.rsi), // Lower RSI = higher confidence
        entryPrice: currentBar.close,
        targetPrice: target,
        stopLoss,
        riskReward: 2.0,
        timeframe: '1d',
        strategies: [
          {
            name: 'RSI',
            weight: 100,
            score: -30,
            reasoning: `RSI oversold at ${latestRSI.rsi.toFixed(2)}`,
          },
        ],
        reasoning: [`RSI oversold at ${latestRSI.rsi.toFixed(2)}`, 'Mean reversion opportunity'],
        riskScore: 50,
        riskLevel: 'MEDIUM',
        sentiment: 0,
        timestamp: new Date(currentBar.timestamp),
      };
    }

    return null;
  }

  shouldExit(position: any, currentBar: OHLCV): boolean {
    // Exit when RSI > 70 (overbought)
    const closes = [position.entryPrice, currentBar.close];
    const rsiValues = RSI(closes, { period: 14, overbought: 70, oversold: 30 });

    if (rsiValues.length > 0) {
      const latestRSI = rsiValues[rsiValues.length - 1];
      return latestRSI.overbought;
    }

    return false;
  }
}

// ============================================================================
// EXAMPLE STRATEGY 2: MACD MOMENTUM STRATEGY
// ============================================================================

class MACDMomentumStrategy implements BacktestStrategy {
  name = 'MACD Momentum';
  description = 'Buy on bullish MACD crossover, sell on bearish crossover';

  generateSignal(data: OHLCV[], currentIndex: number): TradingSignal | null {
    // Need enough data for MACD
    if (currentIndex < 35) return null;

    const closes = data.slice(0, currentIndex + 1).map((d) => d.close);
    const macdValues = MACD(closes, { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 });

    if (macdValues.length < 2) return null;

    const latest = macdValues[macdValues.length - 1];
    const previous = macdValues[macdValues.length - 2];
    const currentBar = data[currentIndex];

    // Bullish crossover
    if (latest.bullishCrossover) {
      const stopLoss = currentBar.close * 0.97; // 3% stop
      const target = currentBar.close * 1.09; // 9% target (3:1 R:R)

      return {
        symbol: 'STOCK',
        type: 'BUY',
        confidence: 70,
        entryPrice: currentBar.close,
        targetPrice: target,
        stopLoss,
        riskReward: 3.0,
        timeframe: '1d',
        strategies: [
          {
            name: 'MACD',
            weight: 100,
            score: 75,
            reasoning: `MACD bullish crossover`,
          },
        ],
        reasoning: [
          'MACD bullish crossover',
          `Histogram: ${latest.histogram.toFixed(4)}`,
          'Momentum turning positive',
        ],
        riskScore: 40,
        riskLevel: 'MEDIUM',
        sentiment: 0,
        timestamp: new Date(currentBar.timestamp),
      };
    }

    return null;
  }

  shouldExit(position: any, currentBar: OHLCV): boolean {
    // Exit on bearish crossover
    const closes = [position.entryPrice, currentBar.close];
    const macdValues = MACD(closes);

    if (macdValues.length > 0) {
      const latest = macdValues[macdValues.length - 1];
      return latest.bearishCrossover;
    }

    return false;
  }
}

// ============================================================================
// EXAMPLE STRATEGY 3: BOLLINGER BANDS BREAKOUT
// ============================================================================

class BollingerBreakoutStrategy implements BacktestStrategy {
  name = 'Bollinger Bands Breakout';
  description = 'Buy on breakout above upper band with volume confirmation';

  generateSignal(data: OHLCV[], currentIndex: number): TradingSignal | null {
    if (currentIndex < 20) return null;

    const closes = data.slice(0, currentIndex + 1).map((d) => d.close);
    const bbValues = BollingerBands(closes, { period: 20, stdDev: 2 });

    if (bbValues.length === 0) return null;

    const latest = bbValues[bbValues.length - 1];
    const currentBar = data[currentIndex];

    // Breakout above upper band with volume > average
    const avgVolume = data.slice(Math.max(0, currentIndex - 20), currentIndex + 1)
      .reduce((sum, d) => sum + d.volume, 0) / 20;

    if (currentBar.close > latest.upper && currentBar.volume > avgVolume * 1.5) {
      const stopLoss = latest.middle; // Middle band as stop
      const range = currentBar.close - stopLoss;
      const target = currentBar.close + range * 2; // 2:1 R:R

      return {
        symbol: 'STOCK',
        type: 'BUY',
        confidence: 65,
        entryPrice: currentBar.close,
        targetPrice: target,
        stopLoss,
        riskReward: 2.0,
        timeframe: '1d',
        strategies: [
          {
            name: 'BollingerBands',
            weight: 100,
            score: 70,
            reasoning: 'Breakout above upper band with volume',
          },
        ],
        reasoning: [
          'Breakout above upper Bollinger Band',
          `Volume ${((currentBar.volume / avgVolume) * 100).toFixed(0)}% of average`,
          'Strong momentum',
        ],
        riskScore: 55,
        riskLevel: 'MEDIUM',
        sentiment: 0,
        timestamp: new Date(currentBar.timestamp),
      };
    }

    return null;
  }
}

// ============================================================================
// EXAMPLE STRATEGY 4: MASTER SIGNAL GENERATOR (8 STRATEGIES)
// ============================================================================

class MasterSignalStrategy implements BacktestStrategy {
  name = 'Master Signal Generator';
  description = 'Combined 8-strategy system with weighted signals';
  private generator: MasterSignalGenerator;

  constructor() {
    this.generator = new MasterSignalGenerator();
  }

  async generateSignal(data: OHLCV[], currentIndex: number): Promise<TradingSignal | null> {
    if (currentIndex < 50) return null;

    const currentBar = data[currentIndex];

    // Generate signal using master signal generator
    const signal = await this.generator.generateSignal({
      symbol: 'STOCK',
      price: currentBar.close,
      historicalData: data.slice(0, currentIndex + 1),
      volume: currentBar.volume,
      sentiment: 0, // Mock sentiment
      newsImpact: 'NEUTRAL',
    });

    // Only take high-confidence signals
    if (signal.confidence > 60 && signal.type !== 'HOLD') {
      return signal;
    }

    return null;
  }
}

// ============================================================================
// RUNNING THE BACKTEST
// ============================================================================

/**
 * Generate sample OHLCV data for testing
 */
function generateSampleData(days: number = 365): OHLCV[] {
  const data: OHLCV[] = [];
  let price = 100;
  const startDate = new Date('2023-01-01');

  for (let i = 0; i < days; i++) {
    // Random walk with trend
    const change = (Math.random() - 0.48) * 2; // Slight upward bias
    price = Math.max(50, price + change);

    const open = price;
    const close = price + (Math.random() - 0.5) * 1;
    const high = Math.max(open, close) + Math.random() * 0.5;
    const low = Math.min(open, close) - Math.random() * 0.5;
    const volume = 1000000 + Math.random() * 500000;

    const timestamp = new Date(startDate);
    timestamp.setDate(timestamp.getDate() + i);

    data.push({
      timestamp: timestamp.getTime(),
      open,
      high,
      low,
      close,
      volume,
    });

    price = close;
  }

  return data;
}

/**
 * Example 1: Quick backtest with default settings
 */
async function example1_QuickBacktest() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 1: QUICK BACKTEST');
  console.log('='.repeat(80));

  const data = generateSampleData(365); // 1 year of daily data
  const strategy = new RSIMeanReversionStrategy();

  const result = await quickBacktest(strategy, data, 100000);
  printBacktestResults(result);

  // Generate charts
  const charts = generateAllCharts(result);
  console.log(`\nGenerated ${charts.equityCurve.length} equity curve points`);
  console.log(`Generated ${charts.tradeDistribution.length} distribution buckets`);
}

/**
 * Example 2: Custom configuration
 */
async function example2_CustomConfig() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 2: CUSTOM CONFIGURATION');
  console.log('='.repeat(80));

  const data = generateSampleData(365);
  const strategy = new MACDMomentumStrategy();

  const config: BacktestConfig = {
    startingCapital: 250000,
    maxPositions: 3,
    positionSizing: {
      type: 'RISK_BASED',
      value: 1, // 1% risk per trade
      maxRiskPerTrade: 1,
    },
    commission: {
      type: 'FIXED',
      value: 5, // $5 per trade
    },
    slippage: {
      type: 'PERCENTAGE',
      value: 0.1, // 0.1%
    },
    startDate: new Date(data[0].timestamp),
    endDate: new Date(data[data.length - 1].timestamp),
    timeframe: '1d',
    allowShortSelling: false,
    useMarketOrders: true,
    fillAssumption: 'REALISTIC',
  };

  const engine = new BacktestEngine(config, strategy);
  const result = await engine.runBacktest(data);

  printBacktestResults(result);
}

/**
 * Example 3: Walk-forward optimization
 */
async function example3_WalkForward() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 3: WALK-FORWARD OPTIMIZATION');
  console.log('='.repeat(80));

  const data = generateSampleData(730); // 2 years
  const strategy = new BollingerBreakoutStrategy();

  const config: BacktestConfig = {
    startingCapital: 100000,
    maxPositions: 5,
    positionSizing: {
      type: 'FIXED_PERCENTAGE',
      value: 20, // 20% per position
    },
    commission: {
      type: 'PERCENTAGE',
      value: 0.1,
    },
    slippage: {
      type: 'PERCENTAGE',
      value: 0.05,
    },
    startDate: new Date(data[0].timestamp),
    endDate: new Date(data[data.length - 1].timestamp),
    timeframe: '1d',
    walkForward: {
      enabled: true,
      inSamplePeriod: 180, // 6 months training
      outSamplePeriod: 60, // 2 months testing
      stepSize: 60, // Move forward 2 months
    },
    allowShortSelling: false,
    useMarketOrders: true,
    fillAssumption: 'REALISTIC',
  };

  const engine = new BacktestEngine(config, strategy);
  const wfResults = await engine.runWalkForward(data);

  console.log(`\nWalk-Forward Results: ${wfResults.length} periods\n`);

  for (let i = 0; i < wfResults.length; i++) {
    const wf = wfResults[i];
    console.log(`Period ${i + 1}:`);
    console.log(`  In-Sample: ${wf.inSampleMetrics.totalReturn.toFixed(2)}% (${wf.inSampleMetrics.totalTrades} trades)`);
    console.log(`  Out-Sample: ${wf.outSampleMetrics.totalReturn.toFixed(2)}% (${wf.outSampleMetrics.totalTrades} trades)`);
    console.log(`  Degradation: ${wf.degradation.toFixed(2)}%\n`);
  }

  // Calculate average degradation
  const avgDegradation = wfResults.reduce((sum, wf) => sum + wf.degradation, 0) / wfResults.length;
  console.log(`Average Degradation: ${avgDegradation.toFixed(2)}%`);

  if (avgDegradation < 20) {
    console.log('✓ Strategy is robust (low degradation)');
  } else {
    console.log('⚠ Strategy may be overfitted (high degradation)');
  }
}

/**
 * Example 4: Monte Carlo simulation
 */
async function example4_MonteCarlo() {
  console.log('\n' + '='.repeat(80));
  console.log('EXAMPLE 4: MONTE CARLO SIMULATION');
  console.log('='.repeat(80));

  const data = generateSampleData(365);
  const strategy = new RSIMeanReversionStrategy();

  const config: BacktestConfig = {
    startingCapital: 100000,
    maxPositions: 5,
    positionSizing: {
      type: 'RISK_BASED',
      value: 2,
      maxRiskPerTrade: 2,
    },
    commission: { type: 'PERCENTAGE', value: 0.1 },
    slippage: { type: 'PERCENTAGE', value: 0.05 },
    startDate: new Date(data[0].timestamp),
    endDate: new Date(data[data.length - 1].timestamp),
    timeframe: '1d',
    allowShortSelling: false,
    useMarketOrders: true,
    fillAssumption: 'REALISTIC',
  };

  const engine = new BacktestEngine(config, strategy);
  const mcResult = await engine.runMonteCarlo(data, 1000);

  console.log('\nMonte Carlo Results (1000 simulations):\n');
  console.log('95% Confidence Interval:');
  console.log(`  Return: ${mcResult.confidence95.minReturn.toFixed(2)}% to ${mcResult.confidence95.maxReturn.toFixed(2)}%`);
  console.log(`  Max DD: ${mcResult.confidence95.minDrawdown.toFixed(2)}% to ${mcResult.confidence95.maxDrawdown.toFixed(2)}%`);
  console.log('\n99% Confidence Interval:');
  console.log(`  Return: ${mcResult.confidence99.minReturn.toFixed(2)}% to ${mcResult.confidence99.maxReturn.toFixed(2)}%`);
  console.log(`  Max DD: ${mcResult.confidence99.minDrawdown.toFixed(2)}% to ${mcResult.confidence99.maxDrawdown.toFixed(2)}%`);
  console.log(`\nExpected Return: ${mcResult.expectedReturn.toFixed(2)}%`);
  console.log(`Expected Max Drawdown: ${mcResult.expectedDrawdown.toFixed(2)}%`);
  console.log(`Probability of Ruin: ${mcResult.probabilityOfRuin.toFixed(2)}%`);

  if (mcResult.probabilityOfRuin < 5) {
    console.log('✓ Low risk of ruin');
  } else {
    console.log('⚠ High risk of ruin - consider reducing position sizes');
  }
}

// ============================================================================
// RUN ALL EXAMPLES
// ============================================================================

async function runAllExamples() {
  try {
    await example1_QuickBacktest();
    await example2_CustomConfig();
    await example3_WalkForward();
    await example4_MonteCarlo();

    console.log('\n✓ All examples completed successfully!');
  } catch (error) {
    console.error('Error running examples:', error);
  }
}

// Export for use
export {
  RSIMeanReversionStrategy,
  MACDMomentumStrategy,
  BollingerBreakoutStrategy,
  MasterSignalStrategy,
  generateSampleData,
  runAllExamples,
};

// Run if executed directly
if (require.main === module) {
  runAllExamples();
}

# Backtesting Engine

A comprehensive, production-grade backtesting system for validating trading strategies on historical data with proper performance metrics and anti-overfitting measures.

## Features

### Core Capabilities
- ✅ **Realistic Execution Simulation** - Slippage, commissions, partial fills
- ✅ **Multiple Position Sizing Methods** - Fixed, percentage, risk-based, Kelly Criterion
- ✅ **Comprehensive Metrics** - 20+ performance metrics including Sharpe, Sortino, Calmar ratios
- ✅ **Walk-Forward Optimization** - Avoid overfitting with in-sample/out-of-sample testing
- ✅ **Monte Carlo Simulation** - Probability analysis by randomizing trade order
- ✅ **No Lookahead Bias** - Only uses data available at decision time
- ✅ **Visualization Ready** - Chart data generators for equity curves, drawdowns, distributions

### Performance Metrics

**Returns:**
- Total Return (%)
- Annualized Return (CAGR)
- Monthly Returns Breakdown

**Risk:**
- Maximum Drawdown (%)
- Average Drawdown
- Sharpe Ratio (risk-adjusted return)
- Sortino Ratio (downside risk only)
- Calmar Ratio (return / max drawdown)
- Recovery Factor

**Trade Statistics:**
- Win Rate (%)
- Profit Factor (gross profit / gross loss)
- Average Win/Loss
- Largest Win/Loss
- Average R-Multiple (risk/reward achieved)
- Expectancy (average $ per trade)
- Holding Period Analysis

## Quick Start

```typescript
import { quickBacktest } from './lib/backtest/engine';
import { BacktestStrategy } from './lib/backtest/types';

// Define your strategy
class MyStrategy implements BacktestStrategy {
  name = 'My Strategy';
  description = 'Strategy description';

  generateSignal(data, currentIndex, portfolio) {
    // Your signal logic here
    // IMPORTANT: Only use data[0...currentIndex] - no lookahead!

    if (/* buy condition */) {
      return {
        symbol: 'AAPL',
        type: 'BUY',
        confidence: 75,
        entryPrice: data[currentIndex].close,
        targetPrice: data[currentIndex].close * 1.10,
        stopLoss: data[currentIndex].close * 0.95,
        // ... other fields
      };
    }

    return null; // No signal
  }
}

// Run backtest
const data = /* your OHLCV data */;
const result = await quickBacktest(new MyStrategy(), data, 100000);

// Print results
printBacktestResults(result);
```

## Configuration

### Basic Configuration

```typescript
import { BacktestConfig } from './lib/backtest/types';

const config: BacktestConfig = {
  // Capital
  startingCapital: 100000,
  maxPositions: 5, // Max concurrent positions

  // Position Sizing
  positionSizing: {
    type: 'RISK_BASED', // 'FIXED_AMOUNT' | 'FIXED_PERCENTAGE' | 'RISK_BASED' | 'KELLY'
    value: 2, // 2% risk per trade
    maxRiskPerTrade: 2,
  },

  // Costs
  commission: {
    type: 'PERCENTAGE', // or 'FIXED'
    value: 0.1, // 0.1% per trade
  },
  slippage: {
    type: 'PERCENTAGE',
    value: 0.05, // 0.05%
  },

  // Time Period
  startDate: new Date('2023-01-01'),
  endDate: new Date('2023-12-31'),
  timeframe: '1d',

  // Settings
  allowShortSelling: false,
  useMarketOrders: true,
  fillAssumption: 'REALISTIC', // 'OPTIMISTIC' | 'PESSIMISTIC' | 'REALISTIC'
};
```

### Position Sizing Methods

**1. Fixed Amount**
```typescript
positionSizing: {
  type: 'FIXED_AMOUNT',
  value: 10000, // $10,000 per trade
}
```

**2. Fixed Percentage**
```typescript
positionSizing: {
  type: 'FIXED_PERCENTAGE',
  value: 20, // 20% of capital per trade
}
```

**3. Risk-Based (Recommended)**
```typescript
positionSizing: {
  type: 'RISK_BASED',
  value: 1, // 1% risk per trade
  maxRiskPerTrade: 1,
}
// Position size = (Capital × Risk%) / (Entry - Stop Loss)
```

**4. Kelly Criterion**
```typescript
positionSizing: {
  type: 'KELLY',
  value: 0, // Uses Kelly formula
}
// Kelly % = (Win Rate × Avg Win - Loss Rate × Avg Loss) / Avg Win
// Uses half-Kelly for safety, capped at 25%
```

## Walk-Forward Optimization

Prevent overfitting by testing on unseen data:

```typescript
const config: BacktestConfig = {
  // ... other config
  walkForward: {
    enabled: true,
    inSamplePeriod: 180, // 6 months for training
    outSamplePeriod: 60, // 2 months for testing
    stepSize: 60, // Move forward 2 months each iteration
  },
};

const engine = new BacktestEngine(config, strategy);
const wfResults = await engine.runWalkForward(data);

// Analyze degradation
for (const result of wfResults) {
  console.log(`In-Sample: ${result.inSampleMetrics.totalReturn}%`);
  console.log(`Out-Sample: ${result.outSampleMetrics.totalReturn}%`);
  console.log(`Degradation: ${result.degradation}%`);
}

// If degradation > 20%, strategy may be overfitted
```

## Monte Carlo Simulation

Assess strategy robustness by randomizing trade order:

```typescript
const engine = new BacktestEngine(config, strategy);
const mcResult = await engine.runMonteCarlo(data, 1000); // 1000 runs

console.log('95% Confidence Interval:');
console.log(`Return: ${mcResult.confidence95.minReturn}% to ${mcResult.confidence95.maxReturn}%`);
console.log(`Max DD: ${mcResult.confidence95.maxDrawdown}%`);
console.log(`Probability of Ruin: ${mcResult.probabilityOfRuin}%`);
```

## Visualization

Generate chart-ready data:

```typescript
import { generateAllCharts } from './lib/backtest/visualizations';

const result = await backtest(/* ... */);
const charts = generateAllCharts(result);

// Available charts:
charts.equityCurve        // Equity over time
charts.drawdown           // Drawdown over time
charts.tradeDistribution  // P&L histogram
charts.monthlyHeatmap     // Monthly returns heatmap
charts.winLossAnalysis    // Win/loss breakdown
charts.cumulativePnL      // Cumulative P&L by trade
charts.holdingPeriods     // Performance by holding period
charts.rMultiples         // R-multiple distribution
charts.drawdownPeriods    // Drawdown period table
charts.rollingMetrics     // 30-day rolling Sharpe, etc.
charts.tradeTimingByDay   // Performance by day of week
```

## Example Strategies

### 1. RSI Mean Reversion

```typescript
class RSIMeanReversionStrategy implements BacktestStrategy {
  name = 'RSI Mean Reversion';

  generateSignal(data, currentIndex) {
    if (currentIndex < 14) return null;

    const closes = data.slice(0, currentIndex + 1).map(d => d.close);
    const rsiValues = RSI(closes, { period: 14, oversold: 30 });
    const latestRSI = rsiValues[rsiValues.length - 1];

    if (latestRSI.oversold) {
      return {
        symbol: 'STOCK',
        type: 'BUY',
        confidence: 100 - latestRSI.rsi,
        entryPrice: data[currentIndex].close,
        stopLoss: data[currentIndex].close * 0.95,
        targetPrice: data[currentIndex].close * 1.10,
        // ...
      };
    }

    return null;
  }
}
```

### 2. MACD Momentum

```typescript
class MACDMomentumStrategy implements BacktestStrategy {
  name = 'MACD Momentum';

  generateSignal(data, currentIndex) {
    if (currentIndex < 35) return null;

    const closes = data.slice(0, currentIndex + 1).map(d => d.close);
    const macdValues = MACD(closes);
    const latest = macdValues[macdValues.length - 1];

    if (latest.bullishCrossover) {
      return {
        symbol: 'STOCK',
        type: 'BUY',
        confidence: 70,
        entryPrice: data[currentIndex].close,
        stopLoss: data[currentIndex].close * 0.97,
        targetPrice: data[currentIndex].close * 1.09,
        // ...
      };
    }

    return null;
  }
}
```

### 3. Bollinger Bands Breakout

```typescript
class BollingerBreakoutStrategy implements BacktestStrategy {
  name = 'Bollinger Bands Breakout';

  generateSignal(data, currentIndex) {
    if (currentIndex < 20) return null;

    const closes = data.slice(0, currentIndex + 1).map(d => d.close);
    const bbValues = BollingerBands(closes);
    const latest = bbValues[bbValues.length - 1];
    const currentBar = data[currentIndex];

    // Breakout above upper band with volume
    if (currentBar.close > latest.upper) {
      return {
        symbol: 'STOCK',
        type: 'BUY',
        confidence: 65,
        entryPrice: currentBar.close,
        stopLoss: latest.middle,
        targetPrice: currentBar.close + (currentBar.close - latest.middle) * 2,
        // ...
      };
    }

    return null;
  }
}
```

## Performance Metrics Explained

### Sharpe Ratio
**Formula:** `(Mean Return - Risk Free Rate) / Standard Deviation`
- Measures risk-adjusted return
- Higher is better
- \> 1.0 is good, > 2.0 is excellent, > 3.0 is exceptional

### Sortino Ratio
**Formula:** `(Mean Return - Risk Free Rate) / Downside Deviation`
- Like Sharpe but only penalizes downside volatility
- Better representation for asymmetric strategies
- Higher is better

### Calmar Ratio
**Formula:** `Annualized Return / Max Drawdown`
- Measures return relative to worst drawdown
- Higher is better
- \> 0.5 is good, > 1.0 is excellent

### Profit Factor
**Formula:** `Gross Profit / Gross Loss`
- Total $ won / Total $ lost
- \> 1.0 = profitable, > 1.5 is good, > 2.0 is excellent

### R-Multiple
**Definition:** P&L expressed in terms of initial risk
- If risk $100 and make $200 profit = 2R
- Average R-Multiple > 1.0 means strategy is profitable
- Allows comparison across different position sizes

### Expectancy
**Formula:** `(Win Rate × Avg Win) - (Loss Rate × Avg Loss)`
- Average $ expected per trade
- Must be positive for profitable strategy
- Higher is better

## Best Practices

### 1. Avoid Lookahead Bias
```typescript
// ❌ BAD - Uses future data
generateSignal(data, currentIndex) {
  const futurePrice = data[currentIndex + 1].close; // LOOKAHEAD!
  if (futurePrice > data[currentIndex].close) return BUY;
}

// ✅ GOOD - Only uses past data
generateSignal(data, currentIndex) {
  const historicalData = data.slice(0, currentIndex + 1);
  const rsi = RSI(historicalData.map(d => d.close));
  if (rsi[rsi.length - 1].oversold) return BUY;
}
```

### 2. Include Realistic Costs
```typescript
commission: { type: 'PERCENTAGE', value: 0.1 }, // 0.1% = $10 per $10k trade
slippage: { type: 'PERCENTAGE', value: 0.05 }, // 0.05% slippage
```

### 3. Use Risk-Based Position Sizing
```typescript
positionSizing: {
  type: 'RISK_BASED',
  value: 1, // Never risk more than 1% per trade
}
```

### 4. Test on Out-of-Sample Data
```typescript
// Use walk-forward optimization
walkForward: {
  enabled: true,
  inSamplePeriod: 252, // 1 year training
  outSamplePeriod: 63, // 3 months testing
}
```

### 5. Check for Overfitting
- If out-of-sample performance degrades > 20%, strategy is likely overfit
- Use Monte Carlo to ensure results aren't dependent on trade order
- Test on multiple time periods and market conditions

### 6. Validate Statistical Significance
- Need minimum 30 trades for statistical validity
- Higher sample size = more reliable results
- Check consistency across different time periods

## Architecture

```
lib/backtest/
├── types.ts              # TypeScript type definitions
├── engine.ts             # Main backtesting engine
├── simulator.ts          # Order execution simulation
├── metrics.ts            # Performance metric calculations
├── visualizations.ts     # Chart data generators
├── example.ts            # Usage examples
└── README.md            # This file
```

## API Reference

### BacktestEngine

```typescript
class BacktestEngine {
  constructor(config: BacktestConfig, strategy: BacktestStrategy);

  async runBacktest(data: OHLCV[]): Promise<BacktestResult>;
  async runWalkForward(data: OHLCV[]): Promise<WalkForwardResult[]>;
  async runMonteCarlo(data: OHLCV[], runs: number): Promise<MonteCarloResult>;
}
```

### BacktestStrategy Interface

```typescript
interface BacktestStrategy {
  name: string;
  description: string;

  generateSignal(
    data: OHLCV[],
    currentIndex: number,
    portfolio: PortfolioSnapshot
  ): TradingSignal | null;

  shouldExit?(
    position: Position,
    currentBar: OHLCV,
    portfolio: PortfolioSnapshot
  ): boolean;
}
```

### Utility Functions

```typescript
// Quick backtest with defaults
quickBacktest(strategy: BacktestStrategy, data: OHLCV[], capital: number): Promise<BacktestResult>

// Print results to console
printBacktestResults(result: BacktestResult): void

// Generate all charts
generateAllCharts(result: BacktestResult): BacktestChartsBundle
```

## Limitations

1. **No Market Microstructure** - Doesn't model order book dynamics, market impact beyond slippage
2. **No Survivorship Bias Handling** - Use quality data that includes delisted stocks
3. **No Corporate Actions** - Doesn't handle splits, dividends, mergers automatically
4. **No Shorting Constraints** - Real shorting has locate fees, margin requirements not modeled
5. **Single Asset Focus** - Designed for one symbol at a time (multi-asset coming soon)

## Tips for Better Backtests

1. **Use Quality Data** - Clean, adjusted for splits, includes survivorship
2. **Test Multiple Timeframes** - Bull markets, bear markets, sideways markets
3. **Compare to Buy-and-Hold** - Your strategy should beat passive investing
4. **Monitor Live Performance** - Forward test in paper trading before live money
5. **Keep It Simple** - Complex strategies often overfit and break in live trading
6. **Understand Your Edge** - Know WHY your strategy works, not just that it does

## License

MIT

## Contributing

Issues and PRs welcome! Please include tests for new features.

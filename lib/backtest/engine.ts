/**
 * Backtesting Engine
 * Main engine for running strategy backtests with walk-forward optimization
 */

import { OHLCV } from '../indicators/types';
import {
  BacktestConfig,
  BacktestStrategy,
  BacktestResult,
  Position,
  ClosedPosition,
  PortfolioSnapshot,
  WalkForwardResult,
  MonteCarloResult,
} from './types';
import { OrderExecutor, PositionSizer, calculatePositionPnL, updatePosition } from './simulator';
import {
  calculateTotalReturn,
  calculateAnnualizedReturn,
  calculateMaxDrawdown,
  calculateSharpeRatio,
  calculateSortinoRatio,
  calculateCalmarRatio,
  calculateTradeStatistics,
  calculateMonthlyReturns,
  calculatePerformanceMetrics,
} from './metrics';

// ============================================================================
// MAIN BACKTESTING ENGINE
// ============================================================================

export class BacktestEngine {
  private config: BacktestConfig;
  private strategy: BacktestStrategy;
  private executor: OrderExecutor;
  private sizer: PositionSizer;

  // State
  private cash: number;
  private openPositions: Map<string, Position> = new Map();
  private closedPositions: ClosedPosition[] = [];
  private equityCurve: PortfolioSnapshot[] = [];

  constructor(config: BacktestConfig, strategy: BacktestStrategy) {
    this.config = config;
    this.strategy = strategy;
    this.cash = config.startingCapital;
    this.executor = new OrderExecutor(config);
    this.sizer = new PositionSizer(config);
  }

  /**
   * Run backtest on historical data
   */
  async runBacktest(data: OHLCV[]): Promise<BacktestResult> {
    console.log(`Starting backtest: ${this.strategy.name}`);
    console.log(`Period: ${this.config.startDate.toISOString()} to ${this.config.endDate.toISOString()}`);
    console.log(`Starting Capital: $${this.config.startingCapital.toLocaleString()}`);

    // Reset state
    this.resetState();

    // Filter data by date range
    const filteredData = this.filterDataByDateRange(data);

    if (filteredData.length === 0) {
      throw new Error('No data available for the specified date range');
    }

    console.log(`Backtesting ${filteredData.length} bars...`);

    // Run simulation
    for (let i = 0; i < filteredData.length; i++) {
      await this.processBar(filteredData, i);

      // Save portfolio snapshot every bar
      this.savePortfolioSnapshot(filteredData[i]);
    }

    // Close all remaining positions at end
    this.closeAllPositions(filteredData[filteredData.length - 1]);

    // Calculate results
    const result = this.calculateResults(filteredData);

    console.log(`Backtest complete: ${result.totalTrades} trades, ${result.totalReturn.toFixed(2)}% return`);

    return result;
  }

  /**
   * Run walk-forward optimization
   */
  async runWalkForward(data: OHLCV[]): Promise<WalkForwardResult[]> {
    if (!this.config.walkForward?.enabled) {
      throw new Error('Walk-forward optimization not enabled');
    }

    const { inSamplePeriod, outSamplePeriod, stepSize } = this.config.walkForward;
    const results: WalkForwardResult[] = [];

    let startIndex = 0;

    while (startIndex + inSamplePeriod + outSamplePeriod < data.length) {
      // Define in-sample and out-of-sample periods
      const inSampleData = data.slice(startIndex, startIndex + inSamplePeriod);
      const outSampleData = data.slice(
        startIndex + inSamplePeriod,
        startIndex + inSamplePeriod + outSamplePeriod
      );

      // Run backtest on in-sample data
      this.resetState();
      const inSampleMetrics = await this.runBacktestPeriod(inSampleData);

      // Run backtest on out-of-sample data
      this.resetState();
      const outSampleMetrics = await this.runBacktestPeriod(outSampleData);

      // Calculate degradation
      const degradation = ((outSampleMetrics.totalReturn - inSampleMetrics.totalReturn) / Math.abs(inSampleMetrics.totalReturn)) * 100;

      results.push({
        period: {
          inSample: {
            start: new Date(inSampleData[0].timestamp),
            end: new Date(inSampleData[inSampleData.length - 1].timestamp),
          },
          outSample: {
            start: new Date(outSampleData[0].timestamp),
            end: new Date(outSampleData[outSampleData.length - 1].timestamp),
          },
        },
        inSampleMetrics,
        outSampleMetrics,
        degradation,
      });

      // Move forward
      startIndex += stepSize;
    }

    return results;
  }

  /**
   * Run Monte Carlo simulation
   */
  async runMonteCarlo(data: OHLCV[], runs: number = 1000): Promise<MonteCarloResult> {
    console.log(`Running ${runs} Monte Carlo simulations...`);

    // Run initial backtest to get trades
    const initialResult = await this.runBacktest(data);
    const trades = initialResult.trades;

    if (trades.length === 0) {
      throw new Error('No trades to simulate');
    }

    const results: Array<{ totalReturn: number; maxDrawdown: number }> = [];

    // Run simulations by randomizing trade order
    for (let run = 0; run < runs; run++) {
      // Shuffle trades
      const shuffledTrades = this.shuffleArray([...trades]);

      // Calculate equity curve from shuffled trades
      let equity = this.config.startingCapital;
      let peak = equity;
      let maxDD = 0;

      for (const trade of shuffledTrades) {
        equity += trade.pnl;
        peak = Math.max(peak, equity);
        const dd = ((peak - equity) / peak) * 100;
        maxDD = Math.max(maxDD, dd);
      }

      const totalReturn = ((equity - this.config.startingCapital) / this.config.startingCapital) * 100;

      results.push({ totalReturn, maxDrawdown: maxDD });
    }

    // Calculate statistics
    results.sort((a, b) => a.totalReturn - b.totalReturn);

    const returns = results.map((r) => r.totalReturn);
    const drawdowns = results.map((r) => r.maxDrawdown);

    const confidence95Index = Math.floor(runs * 0.05);
    const confidence99Index = Math.floor(runs * 0.01);

    const ruinCount = results.filter((r) => r.totalReturn < -50).length;

    return {
      runs,
      confidence95: {
        minReturn: returns[confidence95Index],
        maxReturn: returns[runs - confidence95Index - 1],
        minDrawdown: Math.min(...drawdowns),
        maxDrawdown: drawdowns.sort((a, b) => b - a)[confidence95Index],
      },
      confidence99: {
        minReturn: returns[confidence99Index],
        maxReturn: returns[runs - confidence99Index - 1],
        minDrawdown: Math.min(...drawdowns),
        maxDrawdown: drawdowns.sort((a, b) => b - a)[confidence99Index],
      },
      probabilityOfRuin: (ruinCount / runs) * 100,
      expectedReturn: returns.reduce((a, b) => a + b, 0) / runs,
      expectedDrawdown: drawdowns.reduce((a, b) => a + b, 0) / runs,
    };
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  private async processBar(data: OHLCV[], currentIndex: number): Promise<void> {
    const currentBar = data[currentIndex];

    // 1. Update existing positions
    this.updateOpenPositions(currentBar, currentIndex);

    // 2. Check for stop loss / take profit hits
    this.checkExits(currentBar);

    // 3. Generate new signals (only if we have room for more positions)
    if (this.openPositions.size < this.config.maxPositions) {
      const signal = this.strategy.generateSignal(
        data.slice(0, currentIndex + 1), // NO LOOKAHEAD - only data up to current bar
        currentIndex,
        this.getCurrentPortfolioSnapshot(currentBar)
      );

      if (signal) {
        await this.executeSignal(signal, currentBar);
      }
    }
  }

  private async executeSignal(signal: any, currentBar: OHLCV): Promise<void> {
    // Determine if we should enter
    if (signal.type === 'HOLD' || signal.confidence < 50) {
      return; // Skip low-confidence signals
    }

    // Check if we already have a position in this symbol
    if (this.openPositions.has(signal.symbol)) {
      return;
    }

    // Calculate position size
    const availableCapital = this.getAvailableCapital();
    const quantity = this.sizer.calculatePositionSize(signal, availableCapital, signal.entryPrice);

    // Validate position size
    const validation = this.sizer.validatePositionSize(quantity, signal.entryPrice, availableCapital);
    if (!validation.valid) {
      return;
    }

    // Execute order
    const result = this.executor.executeMarketOrder(
      signal.symbol,
      'BUY',
      quantity,
      currentBar,
      signal,
      `Signal: ${signal.type} (${signal.confidence}% confidence)`
    );

    if (result.success && result.position) {
      // Deduct from cash
      const orderCost = result.order.filledPrice * result.order.filledQuantity + result.order.commission;
      this.cash -= orderCost;

      // Add position
      this.openPositions.set(signal.symbol, result.position);
    }
  }

  private checkExits(currentBar: OHLCV): void {
    const positionsToClose: Array<{ position: Position; reason: string; price?: number }> = [];

    for (const [symbol, position] of this.openPositions.entries()) {
      // Check stop/target
      const { hitStop, hitTarget, exitPrice } = this.executor.checkStopAndTarget(position, currentBar);

      if (hitStop) {
        positionsToClose.push({ position, reason: 'STOP_LOSS', price: exitPrice });
      } else if (hitTarget) {
        positionsToClose.push({ position, reason: 'TAKE_PROFIT', price: exitPrice });
      } else if (this.strategy.shouldExit) {
        // Check custom exit logic
        const shouldExit = this.strategy.shouldExit(
          position,
          currentBar,
          this.getCurrentPortfolioSnapshot(currentBar)
        );
        if (shouldExit) {
          positionsToClose.push({ position, reason: 'SIGNAL' });
        }
      }
    }

    // Close positions
    for (const { position, reason, price } of positionsToClose) {
      this.closePosition(position, currentBar, reason as any, price);
    }
  }

  private closePosition(
    position: Position,
    currentBar: OHLCV,
    reason: 'STOP_LOSS' | 'TAKE_PROFIT' | 'SIGNAL' | 'END_OF_BACKTEST',
    exitPrice?: number
  ): void {
    const result = this.executor.closePosition(position, currentBar, exitPrice, reason);

    if (result.success) {
      // Calculate P&L
      const price = result.order.filledPrice;
      const pnl = calculatePositionPnL(position, price, false) - position.commissions - result.order.commission;
      const pnlPercentage = (pnl / (position.entryPrice * position.quantity)) * 100;

      // Calculate R-multiple
      const initialRisk = position.signal.stopLoss
        ? Math.abs(position.signal.entryPrice - position.signal.stopLoss) * position.quantity
        : 0;
      const rMultiple = initialRisk > 0 ? pnl / initialRisk : 0;

      // Create closed position
      const closedPosition: ClosedPosition = {
        ...position,
        exitPrice: price,
        exitTime: result.order.timestamp,
        exitReason: reason,
        pnl,
        pnlPercentage,
        rMultiple,
        commissions: position.commissions + result.order.commission,
        realizedPnL: pnl,
      };

      // Add cash back
      const proceeds = result.order.filledPrice * result.order.filledQuantity - result.order.commission;
      this.cash += proceeds;

      // Record closed position
      this.closedPositions.push(closedPosition);

      // Remove from open positions
      this.openPositions.delete(position.symbol);
    }
  }

  private closeAllPositions(currentBar: OHLCV): void {
    for (const [symbol, position] of this.openPositions.entries()) {
      this.closePosition(position, currentBar, 'END_OF_BACKTEST');
    }
  }

  private updateOpenPositions(currentBar: OHLCV, barsHeld: number): void {
    for (const [symbol, position] of this.openPositions.entries()) {
      const updated = updatePosition(position, currentBar.close, barsHeld);
      this.openPositions.set(symbol, updated);
    }
  }

  private savePortfolioSnapshot(currentBar: OHLCV): void {
    const snapshot = this.getCurrentPortfolioSnapshot(currentBar);
    this.equityCurve.push(snapshot);
  }

  private getCurrentPortfolioSnapshot(currentBar: OHLCV): PortfolioSnapshot {
    const openPositionsArray = Array.from(this.openPositions.values());
    const unrealizedPnL = openPositionsArray.reduce((sum, p) => sum + p.unrealizedPnL, 0);
    const totalValue = this.cash + unrealizedPnL;

    // Calculate drawdown
    const peak = this.equityCurve.length > 0
      ? Math.max(...this.equityCurve.map((s) => s.totalValue), totalValue)
      : this.config.startingCapital;
    const drawdown = peak - totalValue;
    const drawdownPercentage = (drawdown / peak) * 100;

    // Calculate leverage
    const positionValue = openPositionsArray.reduce(
      (sum, p) => sum + p.currentPrice * p.quantity,
      0
    );
    const leverage = totalValue > 0 ? positionValue / totalValue : 0;

    return {
      timestamp: new Date(currentBar.timestamp),
      cash: this.cash,
      equity: totalValue,
      openPositions: openPositionsArray,
      totalValue,
      drawdown,
      drawdownPercentage,
      leverage,
    };
  }

  private getAvailableCapital(): number {
    // Reserve some cash for margin
    return this.cash * 0.95;
  }

  private filterDataByDateRange(data: OHLCV[]): OHLCV[] {
    return data.filter((bar) => {
      const date = new Date(bar.timestamp);
      return date >= this.config.startDate && date <= this.config.endDate;
    });
  }

  private resetState(): void {
    this.cash = this.config.startingCapital;
    this.openPositions.clear();
    this.closedPositions = [];
    this.equityCurve = [];
  }

  private async runBacktestPeriod(data: OHLCV[]): Promise<any> {
    for (let i = 0; i < data.length; i++) {
      await this.processBar(data, i);
      this.savePortfolioSnapshot(data[i]);
    }

    this.closeAllPositions(data[data.length - 1]);

    return calculatePerformanceMetrics(
      this.closedPositions,
      this.equityCurve,
      this.config.startingCapital,
      data.length
    );
  }

  private calculateResults(data: OHLCV[]): BacktestResult {
    const endingCapital = this.equityCurve.length > 0
      ? this.equityCurve[this.equityCurve.length - 1].totalValue
      : this.config.startingCapital;

    const totalReturn = calculateTotalReturn(this.config.startingCapital, endingCapital);
    const totalReturnDollar = endingCapital - this.config.startingCapital;
    const tradingDays = data.length;
    const annualizedReturn = calculateAnnualizedReturn(
      this.config.startingCapital,
      endingCapital,
      tradingDays
    );

    const { maxDrawdown, maxDrawdownDollar, avgDrawdown, periods: drawdownPeriods } =
      calculateMaxDrawdown(this.equityCurve);

    const sharpeRatio = calculateSharpeRatio(this.equityCurve);
    const sortinoRatio = calculateSortinoRatio(this.equityCurve);
    const calmarRatio = calculateCalmarRatio(annualizedReturn, maxDrawdown);
    const recoveryFactor = maxDrawdownDollar === 0 ? Infinity : totalReturnDollar / maxDrawdownDollar;

    const tradeStats = calculateTradeStatistics(this.closedPositions);
    const monthlyReturns = calculateMonthlyReturns(this.equityCurve);

    const maxConcurrentPositions = Math.max(
      ...this.equityCurve.map((s) => s.openPositions.length),
      0
    );

    const avgPositionSize = this.closedPositions.length > 0
      ? this.closedPositions.reduce((sum, t) => sum + t.entryPrice * t.quantity, 0) / this.closedPositions.length
      : 0;

    return {
      config: this.config,
      totalReturn,
      totalReturnDollar,
      annualizedReturn,
      maxDrawdown,
      maxDrawdownDollar,
      avgDrawdown,
      sharpeRatio,
      sortinoRatio,
      calmarRatio,
      recoveryFactor,
      ...tradeStats,
      maxConcurrentPositions,
      avgPositionSize,
      tradingDays,
      tradesPerDay: tradingDays > 0 ? tradeStats.totalTrades / tradingDays : 0,
      trades: this.closedPositions,
      equityCurve: this.equityCurve,
      monthlyReturns,
      drawdownPeriods,
    };
  }

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Quick backtest runner with default config
 */
export async function quickBacktest(
  strategy: BacktestStrategy,
  data: OHLCV[],
  startingCapital: number = 100000
): Promise<BacktestResult> {
  const config: BacktestConfig = {
    startingCapital,
    maxPositions: 5,
    positionSizing: {
      type: 'RISK_BASED',
      value: 2, // 2% risk per trade
      maxRiskPerTrade: 2,
    },
    commission: {
      type: 'PERCENTAGE',
      value: 0.1, // 0.1% per trade
    },
    slippage: {
      type: 'PERCENTAGE',
      value: 0.05, // 0.05%
    },
    startDate: new Date(data[0].timestamp),
    endDate: new Date(data[data.length - 1].timestamp),
    timeframe: '1d',
    allowShortSelling: false,
    useMarketOrders: true,
    fillAssumption: 'REALISTIC',
  };

  const engine = new BacktestEngine(config, strategy);
  return await engine.runBacktest(data);
}

/**
 * Print backtest results to console
 */
export function printBacktestResults(result: BacktestResult): void {
  console.log('\n' + '='.repeat(80));
  console.log('BACKTEST RESULTS');
  console.log('='.repeat(80));
  console.log(`Strategy: ${result.config.startingCapital}`);
  console.log(`Period: ${result.tradingDays} trading days`);
  console.log('\nRETURNS:');
  console.log(`  Total Return: ${result.totalReturn.toFixed(2)}% ($${result.totalReturnDollar.toLocaleString()})`);
  console.log(`  Annualized Return: ${result.annualizedReturn.toFixed(2)}%`);
  console.log('\nRISK:');
  console.log(`  Max Drawdown: ${result.maxDrawdown.toFixed(2)}% ($${result.maxDrawdownDollar.toLocaleString()})`);
  console.log(`  Avg Drawdown: ${result.avgDrawdown.toFixed(2)}%`);
  console.log(`  Sharpe Ratio: ${result.sharpeRatio.toFixed(2)}`);
  console.log(`  Sortino Ratio: ${result.sortinoRatio.toFixed(2)}`);
  console.log(`  Calmar Ratio: ${result.calmarRatio.toFixed(2)}`);
  console.log(`  Recovery Factor: ${result.recoveryFactor.toFixed(2)}`);
  console.log('\nTRADES:');
  console.log(`  Total Trades: ${result.totalTrades}`);
  console.log(`  Win Rate: ${result.winRate.toFixed(2)}% (${result.winningTrades}W / ${result.losingTrades}L)`);
  console.log(`  Profit Factor: ${result.profitFactor.toFixed(2)}`);
  console.log(`  Avg Win: $${result.avgWin.toFixed(2)}`);
  console.log(`  Avg Loss: $${result.avgLoss.toFixed(2)}`);
  console.log(`  Largest Win: $${result.largestWin.toFixed(2)}`);
  console.log(`  Largest Loss: $${result.largestLoss.toFixed(2)}`);
  console.log(`  Avg R-Multiple: ${result.avgRMultiple.toFixed(2)}R`);
  console.log(`  Expectancy: $${result.expectancy.toFixed(2)}`);
  console.log('\nPOSITION METRICS:');
  console.log(`  Max Concurrent Positions: ${result.maxConcurrentPositions}`);
  console.log(`  Avg Position Size: $${result.avgPositionSize.toLocaleString()}`);
  console.log(`  Avg Holding Period: ${result.avgHoldingPeriod.toFixed(1)} bars`);
  console.log(`  Trades per Day: ${result.tradesPerDay.toFixed(2)}`);
  console.log('='.repeat(80) + '\n');
}

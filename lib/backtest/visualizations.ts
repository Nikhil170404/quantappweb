/**
 * Visualization Data Generators
 * Generate chart-ready data from backtest results
 */

import {
  BacktestResult,
  PortfolioSnapshot,
  ClosedPosition,
  MonthlyReturn,
  DrawdownPeriod,
} from './types';

// ============================================================================
// EQUITY CURVE
// ============================================================================

export interface EquityCurveData {
  timestamp: number;
  equity: number;
  cash: number;
  drawdown: number;
}

/**
 * Generate equity curve chart data
 */
export function generateEquityCurveData(result: BacktestResult): EquityCurveData[] {
  return result.equityCurve.map((snapshot) => ({
    timestamp: snapshot.timestamp.getTime(),
    equity: snapshot.totalValue,
    cash: snapshot.cash,
    drawdown: snapshot.drawdownPercentage,
  }));
}

// ============================================================================
// DRAWDOWN CHART
// ============================================================================

export interface DrawdownChartData {
  timestamp: number;
  drawdown: number;
  underwater: boolean;
}

/**
 * Generate drawdown chart data
 */
export function generateDrawdownChartData(result: BacktestResult): DrawdownChartData[] {
  return result.equityCurve.map((snapshot) => ({
    timestamp: snapshot.timestamp.getTime(),
    drawdown: snapshot.drawdownPercentage,
    underwater: snapshot.drawdownPercentage > 0,
  }));
}

// ============================================================================
// TRADE DISTRIBUTION
// ============================================================================

export interface TradeDistributionData {
  bucket: string;
  count: number;
  percentage: number;
}

/**
 * Generate trade P&L distribution histogram
 */
export function generateTradeDistributionData(
  trades: ClosedPosition[],
  buckets: number = 20
): TradeDistributionData[] {
  if (trades.length === 0) return [];

  const pnls = trades.map((t) => t.pnl);
  const min = Math.min(...pnls);
  const max = Math.max(...pnls);
  const bucketSize = (max - min) / buckets;

  const distribution = new Map<number, number>();

  for (const pnl of pnls) {
    const bucketIndex = Math.min(Math.floor((pnl - min) / bucketSize), buckets - 1);
    distribution.set(bucketIndex, (distribution.get(bucketIndex) || 0) + 1);
  }

  const result: TradeDistributionData[] = [];

  for (let i = 0; i < buckets; i++) {
    const count = distribution.get(i) || 0;
    const bucketStart = min + i * bucketSize;
    const bucketEnd = min + (i + 1) * bucketSize;

    result.push({
      bucket: `${bucketStart.toFixed(0)} to ${bucketEnd.toFixed(0)}`,
      count,
      percentage: (count / trades.length) * 100,
    });
  }

  return result;
}

// ============================================================================
// MONTHLY RETURNS HEATMAP
// ============================================================================

export interface MonthlyReturnHeatmapData {
  year: number;
  month: number;
  monthName: string;
  return: number;
  color: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Generate monthly returns heatmap data
 */
export function generateMonthlyReturnHeatmap(
  monthlyReturns: MonthlyReturn[]
): MonthlyReturnHeatmapData[] {
  return monthlyReturns.map((mr) => {
    // Color coding: green for positive, red for negative
    let color = '#22c55e'; // green-500
    if (mr.return < 0) {
      color = '#ef4444'; // red-500
    } else if (mr.return === 0) {
      color = '#94a3b8'; // slate-400
    }

    // Intensity based on magnitude
    const intensity = Math.min(Math.abs(mr.return) / 10, 1);
    const opacity = Math.max(0.2, intensity);

    return {
      year: mr.year,
      month: mr.month,
      monthName: MONTHS[mr.month],
      return: mr.return,
      color: `${color}${Math.floor(opacity * 255).toString(16).padStart(2, '0')}`,
    };
  });
}

// ============================================================================
// WIN/LOSS ANALYSIS
// ============================================================================

export interface WinLossAnalysisData {
  category: 'Wins' | 'Losses';
  count: number;
  totalPnL: number;
  avgPnL: number;
  percentage: number;
}

/**
 * Generate win/loss analysis data
 */
export function generateWinLossAnalysis(trades: ClosedPosition[]): WinLossAnalysisData[] {
  const winners = trades.filter((t) => t.pnl > 0);
  const losers = trades.filter((t) => t.pnl < 0);

  const totalWins = winners.reduce((sum, t) => sum + t.pnl, 0);
  const totalLosses = losers.reduce((sum, t) => sum + t.pnl, 0);

  return [
    {
      category: 'Wins',
      count: winners.length,
      totalPnL: totalWins,
      avgPnL: winners.length > 0 ? totalWins / winners.length : 0,
      percentage: (winners.length / trades.length) * 100,
    },
    {
      category: 'Losses',
      count: losers.length,
      totalPnL: totalLosses,
      avgPnL: losers.length > 0 ? totalLosses / losers.length : 0,
      percentage: (losers.length / trades.length) * 100,
    },
  ];
}

// ============================================================================
// CUMULATIVE P&L BY STRATEGY
// ============================================================================

export interface CumulativePnLData {
  tradeNumber: number;
  cumulativePnL: number;
  runningReturn: number;
}

/**
 * Generate cumulative P&L chart data
 */
export function generateCumulativePnLData(
  trades: ClosedPosition[],
  startingCapital: number
): CumulativePnLData[] {
  let cumulativePnL = 0;
  let currentCapital = startingCapital;

  return trades.map((trade, index) => {
    cumulativePnL += trade.pnl;
    currentCapital += trade.pnl;
    const runningReturn = ((currentCapital - startingCapital) / startingCapital) * 100;

    return {
      tradeNumber: index + 1,
      cumulativePnL,
      runningReturn,
    };
  });
}

// ============================================================================
// HOLDING PERIOD ANALYSIS
// ============================================================================

export interface HoldingPeriodData {
  bucket: string;
  count: number;
  avgPnL: number;
}

/**
 * Generate holding period analysis
 */
export function generateHoldingPeriodAnalysis(trades: ClosedPosition[]): HoldingPeriodData[] {
  if (trades.length === 0) return [];

  const buckets = [
    { min: 0, max: 1, label: '< 1 day' },
    { min: 1, max: 3, label: '1-3 days' },
    { min: 3, max: 7, label: '3-7 days' },
    { min: 7, max: 14, label: '1-2 weeks' },
    { min: 14, max: 30, label: '2-4 weeks' },
    { min: 30, max: Infinity, label: '> 1 month' },
  ];

  const bucketData = buckets.map((bucket) => {
    const tradesInBucket = trades.filter(
      (t) => t.holdingPeriod >= bucket.min && t.holdingPeriod < bucket.max
    );

    const avgPnL =
      tradesInBucket.length > 0
        ? tradesInBucket.reduce((sum, t) => sum + t.pnl, 0) / tradesInBucket.length
        : 0;

    return {
      bucket: bucket.label,
      count: tradesInBucket.length,
      avgPnL,
    };
  });

  return bucketData.filter((b) => b.count > 0);
}

// ============================================================================
// R-MULTIPLE DISTRIBUTION
// ============================================================================

export interface RMultipleDistributionData {
  bucket: string;
  count: number;
  percentage: number;
}

/**
 * Generate R-multiple distribution
 */
export function generateRMultipleDistribution(trades: ClosedPosition[]): RMultipleDistributionData[] {
  if (trades.length === 0) return [];

  const buckets = [
    { min: -Infinity, max: -2, label: '< -2R' },
    { min: -2, max: -1, label: '-2R to -1R' },
    { min: -1, max: 0, label: '-1R to 0R' },
    { min: 0, max: 1, label: '0R to 1R' },
    { min: 1, max: 2, label: '1R to 2R' },
    { min: 2, max: 3, label: '2R to 3R' },
    { min: 3, max: Infinity, label: '> 3R' },
  ];

  const bucketData = buckets.map((bucket) => {
    const tradesInBucket = trades.filter(
      (t) => t.rMultiple >= bucket.min && t.rMultiple < bucket.max
    );

    return {
      bucket: bucket.label,
      count: tradesInBucket.length,
      percentage: (tradesInBucket.length / trades.length) * 100,
    };
  });

  return bucketData.filter((b) => b.count > 0);
}

// ============================================================================
// DRAWDOWN PERIODS TABLE
// ============================================================================

export interface DrawdownPeriodTableData {
  startDate: string;
  endDate: string;
  duration: number;
  drawdown: number;
  recovered: boolean;
  recoveryDate?: string;
}

/**
 * Generate drawdown periods table data
 */
export function generateDrawdownPeriodsTable(
  periods: DrawdownPeriod[]
): DrawdownPeriodTableData[] {
  return periods
    .map((period) => ({
      startDate: period.startDate.toISOString().split('T')[0],
      endDate: period.endDate.toISOString().split('T')[0],
      duration: period.duration,
      drawdown: period.drawdown,
      recovered: period.recovery,
      recoveryDate: period.recoveryDate
        ? period.recoveryDate.toISOString().split('T')[0]
        : undefined,
    }))
    .sort((a, b) => b.drawdown - a.drawdown); // Sort by worst drawdown first
}

// ============================================================================
// ROLLING METRICS
// ============================================================================

export interface RollingMetricsData {
  timestamp: number;
  rollingReturn: number; // % over window
  rollingSharpe: number;
  rollingMaxDD: number;
}

/**
 * Generate rolling window metrics (e.g., 30-day rolling Sharpe)
 */
export function generateRollingMetrics(
  equityCurve: PortfolioSnapshot[],
  windowSize: number = 30
): RollingMetricsData[] {
  if (equityCurve.length < windowSize) return [];

  const result: RollingMetricsData[] = [];

  for (let i = windowSize; i < equityCurve.length; i++) {
    const window = equityCurve.slice(i - windowSize, i);

    // Calculate rolling return
    const startValue = window[0].totalValue;
    const endValue = window[window.length - 1].totalValue;
    const rollingReturn = ((endValue - startValue) / startValue) * 100;

    // Calculate rolling Sharpe
    const returns: number[] = [];
    for (let j = 1; j < window.length; j++) {
      const ret = (window[j].totalValue - window[j - 1].totalValue) / window[j - 1].totalValue;
      returns.push(ret);
    }

    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance =
      returns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / returns.length;
    const stdDev = Math.sqrt(variance);
    const rollingSharpe = stdDev === 0 ? 0 : (mean / stdDev) * Math.sqrt(252);

    // Calculate rolling max drawdown
    let peak = window[0].totalValue;
    let maxDD = 0;
    for (const snapshot of window) {
      peak = Math.max(peak, snapshot.totalValue);
      const dd = ((peak - snapshot.totalValue) / peak) * 100;
      maxDD = Math.max(maxDD, dd);
    }

    result.push({
      timestamp: equityCurve[i].timestamp.getTime(),
      rollingReturn,
      rollingSharpe,
      rollingMaxDD: maxDD,
    });
  }

  return result;
}

// ============================================================================
// TRADE TIMING ANALYSIS
// ============================================================================

export interface TradeTimingData {
  hour?: number;
  dayOfWeek?: number;
  dayName?: string;
  count: number;
  avgPnL: number;
  winRate: number;
}

/**
 * Analyze trade performance by time of day or day of week
 */
export function analyzeTradeTimingByDayOfWeek(trades: ClosedPosition[]): TradeTimingData[] {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayData = new Map<number, ClosedPosition[]>();

  for (const trade of trades) {
    const day = new Date(trade.entryTime).getDay();
    if (!dayData.has(day)) {
      dayData.set(day, []);
    }
    dayData.get(day)!.push(trade);
  }

  const result: TradeTimingData[] = [];

  for (const [day, dayTrades] of dayData.entries()) {
    const winners = dayTrades.filter((t) => t.pnl > 0);
    const avgPnL = dayTrades.reduce((sum, t) => sum + t.pnl, 0) / dayTrades.length;
    const winRate = (winners.length / dayTrades.length) * 100;

    result.push({
      dayOfWeek: day,
      dayName: dayNames[day],
      count: dayTrades.length,
      avgPnL,
      winRate,
    });
  }

  return result.sort((a, b) => a.dayOfWeek! - b.dayOfWeek!);
}

// ============================================================================
// COMPREHENSIVE CHART BUNDLE
// ============================================================================

export interface BacktestChartsBundle {
  equityCurve: EquityCurveData[];
  drawdown: DrawdownChartData[];
  tradeDistribution: TradeDistributionData[];
  monthlyHeatmap: MonthlyReturnHeatmapData[];
  winLossAnalysis: WinLossAnalysisData[];
  cumulativePnL: CumulativePnLData[];
  holdingPeriods: HoldingPeriodData[];
  rMultiples: RMultipleDistributionData[];
  drawdownPeriods: DrawdownPeriodTableData[];
  rollingMetrics: RollingMetricsData[];
  tradeTimingByDay: TradeTimingData[];
}

/**
 * Generate all visualization data at once
 */
export function generateAllCharts(result: BacktestResult): BacktestChartsBundle {
  return {
    equityCurve: generateEquityCurveData(result),
    drawdown: generateDrawdownChartData(result),
    tradeDistribution: generateTradeDistributionData(result.trades),
    monthlyHeatmap: generateMonthlyReturnHeatmap(result.monthlyReturns),
    winLossAnalysis: generateWinLossAnalysis(result.trades),
    cumulativePnL: generateCumulativePnLData(result.trades, result.config.startingCapital),
    holdingPeriods: generateHoldingPeriodAnalysis(result.trades),
    rMultiples: generateRMultipleDistribution(result.trades),
    drawdownPeriods: generateDrawdownPeriodsTable(result.drawdownPeriods),
    rollingMetrics: generateRollingMetrics(result.equityCurve),
    tradeTimingByDay: analyzeTradeTimingByDayOfWeek(result.trades),
  };
}

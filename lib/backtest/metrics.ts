/**
 * Performance Metrics Calculator
 * All metrics follow industry-standard formulas
 */

import {
  BacktestResult,
  ClosedPosition,
  PortfolioSnapshot,
  MonthlyReturn,
  DrawdownPeriod,
  PerformanceMetrics,
  TradeDistribution,
} from './types';

// ============================================================================
// RETURN METRICS
// ============================================================================

/**
 * Calculate total return percentage
 */
export function calculateTotalReturn(
  startingCapital: number,
  endingCapital: number
): number {
  return ((endingCapital - startingCapital) / startingCapital) * 100;
}

/**
 * Calculate annualized return (CAGR)
 * Formula: ((Ending / Starting) ^ (365 / Days)) - 1
 */
export function calculateAnnualizedReturn(
  startingCapital: number,
  endingCapital: number,
  days: number
): number {
  if (days === 0) return 0;
  const years = days / 365;
  return (Math.pow(endingCapital / startingCapital, 1 / years) - 1) * 100;
}

// ============================================================================
// RISK METRICS
// ============================================================================

/**
 * Calculate maximum drawdown
 * Formula: (Trough - Peak) / Peak × 100
 */
export function calculateMaxDrawdown(equityCurve: PortfolioSnapshot[]): {
  maxDrawdown: number;
  maxDrawdownDollar: number;
  avgDrawdown: number;
  periods: DrawdownPeriod[];
} {
  if (equityCurve.length === 0) {
    return {
      maxDrawdown: 0,
      maxDrawdownDollar: 0,
      avgDrawdown: 0,
      periods: [],
    };
  }

  let peak = equityCurve[0].totalValue;
  let maxDD = 0;
  let maxDDDollar = 0;
  let peakIndex = 0;
  let troughIndex = 0;
  const drawdownPeriods: DrawdownPeriod[] = [];
  const drawdowns: number[] = [];

  let inDrawdown = false;
  let ddStart: Date | null = null;
  let ddPeak = 0;

  for (let i = 0; i < equityCurve.length; i++) {
    const value = equityCurve[i].totalValue;

    if (value > peak) {
      // New peak - end drawdown if in one
      if (inDrawdown && ddStart) {
        drawdownPeriods.push({
          startDate: ddStart,
          endDate: equityCurve[i].timestamp,
          duration: i - peakIndex,
          drawdown: ((ddPeak - equityCurve[troughIndex].totalValue) / ddPeak) * 100,
          recovery: true,
          recoveryDate: equityCurve[i].timestamp,
        });
        inDrawdown = false;
      }
      peak = value;
      peakIndex = i;
    } else {
      // Potential drawdown
      const dd = ((peak - value) / peak) * 100;
      const ddDollar = peak - value;

      if (dd > 0) {
        drawdowns.push(dd);

        if (!inDrawdown) {
          inDrawdown = true;
          ddStart = equityCurve[peakIndex].timestamp;
          ddPeak = peak;
        }

        if (dd > maxDD) {
          maxDD = dd;
          maxDDDollar = ddDollar;
          troughIndex = i;
        }
      }
    }
  }

  // Handle uncovered drawdown
  if (inDrawdown && ddStart) {
    drawdownPeriods.push({
      startDate: ddStart,
      endDate: equityCurve[equityCurve.length - 1].timestamp,
      duration: equityCurve.length - peakIndex - 1,
      drawdown: ((ddPeak - equityCurve[troughIndex].totalValue) / ddPeak) * 100,
      recovery: false,
    });
  }

  const avgDrawdown =
    drawdowns.length > 0 ? drawdowns.reduce((a, b) => a + b, 0) / drawdowns.length : 0;

  return {
    maxDrawdown: maxDD,
    maxDrawdownDollar: maxDDDollar,
    avgDrawdown,
    periods: drawdownPeriods,
  };
}

/**
 * Calculate Sharpe Ratio
 * Formula: (Mean Return - Risk Free Rate) / Std Dev of Returns
 * Using daily returns, annualized
 */
export function calculateSharpeRatio(
  equityCurve: PortfolioSnapshot[],
  riskFreeRate: number = 0.02 // 2% annual
): number {
  if (equityCurve.length < 2) return 0;

  // Calculate daily returns
  const dailyReturns: number[] = [];
  for (let i = 1; i < equityCurve.length; i++) {
    const prevValue = equityCurve[i - 1].totalValue;
    const currValue = equityCurve[i].totalValue;
    const ret = (currValue - prevValue) / prevValue;
    dailyReturns.push(ret);
  }

  if (dailyReturns.length === 0) return 0;

  // Calculate mean and standard deviation
  const mean = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
  const variance =
    dailyReturns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / dailyReturns.length;
  const stdDev = Math.sqrt(variance);

  if (stdDev === 0) return 0;

  // Annualize (assuming 252 trading days)
  const dailyRiskFreeRate = Math.pow(1 + riskFreeRate, 1 / 252) - 1;
  const sharpe = ((mean - dailyRiskFreeRate) / stdDev) * Math.sqrt(252);

  return sharpe;
}

/**
 * Calculate Sortino Ratio
 * Like Sharpe but only penalizes downside volatility
 * Formula: (Mean Return - Risk Free Rate) / Downside Deviation
 */
export function calculateSortinoRatio(
  equityCurve: PortfolioSnapshot[],
  riskFreeRate: number = 0.02
): number {
  if (equityCurve.length < 2) return 0;

  // Calculate daily returns
  const dailyReturns: number[] = [];
  for (let i = 1; i < equityCurve.length; i++) {
    const prevValue = equityCurve[i - 1].totalValue;
    const currValue = equityCurve[i].totalValue;
    const ret = (currValue - prevValue) / prevValue;
    dailyReturns.push(ret);
  }

  if (dailyReturns.length === 0) return 0;

  const mean = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;

  // Only consider negative returns for downside deviation
  const negativeReturns = dailyReturns.filter((r) => r < 0);
  if (negativeReturns.length === 0) return Infinity; // No downside

  const downsideVariance =
    negativeReturns.reduce((sum, ret) => sum + Math.pow(ret - 0, 2), 0) /
    negativeReturns.length;
  const downsideDev = Math.sqrt(downsideVariance);

  if (downsideDev === 0) return 0;

  const dailyRiskFreeRate = Math.pow(1 + riskFreeRate, 1 / 252) - 1;
  const sortino = ((mean - dailyRiskFreeRate) / downsideDev) * Math.sqrt(252);

  return sortino;
}

/**
 * Calculate Calmar Ratio
 * Formula: Annualized Return / Max Drawdown
 */
export function calculateCalmarRatio(annualizedReturn: number, maxDrawdown: number): number {
  if (maxDrawdown === 0) return Infinity;
  return annualizedReturn / maxDrawdown;
}

// ============================================================================
// TRADE STATISTICS
// ============================================================================

/**
 * Calculate win rate
 */
export function calculateWinRate(trades: ClosedPosition[]): number {
  if (trades.length === 0) return 0;
  const winners = trades.filter((t) => t.pnl > 0).length;
  return (winners / trades.length) * 100;
}

/**
 * Calculate profit factor
 * Formula: Gross Profit / Gross Loss
 */
export function calculateProfitFactor(trades: ClosedPosition[]): number {
  const grossProfit = trades.filter((t) => t.pnl > 0).reduce((sum, t) => sum + t.pnl, 0);
  const grossLoss = Math.abs(trades.filter((t) => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0));

  if (grossLoss === 0) return Infinity;
  return grossProfit / grossLoss;
}

/**
 * Calculate average R-multiple
 * R = Initial Risk (entry - stop loss)
 * R-multiple = Actual P&L / R
 */
export function calculateAvgRMultiple(trades: ClosedPosition[]): number {
  if (trades.length === 0) return 0;

  const rMultiples = trades
    .map((t) => {
      if (t.signal.stopLoss && t.signal.entryPrice) {
        const initialRisk = Math.abs(t.signal.entryPrice - t.signal.stopLoss);
        if (initialRisk > 0) {
          return t.pnl / (initialRisk * t.quantity);
        }
      }
      return 0;
    })
    .filter((r) => r !== 0);

  if (rMultiples.length === 0) return 0;
  return rMultiples.reduce((a, b) => a + b, 0) / rMultiples.length;
}

/**
 * Calculate trade expectancy
 * Formula: (Win Rate × Avg Win) - (Loss Rate × Avg Loss)
 */
export function calculateExpectancy(trades: ClosedPosition[]): number {
  if (trades.length === 0) return 0;

  const winners = trades.filter((t) => t.pnl > 0);
  const losers = trades.filter((t) => t.pnl < 0);

  const winRate = winners.length / trades.length;
  const lossRate = losers.length / trades.length;

  const avgWin = winners.length > 0 ? winners.reduce((sum, t) => sum + t.pnl, 0) / winners.length : 0;
  const avgLoss = losers.length > 0 ? Math.abs(losers.reduce((sum, t) => sum + t.pnl, 0) / losers.length) : 0;

  return winRate * avgWin - lossRate * avgLoss;
}

// ============================================================================
// DISTRIBUTION ANALYSIS
// ============================================================================

/**
 * Analyze trade P&L distribution
 */
export function analyzeTradeDistribution(trades: ClosedPosition[]): TradeDistribution {
  if (trades.length === 0) {
    return {
      pnlBuckets: [],
      winLossRatio: 0,
      expectancy: 0,
      stdDev: 0,
    };
  }

  const pnls = trades.map((t) => t.pnl);
  const mean = pnls.reduce((a, b) => a + b, 0) / pnls.length;
  const variance = pnls.reduce((sum, pnl) => sum + Math.pow(pnl - mean, 2), 0) / pnls.length;
  const stdDev = Math.sqrt(variance);

  // Create buckets
  const min = Math.min(...pnls);
  const max = Math.max(...pnls);
  const bucketCount = 20;
  const bucketSize = (max - min) / bucketCount;

  const buckets = Array.from({ length: bucketCount }, (_, i) => ({
    min: min + i * bucketSize,
    max: min + (i + 1) * bucketSize,
    count: 0,
  }));

  for (const pnl of pnls) {
    const bucketIndex = Math.min(Math.floor((pnl - min) / bucketSize), bucketCount - 1);
    buckets[bucketIndex].count++;
  }

  const winners = trades.filter((t) => t.pnl > 0);
  const losers = trades.filter((t) => t.pnl < 0);

  const totalWin = winners.reduce((sum, t) => sum + t.pnl, 0);
  const totalLoss = Math.abs(losers.reduce((sum, t) => sum + t.pnl, 0));
  const winLossRatio = totalLoss === 0 ? Infinity : totalWin / totalLoss;

  return {
    pnlBuckets: buckets,
    winLossRatio,
    expectancy: mean,
    stdDev,
  };
}

// ============================================================================
// MONTHLY RETURNS
// ============================================================================

/**
 * Calculate monthly returns breakdown
 */
export function calculateMonthlyReturns(equityCurve: PortfolioSnapshot[]): MonthlyReturn[] {
  if (equityCurve.length === 0) return [];

  const monthlyData = new Map<string, { start: number; end: number; trades: number }>();

  for (const snapshot of equityCurve) {
    const date = new Date(snapshot.timestamp);
    const key = `${date.getFullYear()}-${date.getMonth()}`;

    if (!monthlyData.has(key)) {
      monthlyData.set(key, {
        start: snapshot.totalValue,
        end: snapshot.totalValue,
        trades: 0,
      });
    } else {
      const data = monthlyData.get(key)!;
      data.end = snapshot.totalValue;
    }
  }

  const results: MonthlyReturn[] = [];

  for (const [key, data] of monthlyData.entries()) {
    const [year, month] = key.split('-').map(Number);
    const returnPct = ((data.end - data.start) / data.start) * 100;

    results.push({
      year,
      month,
      return: returnPct,
      trades: data.trades,
    });
  }

  return results.sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.month - b.month;
  });
}

// ============================================================================
// COMPREHENSIVE METRICS
// ============================================================================

/**
 * Calculate all performance metrics
 */
export function calculatePerformanceMetrics(
  trades: ClosedPosition[],
  equityCurve: PortfolioSnapshot[],
  startingCapital: number,
  tradingDays: number
): PerformanceMetrics {
  const endingCapital = equityCurve.length > 0 ? equityCurve[equityCurve.length - 1].totalValue : startingCapital;

  const totalReturn = calculateTotalReturn(startingCapital, endingCapital);
  const { maxDrawdown } = calculateMaxDrawdown(equityCurve);
  const sharpeRatio = calculateSharpeRatio(equityCurve);
  const winRate = calculateWinRate(trades);
  const profitFactor = calculateProfitFactor(trades);

  return {
    totalReturn,
    sharpeRatio,
    maxDrawdown,
    winRate,
    profitFactor,
    totalTrades: trades.length,
  };
}

// ============================================================================
// TRADE STATISTICS
// ============================================================================

export interface TradeStatistics {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  largestWin: number;
  largestLoss: number;
  avgHoldingPeriod: number;
  avgWinningHoldingPeriod: number;
  avgLosingHoldingPeriod: number;
  profitFactor: number;
  avgRMultiple: number;
  expectancy: number;
}

export function calculateTradeStatistics(trades: ClosedPosition[]): TradeStatistics {
  const winners = trades.filter((t) => t.pnl > 0);
  const losers = trades.filter((t) => t.pnl < 0);

  const avgWin = winners.length > 0 ? winners.reduce((sum, t) => sum + t.pnl, 0) / winners.length : 0;
  const avgLoss = losers.length > 0 ? losers.reduce((sum, t) => sum + t.pnl, 0) / losers.length : 0;

  const largestWin = winners.length > 0 ? Math.max(...winners.map((t) => t.pnl)) : 0;
  const largestLoss = losers.length > 0 ? Math.min(...losers.map((t) => t.pnl)) : 0;

  const avgHoldingPeriod = trades.length > 0 ? trades.reduce((sum, t) => sum + t.holdingPeriod, 0) / trades.length : 0;
  const avgWinningHoldingPeriod = winners.length > 0 ? winners.reduce((sum, t) => sum + t.holdingPeriod, 0) / winners.length : 0;
  const avgLosingHoldingPeriod = losers.length > 0 ? losers.reduce((sum, t) => sum + t.holdingPeriod, 0) / losers.length : 0;

  return {
    totalTrades: trades.length,
    winningTrades: winners.length,
    losingTrades: losers.length,
    winRate: calculateWinRate(trades),
    avgWin,
    avgLoss,
    largestWin,
    largestLoss,
    avgHoldingPeriod,
    avgWinningHoldingPeriod,
    avgLosingHoldingPeriod,
    profitFactor: calculateProfitFactor(trades),
    avgRMultiple: calculateAvgRMultiple(trades),
    expectancy: calculateExpectancy(trades),
  };
}

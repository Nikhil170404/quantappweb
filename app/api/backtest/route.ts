/**
 * POST /api/backtest
 *
 * Backtest a trading strategy on historical data
 *
 * Rate limit: 5 req/min
 * Cache: 1 hour (by strategy hash)
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withMiddleware, validateRequest } from '@/lib/api/middleware';
import type { OHLCV } from '@/lib/indicators/types';
import crypto from 'crypto';

// ============================================================================
// Request Schema
// ============================================================================

const BacktestRequestSchema = z.object({
  symbols: z.array(z.string()).min(1).max(10),
  startDate: z.string(), // ISO date
  endDate: z.string(), // ISO date
  initialCapital: z.number().min(1000).optional().default(100000),
  strategy: z.object({
    weights: z.object({
      meanReversion: z.number().min(0).max(1).optional(),
      momentum: z.number().min(0).max(1).optional(),
      rsi: z.number().min(0).max(1).optional(),
      macd: z.number().min(0).max(1).optional(),
      vwap: z.number().min(0).max(1).optional(),
      orderFlow: z.number().min(0).max(1).optional(),
      volumeProfile: z.number().min(0).max(1).optional(),
      sentimentDarkPool: z.number().min(0).max(1).optional(),
    }).optional(),
    minConfidence: z.number().min(0).max(100).optional().default(60),
    riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional().default('MEDIUM'),
  }),
});

type BacktestRequest = z.infer<typeof BacktestRequestSchema>;

// ============================================================================
// Response Type
// ============================================================================

interface Trade {
  symbol: string;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  pnl: number;
  pnlPercent: number;
  signal: string;
  confidence: number;
}

interface BacktestResponse {
  summary: {
    initialCapital: number;
    finalCapital: number;
    totalReturn: number;
    totalReturnPercent: number;
    totalTrades: number;
    winningTrades: number;
    losingTrades: number;
    winRate: number;
    avgWin: number;
    avgLoss: number;
    profitFactor: number;
    sharpeRatio: number;
    maxDrawdown: number;
    maxDrawdownPercent: number;
  };
  trades: Trade[];
  equityCurve: Array<{
    date: string;
    equity: number;
    drawdown: number;
  }>;
  meta: {
    symbols: string[];
    period: {
      from: string;
      to: string;
      days: number;
    };
    strategyHash: string;
    executionTime: number;
  };
}

// ============================================================================
// Mock Backtest Engine
// ============================================================================

function generateHistoricalData(
  _symbol: string,
  days: number
): OHLCV[] {
  const candles: OHLCV[] = [];
  let price = 2000 + Math.random() * 2000;

  for (let i = 0; i < days; i++) {
    const volatility = 0.02;
    const trend = Math.sin(i / 20) * 0.005; // Cyclical trend
    const change = (Math.random() - 0.5) * volatility + trend;
    const close = price * (1 + change);

    candles.push({
      timestamp: new Date(Date.now() - (days - i) * 24 * 60 * 60 * 1000),
      open: price,
      high: Math.max(price, close) * (1 + Math.random() * 0.01),
      low: Math.min(price, close) * (1 - Math.random() * 0.01),
      close,
      volume: 1000000 * (0.8 + Math.random() * 0.4),
    });

    price = close;
  }

  return candles;
}

function simulateBacktest(
  symbols: string[],
  startDate: Date,
  endDate: Date,
  initialCapital: number,
  strategyConfig: BacktestRequest['strategy']
): BacktestResponse {
  const { minConfidence = 60 } = strategyConfig;
  const days = Math.floor((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const trades: Trade[] = [];
  let capital = initialCapital;
  const equityCurve: Array<{ date: string; equity: number; drawdown: number }> = [];
  let peakCapital = initialCapital;

  // Simulate trades for each symbol
  for (const symbol of symbols) {
    const historicalData = generateHistoricalData(symbol, days);

    // Generate signals at random intervals
    for (let i = 60; i < historicalData.length; i += Math.floor(Math.random() * 10 + 5)) {
      const candles = historicalData.slice(0, i);
      const confidence = 50 + Math.random() * 40;

      if (confidence >= minConfidence) {
        const entryPrice = candles[candles.length - 1].close;
        const holdDays = Math.floor(Math.random() * 10 + 3);
        const exitIndex = Math.min(i + holdDays, historicalData.length - 1);
        const exitPrice = historicalData[exitIndex].close;

        const positionSize = capital * 0.1; // 10% of capital per trade
        const quantity = Math.floor(positionSize / entryPrice);
        const pnl = quantity * (exitPrice - entryPrice);
        const pnlPercent = ((exitPrice - entryPrice) / entryPrice) * 100;

        capital += pnl;
        peakCapital = Math.max(peakCapital, capital);

        trades.push({
          symbol,
          entryDate: candles[candles.length - 1].timestamp.toString(),
          exitDate: historicalData[exitIndex].timestamp.toString(),
          entryPrice,
          exitPrice,
          quantity,
          pnl,
          pnlPercent,
          signal: pnl > 0 ? 'BUY' : 'SELL',
          confidence,
        });
      }
    }
  }

  // Calculate equity curve
  let runningCapital = initialCapital;
  let runningPeak = initialCapital;

  for (const trade of trades) {
    runningCapital += trade.pnl;
    runningPeak = Math.max(runningPeak, runningCapital);
    const drawdown = runningPeak - runningCapital;

    equityCurve.push({
      date: trade.exitDate,
      equity: runningCapital,
      drawdown,
    });
  }

  // Calculate metrics
  const winningTrades = trades.filter((t) => t.pnl > 0).length;
  const losingTrades = trades.filter((t) => t.pnl < 0).length;
  const avgWin = winningTrades > 0
    ? trades.filter((t) => t.pnl > 0).reduce((sum, t) => sum + t.pnl, 0) / winningTrades
    : 0;
  const avgLoss = losingTrades > 0
    ? Math.abs(trades.filter((t) => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0) / losingTrades)
    : 0;
  const totalGain = trades.filter((t) => t.pnl > 0).reduce((sum, t) => sum + t.pnl, 0);
  const totalLoss = Math.abs(trades.filter((t) => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0));
  const profitFactor = totalLoss > 0 ? totalGain / totalLoss : 0;

  const maxDrawdown = equityCurve.length > 0
    ? Math.max(...equityCurve.map((e) => e.drawdown))
    : 0;

  // Simple Sharpe ratio calculation
  const returns = trades.map((t) => t.pnlPercent);
  const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length || 0;
  const stdDev = Math.sqrt(
    returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / returns.length
  ) || 1;
  const sharpeRatio = avgReturn / stdDev;

  const strategyHash = crypto
    .createHash('md5')
    .update(JSON.stringify(strategyConfig))
    .digest('hex')
    .substring(0, 8);

  return {
    summary: {
      initialCapital,
      finalCapital: capital,
      totalReturn: capital - initialCapital,
      totalReturnPercent: ((capital - initialCapital) / initialCapital) * 100,
      totalTrades: trades.length,
      winningTrades,
      losingTrades,
      winRate: (winningTrades / trades.length) * 100 || 0,
      avgWin,
      avgLoss,
      profitFactor,
      sharpeRatio,
      maxDrawdown,
      maxDrawdownPercent: (maxDrawdown / peakCapital) * 100,
    },
    trades,
    equityCurve,
    meta: {
      symbols,
      period: {
        from: startDate.toISOString(),
        to: endDate.toISOString(),
        days,
      },
      strategyHash,
      executionTime: 0,
    },
  };
}

// ============================================================================
// Handler
// ============================================================================

async function runBacktest(
  request: NextRequest,
  _requestId: string
): Promise<BacktestResponse> {
  const startTime = Date.now();

  // Validate request
  const validation = await validateRequest(request, BacktestRequestSchema);
  if (!validation.success) {
    throw validation.error;
  }

  const { symbols, startDate, endDate, initialCapital = 100000, strategy } = validation.data;

  // Ensure strategy has defaults
  const strategyWithDefaults = {
    ...strategy,
    minConfidence: strategy.minConfidence ?? 60,
    riskLevel: strategy.riskLevel ?? 'MEDIUM' as const,
  };

  // Run backtest
  const result = simulateBacktest(
    symbols,
    new Date(startDate),
    new Date(endDate),
    initialCapital,
    strategyWithDefaults
  );

  result.meta.executionTime = Date.now() - startTime;

  return result;
}

// ============================================================================
// Route Handler
// ============================================================================

export async function POST(request: NextRequest): Promise<NextResponse> {
  return withMiddleware(request, runBacktest, {
    rateLimit: 'veryLow', // 5 req/min
    cache: {
      ttl: 3600, // 1 hour
      keyParams: ['symbols', 'startDate', 'endDate', 'strategy'],
    },
    cors: true,
  });
}

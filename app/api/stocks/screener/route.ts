/**
 * POST /api/stocks/screener
 *
 * Screen stocks based on signals, risk level, and confidence
 *
 * Rate limit: 20 req/min
 * Cache: 1 minute
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withMiddleware, validateRequest } from '@/lib/api/middleware';
import { generateBatchSignals, filterSignals, sortSignalsByConfidence } from '@/lib/strategies';
import type { SignalGeneratorInput } from '@/lib/strategies/types';
import type { OHLCV } from '@/lib/indicators/types';

// ============================================================================
// Request Schema
// ============================================================================

const ScreenerRequestSchema = z.object({
  riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  signalType: z.enum(['BUY', 'SELL']).optional(),
  minConfidence: z.number().min(0).max(100).optional().default(50),
  maxResults: z.number().min(1).max(100).optional().default(20),
  sortBy: z.enum(['confidence', 'riskReward', 'riskScore']).optional().default('confidence'),
});

type ScreenerRequest = z.infer<typeof ScreenerRequestSchema>;

// ============================================================================
// Response Type
// ============================================================================

interface ScreenerResult {
  symbol: string;
  signal: string;
  confidence: number;
  entryPrice: number;
  targetPrice: number;
  stopLoss: number;
  riskReward: number;
  riskLevel: string;
  riskScore: number;
  sentiment: number;
  potentialReturn: number;
  reasoning: string[];
}

interface ScreenerResponse {
  results: ScreenerResult[];
  meta: {
    totalScanned: number;
    totalMatched: number;
    criteria: ScreenerRequest;
    timestamp: string;
  };
}

// ============================================================================
// Mock Stock Universe
// ============================================================================

const STOCK_UNIVERSE = [
  'RELIANCE', 'TCS', 'INFY', 'HDFC', 'ICICI',
  'SBIN', 'BHARTI', 'ITC', 'HCLT', 'WIPRO',
  'ASIANPAINT', 'MARUTI', 'LT', 'TITAN', 'BAJFINANCE',
];

async function fetchOHLCVData(_symbol: string): Promise<OHLCV[]> {
  const candles: OHLCV[] = [];
  let price = 1000 + Math.random() * 3000;

  // Generate trend bias
  const trendBias = Math.random() * 0.01 - 0.005;

  for (let i = 0; i < 60; i++) {
    const change = (Math.random() - 0.5) * 0.02 + trendBias;
    const close = price * (1 + change);

    candles.push({
      timestamp: new Date(Date.now() - (60 - i) * 60 * 60 * 1000),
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

// ============================================================================
// Handler
// ============================================================================

async function screenStocks(
  request: NextRequest,
  _requestId: string
): Promise<ScreenerResponse> {
  // Validate request
  const validation = await validateRequest(request, ScreenerRequestSchema);
  if (!validation.success) {
    throw validation.error;
  }

  const {
    minConfidence = 50,
    maxResults = 20,
    sortBy = 'confidence' as const,
    ...restCriteria
  } = validation.data;

  const criteria = { minConfidence, maxResults, sortBy, ...restCriteria };

  // Fetch data for all stocks in universe
  const signalInputs: SignalGeneratorInput[] = await Promise.all(
    STOCK_UNIVERSE.map(async (symbol) => {
      const candles = await fetchOHLCVData(symbol);
      const currentCandle = candles[candles.length - 1];

      return {
        marketData: {
          symbol,
          candles,
          currentPrice: currentCandle.close,
          currentVolume: currentCandle.volume,
          timeframe: '1HOUR' as const,
        },
        sentiment: {
          symbol,
          score: Math.random() * 2 - 1, // -1 to +1
          confidence: 70 + Math.random() * 20,
          timestamp: new Date(),
        },
      };
    })
  );

  // Generate signals for all stocks
  let signals = await generateBatchSignals(signalInputs);

  // Filter by criteria
  if (criteria.riskLevel) {
    signals = filterSignals(signals, 0, criteria.riskLevel);
  }

  if (criteria.signalType) {
    signals = signals.filter((s) => {
      if (criteria.signalType === 'BUY') {
        return s.type === 'BUY' || s.type === 'STRONG_BUY';
      } else {
        return s.type === 'SELL' || s.type === 'STRONG_SELL';
      }
    });
  }

  if (criteria.minConfidence !== undefined) {
    signals = signals.filter((s) => s.confidence >= criteria.minConfidence!);
  }

  // Sort by criteria
  if (criteria.sortBy === 'confidence') {
    signals = sortSignalsByConfidence(signals);
  } else if (criteria.sortBy === 'riskReward') {
    signals.sort((a, b) => b.riskReward - a.riskReward);
  } else if (criteria.sortBy === 'riskScore') {
    signals.sort((a, b) => a.riskScore - b.riskScore);
  }

  // Limit results
  signals = signals.slice(0, criteria.maxResults);

  // Format results
  const results: ScreenerResult[] = signals.map((signal) => {
    const potentialReturn = ((signal.targetPrice - signal.entryPrice) / signal.entryPrice) * 100;

    return {
      symbol: signal.symbol,
      signal: signal.type,
      confidence: signal.confidence,
      entryPrice: signal.entryPrice,
      targetPrice: signal.targetPrice,
      stopLoss: signal.stopLoss,
      riskReward: signal.riskReward,
      riskLevel: signal.riskLevel,
      riskScore: signal.riskScore,
      sentiment: signal.sentiment,
      potentialReturn,
      reasoning: signal.reasoning,
    };
  });

  return {
    results,
    meta: {
      totalScanned: STOCK_UNIVERSE.length,
      totalMatched: results.length,
      criteria,
      timestamp: new Date().toISOString(),
    },
  };
}

// ============================================================================
// Route Handler
// ============================================================================

export async function POST(request: NextRequest): Promise<NextResponse> {
  return withMiddleware(request, screenStocks, {
    rateLimit: 'low', // 20 req/min
    cache: {
      ttl: 60, // 1 minute
      keyParams: ['riskLevel', 'signalType', 'minConfidence', 'sortBy'],
    },
    cors: true,
  });
}

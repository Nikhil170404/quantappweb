/**
 * GET /api/stocks/[symbol]/signals
 *
 * Get buy/sell trading signals for a single symbol
 *
 * Rate limit: 50 req/min
 * Cache: 1 minute
 */

import { NextRequest, NextResponse } from 'next/server';
import { withMiddleware } from '@/lib/api/middleware';
import { generateTradingSignal, explainSignal } from '@/lib/strategies';
import type { OHLCV } from '@/lib/indicators/types';

// ============================================================================
// Response Type
// ============================================================================

interface SignalsResponse {
  symbol: string;
  signal: {
    type: string;
    confidence: number;
    entryPrice: number;
    targetPrice: number;
    stopLoss: number;
    riskReward: number;
    riskLevel: string;
    timeframe: string;
  };
  strategies: Array<{
    name: string;
    signal: string;
    weight: number;
    contribution: number;
    reasoning: string;
  }>;
  reasoning: string[];
  explanation: string;
  timestamp: string;
}

// ============================================================================
// Mock Data Fetcher
// ============================================================================

async function fetchOHLCVData(symbol: string): Promise<OHLCV[]> {
  // Mock data - replace with Upstox API
  const candles: OHLCV[] = [];
  let price = 2500;

  for (let i = 0; i < 60; i++) {
    const change = (Math.random() - 0.5) * 0.02;
    const close = price * (1 + change);

    candles.push({
      timestamp: new Date(Date.now() - (60 - i) * 60 * 60 * 1000),
      open: price,
      high: Math.max(price, close) * 1.005,
      low: Math.min(price, close) * 0.995,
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

async function getSignals(
  request: NextRequest,
  requestId: string,
  params: { symbol: string }
): Promise<SignalsResponse> {
  const { symbol } = params;

  // Fetch OHLCV data
  const candles = await fetchOHLCVData(symbol);
  const currentCandle = candles[candles.length - 1];

  // Generate trading signal
  const tradingSignal = await generateTradingSignal({
    marketData: {
      symbol,
      candles,
      currentPrice: currentCandle.close,
      currentVolume: currentCandle.volume,
      timeframe: '1HOUR',
    },
    sentiment: {
      symbol,
      score: 0.5 + Math.random() * 0.5, // Mock sentiment
      confidence: 80,
      timestamp: new Date(),
    },
  });

  // Generate explanation
  const explanation = explainSignal(tradingSignal);

  return {
    symbol,
    signal: {
      type: tradingSignal.type,
      confidence: tradingSignal.confidence,
      entryPrice: tradingSignal.entryPrice,
      targetPrice: tradingSignal.targetPrice,
      stopLoss: tradingSignal.stopLoss,
      riskReward: tradingSignal.riskReward,
      riskLevel: tradingSignal.riskLevel,
      timeframe: tradingSignal.timeframe,
    },
    strategies: tradingSignal.strategies,
    reasoning: tradingSignal.reasoning,
    explanation,
    timestamp: tradingSignal.timestamp.toISOString(),
  };
}

// ============================================================================
// Route Handler
// ============================================================================

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
): Promise<NextResponse> {
  const resolvedParams = await params;
  return withMiddleware(
    request,
    (req, reqId) => getSignals(req, reqId, resolvedParams),
    {
      rateLimit: 'medium', // 50 req/min
      cache: {
        ttl: 60, // 1 minute
        keyParams: ['symbol'],
      },
      cors: true,
    }
  );
}

/**
 * GET /api/stocks/[symbol]/chart-data
 *
 * Get OHLCV data for TradingView charts
 *
 * Rate limit: 50 req/min
 * Cache: 5 minutes
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withMiddleware, validateQueryParams } from '@/lib/api/middleware';
import type { OHLCV } from '@/lib/indicators/types';

// ============================================================================
// Query Params Schema
// ============================================================================

const ChartDataQuerySchema = z.object({
  interval: z.enum(['1min', '5min', '15min', '1hour', '1day']).default('1hour'),
  from: z.string().optional(), // ISO date string
  to: z.string().optional(), // ISO date string
  limit: z.string().transform(Number).pipe(z.number().min(1).max(1000)).default('100'),
});

// ============================================================================
// Response Type
// ============================================================================

interface ChartDataResponse {
  symbol: string;
  interval: string;
  candles: Array<{
    timestamp: number; // Unix timestamp in ms
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>;
  meta: {
    count: number;
    from: string;
    to: string;
  };
}

// ============================================================================
// Mock Data Generator
// ============================================================================

function generateChartData(
  symbol: string,
  interval: string,
  limit: number
): OHLCV[] {
  const candles: OHLCV[] = [];
  let price = 2000 + Math.random() * 2000;

  // Determine time increment based on interval
  const timeIncrement = {
    '1min': 60 * 1000,
    '5min': 5 * 60 * 1000,
    '15min': 15 * 60 * 1000,
    '1hour': 60 * 60 * 1000,
    '1day': 24 * 60 * 60 * 1000,
  }[interval] || 60 * 60 * 1000;

  for (let i = 0; i < limit; i++) {
    const volatility = 0.015;
    const change = (Math.random() - 0.5) * volatility;
    const open = price;
    const close = price * (1 + change);
    const high = Math.max(open, close) * (1 + Math.random() * 0.005);
    const low = Math.min(open, close) * (1 - Math.random() * 0.005);

    candles.push({
      timestamp: new Date(Date.now() - (limit - i) * timeIncrement),
      open,
      high,
      low,
      close,
      volume: 500000 * (0.8 + Math.random() * 0.4),
    });

    price = close;
  }

  return candles;
}

// ============================================================================
// Handler
// ============================================================================

async function getChartData(
  request: NextRequest,
  requestId: string,
  params: { symbol: string }
): Promise<ChartDataResponse> {
  const { symbol } = params;
  const searchParams = request.nextUrl.searchParams;

  // Validate query params
  const validation = validateQueryParams(searchParams, ChartDataQuerySchema);
  if (!validation.success) {
    throw validation.error;
  }

  const { interval, limit } = validation.data;

  // TODO: Replace with actual Upstox API call
  // const upstoxClient = new UpstoxClient();
  // const historicalData = await upstoxClient.getHistoricalData({
  //   instrumentKey: symbol,
  //   interval,
  //   from: fromDate,
  //   to: toDate,
  // });

  const candles = generateChartData(symbol, interval, Number(limit));

  // Format for TradingView
  const formattedCandles = candles.map((c) => ({
    timestamp: new Date(c.timestamp).getTime(),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
  }));

  return {
    symbol,
    interval,
    candles: formattedCandles,
    meta: {
      count: formattedCandles.length,
      from: candles[0].timestamp.toString(),
      to: candles[candles.length - 1].timestamp.toString(),
    },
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
    (req, reqId) => getChartData(req, reqId, resolvedParams),
    {
      rateLimit: 'medium', // 50 req/min
      cache: {
        ttl: 300, // 5 minutes
        keyParams: ['symbol', 'interval', 'limit'],
      },
      cors: true,
    }
  );
}

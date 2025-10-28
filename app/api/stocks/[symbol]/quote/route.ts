/**
 * GET /api/stocks/[symbol]/quote
 *
 * Get live price quote for a single symbol
 *
 * Rate limit: 100 req/min
 * Cache: 15 seconds
 */

import { NextRequest, NextResponse } from 'next/server';
import { withMiddleware } from '@/lib/api/middleware';

// ============================================================================
// Response Type
// ============================================================================

interface QuoteResponse {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  change: number;
  changePercent: number;
  volume: number;
  avgVolume: number;
  marketCap: number;
  timestamp: string;
}

// ============================================================================
// Handler
// ============================================================================

async function getQuote(
  request: NextRequest,
  requestId: string,
  params: { symbol: string }
): Promise<QuoteResponse> {
  const { symbol } = params;

  // TODO: Replace with actual Upstox API call
  // const upstoxClient = new UpstoxClient();
  // const quote = await upstoxClient.getMarketQuote(symbol);

  // Mock quote data
  const price = 2500 + Math.random() * 100;
  const previousClose = 2480;
  const change = price - previousClose;

  return {
    symbol,
    price,
    open: previousClose + Math.random() * 20,
    high: price * 1.02,
    low: price * 0.98,
    previousClose,
    change,
    changePercent: (change / previousClose) * 100,
    volume: 5000000 + Math.random() * 1000000,
    avgVolume: 4500000,
    marketCap: price * 100000000,
    timestamp: new Date().toISOString(),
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
    (req, reqId) => getQuote(req, reqId, resolvedParams),
    {
      rateLimit: 'high', // 100 req/min
      cache: {
        ttl: 15, // 15 seconds
        keyParams: ['symbol'],
      },
      cors: true,
    }
  );
}

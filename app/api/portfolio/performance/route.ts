/**
 * GET /api/portfolio/performance
 *
 * Get portfolio performance metrics and holdings
 *
 * Rate limit: 20 req/min
 * Cache: 5 minutes
 */

import { NextRequest, NextResponse } from 'next/server';
import { withMiddleware } from '@/lib/api/middleware';

// ============================================================================
// Response Type
// ============================================================================

interface Holding {
  symbol: string;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  marketValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
  allocation: number; // Percentage of portfolio
  dayChange: number;
  dayChangePercent: number;
}

interface PerformanceMetrics {
  totalValue: number;
  totalCost: number;
  totalPnL: number;
  totalPnLPercent: number;
  todayPnL: number;
  todayPnLPercent: number;
  cash: number;
  invested: number;
  allocation: {
    stocks: number;
    cash: number;
  };
}

interface PortfolioPerformance {
  holdings: Holding[];
  metrics: PerformanceMetrics;
  performance: {
    day: number;
    week: number;
    month: number;
    year: number;
    all: number;
  };
  topGainers: Holding[];
  topLosers: Holding[];
  riskMetrics: {
    beta: number;
    sharpeRatio: number;
    volatility: number;
    maxDrawdown: number;
  };
  timestamp: string;
}

// ============================================================================
// Mock Portfolio Data
// ============================================================================

function generateMockPortfolio(): PortfolioPerformance {
  // Mock holdings
  const holdings: Holding[] = [
    {
      symbol: 'RELIANCE',
      quantity: 10,
      avgCost: 2400,
      currentPrice: 2500,
      marketValue: 25000,
      unrealizedPnL: 1000,
      unrealizedPnLPercent: 4.17,
      allocation: 25,
      dayChange: 50,
      dayChangePercent: 2.0,
    },
    {
      symbol: 'TCS',
      quantity: 15,
      avgCost: 3200,
      currentPrice: 3400,
      marketValue: 51000,
      unrealizedPnL: 3000,
      unrealizedPnLPercent: 6.25,
      allocation: 51,
      dayChange: 150,
      dayChangePercent: 3.0,
    },
    {
      symbol: 'INFY',
      quantity: 20,
      avgCost: 1500,
      currentPrice: 1450,
      marketValue: 29000,
      unrealizedPnL: -1000,
      unrealizedPnLPercent: -3.33,
      allocation: 29,
      dayChange: -50,
      dayChangePercent: -1.7,
    },
  ];

  // Calculate totals
  const totalValue = holdings.reduce((sum, h) => sum + h.marketValue, 0);
  const totalCost = holdings.reduce((sum, h) => sum + h.avgCost * h.quantity, 0);
  const totalPnL = totalValue - totalCost;
  const todayPnL = holdings.reduce((sum, h) => sum + h.dayChange * h.quantity, 0);
  const cash = 5000;

  // Sort for top gainers/losers
  const topGainers = [...holdings]
    .sort((a, b) => b.unrealizedPnLPercent - a.unrealizedPnLPercent)
    .slice(0, 3);
  const topLosers = [...holdings]
    .sort((a, b) => a.unrealizedPnLPercent - b.unrealizedPnLPercent)
    .slice(0, 3);

  return {
    holdings,
    metrics: {
      totalValue: totalValue + cash,
      totalCost,
      totalPnL,
      totalPnLPercent: (totalPnL / totalCost) * 100,
      todayPnL,
      todayPnLPercent: (todayPnL / totalValue) * 100,
      cash,
      invested: totalValue,
      allocation: {
        stocks: (totalValue / (totalValue + cash)) * 100,
        cash: (cash / (totalValue + cash)) * 100,
      },
    },
    performance: {
      day: 1.5,
      week: 3.2,
      month: 5.8,
      year: 15.4,
      all: 22.1,
    },
    topGainers,
    topLosers,
    riskMetrics: {
      beta: 1.15,
      sharpeRatio: 1.8,
      volatility: 18.5,
      maxDrawdown: -12.3,
    },
    timestamp: new Date().toISOString(),
  };
}

// ============================================================================
// Handler
// ============================================================================

async function getPortfolioPerformance(
  request: NextRequest,
  requestId: string
): Promise<PortfolioPerformance> {
  // TODO: Replace with actual portfolio data from database
  // const userId = await getUserFromSession(request);
  // const portfolio = await db.portfolios.findOne({ userId });
  // const holdings = await fetchCurrentPrices(portfolio.holdings);
  // const metrics = calculateMetrics(holdings);

  return generateMockPortfolio();
}

// ============================================================================
// Route Handler
// ============================================================================

export async function GET(request: NextRequest): Promise<NextResponse> {
  return withMiddleware(request, getPortfolioPerformance, {
    rateLimit: 'low', // 20 req/min
    cache: {
      ttl: 300, // 5 minutes
    },
    cors: true,
    auth: false, // Set to true when authentication is implemented
  });
}

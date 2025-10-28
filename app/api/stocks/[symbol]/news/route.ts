/**
 * GET /api/stocks/[symbol]/news
 *
 * Get news articles with sentiment analysis
 *
 * Rate limit: 30 req/min
 * Cache: 30 minutes
 */

import { NextRequest, NextResponse } from 'next/server';
import { withMiddleware } from '@/lib/api/middleware';

// ============================================================================
// Response Type
// ============================================================================

interface NewsArticle {
  id: string;
  title: string;
  description: string;
  source: string;
  url: string;
  publishedAt: string;
  sentiment: {
    score: number; // -1 to +1
    label: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
    confidence: number;
  };
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  keywords: string[];
}

interface NewsResponse {
  symbol: string;
  articles: NewsArticle[];
  summary: {
    totalArticles: number;
    avgSentiment: number;
    bullishCount: number;
    bearishCount: number;
    neutralCount: number;
    highImpactCount: number;
  };
  timestamp: string;
}

// ============================================================================
// Handler
// ============================================================================

async function getNews(
  request: NextRequest,
  requestId: string,
  params: { symbol: string }
): Promise<NewsResponse> {
  const { symbol } = params;

  // TODO: Replace with actual news API + Gemini sentiment
  // const newsArticles = await newsAggregator.fetch(symbol);
  // const sentimentResults = await geminiAnalyzer.analyzeBatch(newsArticles);

  // Mock news data
  const articles: NewsArticle[] = [
    {
      id: '1',
      title: `${symbol} Reports Strong Q4 Earnings, Beats Estimates`,
      description: 'Company exceeded analyst expectations with 15% YoY revenue growth.',
      source: 'Economic Times',
      url: 'https://example.com/news/1',
      publishedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      sentiment: {
        score: 0.75,
        label: 'BULLISH',
        confidence: 88,
      },
      impact: 'HIGH',
      keywords: ['earnings', 'revenue growth', 'beat estimates'],
    },
    {
      id: '2',
      title: `Analysts Upgrade ${symbol} to Buy Rating`,
      description: 'Major brokerage upgrades stock citing strong fundamentals.',
      source: 'Bloomberg',
      url: 'https://example.com/news/2',
      publishedAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      sentiment: {
        score: 0.60,
        label: 'BULLISH',
        confidence: 82,
      },
      impact: 'MEDIUM',
      keywords: ['upgrade', 'buy rating', 'analyst'],
    },
    {
      id: '3',
      title: `${symbol} Announces New Product Launch`,
      description: 'Company unveils innovative product line targeting new market segment.',
      source: 'Business Standard',
      url: 'https://example.com/news/3',
      publishedAt: new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString(),
      sentiment: {
        score: 0.45,
        label: 'BULLISH',
        confidence: 75,
      },
      impact: 'MEDIUM',
      keywords: ['product launch', 'innovation', 'expansion'],
    },
  ];

  // Calculate summary
  const bullishCount = articles.filter((a) => a.sentiment.label === 'BULLISH').length;
  const bearishCount = articles.filter((a) => a.sentiment.label === 'BEARISH').length;
  const neutralCount = articles.filter((a) => a.sentiment.label === 'NEUTRAL').length;
  const highImpactCount = articles.filter((a) => a.impact === 'HIGH').length;
  const avgSentiment =
    articles.reduce((sum, a) => sum + a.sentiment.score, 0) / articles.length;

  return {
    symbol,
    articles,
    summary: {
      totalArticles: articles.length,
      avgSentiment,
      bullishCount,
      bearishCount,
      neutralCount,
      highImpactCount,
    },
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
    (req, reqId) => getNews(req, reqId, resolvedParams),
    {
      rateLimit: 'low', // 30 req/min (actually between low and medium)
      cache: {
        ttl: 1800, // 30 minutes
        keyParams: ['symbol'],
      },
      cors: true,
    }
  );
}

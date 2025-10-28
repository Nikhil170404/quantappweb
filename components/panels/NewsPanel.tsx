/**
 * NewsPanel Component
 *
 * Display latest news articles with sentiment badges
 */

'use client';

import { useStockNews } from '@/hooks/use-stock-data';

interface NewsPanelProps {
  symbol: string;
}

export function NewsPanel({ symbol }: NewsPanelProps) {
  const { data: newsData, error, isLoading } = useStockNews(symbol);

  if (isLoading) {
    return (
      <div className="bg-gray-900 rounded-lg p-6">
        <h3 className="text-lg font-bold text-white mb-4">Latest News</h3>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="h-4 bg-gray-800 rounded w-3/4 mb-2"></div>
              <div className="h-3 bg-gray-800 rounded w-full"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !newsData) {
    return (
      <div className="bg-gray-900 rounded-lg p-6">
        <h3 className="text-lg font-bold text-white mb-4">Latest News</h3>
        <p className="text-red-500 text-sm">Failed to load news</p>
      </div>
    );
  }

  const { articles, summary } = newsData;

  const sentimentColors = {
    BULLISH: 'bg-green-900/50 text-green-400 border-green-500',
    BEARISH: 'bg-red-900/50 text-red-400 border-red-500',
    NEUTRAL: 'bg-gray-700 text-gray-300 border-gray-600',
  };

  const impactColors = {
    HIGH: 'text-red-400',
    MEDIUM: 'text-yellow-400',
    LOW: 'text-gray-400',
  };

  return (
    <div className="bg-gray-900 rounded-lg p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-white">Latest News</h3>
        <div className="text-sm text-gray-400">
          Avg Sentiment: <span className={summary.avgSentiment > 0 ? 'text-green-400' : summary.avgSentiment < 0 ? 'text-red-400' : 'text-gray-400'}>
            {(summary.avgSentiment * 100).toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2 mb-6">
        <div className="bg-green-900/20 rounded p-3 text-center">
          <div className="text-2xl font-bold text-green-400">{summary.bullishCount}</div>
          <div className="text-xs text-green-300">Bullish</div>
        </div>
        <div className="bg-red-900/20 rounded p-3 text-center">
          <div className="text-2xl font-bold text-red-400">{summary.bearishCount}</div>
          <div className="text-xs text-red-300">Bearish</div>
        </div>
        <div className="bg-gray-800 rounded p-3 text-center">
          <div className="text-2xl font-bold text-gray-300">{summary.neutralCount}</div>
          <div className="text-xs text-gray-400">Neutral</div>
        </div>
      </div>

      {/* Articles */}
      <div className="space-y-4 max-h-96 overflow-y-auto">
        {articles.slice(0, 10).map((article: any) => (
          <a
            key={article.id}
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block bg-gray-800 rounded-lg p-4 hover:bg-gray-750 transition-colors"
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <h4 className="text-sm font-semibold text-white flex-1 line-clamp-2">
                {article.title}
              </h4>
              <span className={`px-2 py-1 rounded text-xs font-medium border ${sentimentColors[article.sentiment.label as keyof typeof sentimentColors]}`}>
                {article.sentiment.label}
              </span>
            </div>
            <p className="text-xs text-gray-400 mb-2 line-clamp-2">
              {article.description}
            </p>
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500">{article.source}</span>
              <div className="flex items-center gap-3">
                <span className={impactColors[article.impact as keyof typeof impactColors]}>
                  {article.impact} Impact
                </span>
                <span className="text-gray-500">
                  {new Date(article.publishedAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}

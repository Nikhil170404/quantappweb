/**
 * Gemini Sentiment Analysis - Main Exports
 * Optimized for free tier with aggressive batching
 */

// Main Sentiment Analyzer
export {
  GeminiSentimentAnalyzer,
  getGeminiSentimentAnalyzer,
  createGeminiSentimentAnalyzer,
  type SentimentResult,
  type BatchSentimentResponse,
  type SentimentAnalyzerConfig,
} from './sentiment-analyzer';

// Rate Limiting & Quota
export {
  GeminiRateLimiter,
  QuotaMonitor,
  getGeminiRateLimiter,
  getQuotaMonitor,
  QuotaExhaustedError,
  GEMINI_LIMITS,
  type GeminiQuotaInfo,
} from './rate-limiter';

// Prompt Building
export {
  buildBatchSentimentPrompt,
  buildSingleSentimentPrompt,
  buildSpecializedPrompt,
  buildBreakingNewsPrompt,
  buildSectorSentimentPrompt,
  validateSentimentScore,
  getSentimentLabel,
  calculateConfidenceAdjustment,
  optimizePromptLength,
  estimateTokens,
  type StockNewsInput,
  type NewsArticle,
  type SentimentPromptOptions,
} from './prompt-builder';

// Fallback Sentiment
export {
  analyzeKeywordSentiment,
  quickSentiment,
  type KeywordSentimentResult,
} from '../sentiment/keyword-fallback';

// News Aggregation
export {
  NewsAggregator,
  getNewsAggregator,
  type NewsAggregatorConfig,
  type NewsSource,
} from '../news/aggregator';

// ============================================================================
// QUICK START EXAMPLE
// ============================================================================

/**
 * Example: Batch Sentiment Analysis
 *
 * ```typescript
 * import { getGeminiSentimentAnalyzer, getNewsAggregator } from '@/lib/gemini';
 *
 * const analyzer = getGeminiSentimentAnalyzer();
 * const newsAggregator = getNewsAggregator();
 *
 * // Fetch news for multiple stocks
 * const symbols = ['RELIANCE', 'TCS', 'INFY', 'HDFC', 'ICICI'];
 * const newsMap = await newsAggregator.fetchBatch(symbols);
 *
 * // Analyze sentiment (batched - uses 1 quota for 5 stocks!)
 * const result = await analyzer.analyzeBatch(newsMap);
 *
 * // Process results
 * for (const [symbol, sentiment] of result.results) {
 *   console.log(`${symbol}: ${sentiment.sentiment.label}`);
 *   console.log(`Score: ${sentiment.sentiment.score}`);
 *   console.log(`Confidence: ${sentiment.sentiment.confidence}%`);
 *   console.log('Key Points:', sentiment.keyPoints);
 * }
 *
 * // Check quota usage
 * console.log('Quota used:', result.metadata.quotaUsed);
 * console.log('Cached results:', result.metadata.cached);
 * ```
 */

/**
 * Example: Monitor Quota
 *
 * ```typescript
 * import { getGeminiSentimentAnalyzer } from '@/lib/gemini';
 *
 * const analyzer = getGeminiSentimentAnalyzer();
 * const dashboard = await analyzer.getDashboard();
 *
 * console.log('Daily Remaining:', dashboard.quota.dailyRemaining, '/ 1000');
 * console.log('Health:', dashboard.health.status);
 * console.log('Estimated EOD Usage:', dashboard.projections.estimatedDailyUsage);
 *
 * if (dashboard.health.status === 'critical') {
 *   console.warn('⚠️ Quota critical! Use fallback sentiment.');
 * }
 * ```
 */

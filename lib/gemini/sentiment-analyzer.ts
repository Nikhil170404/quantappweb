/**
 * Gemini-powered Sentiment Analyzer
 * Optimized for batching 5-10 stocks per request
 */

import axios, { AxiosInstance } from 'axios';
import { getGeminiRateLimiter, getQuotaMonitor, QuotaExhaustedError } from './rate-limiter';
import {
  buildBatchSentimentPrompt,
  buildSingleSentimentPrompt,
  buildBreakingNewsPrompt,
  StockNewsInput,
  NewsArticle,
  optimizePromptLength,
} from './prompt-builder';
import { getCacheManager } from '@/lib/upstox/cache';
import crypto from 'crypto';

// ============================================================================
// TYPES
// ============================================================================

export interface SentimentResult {
  symbol: string;
  sentiment: {
    score: number; // -1.0 to +1.0
    label: 'bullish' | 'bearish' | 'neutral';
    confidence: number; // 0-100
  };
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  keyPoints: string[];
  signals?: {
    priceAction: 'likely_up' | 'likely_down' | 'sideways';
    timeframe: string;
    magnitude: string;
  };
  analyzedAt: Date;
  source: 'gemini' | 'fallback';
  cached: boolean;
}

export interface BatchSentimentResponse {
  results: Map<string, SentimentResult>;
  metadata: {
    totalStocks: number;
    successful: number;
    failed: number;
    cached: number;
    quotaUsed: number;
    processingTime: number;
  };
}

export interface SentimentAnalyzerConfig {
  apiKey: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  enableCache?: boolean;
  cacheTTL?: number;
  minBatchSize?: number;
  maxBatchSize?: number;
}

// ============================================================================
// SENTIMENT ANALYZER CLASS
// ============================================================================

export class GeminiSentimentAnalyzer {
  private config: Required<SentimentAnalyzerConfig>;
  private client: AxiosInstance;
  private rateLimiter = getGeminiRateLimiter();
  private quotaMonitor = getQuotaMonitor();
  private cache = getCacheManager();

  private readonly BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

  constructor(config: SentimentAnalyzerConfig) {
    this.config = {
      model: 'gemini-2.0-flash-lite',
      temperature: 0.2, // Low temperature for consistent analysis
      maxOutputTokens: 2000,
      enableCache: true,
      cacheTTL: 1800, // 30 minutes
      minBatchSize: 5,
      maxBatchSize: 10,
      ...config,
    };

    if (!this.config.apiKey) {
      throw new Error('Gemini API key is required');
    }

    this.client = axios.create({
      baseURL: this.BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  // ============================================================================
  // PUBLIC METHODS
  // ============================================================================

  /**
   * Analyze sentiment for multiple stocks (batched)
   * This is the primary method - maximizes quota efficiency
   */
  async analyzeBatch(
    stocksNews: Map<string, NewsArticle[]>
  ): Promise<BatchSentimentResponse> {
    const startTime = Date.now();
    const results = new Map<string, SentimentResult>();
    const metadata = {
      totalStocks: stocksNews.size,
      successful: 0,
      failed: 0,
      cached: 0,
      quotaUsed: 0,
      processingTime: 0,
    };

    // Step 1: Check cache for each stock
    const uncachedStocks: StockNewsInput[] = [];

    for (const [symbol, articles] of stocksNews) {
      const cacheKey = this.buildCacheKey(symbol, articles);
      const cached = await this.cache.get<SentimentResult>(cacheKey);

      if (cached) {
        results.set(symbol, { ...cached, cached: true });
        metadata.cached++;
        metadata.successful++;
      } else {
        uncachedStocks.push({
          symbol,
          companyName: symbol, // TODO: Add company name lookup
          articles,
        });
      }
    }

    // Step 2: Batch uncached stocks
    if (uncachedStocks.length > 0) {
      const batches = this.createBatches(uncachedStocks);

      for (const batch of batches) {
        try {
          // Check quota before making request
          const quotaInfo = await this.rateLimiter.checkQuota();

          if (quotaInfo.dailyRemaining < 1) {
            console.warn('⚠️ Gemini quota exhausted, using fallback sentiment');

            // Use fallback for remaining stocks
            for (const stock of batch) {
              const fallbackResult = await this.getFallbackSentiment(
                stock.symbol,
                stock.articles
              );
              results.set(stock.symbol, fallbackResult);
              metadata.successful++;
            }
            continue;
          }

          // Analyze batch with Gemini
          const batchResults = await this.analyzeWithGemini(batch);

          // Cache and store results
          for (const [symbol, result] of batchResults) {
            results.set(symbol, result);
            metadata.successful++;

            // Cache the result
            if (this.config.enableCache) {
              const articles = stocksNews.get(symbol) || [];
              const cacheKey = this.buildCacheKey(symbol, articles);
              await this.cache.set(cacheKey, result, this.config.cacheTTL);
            }
          }

          metadata.quotaUsed++;
        } catch (error) {
          console.error('Batch analysis error:', error);

          // Use fallback for failed batch
          for (const stock of batch) {
            try {
              const fallbackResult = await this.getFallbackSentiment(
                stock.symbol,
                stock.articles
              );
              results.set(stock.symbol, fallbackResult);
              metadata.successful++;
            } catch (fallbackError) {
              console.error(`Fallback failed for ${stock.symbol}:`, fallbackError);
              metadata.failed++;
            }
          }
        }
      }
    }

    metadata.processingTime = Date.now() - startTime;

    return {
      results,
      metadata,
    };
  }

  /**
   * Analyze single stock sentiment
   */
  async analyzeSingle(symbol: string, articles: NewsArticle[]): Promise<SentimentResult> {
    const batch = new Map([[symbol, articles]]);
    const response = await this.analyzeBatch(batch);

    const result = response.results.get(symbol);
    if (!result) {
      throw new Error(`Failed to analyze sentiment for ${symbol}`);
    }

    return result;
  }

  /**
   * Analyze breaking news (priority, uses single request)
   */
  async analyzeBreakingNews(
    symbol: string,
    headline: string,
    summary: string
  ): Promise<SentimentResult> {
    // Check cache first
    const cacheKey = `sentiment:breaking:${symbol}:${this.hashText(headline + summary)}`;
    const cached = await this.cache.get<SentimentResult>(cacheKey);

    if (cached) {
      return { ...cached, cached: true };
    }

    try {
      // Check quota
      await this.rateLimiter.consume(1);

      // Build prompt
      const prompt = buildBreakingNewsPrompt(symbol, headline, summary);

      // Call Gemini
      const response = await this.callGemini(prompt);
      const parsed = this.parseBreakingNewsResponse(response, symbol);

      // Cache result
      await this.cache.set(cacheKey, parsed, 600); // 10 minutes for breaking news

      this.quotaMonitor.recordRequest();

      return parsed;
    } catch (error) {
      if (error instanceof QuotaExhaustedError) {
        this.quotaMonitor.recordQuotaExhausted();
      }

      // Fallback
      return this.getFallbackSentiment(symbol, [
        { headline, summary, source: 'Breaking', publishedAt: new Date() },
      ]);
    }
  }

  /**
   * Get quota status
   */
  async getQuotaStatus() {
    return this.rateLimiter.getQuotaStatus();
  }

  /**
   * Get dashboard metrics
   */
  async getDashboard() {
    return this.quotaMonitor.getDashboard();
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Analyze batch with Gemini API
   */
  private async analyzeWithGemini(
    stocks: StockNewsInput[]
  ): Promise<Map<string, SentimentResult>> {
    // Optimize prompt length
    const optimizedStocks = optimizePromptLength(stocks, 3000);

    // Build prompt
    const prompt = buildBatchSentimentPrompt(optimizedStocks);

    // Consume quota
    await this.rateLimiter.consume(1);

    // Call Gemini API
    const response = await this.callGemini(prompt);

    // Parse response
    const results = await this.parseBatchResponse(response, stocks);

    // Record metrics
    this.quotaMonitor.recordRequest();

    return results;
  }

  /**
   * Call Gemini API
   */
  private async callGemini(prompt: string): Promise<string> {
    try {
      const response = await this.client.post(
        `/models/${this.config.model}:generateContent`,
        {
          contents: [
            {
              parts: [
                {
                  text: prompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: this.config.temperature,
            maxOutputTokens: this.config.maxOutputTokens,
            topP: 0.95,
            topK: 40,
          },
        },
        {
          params: {
            key: this.config.apiKey,
          },
        }
      );

      const text = response.data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!text) {
        throw new Error('Empty response from Gemini');
      }

      return text;
    } catch (error: any) {
      if (error.response?.status === 429) {
        throw new QuotaExhaustedError(
          'Gemini rate limit exceeded',
          new Date(Date.now() + 60000),
          0
        );
      }

      throw new Error(
        `Gemini API call failed: ${error.message || 'Unknown error'}`
      );
    }
  }

  /**
   * Parse batch sentiment response from Gemini
   */
  private async parseBatchResponse(
    response: string,
    stocks: StockNewsInput[]
  ): Promise<Map<string, SentimentResult>> {
    const results = new Map<string, SentimentResult>();

    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // Validate response structure
      if (!parsed.analysis || !Array.isArray(parsed.analysis)) {
        throw new Error('Invalid response structure');
      }

      // Process each stock result
      for (const item of parsed.analysis) {
        const result: SentimentResult = {
          symbol: item.symbol,
          sentiment: {
            score: this.clampScore(item.sentiment?.score || 0),
            label: item.sentiment?.label || 'neutral',
            confidence: Math.max(0, Math.min(100, item.sentiment?.confidence || 0)),
          },
          impact: item.impact || 'MEDIUM',
          keyPoints: item.keyPoints || [],
          signals: item.signals,
          analyzedAt: new Date(),
          source: 'gemini',
          cached: false,
        };

        results.set(item.symbol, result);
      }

      // Add fallback for missing stocks
      for (const stock of stocks) {
        if (!results.has(stock.symbol)) {
          console.warn(`No result for ${stock.symbol}, using fallback`);
          const fallback = await this.getFallbackSentiment(
            stock.symbol,
            stock.articles
          );
          results.set(stock.symbol, fallback);
        }
      }
    } catch (error) {
      console.error('Failed to parse Gemini response:', error);
      console.error('Response:', response);

      // Return fallback for all stocks
      for (const stock of stocks) {
        const fallback = await this.getFallbackSentiment(stock.symbol, stock.articles);
        results.set(stock.symbol, fallback);
      }
    }

    return results;
  }

  /**
   * Parse breaking news response
   */
  private parseBreakingNewsResponse(response: string, symbol: string): SentimentResult {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON found');

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        symbol,
        sentiment: {
          score: this.clampScore(parsed.sentiment?.score || 0),
          label: parsed.sentiment?.label || 'neutral',
          confidence: parsed.sentiment?.confidence || 50,
        },
        impact: 'HIGH',
        keyPoints: [parsed.reasoning || 'Breaking news alert'],
        analyzedAt: new Date(),
        source: 'gemini',
        cached: false,
      };
    } catch (error) {
      throw new Error(`Failed to parse breaking news response: ${error}`);
    }
  }

  /**
   * Get fallback sentiment (keyword-based)
   */
  private async getFallbackSentiment(
    symbol: string,
    articles: NewsArticle[]
  ): Promise<SentimentResult> {
    // Import fallback analyzer dynamically
    const fallbackModule = await import('../sentiment/keyword-fallback');
    const analyzeKeywordSentiment = fallbackModule.analyzeKeywordSentiment;

    const fallbackResult = analyzeKeywordSentiment(articles);

    this.quotaMonitor.recordFallback();

    return {
      symbol,
      sentiment: {
        score: fallbackResult.score,
        label: fallbackResult.label,
        confidence: fallbackResult.confidence,
      },
      impact: 'MEDIUM',
      keyPoints: fallbackResult.reasons,
      analyzedAt: new Date(),
      source: 'fallback',
      cached: false,
    };
  }

  /**
   * Create batches from stocks array
   */
  private createBatches(stocks: StockNewsInput[]): StockNewsInput[][] {
    const batches: StockNewsInput[][] = [];
    const batchSize = Math.max(
      this.config.minBatchSize,
      Math.min(this.config.maxBatchSize, stocks.length)
    );

    for (let i = 0; i < stocks.length; i += batchSize) {
      batches.push(stocks.slice(i, i + batchSize));
    }

    return batches;
  }

  /**
   * Build cache key from symbol and news hash
   */
  private buildCacheKey(symbol: string, articles: NewsArticle[]): string {
    const newsHash = this.hashText(
      articles.map((a) => a.headline + a.publishedAt).join('|')
    );
    return `sentiment:${symbol}:${newsHash}`;
  }

  /**
   * Hash text for cache keys
   */
  private hashText(text: string): string {
    return crypto.createHash('md5').update(text).digest('hex').substring(0, 8);
  }

  /**
   * Clamp sentiment score to valid range
   */
  private clampScore(score: number): number {
    return Math.max(-1.0, Math.min(1.0, score));
  }
}

// ============================================================================
// FACTORY FUNCTION
// ============================================================================

let analyzerInstance: GeminiSentimentAnalyzer | null = null;

export function getGeminiSentimentAnalyzer(): GeminiSentimentAnalyzer {
  if (!analyzerInstance) {
    analyzerInstance = new GeminiSentimentAnalyzer({
      apiKey: process.env.GEMINI_API_KEY || '',
    });
  }

  return analyzerInstance;
}

export function createGeminiSentimentAnalyzer(
  config: SentimentAnalyzerConfig
): GeminiSentimentAnalyzer {
  return new GeminiSentimentAnalyzer(config);
}

// All exports are already declared inline with 'export class' and 'export function'

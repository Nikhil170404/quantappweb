/**
 * News Aggregator
 * Fetches financial news from multiple sources with quota rotation
 */

import axios from 'axios';
import { NewsArticle } from '../gemini/prompt-builder';
import { getCacheManager } from '../upstox/cache';

// ============================================================================
// TYPES
// ============================================================================

export interface NewsSource {
  name: string;
  dailyQuota: number;
  used: number;
  priority: number;
}

export interface NewsAggregatorConfig {
  marketauxApiKey?: string;
  newsDataApiKey?: string;
  cacheTTL?: number;
}

// ============================================================================
// NEWS AGGREGATOR CLASS
// ============================================================================

export class NewsAggregator {
  private config: Required<NewsAggregatorConfig>;
  private cache = getCacheManager();

  private sources: Map<string, NewsSource> = new Map([
    ['marketaux', { name: 'Marketaux', dailyQuota: 100, used: 0, priority: 1 }],
    ['newsdata', { name: 'NewsData.io', dailyQuota: 200, used: 0, priority: 2 }],
  ]);

  constructor(config: NewsAggregatorConfig = {}) {
    this.config = {
      marketauxApiKey: config.marketauxApiKey || process.env.MARKETAUX_API_KEY || '',
      newsDataApiKey: config.newsDataApiKey || process.env.NEWSDATA_API_KEY || '',
      cacheTTL: config.cacheTTL || 3600, // 1 hour
    };
  }

  /**
   * Fetch news for a symbol
   */
  async fetchNews(symbol: string, limit: number = 10): Promise<NewsArticle[]> {
    const cacheKey = `news:${symbol}:${limit}`;

    // Check cache
    const cached = await this.cache.get<NewsArticle[]>(cacheKey);
    if (cached) {
      return cached;
    }

    // Try each source based on priority and quota
    const sortedSources = Array.from(this.sources.values()).sort(
      (a, b) => a.priority - b.priority
    );

    for (const source of sortedSources) {
      if (source.used < source.dailyQuota) {
        try {
          const articles = await this.fetchFromSource(source.name, symbol, limit);

          if (articles.length > 0) {
            // Cache result
            await this.cache.set(cacheKey, articles, this.config.cacheTTL);

            // Update usage
            source.used++;

            return articles;
          }
        } catch (error) {
          console.error(`Failed to fetch from ${source.name}:`, error);
          continue;
        }
      }
    }

    // Return empty if all sources exhausted/failed
    return [];
  }

  /**
   * Fetch news for multiple symbols (batch)
   */
  async fetchBatch(symbols: string[]): Promise<Map<string, NewsArticle[]>> {
    const results = new Map<string, NewsArticle[]>();

    await Promise.all(
      symbols.map(async (symbol) => {
        const articles = await this.fetchNews(symbol);
        results.set(symbol, articles);
      })
    );

    return results;
  }

  /**
   * Get quota status
   */
  getQuotaStatus(): Map<string, NewsSource> {
    return new Map(this.sources);
  }

  /**
   * Reset daily quotas (call at midnight)
   */
  resetQuotas(): void {
    for (const source of this.sources.values()) {
      source.used = 0;
    }
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Fetch from specific news source
   */
  private async fetchFromSource(
    sourceName: string,
    symbol: string,
    limit: number
  ): Promise<NewsArticle[]> {
    switch (sourceName) {
      case 'Marketaux':
        return this.fetchFromMarketaux(symbol, limit);
      case 'NewsData.io':
        return this.fetchFromNewsData(symbol, limit);
      default:
        return [];
    }
  }

  /**
   * Fetch from Marketaux API
   */
  private async fetchFromMarketaux(
    symbol: string,
    limit: number
  ): Promise<NewsArticle[]> {
    if (!this.config.marketauxApiKey) {
      return [];
    }

    try {
      const response = await axios.get('https://api.marketaux.com/v1/news/all', {
        params: {
          symbols: symbol,
          filter_entities: true,
          language: 'en',
          limit: Math.min(limit, 10),
          api_token: this.config.marketauxApiKey,
        },
        timeout: 10000,
      });

      return response.data.data.map((item: any) => ({
        headline: item.title,
        summary: item.description || item.snippet,
        source: item.source,
        publishedAt: new Date(item.published_at),
        url: item.url,
      }));
    } catch (error) {
      console.error('Marketaux fetch error:', error);
      return [];
    }
  }

  /**
   * Fetch from NewsData.io API
   */
  private async fetchFromNewsData(
    symbol: string,
    limit: number
  ): Promise<NewsArticle[]> {
    if (!this.config.newsDataApiKey) {
      return [];
    }

    try {
      const response = await axios.get('https://newsdata.io/api/1/news', {
        params: {
          apikey: this.config.newsDataApiKey,
          q: symbol,
          language: 'en',
          category: 'business',
          size: Math.min(limit, 10),
        },
        timeout: 10000,
      });

      return response.data.results.map((item: any) => ({
        headline: item.title,
        summary: item.description,
        source: item.source_id,
        publishedAt: new Date(item.pubDate),
        url: item.link,
      }));
    } catch (error) {
      console.error('NewsData fetch error:', error);
      return [];
    }
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let aggregatorInstance: NewsAggregator | null = null;

export function getNewsAggregator(): NewsAggregator {
  if (!aggregatorInstance) {
    aggregatorInstance = new NewsAggregator();
  }
  return aggregatorInstance;
}

// All exports are already declared inline with 'export class' and 'export function'

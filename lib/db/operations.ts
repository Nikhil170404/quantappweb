/**
 * MongoDB CRUD Operations
 * Optimized for time-series queries and batch operations
 */

import { Collection } from 'mongodb';
import { getCollection } from './connection';
import {
  StockTick,
  StockOHLC,
  StockSignal,
  StockNews,
  StockMetadata,
  Portfolio,
  BacktestResult,
  UserPreferences,
  Collections,
} from './schemas';
import { DatabaseError } from '@/types';

// ============================================================================
// STOCK TICKS OPERATIONS
// ============================================================================

export class StockTicksOperations {
  private static async getCollection(): Promise<Collection<any>> {
    return getCollection(Collections.STOCK_TICKS);
  }

  /**
   * Batch insert ticks (optimized for real-time data ingestion)
   */
  static async batchInsert(ticks: StockTick[]): Promise<number> {
    if (ticks.length === 0) return 0;

    try {
      const collection = await this.getCollection();

      // Use ordered: false for parallel insertion
      const result = await collection.insertMany(ticks, { ordered: false });
      return result.insertedCount;
    } catch (error) {
      throw new DatabaseError(
        `Failed to batch insert ticks: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get latest tick for a symbol
   */
  static async getLatestTick(symbol: string): Promise<StockTick | null> {
    try {
      const collection = await this.getCollection();

      return await collection.findOne(
        { symbol },
        { sort: { timestamp: -1 } }
      );
    } catch (error) {
      throw new DatabaseError(
        `Failed to get latest tick: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get ticks for a symbol within time range
   */
  static async getTicksInRange(
    symbol: string,
    startTime: Date,
    endTime: Date,
    limit: number = 1000
  ): Promise<StockTick[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({
          symbol,
          timestamp: { $gte: startTime, $lte: endTime },
        })
        .sort({ timestamp: 1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get ticks in range: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get latest ticks for multiple symbols (batch query)
   */
  static async getLatestTicksBatch(symbols: string[]): Promise<Map<string, StockTick>> {
    try {
      const collection = await this.getCollection();

      // Use aggregation for efficient batch query
      const results = await collection
        .aggregate<StockTick>([
          { $match: { symbol: { $in: symbols } } },
          { $sort: { timestamp: -1 } },
          {
            $group: {
              _id: '$symbol',
              latestTick: { $first: '$$ROOT' },
            },
          },
        ])
        .toArray();

      const tickMap = new Map<string, StockTick>();
      results.forEach((result: any) => {
        tickMap.set(result._id, result.latestTick);
      });

      return tickMap;
    } catch (error) {
      throw new DatabaseError(
        `Failed to get latest ticks batch: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get tick statistics for a symbol
   */
  static async getTickStats(
    symbol: string,
    startTime: Date,
    endTime: Date
  ): Promise<{
    count: number;
    avgPrice: number;
    minPrice: number;
    maxPrice: number;
    totalVolume: number;
  } | null> {
    try {
      const collection = await this.getCollection();

      const result = await collection
        .aggregate([
          {
            $match: {
              symbol,
              timestamp: { $gte: startTime, $lte: endTime },
            },
          },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              avgPrice: { $avg: '$ltp' },
              minPrice: { $min: '$ltp' },
              maxPrice: { $max: '$ltp' },
              totalVolume: { $sum: '$volume' },
            },
          },
        ])
        .toArray();

      return (result[0] as any) || null;
    } catch (error) {
      throw new DatabaseError(
        `Failed to get tick stats: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// ============================================================================
// STOCK OHLC OPERATIONS
// ============================================================================

export class StockOHLCOperations {
  private static async getCollection(): Promise<Collection<StockOHLC>> {
    return getCollection(Collections.STOCK_OHLC);
  }

  /**
   * Batch insert OHLC candles
   */
  static async batchInsert(candles: StockOHLC[]): Promise<number> {
    if (candles.length === 0) return 0;

    try {
      const collection = await this.getCollection();

      // Use bulk write for upsert (update or insert)
      const bulkOps = candles.map((candle) => ({
        updateOne: {
          filter: {
            symbol: candle.symbol,
            interval: candle.interval,
            timestamp: candle.timestamp,
          },
          update: { $set: candle },
          upsert: true,
        },
      }));

      const result = await collection.bulkWrite(bulkOps, { ordered: false });
      return result.upsertedCount + result.modifiedCount;
    } catch (error) {
      throw new DatabaseError(
        `Failed to batch insert OHLC: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get OHLC data for a symbol and interval
   */
  static async getOHLC(
    symbol: string,
    interval: StockOHLC['interval'],
    startTime: Date,
    endTime: Date,
    limit: number = 1000
  ): Promise<StockOHLC[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({
          symbol,
          interval,
          timestamp: { $gte: startTime, $lte: endTime },
        })
        .sort({ timestamp: 1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get OHLC data: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get latest candle for symbol and interval
   */
  static async getLatestCandle(
    symbol: string,
    interval: StockOHLC['interval']
  ): Promise<StockOHLC | null> {
    try {
      const collection = await this.getCollection();

      return await collection.findOne(
        { symbol, interval },
        { sort: { timestamp: -1 } }
      );
    } catch (error) {
      throw new DatabaseError(
        `Failed to get latest candle: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get OHLC data for multiple symbols (batch query)
   */
  static async getOHLCBatch(
    symbols: string[],
    interval: StockOHLC['interval'],
    startTime: Date,
    endTime: Date
  ): Promise<Map<string, StockOHLC[]>> {
    try {
      const collection = await this.getCollection();

      const results = await collection
        .find({
          symbol: { $in: symbols },
          interval,
          timestamp: { $gte: startTime, $lte: endTime },
        })
        .sort({ timestamp: 1 })
        .toArray();

      const ohlcMap = new Map<string, StockOHLC[]>();
      results.forEach((candle) => {
        if (!ohlcMap.has(candle.symbol)) {
          ohlcMap.set(candle.symbol, []);
        }
        ohlcMap.get(candle.symbol)!.push(candle);
      });

      return ohlcMap;
    } catch (error) {
      throw new DatabaseError(
        `Failed to get OHLC batch: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Calculate price statistics from OHLC data
   */
  static async getPriceStats(
    symbol: string,
    interval: StockOHLC['interval'],
    startTime: Date,
    endTime: Date
  ): Promise<{
    avgClose: number;
    avgVolume: number;
    highestHigh: number;
    lowestLow: number;
    priceChange: number;
    priceChangePercent: number;
  } | null> {
    try {
      const collection = await this.getCollection();

      const result = await collection
        .aggregate([
          {
            $match: {
              symbol,
              interval,
              timestamp: { $gte: startTime, $lte: endTime },
            },
          },
          { $sort: { timestamp: 1 } },
          {
            $group: {
              _id: null,
              avgClose: { $avg: '$close' },
              avgVolume: { $avg: '$volume' },
              highestHigh: { $max: '$high' },
              lowestLow: { $min: '$low' },
              firstClose: { $first: '$close' },
              lastClose: { $last: '$close' },
            },
          },
          {
            $project: {
              avgClose: 1,
              avgVolume: 1,
              highestHigh: 1,
              lowestLow: 1,
              priceChange: { $subtract: ['$lastClose', '$firstClose'] },
              priceChangePercent: {
                $multiply: [
                  {
                    $divide: [
                      { $subtract: ['$lastClose', '$firstClose'] },
                      '$firstClose',
                    ],
                  },
                  100,
                ],
              },
            },
          },
        ])
        .toArray();

      return (result[0] as any) || null;
    } catch (error) {
      throw new DatabaseError(
        `Failed to get price stats: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// ============================================================================
// STOCK SIGNALS OPERATIONS
// ============================================================================

export class StockSignalsOperations {
  private static async getCollection(): Promise<Collection<StockSignal>> {
    return getCollection(Collections.STOCK_SIGNALS);
  }

  /**
   * Insert a new signal
   */
  static async insertSignal(signal: StockSignal): Promise<string> {
    try {
      const collection = await this.getCollection();

      const result = await collection.insertOne(signal);
      return result.insertedId.toString();
    } catch (error) {
      throw new DatabaseError(
        `Failed to insert signal: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Batch insert signals
   */
  static async batchInsert(signals: StockSignal[]): Promise<number> {
    if (signals.length === 0) return 0;

    try {
      const collection = await this.getCollection();

      const result = await collection.insertMany(signals, { ordered: false });
      return result.insertedCount;
    } catch (error) {
      throw new DatabaseError(
        `Failed to batch insert signals: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get active signals for a symbol
   */
  static async getActiveSignals(symbol: string): Promise<StockSignal[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({
          symbol,
          status: 'active',
          $or: [
            { expiresAt: { $exists: false } },
            { expiresAt: { $gt: new Date() } },
          ],
        })
        .sort({ timestamp: -1 })
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get active signals: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get signals by type and timeframe
   */
  static async getSignalsByTypeAndTimeframe(
    type: StockSignal['type'],
    timeframe: StockSignal['timeframe'],
    limit: number = 50
  ): Promise<StockSignal[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({
          type,
          timeframe,
          status: 'active',
        })
        .sort({ strength: -1, timestamp: -1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get signals by type: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Update signal status
   */
  static async updateSignalStatus(
    signalId: string,
    status: StockSignal['status']
  ): Promise<boolean> {
    try {
      const collection = await this.getCollection();
      const { ObjectId } = require('mongodb');

      const result = await collection.updateOne(
        { _id: new ObjectId(signalId) },
        { $set: { status, lastUpdated: new Date() } }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      throw new DatabaseError(
        `Failed to update signal status: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get top signals by strength
   */
  static async getTopSignals(
    limit: number = 20,
    minStrength: number = 70
  ): Promise<StockSignal[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({
          status: 'active',
          strength: { $gte: minStrength },
        })
        .sort({ strength: -1, timestamp: -1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get top signals: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get signal performance metrics
   */
  static async getSignalPerformance(
    startTime: Date,
    endTime: Date
  ): Promise<{
    totalSignals: number;
    byType: Record<string, number>;
    avgStrength: number;
    triggeredCount: number;
  } | null> {
    try {
      const collection = await this.getCollection();

      const result = await collection
        .aggregate([
          {
            $match: {
              timestamp: { $gte: startTime, $lte: endTime },
            },
          },
          {
            $group: {
              _id: null,
              totalSignals: { $sum: 1 },
              buySignals: {
                $sum: { $cond: [{ $eq: ['$type', 'buy'] }, 1, 0] },
              },
              sellSignals: {
                $sum: { $cond: [{ $eq: ['$type', 'sell'] }, 1, 0] },
              },
              holdSignals: {
                $sum: { $cond: [{ $eq: ['$type', 'hold'] }, 1, 0] },
              },
              avgStrength: { $avg: '$strength' },
              triggeredCount: {
                $sum: { $cond: [{ $eq: ['$status', 'triggered'] }, 1, 0] },
              },
            },
          },
        ])
        .toArray();

      if (!result[0]) return null;

      const data = result[0];
      return {
        totalSignals: data.totalSignals,
        byType: {
          buy: data.buySignals,
          sell: data.sellSignals,
          hold: data.holdSignals,
        },
        avgStrength: data.avgStrength,
        triggeredCount: data.triggeredCount,
      };
    } catch (error) {
      throw new DatabaseError(
        `Failed to get signal performance: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// ============================================================================
// STOCK NEWS OPERATIONS
// ============================================================================

export class StockNewsOperations {
  private static async getCollection(): Promise<Collection<StockNews>> {
    return getCollection(Collections.STOCK_NEWS);
  }

  /**
   * Batch insert news articles
   */
  static async batchInsert(articles: StockNews[]): Promise<number> {
    if (articles.length === 0) return 0;

    try {
      const collection = await this.getCollection();

      const result = await collection.insertMany(articles, { ordered: false });
      return result.insertedCount;
    } catch (error) {
      throw new DatabaseError(
        `Failed to batch insert news: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get recent news for a symbol
   */
  static async getRecentNews(
    symbol: string,
    limit: number = 50
  ): Promise<StockNews[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({ symbol })
        .sort({ timestamp: -1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get recent news: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get news by sentiment label
   */
  static async getNewsBySentiment(
    symbol: string,
    label: 'bullish' | 'bearish' | 'neutral',
    limit: number = 20
  ): Promise<StockNews[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({
          symbol,
          'sentiment.label': label,
        })
        .sort({ timestamp: -1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get news by sentiment: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get aggregated sentiment for a symbol
   */
  static async getAggregatedSentiment(
    symbol: string,
    startTime: Date,
    endTime: Date
  ): Promise<{
    avgScore: number;
    avgMagnitude: number;
    bullishCount: number;
    bearishCount: number;
    neutralCount: number;
    totalArticles: number;
  } | null> {
    try {
      const collection = await this.getCollection();

      const result = await collection
        .aggregate([
          {
            $match: {
              symbol,
              timestamp: { $gte: startTime, $lte: endTime },
            },
          },
          {
            $group: {
              _id: null,
              avgScore: { $avg: '$sentiment.score' },
              avgMagnitude: { $avg: '$sentiment.magnitude' },
              totalArticles: { $sum: 1 },
              bullishCount: {
                $sum: { $cond: [{ $eq: ['$sentiment.label', 'bullish'] }, 1, 0] },
              },
              bearishCount: {
                $sum: { $cond: [{ $eq: ['$sentiment.label', 'bearish'] }, 1, 0] },
              },
              neutralCount: {
                $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] },
              },
            },
          },
        ])
        .toArray();

      return (result[0] as any) || null;
    } catch (error) {
      throw new DatabaseError(
        `Failed to get aggregated sentiment: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get trending keywords from news
   */
  static async getTrendingKeywords(
    symbol: string,
    limit: number = 10
  ): Promise<Array<{ keyword: string; count: number }>> {
    try {
      const collection = await this.getCollection();

      const result = await collection
        .aggregate([
          {
            $match: {
              symbol,
              timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
            },
          },
          { $unwind: '$keywords' },
          {
            $group: {
              _id: '$keywords',
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: limit },
          {
            $project: {
              keyword: '$_id',
              count: 1,
              _id: 0,
            },
          },
        ])
        .toArray();

      return result as Array<{ keyword: string; count: number }>;
    } catch (error) {
      throw new DatabaseError(
        `Failed to get trending keywords: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// ============================================================================
// STOCK METADATA OPERATIONS
// ============================================================================

export class StockMetadataOperations {
  private static async getCollection(): Promise<Collection<StockMetadata>> {
    return getCollection(Collections.STOCK_METADATA);
  }

  /**
   * Insert or update stock metadata (upsert)
   */
  static async upsertMetadata(metadata: StockMetadata): Promise<string> {
    try {
      const collection = await this.getCollection();

      const result = await collection.updateOne(
        { symbol: metadata.symbol },
        {
          $set: { ...metadata, lastUpdated: new Date() },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true }
      );

      return result.upsertedId?.toString() || metadata.symbol;
    } catch (error) {
      throw new DatabaseError(
        `Failed to upsert metadata: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Batch upsert metadata
   */
  static async batchUpsert(metadataList: StockMetadata[]): Promise<number> {
    if (metadataList.length === 0) return 0;

    try {
      const collection = await this.getCollection();

      const bulkOps = metadataList.map((metadata) => ({
        updateOne: {
          filter: { symbol: metadata.symbol },
          update: {
            $set: { ...metadata, lastUpdated: new Date() },
            $setOnInsert: { createdAt: new Date() },
          },
          upsert: true,
        },
      }));

      const result = await collection.bulkWrite(bulkOps, { ordered: false });
      return result.upsertedCount + result.modifiedCount;
    } catch (error) {
      throw new DatabaseError(
        `Failed to batch upsert metadata: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get metadata by symbol
   */
  static async getBySymbol(symbol: string): Promise<StockMetadata | null> {
    try {
      const collection = await this.getCollection();

      return await collection.findOne({ symbol });
    } catch (error) {
      throw new DatabaseError(
        `Failed to get metadata: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get metadata for multiple symbols
   */
  static async getBatch(symbols: string[]): Promise<StockMetadata[]> {
    try {
      const collection = await this.getCollection();

      return await collection.find({ symbol: { $in: symbols } }).toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get metadata batch: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Search stocks by name or symbol
   */
  static async search(query: string, limit: number = 20): Promise<StockMetadata[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({
          $or: [
            { symbol: { $regex: query, $options: 'i' } },
            { name: { $regex: query, $options: 'i' } },
          ],
          isActive: true,
        })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to search stocks: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get stocks by sector
   */
  static async getBySector(sector: string, limit: number = 50): Promise<StockMetadata[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({ sector, isActive: true })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get stocks by sector: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get top stocks by market cap
   */
  static async getTopByMarketCap(limit: number = 50): Promise<StockMetadata[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({ isActive: true })
        .sort({ 'fundamentals.marketCap': -1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get top stocks: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// ============================================================================
// PORTFOLIO OPERATIONS
// ============================================================================

export class PortfolioOperations {
  private static async getCollection(): Promise<Collection<Portfolio>> {
    return getCollection(Collections.PORTFOLIOS);
  }

  /**
   * Create or update portfolio
   */
  static async upsertPortfolio(portfolio: Portfolio): Promise<string> {
    try {
      const collection = await this.getCollection();

      const result = await collection.updateOne(
        { userId: portfolio.userId, name: portfolio.name },
        {
          $set: { ...portfolio, lastUpdated: new Date() },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true }
      );

      return result.upsertedId?.toString() || portfolio.userId;
    } catch (error) {
      throw new DatabaseError(
        `Failed to upsert portfolio: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get portfolio by userId and name
   */
  static async getPortfolio(userId: string, name: string): Promise<Portfolio | null> {
    try {
      const collection = await this.getCollection();

      return await collection.findOne({ userId, name });
    } catch (error) {
      throw new DatabaseError(
        `Failed to get portfolio: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get all portfolios for a user
   */
  static async getUserPortfolios(userId: string): Promise<Portfolio[]> {
    try {
      const collection = await this.getCollection();

      return await collection.find({ userId }).sort({ lastUpdated: -1 }).toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get user portfolios: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Update portfolio positions
   */
  static async updatePositions(
    userId: string,
    portfolioName: string,
    positions: Portfolio['positions']
  ): Promise<boolean> {
    try {
      const collection = await this.getCollection();

      const result = await collection.updateOne(
        { userId, name: portfolioName },
        { $set: { positions, lastUpdated: new Date() } }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      throw new DatabaseError(
        `Failed to update positions: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Delete portfolio
   */
  static async deletePortfolio(userId: string, name: string): Promise<boolean> {
    try {
      const collection = await this.getCollection();

      const result = await collection.deleteOne({ userId, name });
      return result.deletedCount > 0;
    } catch (error) {
      throw new DatabaseError(
        `Failed to delete portfolio: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// ============================================================================
// BACKTEST OPERATIONS
// ============================================================================

export class BacktestOperations {
  private static async getCollection(): Promise<Collection<BacktestResult>> {
    return getCollection(Collections.BACKTEST_RESULTS);
  }

  /**
   * Save backtest result
   */
  static async saveResult(result: BacktestResult): Promise<string> {
    try {
      const collection = await this.getCollection();

      const insertResult = await collection.insertOne(result);
      return insertResult.insertedId.toString();
    } catch (error) {
      throw new DatabaseError(
        `Failed to save backtest result: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get backtest results for a user
   */
  static async getUserResults(
    userId: string,
    limit: number = 50
  ): Promise<BacktestResult[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get backtest results: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get top performing strategies
   */
  static async getTopStrategies(limit: number = 10): Promise<BacktestResult[]> {
    try {
      const collection = await this.getCollection();

      return await collection
        .find({ status: 'completed' })
        .sort({ 'results.sharpeRatio': -1 })
        .limit(limit)
        .toArray();
    } catch (error) {
      throw new DatabaseError(
        `Failed to get top strategies: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// ============================================================================
// USER PREFERENCES OPERATIONS
// ============================================================================

export class UserPreferencesOperations {
  private static async getCollection(): Promise<Collection<UserPreferences>> {
    return getCollection(Collections.USER_PREFERENCES);
  }

  /**
   * Upsert user preferences
   */
  static async upsertPreferences(preferences: UserPreferences): Promise<string> {
    try {
      const collection = await this.getCollection();

      const result = await collection.updateOne(
        { userId: preferences.userId },
        {
          $set: { ...preferences, lastUpdated: new Date() },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true }
      );

      return result.upsertedId?.toString() || preferences.userId;
    } catch (error) {
      throw new DatabaseError(
        `Failed to upsert preferences: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get user preferences
   */
  static async getPreferences(userId: string): Promise<UserPreferences | null> {
    try {
      const collection = await this.getCollection();

      return await collection.findOne({ userId });
    } catch (error) {
      throw new DatabaseError(
        `Failed to get preferences: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Add symbol to watchlist
   */
  static async addToWatchlist(
    userId: string,
    watchlistId: string,
    symbol: string
  ): Promise<boolean> {
    try {
      const collection = await this.getCollection();

      const result = await collection.updateOne(
        { userId, 'watchlists.id': watchlistId },
        {
          $addToSet: { 'watchlists.$.symbols': symbol },
          $set: { lastUpdated: new Date() },
        }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      throw new DatabaseError(
        `Failed to add to watchlist: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Remove symbol from watchlist
   */
  static async removeFromWatchlist(
    userId: string,
    watchlistId: string,
    symbol: string
  ): Promise<boolean> {
    try {
      const collection = await this.getCollection();

      const result = await collection.updateOne(
        { userId, 'watchlists.id': watchlistId },
        {
          $pull: { 'watchlists.$.symbols': symbol },
          $set: { lastUpdated: new Date() },
        }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      throw new DatabaseError(
        `Failed to remove from watchlist: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get triggered alerts for a user
   */
  static async getTriggeredAlerts(userId: string): Promise<UserPreferences['alerts']> {
    try {
      const collection = await this.getCollection();

      const result = await collection.findOne(
        { userId },
        { projection: { alerts: 1 } }
      );

      return result?.alerts.filter((alert) => alert.triggered) || [];
    } catch (error) {
      throw new DatabaseError(
        `Failed to get triggered alerts: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

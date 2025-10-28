/**
 * MongoDB Connection Management
 * Singleton pattern optimized for serverless environments
 */

import { MongoClient, Db, Collection, MongoClientOptions } from 'mongodb';
import { DatabaseError } from '@/types';

// ============================================================================
// ENVIRONMENT VALIDATION
// ============================================================================

if (!process.env.MONGODB_URI) {
  throw new Error('MONGODB_URI environment variable is not defined');
}

if (!process.env.MONGODB_DB_NAME) {
  throw new Error('MONGODB_DB_NAME environment variable is not defined');
}

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME;

// ============================================================================
// CONNECTION CONFIGURATION
// ============================================================================

/**
 * MongoDB client options optimized for serverless
 * Balance between connection reuse and resource limits
 */
const CLIENT_OPTIONS: MongoClientOptions = {
  // Connection Pool Settings (M0 tier: max 100 connections)
  maxPoolSize: 10, // Max connections in pool
  minPoolSize: 2, // Min connections to maintain
  maxIdleTimeMS: 60000, // Close idle connections after 60s

  // Timeout Settings
  serverSelectionTimeoutMS: 5000, // Fail fast on connection issues
  socketTimeoutMS: 45000, // Socket timeout for operations
  connectTimeoutMS: 10000, // Initial connection timeout

  // Reliability Settings
  retryWrites: true, // Automatically retry failed writes
  retryReads: true, // Automatically retry failed reads
  w: 'majority', // Write concern for durability

  // Compression (saves bandwidth on M0)
  compressors: ['zlib'],
  zlibCompressionLevel: 6,
};

/**
 * Global connection cache for serverless
 * Reuse connections across function invocations
 */
interface CachedConnection {
  client: MongoClient;
  db: Db;
  connectedAt: Date;
  lastUsedAt: Date;
}

let cachedConnection: CachedConnection | null = null;

// Connection metrics for monitoring
interface ConnectionMetrics {
  totalConnections: number;
  cachedConnections: number;
  failedConnections: number;
  avgConnectionTime: number;
}

const metrics: ConnectionMetrics = {
  totalConnections: 0,
  cachedConnections: 0,
  failedConnections: 0,
  avgConnectionTime: 0,
};

// ============================================================================
// CONNECTION FUNCTIONS
// ============================================================================

/**
 * Connect to MongoDB with connection pooling for serverless
 * Reuses existing connection if available and healthy
 */
export async function connectToDatabase(): Promise<CachedConnection> {
  const startTime = Date.now();

  // Return cached connection if available
  if (cachedConnection?.client) {
    try {
      // Verify connection is still alive
      await cachedConnection.client.db('admin').command({ ping: 1 });

      // Update last used timestamp
      cachedConnection.lastUsedAt = new Date();

      metrics.cachedConnections++;
      console.log('✅ Reusing cached MongoDB connection');

      return cachedConnection;
    } catch (error) {
      // Connection is stale, create new one
      console.warn('⚠️ Stale MongoDB connection detected, creating new connection');
      cachedConnection = null;
    }
  }

  try {
    console.log('📡 Creating new MongoDB connection...');

    // Create new connection
    const client = await MongoClient.connect(MONGODB_URI, CLIENT_OPTIONS);
    const db = client.db(MONGODB_DB_NAME);

    // Verify connection works
    await db.command({ ping: 1 });

    const now = new Date();
    cachedConnection = {
      client,
      db,
      connectedAt: now,
      lastUsedAt: now,
    };

    // Update metrics
    metrics.totalConnections++;
    const connectionTime = Date.now() - startTime;
    metrics.avgConnectionTime =
      (metrics.avgConnectionTime * (metrics.totalConnections - 1) + connectionTime) /
      metrics.totalConnections;

    console.log(`✅ MongoDB connected successfully (${connectionTime}ms)`);

    return cachedConnection;
  } catch (error) {
    metrics.failedConnections++;
    console.error('❌ MongoDB connection error:', error);

    throw new DatabaseError(
      `Failed to connect to MongoDB: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Get a specific collection from the database
 * Type-safe collection access
 */
export async function getCollection(
  collectionName: string
): Promise<Collection<any>> {
  const { db } = await connectToDatabase();
  return db.collection(collectionName);
}

/**
 * Get the database instance
 */
export async function getDatabase(): Promise<Db> {
  const { db } = await connectToDatabase();
  return db;
}

/**
 * Close database connection
 * Use this for graceful shutdown or cleanup
 */
export async function closeDatabase(): Promise<void> {
  if (cachedConnection) {
    try {
      await cachedConnection.client.close();
      console.log('👋 MongoDB connection closed');
    } catch (error) {
      console.error('Error closing MongoDB connection:', error);
    } finally {
      cachedConnection = null;
    }
  }
}

/**
 * Health check for database connection
 * Returns true if database is accessible
 */
export async function checkDatabaseHealth(): Promise<{
  healthy: boolean;
  latency?: number;
  error?: string;
}> {
  const startTime = Date.now();

  try {
    const { client } = await connectToDatabase();
    await client.db('admin').command({ ping: 1 });

    const latency = Date.now() - startTime;

    return {
      healthy: true,
      latency,
    };
  } catch (error) {
    return {
      healthy: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get connection metrics for monitoring
 */
export function getConnectionMetrics(): ConnectionMetrics & {
  cacheHitRate: string;
  uptime?: number;
} {
  const cacheHitRate = metrics.totalConnections > 0
    ? `${((metrics.cachedConnections / metrics.totalConnections) * 100).toFixed(2)}%`
    : '0%';

  const uptime = cachedConnection
    ? Date.now() - cachedConnection.connectedAt.getTime()
    : undefined;

  return {
    ...metrics,
    cacheHitRate,
    uptime,
  };
}

/**
 * Execute operation with automatic retry
 * Useful for handling transient errors
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 1000
): Promise<T> {
  let lastError: Error;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;

      if (attempt < maxRetries) {
        console.warn(`Retry attempt ${attempt}/${maxRetries} after error:`, error);
        await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
      }
    }
  }

  throw new DatabaseError(
    `Operation failed after ${maxRetries} retries: ${lastError!.message}`
  );
}

/**
 * Execute operation with timeout
 * Prevents long-running queries from blocking
 */
export async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number = 30000
): Promise<T> {
  return Promise.race([
    operation(),
    new Promise<T>((_, reject) =>
      setTimeout(
        () => reject(new DatabaseError(`Operation timed out after ${timeoutMs}ms`)),
        timeoutMs
      )
    ),
  ]);
}

/**
 * Batch operation helper
 * Splits large arrays into smaller batches
 */
export async function batchOperation<T, R>(
  items: T[],
  operation: (batch: T[]) => Promise<R>,
  batchSize: number = 100
): Promise<R[]> {
  const results: R[] = [];

  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const result = await operation(batch);
    results.push(result);
  }

  return results;
}

/**
 * Transaction helper
 * Wraps operations in a MongoDB transaction
 */
export async function withTransaction<T>(
  operation: (session: any) => Promise<T>
): Promise<T> {
  const { client } = await connectToDatabase();
  const session = client.startSession();

  try {
    session.startTransaction();
    const result = await operation(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Get database statistics
 */
export async function getDatabaseStats(): Promise<{
  collections: number;
  dataSize: number;
  storageSize: number;
  indexes: number;
  avgObjSize: number;
}> {
  try {
    const db = await getDatabase();
    const stats = await db.stats();

    return {
      collections: stats.collections,
      dataSize: stats.dataSize,
      storageSize: stats.storageSize,
      indexes: stats.indexes,
      avgObjSize: stats.avgObjSize,
    };
  } catch (error) {
    throw new DatabaseError(
      `Failed to get database stats: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Check if collection exists
 */
export async function collectionExists(collectionName: string): Promise<boolean> {
  try {
    const db = await getDatabase();
    const collections = await db.listCollections({ name: collectionName }).toArray();
    return collections.length > 0;
  } catch (error) {
    throw new DatabaseError(
      `Failed to check collection existence: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Drop collection (use with caution)
 */
export async function dropCollection(collectionName: string): Promise<boolean> {
  try {
    const db = await getDatabase();
    await db.dropCollection(collectionName);
    console.log(`🗑️ Dropped collection: ${collectionName}`);
    return true;
  } catch (error) {
    if ((error as any).code === 26) {
      // Collection doesn't exist
      return false;
    }
    throw new DatabaseError(
      `Failed to drop collection: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Get collection statistics
 */
export async function getCollectionStats(collectionName: string): Promise<{
  count: number;
  size: number;
  avgObjSize: number;
  storageSize: number;
  indexes: number;
}> {
  try {
    const db = await getDatabase();
    const stats = await db.command({ collStats: collectionName });

    return {
      count: stats.count,
      size: stats.size,
      avgObjSize: stats.avgObjSize,
      storageSize: stats.storageSize,
      indexes: stats.nindexes,
    };
  } catch (error) {
    throw new DatabaseError(
      `Failed to get collection stats: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

// ============================================================================
// GRACEFUL SHUTDOWN
// ============================================================================

/**
 * Setup graceful shutdown handlers
 * Ensures connections are closed properly
 */
if (typeof process !== 'undefined') {
  process.on('SIGINT', async () => {
    console.log('📛 SIGINT received, closing database connection...');
    await closeDatabase();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    console.log('📛 SIGTERM received, closing database connection...');
    await closeDatabase();
    process.exit(0);
  });
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  MongoClient,
  type Db,
  type Collection,
  type CachedConnection,
  type ConnectionMetrics,
};

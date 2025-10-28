import { MongoClient, Db, Collection, MongoClientOptions } from 'mongodb';
import { DatabaseError } from '@/types';

if (!process.env.MONGODB_URI) {
  throw new Error('MONGODB_URI environment variable is not defined');
}

if (!process.env.MONGODB_DB_NAME) {
  throw new Error('MONGODB_DB_NAME environment variable is not defined');
}

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME;

interface CachedConnection {
  client: MongoClient;
  db: Db;
}

// Global variable for caching the connection in serverless environment
let cachedConnection: CachedConnection | null = null;

const options: MongoClientOptions = {
  maxPoolSize: 10,
  minPoolSize: 5,
  maxIdleTimeMS: 60000,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  retryWrites: true,
  retryReads: true,
  w: 'majority',
};

/**
 * Connect to MongoDB with connection pooling for serverless
 * Reuses existing connection if available
 */
export async function connectToDatabase(): Promise<CachedConnection> {
  // Return cached connection if available
  if (cachedConnection && cachedConnection.client) {
    try {
      // Verify connection is still alive
      await cachedConnection.client.db('admin').command({ ping: 1 });
      return cachedConnection;
    } catch (error) {
      // Connection is stale, create new one
      console.warn('Stale MongoDB connection detected, creating new connection');
      cachedConnection = null;
    }
  }

  try {
    // Create new connection
    const client = await MongoClient.connect(MONGODB_URI, options);
    const db = client.db(MONGODB_DB_NAME);

    cachedConnection = { client, db };

    console.log('MongoDB connected successfully');
    return cachedConnection;
  } catch (error) {
    console.error('MongoDB connection error:', error);
    throw new DatabaseError(
      `Failed to connect to MongoDB: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Get a specific collection from the database
 */
export async function getCollection(
  collectionName: string
): Promise<Collection<any>> {
  const { db } = await connectToDatabase();
  return db.collection(collectionName);
}

/**
 * Initialize database with required collections and indexes
 */
export async function initializeDatabase(): Promise<void> {
  try {
    const { db } = await connectToDatabase();

    // Create time-series collection for market data
    const collections = await db.listCollections().toArray();
    const marketDataExists = collections.some((col) => col.name === 'market_data');

    if (!marketDataExists) {
      await db.createCollection('market_data', {
        timeseries: {
          timeField: 'timestamp',
          metaField: 'symbol',
          granularity: 'seconds',
        },
        expireAfterSeconds: 7776000, // 90 days
      });
      console.log('Created market_data time-series collection');
    }

    // Create time-series collection for sentiment data
    const sentimentExists = collections.some((col) => col.name === 'sentiment_data');

    if (!sentimentExists) {
      await db.createCollection('sentiment_data', {
        timeseries: {
          timeField: 'timestamp',
          metaField: 'symbol',
          granularity: 'minutes',
        },
        expireAfterSeconds: 2592000, // 30 days
      });
      console.log('Created sentiment_data time-series collection');
    }

    // Create indexes for market_data
    const marketDataCollection = db.collection('market_data');
    await marketDataCollection.createIndex({ symbol: 1, timestamp: -1 });
    await marketDataCollection.createIndex({ timestamp: -1 });

    // Create indexes for sentiment_data
    const sentimentDataCollection = db.collection('sentiment_data');
    await sentimentDataCollection.createIndex({ symbol: 1, timestamp: -1 });
    await sentimentDataCollection.createIndex({ timestamp: -1 });
    await sentimentDataCollection.createIndex({ label: 1 });

    // Create portfolios collection with indexes
    const portfolioCollection = db.collection('portfolios');
    await portfolioCollection.createIndex({ userId: 1 }, { unique: true });
    await portfolioCollection.createIndex({ lastUpdated: -1 });

    // Create watchlists collection with indexes
    const watchlistCollection = db.collection('watchlists');
    await watchlistCollection.createIndex({ userId: 1 });
    await watchlistCollection.createIndex({ userId: 1, name: 1 }, { unique: true });

    // Create alerts collection with indexes
    const alertsCollection = db.collection('alerts');
    await alertsCollection.createIndex({ userId: 1 });
    await alertsCollection.createIndex({ symbol: 1 });
    await alertsCollection.createIndex({ triggered: 1 });
    await alertsCollection.createIndex({ userId: 1, triggered: 1 });

    // Create users collection with indexes
    const usersCollection = db.collection('users');
    await usersCollection.createIndex({ email: 1 }, { unique: true });
    await usersCollection.createIndex({ upstoxUserId: 1 }, { sparse: true });

    console.log('Database initialization completed successfully');
  } catch (error) {
    console.error('Database initialization error:', error);
    throw new DatabaseError(
      `Failed to initialize database: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Close database connection (useful for cleanup)
 */
export async function closeDatabase(): Promise<void> {
  if (cachedConnection) {
    await cachedConnection.client.close();
    cachedConnection = null;
    console.log('MongoDB connection closed');
  }
}

/**
 * Health check for database connection
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    const { client } = await connectToDatabase();
    const result = await client.db('admin').command({ ping: 1 });
    return result.ok === 1;
  } catch (error) {
    console.error('Database health check failed:', error);
    return false;
  }
}

/**
 * Database Initialization Script
 * Run this after setting up MongoDB Atlas connection
 */

const { MongoClient } = require('mongodb');
require('dotenv').config({ path: '.env.local' });

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME;

if (!MONGODB_URI || !MONGODB_DB_NAME) {
  console.error('Error: MONGODB_URI and MONGODB_DB_NAME must be set in .env.local');
  process.exit(1);
}

async function initializeDatabase() {
  console.log('🚀 Starting database initialization...');

  let client;

  try {
    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    client = await MongoClient.connect(MONGODB_URI, {
      maxPoolSize: 10,
    });
    console.log('✅ Connected to MongoDB');

    const db = client.db(MONGODB_DB_NAME);

    // Get existing collections
    const collections = await db.listCollections().toArray();
    const collectionNames = collections.map((col) => col.name);

    // Create time-series collection for market data
    if (!collectionNames.includes('market_data')) {
      console.log('📊 Creating market_data time-series collection...');
      await db.createCollection('market_data', {
        timeseries: {
          timeField: 'timestamp',
          metaField: 'symbol',
          granularity: 'seconds',
        },
        expireAfterSeconds: 7776000, // 90 days
      });
      console.log('✅ Created market_data collection');
    } else {
      console.log('ℹ️  market_data collection already exists');
    }

    // Create time-series collection for sentiment data
    if (!collectionNames.includes('sentiment_data')) {
      console.log('💭 Creating sentiment_data time-series collection...');
      await db.createCollection('sentiment_data', {
        timeseries: {
          timeField: 'timestamp',
          metaField: 'symbol',
          granularity: 'minutes',
        },
        expireAfterSeconds: 2592000, // 30 days
      });
      console.log('✅ Created sentiment_data collection');
    } else {
      console.log('ℹ️  sentiment_data collection already exists');
    }

    // Create indexes for market_data
    console.log('🔍 Creating indexes for market_data...');
    const marketDataCollection = db.collection('market_data');
    await marketDataCollection.createIndex({ symbol: 1, timestamp: -1 });
    await marketDataCollection.createIndex({ timestamp: -1 });
    console.log('✅ Created market_data indexes');

    // Create indexes for sentiment_data
    console.log('🔍 Creating indexes for sentiment_data...');
    const sentimentDataCollection = db.collection('sentiment_data');
    await sentimentDataCollection.createIndex({ symbol: 1, timestamp: -1 });
    await sentimentDataCollection.createIndex({ timestamp: -1 });
    await sentimentDataCollection.createIndex({ label: 1 });
    console.log('✅ Created sentiment_data indexes');

    // Create portfolios collection with indexes
    console.log('💼 Creating portfolios collection...');
    const portfolioCollection = db.collection('portfolios');
    await portfolioCollection.createIndex({ userId: 1 }, { unique: true });
    await portfolioCollection.createIndex({ lastUpdated: -1 });
    console.log('✅ Created portfolios collection and indexes');

    // Create watchlists collection with indexes
    console.log('👁️  Creating watchlists collection...');
    const watchlistCollection = db.collection('watchlists');
    await watchlistCollection.createIndex({ userId: 1 });
    await watchlistCollection.createIndex({ userId: 1, name: 1 }, { unique: true });
    console.log('✅ Created watchlists collection and indexes');

    // Create alerts collection with indexes
    console.log('🔔 Creating alerts collection...');
    const alertsCollection = db.collection('alerts');
    await alertsCollection.createIndex({ userId: 1 });
    await alertsCollection.createIndex({ symbol: 1 });
    await alertsCollection.createIndex({ triggered: 1 });
    await alertsCollection.createIndex({ userId: 1, triggered: 1 });
    console.log('✅ Created alerts collection and indexes');

    // Create users collection with indexes
    console.log('👤 Creating users collection...');
    const usersCollection = db.collection('users');
    await usersCollection.createIndex({ email: 1 }, { unique: true });
    await usersCollection.createIndex({ upstoxUserId: 1 }, { sparse: true });
    console.log('✅ Created users collection and indexes');

    console.log('\n🎉 Database initialization completed successfully!');
    console.log('\n📋 Summary:');
    console.log('   - Time-series collections: market_data, sentiment_data');
    console.log('   - Standard collections: portfolios, watchlists, alerts, users');
    console.log('   - All indexes created');

  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    process.exit(1);
  } finally {
    if (client) {
      await client.close();
      console.log('\n👋 Database connection closed');
    }
  }
}

// Run initialization
initializeDatabase();

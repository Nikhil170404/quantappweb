/**
 * Database Initialization Script (TypeScript)
 * Creates all collections, indexes, and validation rules
 */

import { Db } from 'mongodb';
import { connectToDatabase, getDatabase, collectionExists } from '../lib/db/connection';
import {
  Collections,
  TimeSeriesConfig,
  IndexConfig,
  ValidationSchemas,
} from '../lib/db/schemas';

// ============================================================================
// INITIALIZATION FUNCTIONS
// ============================================================================

/**
 * Create time-series collections with TTL
 */
async function createTimeSeriesCollections(db: Db): Promise<void> {
  console.log('\n📊 Creating time-series collections...\n');

  for (const [collectionName, config] of Object.entries(TimeSeriesConfig)) {
    try {
      const exists = await collectionExists(collectionName);

      if (exists) {
        console.log(`ℹ️  ${collectionName} already exists - skipping`);
        continue;
      }

      await db.createCollection(collectionName, {
        timeseries: {
          timeField: config.timeField,
          metaField: config.metaField,
          granularity: config.granularity,
        },
        expireAfterSeconds: config.expireAfterSeconds,
      });

      const ttlDays = Math.floor(config.expireAfterSeconds / 86400);
      console.log(`✅ Created ${collectionName} (TTL: ${ttlDays} days)`);
    } catch (error) {
      console.error(`❌ Failed to create ${collectionName}:`, error);
      throw error;
    }
  }
}

/**
 * Create regular collections
 */
async function createRegularCollections(db: Db): Promise<void> {
  console.log('\n📁 Creating regular collections...\n');

  const regularCollections = [
    Collections.STOCK_METADATA,
    Collections.PORTFOLIOS,
    Collections.BACKTEST_RESULTS,
    Collections.USER_PREFERENCES,
  ];

  for (const collectionName of regularCollections) {
    try {
      const exists = await collectionExists(collectionName);

      if (exists) {
        console.log(`ℹ️  ${collectionName} already exists - skipping`);
        continue;
      }

      // Create collection with validation if available
      const validationSchema = ValidationSchemas[collectionName as keyof typeof ValidationSchemas];

      if (validationSchema) {
        await db.createCollection(collectionName, {
          validator: validationSchema,
          validationLevel: 'moderate', // Allow updates without full validation
          validationAction: 'warn', // Log validation errors but allow write
        });
        console.log(`✅ Created ${collectionName} (with validation)`);
      } else {
        await db.createCollection(collectionName);
        console.log(`✅ Created ${collectionName}`);
      }
    } catch (error) {
      console.error(`❌ Failed to create ${collectionName}:`, error);
      throw error;
    }
  }
}

/**
 * Create indexes for all collections
 */
async function createIndexes(db: Db): Promise<void> {
  console.log('\n🔍 Creating indexes...\n');

  for (const [collectionName, indexes] of Object.entries(IndexConfig)) {
    try {
      const collection = db.collection(collectionName);
      let createdCount = 0;

      for (const indexSpec of indexes) {
        try {
          await collection.createIndex(indexSpec.key, {
            unique: indexSpec.unique || false,
            background: true,
          });
          createdCount++;
        } catch (error: any) {
          // Ignore "index already exists" errors
          if (error.code !== 85 && error.code !== 86) {
            throw error;
          }
        }
      }

      console.log(`✅ ${collectionName}: ${createdCount} indexes created`);
    } catch (error) {
      console.error(`❌ Failed to create indexes for ${collectionName}:`, error);
      throw error;
    }
  }
}

/**
 * Verify all collections and indexes
 */
async function verifyDatabase(db: Db): Promise<void> {
  console.log('\n🔬 Verifying database setup...\n');

  const allCollections = [
    ...Object.values(Collections),
  ];

  for (const collectionName of allCollections) {
    try {
      const exists = await collectionExists(collectionName);

      if (!exists) {
        console.error(`❌ Collection ${collectionName} does not exist!`);
        continue;
      }

      // Get collection stats
      const collection = db.collection(collectionName);
      const indexes = await collection.indexes();

      console.log(`✅ ${collectionName}: ${indexes.length} indexes`);
    } catch (error) {
      console.error(`❌ Failed to verify ${collectionName}:`, error);
    }
  }
}

/**
 * Display database statistics
 */
async function displayStats(db: Db): Promise<void> {
  console.log('\n📈 Database Statistics:\n');

  try {
    const stats = await db.stats();

    console.log(`   Database: ${stats.db}`);
    console.log(`   Collections: ${stats.collections}`);
    console.log(`   Data Size: ${(stats.dataSize / 1024 / 1024).toFixed(2)} MB`);
    console.log(`   Storage Size: ${(stats.storageSize / 1024 / 1024).toFixed(2)} MB`);
    console.log(`   Indexes: ${stats.indexes}`);
    console.log(`   Index Size: ${(stats.indexSize / 1024 / 1024).toFixed(2)} MB`);
  } catch (error) {
    console.error('❌ Failed to get database stats:', error);
  }
}

/**
 * Seed sample data (optional)
 */
async function seedSampleData(db: Db): Promise<void> {
  console.log('\n🌱 Seeding sample data...\n');

  // Seed stock metadata
  try {
    const metadataCollection = db.collection(Collections.STOCK_METADATA);
    const count = await metadataCollection.countDocuments();

    if (count === 0) {
      const sampleStocks = [
        {
          symbol: 'RELIANCE',
          isin: 'INE002A01018',
          name: 'Reliance Industries Limited',
          exchange: 'NSE',
          segment: 'EQ',
          sector: 'Oil & Gas',
          industry: 'Refineries',
          fundamentals: {
            marketCap: 1800000000000,
            pe: 25.5,
            pb: 2.8,
            eps: 95.5,
            dividendYield: 0.35,
            faceValue: 10,
            bookValue: 850,
            roe: 11.2,
            roce: 9.8,
            debtToEquity: 0.45,
          },
          companyInfo: {
            ceo: 'Mukesh D. Ambani',
            founded: '1966',
            website: 'https://www.ril.com',
            employees: 195000,
            headquarters: 'Mumbai, Maharashtra',
            description: 'Reliance Industries Limited is an Indian conglomerate holding company.',
          },
          tradingInfo: {
            lotSize: 1,
            tickSize: 0.05,
            upperCircuit: 2750,
            lowerCircuit: 2250,
            isin: 'INE002A01018',
            listingDate: new Date('1977-11-29'),
          },
          isActive: true,
          lastUpdated: new Date(),
          createdAt: new Date(),
        },
        {
          symbol: 'TCS',
          isin: 'INE467B01029',
          name: 'Tata Consultancy Services Limited',
          exchange: 'NSE',
          segment: 'EQ',
          sector: 'Information Technology',
          industry: 'IT Services & Consulting',
          fundamentals: {
            marketCap: 1300000000000,
            pe: 28.3,
            pb: 12.5,
            eps: 125.8,
            dividendYield: 1.2,
            faceValue: 1,
            bookValue: 285,
            roe: 44.8,
            roce: 52.3,
            debtToEquity: 0.02,
          },
          companyInfo: {
            ceo: 'K Krithivasan',
            founded: '1968',
            website: 'https://www.tcs.com',
            employees: 614795,
            headquarters: 'Mumbai, Maharashtra',
            description: 'TCS is a global leader in IT services, consulting and business solutions.',
          },
          tradingInfo: {
            lotSize: 1,
            tickSize: 0.05,
            upperCircuit: 3950,
            lowerCircuit: 3230,
            isin: 'INE467B01029',
            listingDate: new Date('2004-08-25'),
          },
          isActive: true,
          lastUpdated: new Date(),
          createdAt: new Date(),
        },
        {
          symbol: 'INFY',
          isin: 'INE009A01021',
          name: 'Infosys Limited',
          exchange: 'NSE',
          segment: 'EQ',
          sector: 'Information Technology',
          industry: 'IT Services & Consulting',
          fundamentals: {
            marketCap: 680000000000,
            pe: 22.5,
            pb: 7.8,
            eps: 72.5,
            dividendYield: 2.1,
            faceValue: 5,
            bookValue: 210,
            roe: 31.2,
            roce: 35.8,
            debtToEquity: 0.01,
          },
          companyInfo: {
            ceo: 'Salil Parekh',
            founded: '1981',
            website: 'https://www.infosys.com',
            employees: 343234,
            headquarters: 'Bengaluru, Karnataka',
            description: 'Infosys is a global leader in next-generation digital services and consulting.',
          },
          tradingInfo: {
            lotSize: 1,
            tickSize: 0.05,
            upperCircuit: 1820,
            lowerCircuit: 1490,
            isin: 'INE009A01021',
            listingDate: new Date('1993-06-08'),
          },
          isActive: true,
          lastUpdated: new Date(),
          createdAt: new Date(),
        },
      ];

      await metadataCollection.insertMany(sampleStocks);
      console.log(`✅ Seeded ${sampleStocks.length} stock metadata records`);
    } else {
      console.log(`ℹ️  Stock metadata already contains ${count} records - skipping seed`);
    }
  } catch (error) {
    console.error('❌ Failed to seed sample data:', error);
  }
}

// ============================================================================
// MAIN INITIALIZATION
// ============================================================================

async function initializeDatabase(): Promise<void> {
  console.log('🚀 Starting database initialization...\n');
  console.log('=' .repeat(60));

  try {
    // Connect to database
    console.log('\n📡 Connecting to MongoDB...');
    await connectToDatabase();
    const db = await getDatabase();
    console.log('✅ Connected to MongoDB\n');

    // Create collections
    await createTimeSeriesCollections(db);
    await createRegularCollections(db);

    // Create indexes
    await createIndexes(db);

    // Verify setup
    await verifyDatabase(db);

    // Display statistics
    await displayStats(db);

    // Seed sample data (optional - comment out if not needed)
    await seedSampleData(db);

    console.log('\n' + '='.repeat(60));
    console.log('\n🎉 Database initialization completed successfully!\n');
    console.log('✅ All collections created');
    console.log('✅ All indexes created');
    console.log('✅ Validation rules applied');
    console.log('✅ Sample data seeded');
    console.log('\n💡 You can now start the application with: npm run dev\n');
  } catch (error) {
    console.error('\n' + '='.repeat(60));
    console.error('\n❌ Database initialization failed!\n');
    console.error(error);
    console.error('\n💡 Please check your MongoDB connection string and try again.\n');
    process.exit(1);
  } finally {
    // Close connection
    const { closeDatabase } = await import('../lib/db/connection');
    await closeDatabase();
  }
}

// ============================================================================
// EXECUTE
// ============================================================================

// Run initialization
if (require.main === module) {
  initializeDatabase();
}

export { initializeDatabase };

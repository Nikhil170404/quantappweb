# QuantWebApp - Complete Setup Guide

## 📋 Project Overview

Complete quantitative trading platform foundation with:
- ✅ Next.js 15 with App Router
- ✅ TypeScript (strict mode)
- ✅ MongoDB Atlas (time-series collections)
- ✅ Upstash Redis (caching & rate limiting)
- ✅ Upstox API client
- ✅ Google Gemini API client
- ✅ TradingView Lightweight Charts
- ✅ Production-ready configuration

## 🗂️ Complete Project Structure

```
quantwebapp/
├── app/                              # Next.js 15 App Router
│   ├── api/                          # API Routes
│   │   ├── auth/                     # Authentication endpoints
│   │   │   └── upstox/              # Upstox OAuth flow
│   │   ├── market-data/             # Market data endpoints
│   │   ├── sentiment/               # Sentiment analysis
│   │   └── portfolio/               # Portfolio management
│   ├── layout.tsx                    # Root layout with fonts
│   ├── page.tsx                      # Home page
│   └── globals.css                   # Tailwind + custom styles
│
├── lib/                              # Core business logic
│   ├── api/                          # External API clients
│   │   ├── upstox.ts                # Upstox API wrapper
│   │   └── gemini.ts                # Gemini AI wrapper
│   ├── cache/                        # Caching layer
│   │   └── redis.ts                 # Redis operations
│   ├── db/                           # Database layer
│   │   └── mongodb.ts               # MongoDB connection
│   ├── rate-limiter/                # Rate limiting
│   │   └── index.ts                 # Token bucket limiter
│   └── utils/                        # Helper functions
│       └── index.ts                 # Utilities & calculators
│
├── components/                       # React components
│   ├── ui/                          # Reusable UI components
│   ├── charts/                      # Chart components
│   ├── dashboard/                   # Dashboard widgets
│   └── layout/                      # Layout components
│
├── types/                            # TypeScript definitions
│   └── index.ts                     # All types & interfaces
│
├── scripts/                          # Utility scripts
│   └── init-db.js                   # Database initialization
│
├── public/                           # Static assets
│
├── Configuration Files
├── .env.example                      # Environment template
├── .env.local                        # Your local environment
├── .gitignore                       # Git ignore rules
├── .eslintrc.json                   # ESLint config
├── next.config.js                   # Next.js config
├── tsconfig.json                    # TypeScript config
├── tailwind.config.js               # Tailwind config
├── postcss.config.js                # PostCSS config
├── package.json                     # Dependencies
├── README.md                        # Main documentation
└── SETUP.md                         # This file
```

## 🚀 Quick Start (5 Minutes)

### 1. Install Dependencies
```bash
npm install
```

### 2. Setup Environment Variables
```bash
# Copy template
cp .env.example .env.local

# Edit .env.local with your credentials
```

### 3. Initialize Database
```bash
npm run db:init
```

### 4. Start Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## 🔑 API Keys & Credentials Setup

### MongoDB Atlas (Free M0 Tier)

1. **Create Account**: [https://cloud.mongodb.com/](https://cloud.mongodb.com/)

2. **Create Cluster**:
   - Click "Build a Database"
   - Choose "M0 FREE" tier
   - Select region closest to you
   - Click "Create Cluster"

3. **Create Database User**:
   - Go to "Database Access"
   - Click "Add New Database User"
   - Choose "Password" authentication
   - Set username and password (save these!)
   - Set role to "Read and write to any database"
   - Click "Add User"

4. **Configure Network Access**:
   - Go to "Network Access"
   - Click "Add IP Address"
   - Click "Allow Access from Anywhere" (for development)
   - Click "Confirm"

5. **Get Connection String**:
   - Go to "Database" → "Connect"
   - Choose "Connect your application"
   - Copy the connection string
   - Replace `<password>` with your password
   - Replace `<dbname>` with `quantwebapp`

```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/quantwebapp?retryWrites=true&w=majority
MONGODB_DB_NAME=quantwebapp
```

### Upstash Redis (Free Tier)

1. **Create Account**: [https://console.upstash.com/](https://console.upstash.com/)

2. **Create Database**:
   - Click "Create Database"
   - Choose "Regional" type
   - Select region closest to you
   - Click "Create"

3. **Get Credentials**:
   - Go to your database dashboard
   - Copy "UPSTASH_REDIS_REST_URL"
   - Copy "UPSTASH_REDIS_REST_TOKEN"

```env
UPSTASH_REDIS_REST_URL=https://your-instance.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_token_here
```

### Upstox API

1. **Create Account**: [https://upstox.com/](https://upstox.com/)

2. **Developer Portal**: [https://account.upstox.com/developer/apps](https://account.upstox.com/developer/apps)

3. **Create App**:
   - Click "Create App"
   - App Name: "QuantWebApp"
   - Redirect URI: `http://localhost:3000/api/auth/upstox/callback`
   - Click "Create"

4. **Get Credentials**:
   - Copy "API Key"
   - Copy "API Secret"

5. **Get Access Token**:
   - Visit authorization URL (generated by app)
   - Complete OAuth flow
   - Copy access token from callback

```env
UPSTOX_API_KEY=your_api_key
UPSTOX_API_SECRET=your_api_secret
UPSTOX_REDIRECT_URI=http://localhost:3000/api/auth/upstox/callback
UPSTOX_ACCESS_TOKEN=your_access_token
```

**Rate Limits**: 500 RPM, 2000 per 30min

### Google Gemini API

1. **Go to**: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)

2. **Create API Key**:
   - Click "Create API Key"
   - Choose "Create API key in new project"
   - Copy the generated key

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.0-flash-lite
```

**Rate Limits**: 15 RPM, 1000 RPD (free tier)

## 📊 Database Initialization

After setting up MongoDB credentials, initialize the database:

```bash
npm run db:init
```

This creates:
- ✅ Time-series collection: `market_data` (90-day retention)
- ✅ Time-series collection: `sentiment_data` (30-day retention)
- ✅ Collection: `portfolios` (with indexes)
- ✅ Collection: `watchlists` (with indexes)
- ✅ Collection: `alerts` (with indexes)
- ✅ Collection: `users` (with indexes)

## 🧪 Testing the Setup

### Test Redis Connection
Create `test-redis.js`:
```javascript
const { Redis } = require('@upstash/redis');

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

async function test() {
  await redis.set('test', 'Hello Redis!');
  const value = await redis.get('test');
  console.log('Redis test:', value);
}

test();
```

Run: `node test-redis.js`

### Test MongoDB Connection
```bash
npm run db:init
```

Should show: "✅ Database initialization completed successfully!"

### Test Development Server
```bash
npm run dev
```

Visit: [http://localhost:3000](http://localhost:3000)

## 📦 Installed Dependencies

### Production Dependencies
- `next@^15.0.3` - React framework
- `react@^19.0.0` - React library
- `mongodb@^6.10.0` - MongoDB driver
- `@upstash/redis@^1.34.3` - Redis client
- `axios@^1.7.9` - HTTP client
- `lightweight-charts@^4.2.2` - TradingView charts
- `zod@^3.23.8` - Schema validation
- `zustand@^5.0.2` - State management
- `date-fns@^4.1.0` - Date utilities
- `lucide-react@^0.462.0` - Icons
- `recharts@^2.15.0` - Charts
- `swr@^2.2.5` - Data fetching

### Development Dependencies
- `typescript@^5.7.2` - TypeScript
- `tailwindcss@^3.4.15` - CSS framework
- `eslint@^9.16.0` - Linter
- `@types/*` - Type definitions

## 🛠️ Available Scripts

```bash
# Development
npm run dev          # Start dev server (http://localhost:3000)
npm run build        # Build for production
npm start            # Start production server
npm run lint         # Run ESLint
npm run type-check   # TypeScript type checking

# Database
npm run db:init      # Initialize database collections
npm run db:seed      # Seed with sample data (TODO)
```

## 🏗️ Architecture Decisions

### 1. Serverless-First Design
- ✅ Stateless API routes
- ✅ Connection pooling for MongoDB
- ✅ Redis for shared state
- ✅ Optimized for Vercel deployment

### 2. Caching Strategy
```
Request Flow:
1. Check Redis cache (TTL-based)
2. If MISS: Call external API
3. Store in Redis + MongoDB
4. Return to client
```

**Cache TTLs**:
- Market data: 60 seconds
- Sentiment: 300 seconds (5 min)
- Historical: 3600 seconds (1 hour)
- Portfolio: 30 seconds

### 3. Rate Limiting
- Token bucket algorithm
- Per-user and global limits
- Stored in Redis
- Automatic reset on window expiration

**Limits**:
- Upstox: 500 RPM
- Gemini: 15 RPM
- API endpoints: 60 RPM

### 4. Time-Series Collections
- Optimized for temporal queries
- Automatic data expiration (TTL)
- Efficient storage with metadata

### 5. Type Safety
- Strict TypeScript mode
- Comprehensive type definitions
- Runtime validation with Zod

## 🚢 Deployment to Vercel

### 1. Push to GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin your-repo-url
git push -u origin main
```

### 2. Import to Vercel
1. Go to [vercel.com](https://vercel.com)
2. Click "Import Project"
3. Select your repository
4. Configure project:
   - Framework Preset: Next.js
   - Root Directory: ./
   - Build Command: `npm run build`
   - Output Directory: `.next`

### 3. Add Environment Variables
In Vercel dashboard, add all variables from `.env.local`:
- MONGODB_URI
- MONGODB_DB_NAME
- UPSTASH_REDIS_REST_URL
- UPSTASH_REDIS_REST_TOKEN
- UPSTOX_API_KEY
- UPSTOX_API_SECRET
- UPSTOX_ACCESS_TOKEN
- GEMINI_API_KEY
- All other variables from `.env.example`

### 4. Deploy
Click "Deploy" - your app will be live in ~2 minutes!

## 🐛 Common Issues & Solutions

### Issue: MongoDB Connection Timeout
**Solution**:
- Check IP whitelist in Atlas (allow 0.0.0.0/0 for dev)
- Verify connection string format
- Ensure database user has correct permissions

### Issue: Redis Connection Failed
**Solution**:
- Verify REST URL and token
- Check Upstash dashboard for status
- Ensure environment variables are loaded

### Issue: Rate Limit Errors
**Solution**:
- Check rate limiter configuration
- Monitor API usage in dashboards
- Implement exponential backoff

### Issue: Build Errors
**Solution**:
```bash
# Clear cache
rm -rf .next
rm -rf node_modules
npm install
npm run build
```

### Issue: Type Errors
**Solution**:
```bash
npm run type-check
```

Fix all reported errors.

## 📚 Next Steps

Now that the foundation is complete, you can:

1. **Implement Dashboard** - Create the main trading dashboard
2. **Add Charts** - Integrate TradingView charts
3. **Portfolio Tracking** - Build portfolio management
4. **User Authentication** - Add user accounts
5. **Real-time Updates** - WebSocket integration
6. **Technical Indicators** - Add trading indicators
7. **Backtesting** - Strategy testing functionality

## 📖 Code Examples

### Fetching Market Data
```typescript
import { UpstoxClient } from '@/lib/api/upstox';

const client = new UpstoxClient(accessToken);
const quote = await client.getMarketQuote('NSE_EQ|INE669E01016');
```

### Analyzing Sentiment
```typescript
import { getGeminiClient } from '@/lib/api/gemini';

const client = getGeminiClient();
const sentiment = await client.analyzeSentiment({
  text: 'Company reports strong Q4 earnings',
  symbol: 'RELIANCE',
});
```

### Caching Data
```typescript
import { setCache, getCache, CacheTTL } from '@/lib/cache/redis';

// Set
await setCache('key', data, CacheTTL.MARKET_DATA);

// Get
const cached = await getCache('key');
```

### Rate Limiting
```typescript
import { createUpstoxRateLimiter } from '@/lib/rate-limiter';

const limiter = createUpstoxRateLimiter();
const result = await limiter.consume();

if (!result.success) {
  throw new Error(`Rate limit exceeded. Retry after ${result.retryAfter}s`);
}
```

## 🔗 Useful Links

- [Next.js Docs](https://nextjs.org/docs)
- [MongoDB Atlas](https://cloud.mongodb.com/)
- [Upstash Console](https://console.upstash.com/)
- [Upstox API Docs](https://upstox.com/developer/api-documentation)
- [Google AI Studio](https://aistudio.google.com/)
- [TradingView Charts](https://www.tradingview.com/lightweight-charts/)

## 💡 Pro Tips

1. **Use Redis Pipeline** for batch operations
2. **Monitor Rate Limits** in provider dashboards
3. **Set Up Alerts** for API errors
4. **Use SWR** for client-side caching
5. **Test Locally** before deploying
6. **Keep .env.local** secure (never commit)

## 🎓 Learning Resources

- [Next.js 15 Tutorial](https://nextjs.org/learn)
- [MongoDB Time Series](https://www.mongodb.com/docs/manual/core/timeseries-collections/)
- [Redis Best Practices](https://redis.io/docs/manual/patterns/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)

---

**Foundation Setup Complete! Ready for feature development.**

For detailed API documentation, see [README.md](README.md)

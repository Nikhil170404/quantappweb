# QuantWebApp - Quantitative Trading Platform

A production-ready quantitative trading web application built with Next.js 15, featuring real-time market data from Upstox, AI-powered sentiment analysis using Google Gemini, and comprehensive portfolio management.

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         CLIENT (Browser)                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐ │
│  │   Dashboard  │  │   Portfolio  │  │  TradingView Charts      │ │
│  └──────────────┘  └──────────────┘  └──────────────────────────┘ │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                    ┌────────▼─────────┐
                    │   Next.js 15     │
                    │   (App Router)   │
                    └────────┬─────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
   ┌────▼─────┐       ┌─────▼──────┐      ┌─────▼──────┐
   │  Cache   │       │   Rate     │      │  Business  │
   │  Layer   │       │  Limiter   │      │   Logic    │
   │ (Redis)  │       │  (Redis)   │      │            │
   └────┬─────┘       └─────┬──────┘      └─────┬──────┘
        │                   │                    │
        │      ┌────────────┴────────────┐       │
        │      │                         │       │
   ┌────▼──────▼───┐              ┌─────▼───────▼────┐
   │  External APIs │              │    Database      │
   ├────────────────┤              │  MongoDB Atlas   │
   │  - Upstox API  │              │  (Time-Series)   │
   │  - Gemini API  │              └──────────────────┘
   └────────────────┘

                    DATA FLOW
                    ─────────

1. User Request → Next.js API Route
2. Rate Limiter Check (Redis)
3. Cache Check (Redis) → If HIT: Return
4. If MISS: External API Call (Upstox/Gemini)
5. Store in Cache (Redis) + Database (MongoDB)
6. Return to Client
```

## 🚀 Tech Stack

### Core
- **Next.js 15** - React framework with App Router
- **TypeScript** - Strict mode enabled
- **Tailwind CSS** - Utility-first styling

### Data & State
- **MongoDB Atlas** - Time-series database (M0 Free Tier)
- **Upstash Redis** - Caching & rate limiting (500K commands/month)
- **SWR** - Client-side data fetching
- **Zustand** - State management

### APIs
- **Upstox API** - Real-time market data
- **Google Gemini 2.5 Flash-Lite** - AI sentiment analysis

### Charts & Visualization
- **TradingView Lightweight Charts** - Professional trading charts
- **Recharts** - Statistical visualizations

## 📁 Project Structure

```
quantwebapp/
├── app/                          # Next.js 15 App Router
│   ├── api/                      # API Routes
│   │   ├── market-data/         # Market data endpoints
│   │   ├── sentiment/           # Sentiment analysis endpoints
│   │   ├── portfolio/           # Portfolio management
│   │   └── auth/                # Authentication
│   ├── layout.tsx               # Root layout
│   ├── page.tsx                 # Home page
│   └── globals.css              # Global styles
├── lib/                         # Core business logic
│   ├── db/                      # Database utilities
│   │   └── mongodb.ts           # MongoDB connection & queries
│   ├── cache/                   # Caching layer
│   │   └── redis.ts             # Redis operations
│   ├── api/                     # External API clients
│   │   ├── upstox.ts           # Upstox API client
│   │   └── gemini.ts           # Gemini API client
│   ├── rate-limiter/           # Rate limiting
│   │   └── index.ts            # Token bucket implementation
│   └── utils/                   # Helper functions
│       └── index.ts            # Utilities
├── components/                  # React components
│   ├── ui/                     # Reusable UI components
│   ├── charts/                 # Chart components
│   ├── dashboard/              # Dashboard widgets
│   └── layout/                 # Layout components
├── types/                       # TypeScript definitions
│   └── index.ts                # All type definitions
├── public/                      # Static assets
├── scripts/                     # Utility scripts
│   └── init-db.js              # Database initialization
├── .env.example                 # Environment variables template
├── next.config.js              # Next.js configuration
├── tsconfig.json               # TypeScript configuration
├── tailwind.config.js          # Tailwind CSS configuration
└── package.json                # Dependencies
```

## 🔧 Installation & Setup

### Prerequisites
- Node.js ≥ 20.0.0
- npm ≥ 10.0.0
- MongoDB Atlas account (free M0 tier)
- Upstash Redis account (free tier)
- Upstox developer account
- Google AI Studio account (Gemini API)

### Step 1: Clone and Install

```bash
# Navigate to project directory
cd quantwebapp

# Install dependencies
npm install
```

### Step 2: Environment Variables

1. Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

2. Fill in the required values:

#### MongoDB Atlas Setup
1. Go to [MongoDB Atlas](https://cloud.mongodb.com/)
2. Create a free M0 cluster
3. Create a database user
4. Get connection string and update:
```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/quantwebapp?retryWrites=true&w=majority
MONGODB_DB_NAME=quantwebapp
```

#### Upstash Redis Setup
1. Go to [Upstash Console](https://console.upstash.com/)
2. Create a new Redis database (free tier)
3. Copy REST URL and Token:
```env
UPSTASH_REDIS_REST_URL=https://your-instance.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_token_here
```

#### Upstox API Setup
1. Go to [Upstox Developer Portal](https://account.upstox.com/developer/apps)
2. Create a new app
3. Get API credentials:
```env
UPSTOX_API_KEY=your_api_key
UPSTOX_API_SECRET=your_api_secret
UPSTOX_REDIRECT_URI=http://localhost:3000/api/auth/upstox/callback
UPSTOX_ACCESS_TOKEN=your_access_token
```

#### Google Gemini Setup
1. Go to [Google AI Studio](https://aistudio.google.com/apikey)
2. Create an API key:
```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.0-flash-lite
```

### Step 3: Initialize Database

```bash
npm run db:init
```

This will:
- Create time-series collections for market data and sentiment
- Set up all required indexes
- Configure TTL (Time To Live) policies

### Step 4: Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Step 5: Build for Production

```bash
npm run build
npm start
```

## 🎯 Rate Limiting Strategy

### Upstox API
- **Limit**: 500 requests per minute (RPM)
- **Extended**: 2000 requests per 30 minutes
- **Strategy**: Token bucket with Redis
- **Cache TTL**: 60 seconds for real-time data

### Gemini API
- **Limit**: 15 requests per minute (RPM)
- **Daily**: 1000 requests per day (RPD)
- **Strategy**: Sequential processing with delays
- **Cache TTL**: 300 seconds (5 minutes)

### Implementation
All rate limiting is handled automatically by the `RateLimiter` class using Redis:
- Tracks requests per identifier (user/global)
- Returns retry-after time on limit exceeded
- Automatic reset on window expiration

## 💾 Caching Strategy

### Cache Layers

1. **Redis Cache (L1)**
   - Real-time market data: 60s TTL
   - Sentiment analysis: 300s TTL
   - Historical data: 3600s TTL
   - Portfolio data: 30s TTL

2. **Database (L2)**
   - Time-series collections with automatic expiration
   - Market data: 90 days retention
   - Sentiment data: 30 days retention

### Cache Invalidation
- Automatic expiration via TTL
- Manual invalidation on data updates
- Pattern-based deletion for bulk operations

## 🛡️ Error Handling

### Error Types
- `AppError` - Base application error
- `RateLimitError` - Rate limit exceeded (429)
- `CacheError` - Redis operation failed
- `DatabaseError` - MongoDB operation failed
- `APIError` - External API request failed

### Error Flow
1. Errors are caught at API route level
2. Appropriate HTTP status codes returned
3. Client-friendly error messages
4. Detailed logging for debugging

## 📊 Data Flow Explained

### Real-time Market Data Flow
```
User Request
    ↓
Check Redis Cache (60s TTL)
    ↓ (Cache MISS)
Check Rate Limit (500 RPM)
    ↓
Call Upstox API
    ↓
Store in Redis + MongoDB
    ↓
Return to Client
```

### Sentiment Analysis Flow
```
User Request
    ↓
Check Redis Cache (300s TTL)
    ↓ (Cache MISS)
Check Rate Limit (15 RPM)
    ↓
Call Gemini API
    ↓
Parse & Validate Response
    ↓
Store in Redis + MongoDB
    ↓
Return to Client
```

## 🚢 Deployment (Vercel)

### Prerequisites
- Vercel account
- GitHub repository

### Steps
1. Push code to GitHub
2. Import project in Vercel
3. Add environment variables in Vercel dashboard
4. Deploy

### Serverless Optimization
- Automatic code splitting
- Edge caching enabled
- Connection pooling for MongoDB
- Stateless Redis client

## 🔑 Key Design Decisions

### 1. **Serverless-First Architecture**
   - Optimized for Vercel deployment
   - Stateless design with external state (Redis/MongoDB)
   - Connection pooling for database efficiency

### 2. **Time-Series Collections**
   - MongoDB time-series for efficient OHLC data storage
   - Automatic data expiration (TTL)
   - Optimized queries with metadata indexing

### 3. **Multi-Layer Caching**
   - Redis for hot data (sub-second access)
   - MongoDB for warm data (archival + analytics)
   - Smart TTL based on data volatility

### 4. **Rate Limiting**
   - Per-user and global limits
   - Graceful degradation on limit exceeded
   - Automatic retry-after headers

### 5. **Type Safety**
   - Strict TypeScript mode
   - Zod for runtime validation
   - Comprehensive type definitions

### 6. **Error Handling**
   - Custom error classes for different scenarios
   - Consistent API response format
   - Detailed logging without exposing internals

## 📈 Performance Optimizations

- **Bundle Optimization**: Package imports optimized for tree-shaking
- **Image Optimization**: Next.js Image component with AVIF/WebP
- **Code Splitting**: Automatic route-based splitting
- **Redis Pipeline**: Batch operations for multiple keys
- **MongoDB Indexes**: Optimized queries with proper indexing
- **SWR**: Client-side caching and revalidation

## 🔐 Security Features

- HTTPS enforcement
- Security headers (CSP, HSTS, etc.)
- API key validation
- Rate limiting per user
- Input sanitization
- No sensitive data in logs

## 📝 Available Scripts

```bash
npm run dev          # Start development server
npm run build        # Build for production
npm start            # Start production server
npm run lint         # Run ESLint
npm run type-check   # TypeScript type checking
npm run db:init      # Initialize database
```

## 🐛 Troubleshooting

### MongoDB Connection Issues
- Verify connection string format
- Check IP whitelist in Atlas (allow 0.0.0.0/0 for development)
- Ensure database user has read/write permissions

### Redis Connection Issues
- Verify REST URL and token
- Check Upstash dashboard for connection limits
- Ensure environment variables are loaded

### Rate Limit Errors
- Check rate limiter configuration
- Verify Redis is working properly
- Monitor API usage in provider dashboards

### Build Errors
- Clear `.next` folder and rebuild
- Verify all dependencies are installed
- Check TypeScript errors with `npm run type-check`

## 📚 Next Steps

This foundation is ready for:
1. **Feature Implementation**: Dashboard, charts, portfolio tracking
2. **Authentication**: User management and session handling
3. **Real-time Updates**: WebSocket integration for live data
4. **Advanced Analytics**: Technical indicators and signals
5. **Backtesting**: Historical strategy testing

## 📄 License

MIT License - see LICENSE file for details

## 🤝 Contributing

Contributions are welcome! Please read CONTRIBUTING.md for guidelines.

## 📞 Support

For issues and questions:
- GitHub Issues: [Create an issue](https://github.com/yourusername/quantwebapp/issues)
- Documentation: Check this README and code comments
- Community: Join our Discord server

---

**Built with ❤️ for quantitative traders**
#   q u a n t a p p w e b  
 
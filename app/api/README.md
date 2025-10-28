# API Documentation

**Production-Ready Next.js API Routes**

Complete REST API for the quantitative trading platform with comprehensive rate limiting, caching, and error handling.

---

## Overview

All API routes are built with:
- **Rate Limiting:** Upstash Redis-based sliding window
- **Smart Caching:** Timestamp-bucketed cache keys with automatic TTL
- **Request Validation:** Zod schema validation
- **Error Handling:** Standardized error responses
- **CORS Support:** Configurable cross-origin requests
- **Performance Monitoring:** Request timing and logging

---

## Base URL

```
Development: http://localhost:3000/api
Production:  https://your-domain.com/api
```

---

## Authentication

Currently, most routes are public. For protected routes:

```http
X-API-Key: your_api_key_here
```

Set `API_SECRET_KEY` in your `.env` file.

---

## Rate Limits

| Tier | Limit | Routes |
|------|-------|--------|
| High | 100 req/min | `/stocks/[symbol]/quote` |
| Medium | 50 req/min | `/stocks/analyze`, `/stocks/[symbol]/signals`, `/stocks/[symbol]/chart-data` |
| Low | 20 req/min | `/stocks/screener`, `/portfolio/performance` |
| Very Low | 5 req/min | `/backtest` |

### Rate Limit Headers

All responses include:
```http
X-RateLimit-Limit: 50
X-RateLimit-Remaining: 47
X-RateLimit-Reset: 1698765432000
```

When rate limit is exceeded (429):
```http
Retry-After: 42
```

---

## Cache Headers

Responses include cache status:
```http
X-Cache: HIT   # Served from cache
X-Cache: MISS  # Freshly generated
```

---

## Error Responses

All errors follow this format:

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "requestId": "req_1234567890_abc123",
  "details": {}
}
```

### HTTP Status Codes

- `200` - Success
- `400` - Bad Request (validation error)
- `401` - Unauthorized (missing/invalid API key)
- `429` - Too Many Requests (rate limit exceeded)
- `500` - Internal Server Error

---

## API Routes

### 1. POST /api/stocks/analyze

Analyze multiple stocks with signals, risk scores, and sentiment.

**Rate Limit:** 50 req/min
**Cache:** 15 seconds

#### Request

```http
POST /api/stocks/analyze
Content-Type: application/json

{
  "symbols": ["RELIANCE", "TCS", "INFY"],
  "includeSentiment": true,
  "includeTechnicals": true,
  "timeframe": "1HOUR"
}
```

**Parameters:**
- `symbols` (string[], required) - Array of stock symbols (max 20)
- `includeSentiment` (boolean, optional) - Include sentiment analysis (default: true)
- `includeTechnicals` (boolean, optional) - Include technical indicators (default: true)
- `timeframe` (enum, optional) - `5MIN` | `15MIN` | `1HOUR` | `DAILY` (default: `1HOUR`)

#### Response

```json
{
  "data": [
    {
      "symbol": "RELIANCE",
      "signal": {
        "type": "STRONG_BUY",
        "confidence": 85,
        "entryPrice": 2500,
        "targetPrice": 2650,
        "stopLoss": 2425,
        "riskReward": 2.0,
        "timeframe": "1HOUR",
        "riskLevel": "MEDIUM",
        "riskScore": 35,
        "sentiment": 0.75,
        "strategies": [...],
        "reasoning": [...]
      },
      "quote": {
        "price": 2500,
        "change": 25,
        "changePercent": 1.01,
        "volume": 5000000
      },
      "sentiment": {
        "score": 0.75,
        "label": "BULLISH",
        "confidence": 85
      },
      "technicals": {
        "rsi": 45,
        "macd": "BULLISH",
        "trend": "UPTREND"
      }
    }
  ],
  "meta": {
    "requestId": "req_1234567890_abc123",
    "totalSymbols": 3,
    "successCount": 3,
    "errorCount": 0,
    "executionTime": 245,
    "cached": false
  }
}
```

---

### 2. GET /api/stocks/[symbol]/quote

Get live price quote for a single symbol.

**Rate Limit:** 100 req/min
**Cache:** 15 seconds

#### Request

```http
GET /api/stocks/RELIANCE/quote
```

#### Response

```json
{
  "symbol": "RELIANCE",
  "price": 2500.50,
  "open": 2480.00,
  "high": 2520.00,
  "low": 2475.00,
  "previousClose": 2480.00,
  "change": 20.50,
  "changePercent": 0.83,
  "volume": 5250000,
  "avgVolume": 4500000,
  "marketCap": 250000000000,
  "timestamp": "2025-10-26T18:30:00.000Z"
}
```

---

### 3. GET /api/stocks/[symbol]/signals

Get trading signals for a single symbol.

**Rate Limit:** 50 req/min
**Cache:** 1 minute

#### Request

```http
GET /api/stocks/TCS/signals
```

#### Response

```json
{
  "symbol": "TCS",
  "signal": {
    "type": "BUY",
    "confidence": 72,
    "entryPrice": 3500,
    "targetPrice": 3675,
    "stopLoss": 3437.50,
    "riskReward": 2.8,
    "riskLevel": "LOW",
    "timeframe": "1HOUR"
  },
  "strategies": [
    {
      "name": "Momentum",
      "signal": "BUY",
      "weight": 0.15,
      "contribution": 5.25,
      "reasoning": "Strong uptrend: Price above 50-SMA with 2.1x volume."
    },
    ...
  ],
  "reasoning": [
    "Strong uptrend: Price above 50-SMA with 2.1x volume.",
    "Bullish MACD crossover. Histogram: 12.45.",
    "Price 4.2% below 20-SMA. Mean reversion expected upward."
  ],
  "explanation": "=== TCS Trading Signal ===\n...",
  "timestamp": "2025-10-26T18:30:00.000Z"
}
```

---

### 4. POST /api/stocks/screener

Screen stocks based on criteria.

**Rate Limit:** 20 req/min
**Cache:** 1 minute

#### Request

```http
POST /api/stocks/screener
Content-Type: application/json

{
  "riskLevel": "MEDIUM",
  "signalType": "BUY",
  "minConfidence": 70,
  "maxResults": 10,
  "sortBy": "confidence"
}
```

**Parameters:**
- `riskLevel` (enum, optional) - `LOW` | `MEDIUM` | `HIGH`
- `signalType` (enum, optional) - `BUY` | `SELL`
- `minConfidence` (number, optional) - 0-100 (default: 50)
- `maxResults` (number, optional) - 1-100 (default: 20)
- `sortBy` (enum, optional) - `confidence` | `riskReward` | `riskScore` (default: `confidence`)

#### Response

```json
{
  "results": [
    {
      "symbol": "RELIANCE",
      "signal": "STRONG_BUY",
      "confidence": 85,
      "entryPrice": 2500,
      "targetPrice": 2650,
      "stopLoss": 2425,
      "riskReward": 2.0,
      "riskLevel": "MEDIUM",
      "riskScore": 35,
      "sentiment": 0.75,
      "potentialReturn": 6.0,
      "reasoning": [...]
    },
    ...
  ],
  "meta": {
    "totalScanned": 15,
    "totalMatched": 10,
    "criteria": {...},
    "timestamp": "2025-10-26T18:30:00.000Z"
  }
}
```

---

### 5. GET /api/stocks/[symbol]/news

Get news articles with sentiment analysis.

**Rate Limit:** 30 req/min
**Cache:** 30 minutes

#### Request

```http
GET /api/stocks/INFY/news
```

#### Response

```json
{
  "symbol": "INFY",
  "articles": [
    {
      "id": "1",
      "title": "INFY Reports Strong Q4 Earnings, Beats Estimates",
      "description": "Company exceeded analyst expectations...",
      "source": "Economic Times",
      "url": "https://example.com/news/1",
      "publishedAt": "2025-10-26T16:30:00.000Z",
      "sentiment": {
        "score": 0.75,
        "label": "BULLISH",
        "confidence": 88
      },
      "impact": "HIGH",
      "keywords": ["earnings", "revenue growth", "beat estimates"]
    },
    ...
  ],
  "summary": {
    "totalArticles": 5,
    "avgSentiment": 0.52,
    "bullishCount": 3,
    "bearishCount": 1,
    "neutralCount": 1,
    "highImpactCount": 2
  },
  "timestamp": "2025-10-26T18:30:00.000Z"
}
```

---

### 6. GET /api/stocks/[symbol]/chart-data

Get OHLCV data for charting.

**Rate Limit:** 50 req/min
**Cache:** 5 minutes

#### Request

```http
GET /api/stocks/HDFC/chart-data?interval=1hour&limit=100
```

**Query Parameters:**
- `interval` (enum, optional) - `1min` | `5min` | `15min` | `1hour` | `1day` (default: `1hour`)
- `from` (string, optional) - ISO date string
- `to` (string, optional) - ISO date string
- `limit` (number, optional) - 1-1000 (default: 100)

#### Response

```json
{
  "symbol": "HDFC",
  "interval": "1hour",
  "candles": [
    {
      "timestamp": 1698765432000,
      "open": 1600,
      "high": 1615,
      "low": 1595,
      "close": 1610,
      "volume": 1250000
    },
    ...
  ],
  "meta": {
    "count": 100,
    "from": "2025-10-22T00:00:00.000Z",
    "to": "2025-10-26T18:00:00.000Z"
  }
}
```

---

### 7. POST /api/backtest

Backtest a trading strategy.

**Rate Limit:** 5 req/min
**Cache:** 1 hour (by strategy hash)

#### Request

```http
POST /api/backtest
Content-Type: application/json

{
  "symbols": ["RELIANCE", "TCS"],
  "startDate": "2024-01-01",
  "endDate": "2024-12-31",
  "initialCapital": 100000,
  "strategy": {
    "weights": {
      "meanReversion": 0.20,
      "momentum": 0.20,
      "rsi": 0.10,
      "macd": 0.15,
      "vwap": 0.10,
      "orderFlow": 0.10,
      "volumeProfile": 0.10,
      "sentimentDarkPool": 0.05
    },
    "minConfidence": 60,
    "riskLevel": "MEDIUM"
  }
}
```

#### Response

```json
{
  "summary": {
    "initialCapital": 100000,
    "finalCapital": 122500,
    "totalReturn": 22500,
    "totalReturnPercent": 22.5,
    "totalTrades": 45,
    "winningTrades": 28,
    "losingTrades": 17,
    "winRate": 62.22,
    "avgWin": 1250,
    "avgLoss": 680,
    "profitFactor": 1.84,
    "sharpeRatio": 1.65,
    "maxDrawdown": 8500,
    "maxDrawdownPercent": 7.82
  },
  "trades": [...],
  "equityCurve": [...],
  "meta": {
    "symbols": ["RELIANCE", "TCS"],
    "period": {
      "from": "2024-01-01T00:00:00.000Z",
      "to": "2024-12-31T23:59:59.000Z",
      "days": 365
    },
    "strategyHash": "a1b2c3d4",
    "executionTime": 1845
  }
}
```

---

### 8. GET /api/portfolio/performance

Get portfolio performance metrics.

**Rate Limit:** 20 req/min
**Cache:** 5 minutes

#### Request

```http
GET /api/portfolio/performance
```

#### Response

```json
{
  "holdings": [
    {
      "symbol": "RELIANCE",
      "quantity": 10,
      "avgCost": 2400,
      "currentPrice": 2500,
      "marketValue": 25000,
      "unrealizedPnL": 1000,
      "unrealizedPnLPercent": 4.17,
      "allocation": 25,
      "dayChange": 50,
      "dayChangePercent": 2.0
    },
    ...
  ],
  "metrics": {
    "totalValue": 110000,
    "totalCost": 100000,
    "totalPnL": 10000,
    "totalPnLPercent": 10.0,
    "todayPnL": 500,
    "todayPnLPercent": 0.45,
    "cash": 5000,
    "invested": 105000,
    "allocation": {
      "stocks": 95.45,
      "cash": 4.55
    }
  },
  "performance": {
    "day": 1.5,
    "week": 3.2,
    "month": 5.8,
    "year": 15.4,
    "all": 22.1
  },
  "topGainers": [...],
  "topLosers": [...],
  "riskMetrics": {
    "beta": 1.15,
    "sharpeRatio": 1.8,
    "volatility": 18.5,
    "maxDrawdown": -12.3
  },
  "timestamp": "2025-10-26T18:30:00.000Z"
}
```

---

## Example Requests

### cURL

```bash
# Analyze stocks
curl -X POST http://localhost:3000/api/stocks/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "symbols": ["RELIANCE", "TCS"],
    "includeSentiment": true,
    "timeframe": "1HOUR"
  }'

# Get quote
curl http://localhost:3000/api/stocks/RELIANCE/quote

# Screen stocks
curl -X POST http://localhost:3000/api/stocks/screener \
  -H "Content-Type: application/json" \
  -d '{
    "signalType": "BUY",
    "minConfidence": 70,
    "sortBy": "confidence"
  }'
```

### JavaScript/TypeScript

```typescript
// Analyze stocks
const response = await fetch('http://localhost:3000/api/stocks/analyze', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    symbols: ['RELIANCE', 'TCS'],
    includeSentiment: true,
    timeframe: '1HOUR'
  })
});

const data = await response.json();

// Check rate limits
const remaining = response.headers.get('X-RateLimit-Remaining');
console.log(`Requests remaining: ${remaining}`);
```

---

## Performance

All routes are optimized for serverless deployment:

- **P95 Latency:** <500ms
- **Cold Start:** <1s
- **Cache Hit Rate:** ~80% (depending on traffic patterns)
- **Memory Usage:** ~100-200MB per request

---

## Deployment

### Environment Variables

Required:
```env
UPSTASH_REDIS_REST_URL=https://your-redis.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-token
API_SECRET_KEY=your-secret-key
```

Optional:
```env
NEXT_PUBLIC_APP_URL=https://your-domain.com
```

### Vercel Deployment

```bash
npm run build
vercel deploy --prod
```

---

## Monitoring

All requests are logged with:
- Request ID
- Method and URL
- IP address
- Response status
- Execution time
- Cache hit/miss

Example log:
```
[req_1234567890_abc123] POST /api/stocks/analyze - 200 - 245ms (cache)
```

---

## Future Enhancements

1. **WebSocket Support** - Real-time price updates
2. **GraphQL API** - Flexible querying
3. **Webhooks** - Event notifications
4. **API Versioning** - `/api/v2/...`
5. **Response Compression** - gzip/brotli
6. **Enhanced Auth** - JWT tokens, OAuth
7. **Admin Routes** - Cache management, analytics

---

## Support

For issues or questions:
- Check this documentation
- Review the middleware code: [lib/api/middleware.ts](../../lib/api/middleware.ts)
- Examine route implementations in `app/api/`

**Happy Trading! 📊**

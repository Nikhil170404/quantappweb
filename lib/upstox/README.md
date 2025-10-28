# Upstox API Client - Complete Documentation

Production-grade Upstox API client with rate limiting, caching, WebSocket support, and comprehensive error handling.

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Market Data](#market-data)
- [Order Management](#order-management)
- [Portfolio Management](#portfolio-management)
- [WebSocket Streaming](#websocket-streaming)
- [Rate Limiting](#rate-limiting)
- [Caching](#caching)
- [Error Handling](#error-handling)
- [Monitoring](#monitoring)
- [Best Practices](#best-practices)

## Installation

```bash
npm install axios ws
```

## Quick Start

###Basic Usage

```typescript
import { createUpstoxClient } from '@/lib/upstox/client';

// Create client
const client = createUpstoxClient({
  apiKey: process.env.UPSTOX_API_KEY!,
  apiSecret: process.env.UPSTOX_API_SECRET!,
  accessToken: process.env.UPSTOX_ACCESS_TOKEN!,
});

// Get last traded price
const ltpData = await client.getLTP(['NSE_EQ|INE002A01018']); // RELIANCE

console.log(ltpData);
// {
//   'NSE_EQ|INE002A01018': {
//     instrumentKey: 'NSE_EQ|INE002A01018',
//     lastPrice: 2450.50,
//     lastTradeTime: '2024-01-15T15:29:59+05:30'
//   }
// }
```

## Configuration

### Client Options

```typescript
interface UpstoxClientConfig {
  apiKey: string;              // Required
  apiSecret: string;           // Required
  accessToken: string;         // Required
  redirectUri?: string;        // For OAuth
  baseUrl?: string;            // Default: https://api.upstox.com/v2
  timeout?: number;            // Default: 10000ms
  maxRetries?: number;         // Default: 3
  retryDelay?: number;         // Default: 1000ms
  enableCache?: boolean;       // Default: true
  enableRateLimit?: boolean;   // Default: true
}
```

### Example with Custom Config

```typescript
const client = createUpstoxClient({
  apiKey: 'your_api_key',
  apiSecret: 'your_api_secret',
  accessToken: 'your_access_token',
  timeout: 15000,              // 15 seconds
  maxRetries: 5,               // Retry 5 times
  enableCache: true,           // Enable caching
  enableRateLimit: true,       // Enable rate limiting
});
```

## Market Data

### Get Last Traded Price (LTP)

```typescript
// Single symbol
const ltp = await client.getLTP(['NSE_EQ|INE002A01018']);

// Multiple symbols (batch - up to 100)
const ltps = await client.getLTP([
  'NSE_EQ|INE002A01018', // RELIANCE
  'NSE_EQ|INE467B01029', // TCS
  'NSE_EQ|INE009A01021', // INFY
]);

// More than 100 symbols (automatic batching)
const symbols = [...Array(250)].map((_, i) => `NSE_EQ|SYMBOL${i}`);
const allLtps = await client.getLTPBatch(symbols); // Handles batching automatically
```

**Cache TTL**: 15 seconds
**Rate Limit**: Yes

### Get OHLC Data

```typescript
// Get OHLC for symbols
const ohlc = await client.getOHLC([
  'NSE_EQ|INE002A01018',
  'NSE_EQ|INE467B01029',
]);

console.log(ohlc);
// {
//   'NSE_EQ|INE002A01018': {
//     instrumentKey: 'NSE_EQ|INE002A01018',
//     openPrice: 2430.00,
//     highPrice: 2465.50,
//     lowPrice: 2425.00,
//     closePrice: 2450.50,
//     lastPrice: 2452.75,
//     lastTradeTime: '2024-01-15T15:29:59+05:30'
//   }
// }
```

**Cache TTL**: 15 seconds
**Rate Limit**: Yes

### Get Full Market Quote

```typescript
// Get full quote with depth
const quote = await client.getFullMarketQuote(['NSE_EQ|INE002A01018']);

console.log(quote);
// {
//   'NSE_EQ|INE002A01018': {
//     instrumentKey: 'NSE_EQ|INE002A01018',
//     lastPrice: 2450.50,
//     lastTradeQty: 100,
//     volume: 5234567,
//     averagePrice: 2445.30,
//     ohlc: {
//       open: 2430.00,
//       high: 2465.50,
//       low: 2425.00,
//       close: 2450.50
//     },
//     depth: {
//       buy: [
//         { price: 2450.00, quantity: 500, orders: 5 },
//         { price: 2449.95, quantity: 300, orders: 3 }
//       ],
//       sell: [
//         { price: 2450.55, quantity: 400, orders: 4 },
//         { price: 2450.60, quantity: 600, orders: 6 }
//       ]
//     }
//   }
// }
```

**Cache TTL**: 15 seconds
**Rate Limit**: Yes

### Get Historical Data

```typescript
import { Interval } from '@/lib/upstox/types';

// Get 1-minute candles
const historical = await client.getHistoricalData({
  instrumentKey: 'NSE_EQ|INE002A01018',
  interval: Interval.ONE_MINUTE,
  toDate: '2024-01-15',
  fromDate: '2024-01-14',
});

console.log(historical);
// {
//   instrumentKey: 'NSE_EQ|INE002A01018',
//   candles: [
//     {
//       timestamp: '2024-01-15T09:15:00+05:30',
//       open: 2430.00,
//       high: 2435.50,
//       low: 2428.00,
//       close: 2433.25,
//       volume: 12345,
//       openInterest: 0
//     },
//     // ... more candles
//   ]
// }
```

**Cache TTL**: Based on interval
- 1min: 60s
- 5min: 300s
- 1hour: 3600s
- 1day: 86400s

**Rate Limit**: Yes

## Order Management

### Place Order

```typescript
import { OrderType, TransactionType, ProductType, Validity } from '@/lib/upstox/types';

// Market order
const order = await client.placeOrder({
  instrumentToken: 'NSE_EQ|INE002A01018',
  quantity: 10,
  price: 0, // 0 for market orders
  product: ProductType.INTRADAY,
  validity: Validity.DAY,
  orderType: OrderType.MARKET,
  transactionType: TransactionType.BUY,
  tag: 'my_strategy_v1',
});

console.log(order);
// {
//   orderId: 'ORD123456',
//   status: 'open',
//   statusMessage: 'Order placed successfully',
//   quantity: 10,
//   filledQuantity: 0,
//   pendingQuantity: 10,
//   price: 0,
//   orderType: 'MARKET',
//   transactionType: 'BUY',
//   // ... more fields
// }

// Limit order
const limitOrder = await client.placeOrder({
  instrumentToken: 'NSE_EQ|INE002A01018',
  quantity: 10,
  price: 2450.00,
  product: ProductType.DELIVERY,
  validity: Validity.DAY,
  orderType: OrderType.LIMIT,
  transactionType: TransactionType.BUY,
});

// Stop loss order
const slOrder = await client.placeOrder({
  instrumentToken: 'NSE_EQ|INE002A01018',
  quantity: 10,
  price: 2400.00,
  triggerPrice: 2410.00,
  product: ProductType.INTRADAY,
  validity: Validity.DAY,
  orderType: OrderType.SL,
  transactionType: TransactionType.SELL,
});
```

**Cache**: No
**Rate Limit**: Yes

### Modify Order

```typescript
// Modify order price
const modified = await client.modifyOrder({
  orderId: 'ORD123456',
  price: 2455.00,
  quantity: 15,
});
```

**Cache**: No
**Rate Limit**: Yes

### Cancel Order

```typescript
// Cancel order
const cancelled = await client.cancelOrder('ORD123456');

console.log(cancelled);
// {
//   orderId: 'ORD123456',
//   status: 'cancelled',
//   statusMessage: 'Order cancelled successfully'
// }
```

**Cache**: No
**Rate Limit**: Yes

### Get Order Book

```typescript
// Get all orders
const orderBook = await client.getOrderBook();

console.log(orderBook);
// {
//   orders: [
//     {
//       orderId: 'ORD123456',
//       status: 'complete',
//       quantity: 10,
//       filledQuantity: 10,
//       averagePrice: 2450.50,
//       // ... more fields
//     }
//   ]
// }
```

**Cache TTL**: 5 seconds
**Rate Limit**: Yes

### Get Order Status

```typescript
// Get specific order status
const orderStatus = await client.getOrderStatus('ORD123456');
```

**Cache TTL**: 5 seconds
**Rate Limit**: Yes

## Portfolio Management

### Get Positions

```typescript
// Get current positions
const positions = await client.getPositions();

console.log(positions);
// {
//   positions: [
//     {
//       instrumentToken: 'NSE_EQ|INE002A01018',
//       tradingSymbol: 'RELIANCE',
//       exchange: 'NSE',
//       quantity: 10,
//       averagePrice: 2445.50,
//       lastPrice: 2450.50,
//       realizedProfit: 0,
//       unrealizedProfit: 50,
//       totalProfit: 50,
//       // ... more fields
//     }
//   ]
// }
```

**Cache TTL**: 60 seconds
**Rate Limit**: Yes

### Get Holdings

```typescript
// Get long-term holdings
const holdings = await client.getHoldings();

console.log(holdings);
// {
//   holdings: [
//     {
//       isin: 'INE002A01018',
//       tradingSymbol: 'RELIANCE',
//       quantity: 100,
//       averagePrice: 2200.00,
//       lastPrice: 2450.50,
//       pnl: 25050,
//       dayChange: 5.50,
//       dayChangePercent: 0.22,
//       // ... more fields
//     }
//   ]
// }
```

**Cache TTL**: 300 seconds (5 minutes)
**Rate Limit**: Yes

### Get User Profile

```typescript
// Get user profile and permissions
const profile = await client.getUserProfile();

console.log(profile);
// {
//   userId: 'ABC123',
//   userName: 'John Doe',
//   email: 'john@example.com',
//   exchanges: ['NSE', 'BSE', 'NFO'],
//   products: ['I', 'D', 'CO'],
//   orderTypes: ['MARKET', 'LIMIT', 'SL', 'SL-M']
// }
```

**Cache TTL**: 3600 seconds (1 hour)
**Rate Limit**: Yes

### Get Funds

```typescript
// Get available funds and margins
const funds = await client.getFunds();

console.log(funds);
// {
//   equity: {
//     availableMargin: 100000,
//     usedMargin: 50000,
//     payin: 150000,
//     spanMargin: 45000,
//     adhocMargin: 0,
//     notionalCash: 100000
//   },
//   commodity: {
//     // ... similar structure
//   }
// }
```

**Cache TTL**: 60 seconds
**Rate Limit**: Yes

## WebSocket Streaming

### Connect and Subscribe

```typescript
import { createWebSocketClient, Mode } from '@/lib/upstox/websocket';

// Create WebSocket client
const wsClient = createWebSocketClient({
  accessToken: process.env.UPSTOX_ACCESS_TOKEN!,
  apiKey: process.env.UPSTOX_API_KEY!,
  maxReconnectAttempts: 5,
  reconnectDelay: 2000,
});

// Connect
await wsClient.connect();

// Subscribe to instruments
await wsClient.subscribe(
  [
    'NSE_EQ|INE002A01018', // RELIANCE
    'NSE_EQ|INE467B01029', // TCS
  ],
  Mode.LTP // or Mode.OHLC, Mode.FULL
);

// Listen for data
wsClient.on('data', (feed) => {
  console.log('Received feed data:', feed);
  // {
  //   feeds: {
  //     'NSE_EQ|INE002A01018': {
  //       ltpc: {
  //         ltp: 2450.50,
  //         ltt: '2024-01-15T15:29:59',
  //         ltq: 100,
  //         cp: 2445.00
  //       }
  //     }
  //   }
  // }
});

// Listen for connection events
wsClient.on('connected', () => {
  console.log('WebSocket connected');
});

wsClient.on('disconnected', () => {
  console.log('WebSocket disconnected');
});

wsClient.on('error', (error) => {
  console.error('WebSocket error:', error);
});

wsClient.on('reconnecting', ({ attempt, maxAttempts }) => {
  console.log(`Reconnecting... (${attempt}/${maxAttempts})`);
});
```

### Unsubscribe

```typescript
// Unsubscribe from instruments
await wsClient.unsubscribe(['NSE_EQ|INE002A01018']);
```

### Change Mode

```typescript
// Change subscription mode
await wsClient.changeMode(
  ['NSE_EQ|INE002A01018'],
  Mode.FULL // Switch to full market depth
);
```

### Disconnect

```typescript
// Disconnect WebSocket
wsClient.disconnect();
```

### Check Status

```typescript
// Check if connected
const isConnected = wsClient.isConnected();

// Get connection state
const state = wsClient.getConnectionState(); // 'connected' | 'connecting' | 'disconnected'

// Get subscribed instruments
const subscribed = wsClient.getSubscribedInstruments();

// Get subscription count
const count = wsClient.getSubscriptionCount();
```

## Rate Limiting

### Understanding Rate Limits

Upstox imposes two limits:
- **500 requests per minute**
- **2000 requests per 30 minutes**

The client automatically enforces both limits using a sliding window algorithm.

### Get Rate Limit Info

```typescript
// Get current rate limit status
const rateLimit = await client.getRateLimitInfo();

console.log(rateLimit);
// {
//   limit: 500,
//   remaining: 485,
//   reset: Date('2024-01-15T15:30:00')
// }
```

### Handle Rate Limit Errors

```typescript
import { RateLimitExceededError } from '@/lib/upstox/types';

try {
  const data = await client.getLTP(['NSE_EQ|INE002A01018']);
} catch (error) {
  if (error instanceof RateLimitExceededError) {
    console.log(`Rate limit exceeded. Retry after ${error.retryAfter} seconds`);
    console.log(`Limit: ${error.limit}, Remaining: ${error.remaining}`);

    // Wait and retry
    await new Promise(resolve => setTimeout(resolve, error.retryAfter * 1000));
    // Retry request...
  }
}
```

## Caching

### Cache Strategy

Different endpoints have different TTLs based on data volatility:

| Data Type | TTL | Rationale |
|-----------|-----|-----------|
| LTP | 15s | High volatility |
| Market Quote | 15s | High volatility |
| OHLC (1min) | 60s | Recent candles |
| OHLC (1day) | 24h | Historical data |
| User Profile | 1h | Rarely changes |
| Holdings | 5min | Changes slowly |
| Positions | 1min | Active trading |

### Manual Cache Management

```typescript
// Clear all cache
await client.clearCache();

// Invalidate specific cache key
import { getSmartCache, CacheKeyBuilder } from '@/lib/upstox/cache';

const cache = getSmartCache();

// Invalidate specific symbol
await cache.invalidate(CacheKeyBuilder.ltp(['NSE_EQ|INE002A01018']));

// Invalidate pattern
await cache.invalidatePattern('ohlc:*'); // Clear all OHLC cache
```

### Get Cache Statistics

```typescript
// Get cache hit rate and stats
const cacheStats = client.getCacheStats();

console.log(cacheStats);
// {
//   hits: 150,
//   misses: 50,
//   hitRate: '75.00%',
//   total: 200
// }
```

## Error Handling

### Error Types

```typescript
import {
  UpstoxAPIError,
  RateLimitExceededError,
  NetworkError,
  AuthenticationError,
} from '@/lib/upstox/types';

try {
  const data = await client.getLTP(['INVALID_SYMBOL']);
} catch (error) {
  if (error instanceof AuthenticationError) {
    // Handle authentication errors
    console.error('Invalid or expired access token');
  } else if (error instanceof RateLimitExceededError) {
    // Handle rate limit errors
    console.error(`Rate limit exceeded. Retry after ${error.retryAfter}s`);
  } else if (error instanceof NetworkError) {
    // Handle network errors
    console.error('Network request failed:', error.originalError);
  } else if (error instanceof UpstoxAPIError) {
    // Handle API errors
    console.error(`API Error [${error.statusCode}]: ${error.message}`);
    console.error('Error Code:', error.errorCode);
    console.error('Errors:', error.errors);
  }
}
```

### Retry Logic

The client automatically retries failed requests with exponential backoff:

```typescript
// Default: 3 retries with 1s, 2s, 4s delays
const client = createUpstoxClient({
  // ...
  maxRetries: 5,        // Retry up to 5 times
  retryDelay: 2000,     // Initial delay of 2 seconds
});
```

## Monitoring

### Get API Metrics

```typescript
// Get comprehensive API metrics
const metrics = client.getMetrics();

console.log(metrics);
// {
//   totalRequests: 1000,
//   successfulRequests: 950,
//   failedRequests: 50,
//   cachedRequests: 400,
//   rateLimitHits: 5,
//   averageResponseTime: 245, // milliseconds
//   lastRequestTime: Date('2024-01-15T15:29:59')
// }
```

### Health Check

```typescript
// Perform health check
const health = await client.healthCheck();

console.log(health);
// {
//   healthy: true,
//   latency: 150, // milliseconds
//   rateLimit: {
//     limit: 500,
//     remaining: 485,
//     reset: Date('2024-01-15T15:30:00')
//   }
// }
```

### Reset Metrics

```typescript
// Reset all metrics
client.resetMetrics();
```

## Best Practices

### 1. Reuse Client Instance

```typescript
// ✅ Good - Create once, reuse everywhere
const client = createUpstoxClient(config);

// ❌ Bad - Creating new client for each request
function getPrice() {
  const client = createUpstoxClient(config); // Don't do this!
  return client.getLTP(['NSE_EQ|INE002A01018']);
}
```

### 2. Use Batch Operations

```typescript
// ✅ Good - Single batch request
const ltps = await client.getLTP([
  'NSE_EQ|INE002A01018',
  'NSE_EQ|INE467B01029',
  'NSE_EQ|INE009A01021',
]);

// ❌ Bad - Multiple individual requests
const ltp1 = await client.getLTP(['NSE_EQ|INE002A01018']);
const ltp2 = await client.getLTP(['NSE_EQ|INE467B01029']);
const ltp3 = await client.getLTP(['NSE_EQ|INE009A01021']);
```

### 3. Handle Rate Limits Gracefully

```typescript
import { RateLimitExceededError } from '@/lib/upstox/types';

async function fetchWithRetry(symbols: string[], maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await client.getLTP(symbols);
    } catch (error) {
      if (error instanceof RateLimitExceededError && attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, error.retryAfter * 1000));
        continue;
      }
      throw error;
    }
  }
}
```

### 4. Use WebSocket for Real-Time Data

```typescript
// ✅ Good - WebSocket for real-time updates
const wsClient = createWebSocketClient(config);
await wsClient.connect();
await wsClient.subscribe(symbols, Mode.LTP);

wsClient.on('data', (feed) => {
  // Process real-time updates
});

// ❌ Bad - Polling with REST API
setInterval(async () => {
  const ltps = await client.getLTP(symbols); // Wasteful!
}, 1000);
```

### 5. Monitor Performance

```typescript
// Log metrics periodically
setInterval(() => {
  const metrics = client.getMetrics();
  const cacheStats = client.getCacheStats();

  console.log('API Metrics:', metrics);
  console.log('Cache Hit Rate:', cacheStats.hitRate);

  // Alert if issues detected
  if (metrics.averageResponseTime > 1000) {
    console.warn('High API latency detected');
  }

  if (cacheStats.hitRate < 50) {
    console.warn('Low cache hit rate');
  }
}, 60000); // Every minute
```

### 6. Implement Graceful Shutdown

```typescript
// Cleanup on application shutdown
process.on('SIGTERM', async () => {
  console.log('Shutting down...');

  // Disconnect WebSocket
  wsClient.disconnect();

  // Clear pending requests
  // ... cleanup code

  process.exit(0);
});
```

## License

MIT

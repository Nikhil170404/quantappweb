# Frontend Components Documentation

**Production-Ready Trading Dashboard UI**

Complete React/Next.js components for a real-time quantitative trading platform.

---

## Overview

The frontend is built with:
- **Next.js 15** (App Router)
- **React 19** (with hooks and context)
- **TypeScript** (strict mode)
- **Tailwind CSS** (utility-first styling)
- **TradingView Lightweight Charts** (professional charting)
- **Zustand** (lightweight state management)
- **SWR** (data fetching with revalidation)
- **Heroicons** (beautiful icons)

---

## Architecture

```
app/
├── dashboard/           # Main trading dashboard
│   └── page.tsx        # Dashboard layout with charts, signals, stock list
│
components/
├── charts/
│   └── StockChart.tsx  # TradingView chart with indicators
├── cards/
│   └── SignalCard.tsx  # Buy/sell signal display
│
lib/stores/
└── stocks-store.ts     # Zustand global state (stocks, portfolio, charts)

hooks/
└── use-stock-data.ts   # SWR data fetching hooks
```

---

## State Management (Zustand)

### StocksStore

Manages stocks, signals, filters, and sorting.

```typescript
import { useStocksStore } from '@/lib/stores/stocks-store';

function MyComponent() {
  const {
    stocks,
    selectedSymbol,
    filters,
    setSelectedSymbol,
    setFilter,
    getFilteredStocks,
  } = useStocksStore();

  return (
    <div>
      {getFilteredStocks().map(stock => (
        <div key={stock.symbol} onClick={() => setSelectedSymbol(stock.symbol)}>
          {stock.symbol}: ${stock.price}
        </div>
      ))}
    </div>
  );
}
```

**State:**
- `stocks` - Array of stock data
- `selectedSymbol` - Currently selected stock
- `signals` - Map of trading signals by symbol
- `chartData` - Map of chart data by symbol
- `filters` - Active filters (signalType, riskLevel, minConfidence, searchQuery)
- `sortBy`, `sortOrder` - Table sorting

**Actions:**
- `setStocks(stocks)` - Update stocks array
- `updateStock(symbol, data)` - Update single stock
- `setSelectedSymbol(symbol)` - Select a stock
- `setSignal(symbol, signal)` - Store signal for a symbol
- `setChartData(symbol, data)` - Store chart data
- `setFilter(key, value)` - Update filter
- `setSorting(sortBy, sortOrder)` - Update sorting
- `resetFilters()` - Reset all filters
- `getFilteredStocks()` - Get filtered/sorted stocks
- `getSortedStocks(stocks)` - Sort stocks array

### PortfolioStore

Manages portfolio positions and metrics.

```typescript
import { usePortfolioStore } from '@/lib/stores/stocks-store';

function Portfolio() {
  const { positions, totalValue, totalPnL } = usePortfolioStore();

  return (
    <div>
      <h2>Total Value: ${totalValue}</h2>
      <h3>P&L: ${totalPnL}</h3>
      {positions.map(pos => (
        <div key={pos.symbol}>
          {pos.symbol}: {pos.quantity} shares @ ${pos.avgCost}
        </div>
      ))}
    </div>
  );
}
```

### ChartsStore

Manages chart settings (timeframe, indicators).

```typescript
import { useChartsStore } from '@/lib/stores/stocks-store';

function ChartControls() {
  const { selectedTimeframe, indicators, setTimeframe, toggleIndicator } = useChartsStore();

  return (
    <div>
      <button onClick={() => setTimeframe('1HOUR')}>1 Hour</button>
      <button onClick={() => toggleIndicator('rsi')}>
        RSI {indicators.rsi ? 'ON' : 'OFF'}
      </button>
    </div>
  );
}
```

---

## Data Fetching (SWR)

### Available Hooks

#### `useStockQuote(symbol, options?)`

Fetch real-time quote for a symbol (15s refresh).

```typescript
import { useStockQuote } from '@/hooks/use-stock-data';

function Quote({ symbol }) {
  const { data, error, isLoading } = useStockQuote(symbol);

  if (isLoading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div>
      <h2>{data.symbol}: ${data.price}</h2>
      <p className={data.changePercent >= 0 ? 'text-green' : 'text-red'}>
        {data.changePercent}%
      </p>
    </div>
  );
}
```

#### `useStockSignals(symbol, options?)`

Fetch trading signals (1min refresh).

```typescript
const { data: signals } = useStockSignals('RELIANCE');

// data.signal.type: 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL'
// data.signal.confidence: 0-100
// data.signal.entryPrice, targetPrice, stopLoss, riskReward
// data.reasoning: string[]
```

#### `useStockNews(symbol, options?)`

Fetch news with sentiment (30min refresh).

```typescript
const { data: news } = useStockNews('TCS');

// data.articles: Array<{ title, description, sentiment, impact }>
// data.summary: { avgSentiment, bullishCount, bearishCount }
```

#### `useChartData(symbol, interval, limit, options?)`

Fetch OHLCV data for charts (5min refresh).

```typescript
const { data: chartData } = useChartData('INFY', '1hour', 100);

// data.candles: Array<{ timestamp, open, high, low, close, volume }>
```

#### `useStocksAnalysis(symbols, includeSentiment, includeTechnicals, options?)`

Batch analyze multiple stocks (15s refresh).

```typescript
const { data } = useStocksAnalysis(['RELIANCE', 'TCS', 'INFY'], true, true);

// data.data: Array<{ symbol, signal, quote, sentiment, technicals }>
```

#### `usePortfolio(options?)`

Fetch portfolio performance (5min refresh).

```typescript
const { data: portfolio } = usePortfolio();

// data.holdings, metrics, performance, topGainers, topLosers, riskMetrics
```

---

## Components

### StockChart

TradingView Lightweight Charts with real-time updates.

**Features:**
- Candlestick chart with volume bars
- Multiple timeframes (5MIN, 15MIN, 1HOUR, DAILY)
- Indicator toggles (RSI, MACD, Bollinger Bands)
- Auto-refresh every 5 minutes
- Responsive and performant
- Dark theme

**Usage:**

```typescript
import { StockChart } from '@/components/charts/StockChart';

<StockChart symbol="RELIANCE" height={500} />
```

**Props:**
- `symbol` (string, required) - Stock symbol to display
- `height` (number, optional) - Chart height in pixels (default: 400)

**Customization:**

The chart uses the global `ChartsStore` for settings:

```typescript
const { selectedTimeframe, indicators } = useChartsStore();

// User changes timeframe -> chart automatically updates
setTimeframe('5MIN');

// User toggles RSI -> indicator appears/disappears
toggleIndicator('rsi');
```

### SignalCard

Display trading signal with confidence, entry/target/stop, and reasoning.

**Features:**
- Signal type badge (STRONG_BUY, BUY, HOLD, SELL, STRONG_SELL)
- Confidence meter (0-100%)
- Price levels (Entry, Target, Stop Loss)
- Potential gain/loss percentages
- Risk/Reward ratio visualization
- Risk level indicator (LOW, MEDIUM, HIGH)
- Top 3 reasoning bullets
- Execute Trade button
- Auto-refresh every 1 minute

**Usage:**

```typescript
import { SignalCard } from '@/components/cards/SignalCard';

<SignalCard
  symbol="TCS"
  onTrade={() => console.log('Execute trade')}
/>
```

**Props:**
- `symbol` (string, required) - Stock symbol
- `onTrade` (function, optional) - Callback when "Execute Trade" clicked

### Dashboard Page

Complete trading dashboard layout.

**Features:**
- Header with market status
- Stock watchlist with filters
- Interactive stock table (click row to select)
- Live TradingView chart for selected stock
- Signal card with trade button
- Real-time data updates
- Responsive layout (mobile + desktop)

**URL:** `/dashboard`

**Layout:**
```
┌─────────────────────────────────────────────────┐
│ Header (Market Status, Filters)                │
├────────────────────────────────┬────────────────┤
│                                │                │
│  Stock Chart (lg:col-span-2)  │  Signal Card   │
│                                │  (lg:col-span  │
│  Watchlist Table               │   -1)          │
│                                │                │
└────────────────────────────────┴────────────────┘
```

**Filters:**
- Signal Type: All / Buy Only / Sell Only
- Risk Level: All / Low / Medium / High
- Min Confidence: 0-100 (slider)

---

## Styling (Tailwind CSS)

### Color Palette

```css
/* Background */
bg-gray-950  /* Page background */
bg-gray-900  /* Card background */
bg-gray-800  /* Input/button background */

/* Text */
text-white   /* Primary text */
text-gray-400 /* Secondary text */
text-gray-500 /* Muted text */

/* Signals */
bg-green-600  /* STRONG_BUY */
bg-green-500  /* BUY */
bg-gray-600   /* HOLD */
bg-red-500    /* SELL */
bg-red-600    /* STRONG_SELL */

/* Risk Levels */
bg-green-900/30 text-green-400  /* LOW */
bg-yellow-900/30 text-yellow-400 /* MEDIUM */
bg-red-900/30 text-red-400      /* HIGH */

/* Positive/Negative */
text-green-400  /* Positive change */
text-red-400    /* Negative change */
```

### Responsive Breakpoints

```css
sm: 640px   /* Small devices */
md: 768px   /* Medium devices */
lg: 1024px  /* Large devices */
xl: 1280px  /* Extra large */
```

### Common Patterns

**Card Container:**
```jsx
<div className="bg-gray-900 rounded-lg p-6">
  {/* Content */}
</div>
```

**Button:**
```jsx
<button className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded transition-colors">
  Click Me
</button>
```

**Table Row (Selectable):**
```jsx
<tr className={`
  border-b border-gray-800
  cursor-pointer
  transition-colors
  ${selected ? 'bg-blue-900/20' : 'hover:bg-gray-800/50'}
`}>
  {/* Cells */}
</tr>
```

---

## Performance Optimizations

### 1. Virtual Scrolling

For large stock lists (500+ items), use `react-window`:

```typescript
import { FixedSizeList } from 'react-window';

<FixedSizeList
  height={600}
  itemCount={stocks.length}
  itemSize={50}
  width="100%"
>
  {({ index, style }) => (
    <div style={style}>{stocks[index].symbol}</div>
  )}
</FixedSizeList>
```

### 2. Memoization

Prevent unnecessary re-renders:

```typescript
import { memo } from 'react';

const StockRow = memo(({ stock }) => {
  return <tr>{/* ... */}</tr>;
});
```

### 3. Lazy Loading

Load charts only when needed:

```typescript
import { lazy, Suspense } from 'react';

const StockChart = lazy(() => import('@/components/charts/StockChart'));

<Suspense fallback={<div>Loading chart...</div>}>
  <StockChart symbol={selectedSymbol} />
</Suspense>
```

### 4. Debounced Search

```typescript
import { useMemo } from 'react';
import { debounce } from 'lodash';

const handleSearch = useMemo(
  () => debounce((query) => {
    setFilter('searchQuery', query);
  }, 300),
  []
);
```

---

## Real-Time Updates

### Polling Intervals

| Data Type | Interval | Hook |
|-----------|----------|------|
| Quotes | 15 seconds | `useStockQuote` |
| Signals | 1 minute | `useStockSignals` |
| News | 30 minutes | `useStockNews` |
| Chart Data | 5 minutes | `useChartData` |
| Portfolio | 5 minutes | `usePortfolio` |

### Manual Refresh

```typescript
import { mutate } from 'swr';

// Refresh specific data
mutate('/api/stocks/RELIANCE/quote');

// Refresh all quotes
mutate(key => typeof key === 'string' && key.includes('/quote'));
```

---

## Mobile Responsiveness

All components are responsive:

```jsx
{/* Stack on mobile, side-by-side on desktop */}
<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
  <div className="lg:col-span-2">{/* Chart */}</div>
  <div className="lg:col-span-1">{/* Signals */}</div>
</div>

{/* Hide on mobile, show on desktop */}
<div className="hidden lg:block">Desktop only</div>

{/* Show on mobile, hide on desktop */}
<div className="lg:hidden">Mobile only</div>
```

---

## Deployment Checklist

- [ ] Build production bundle: `npm run build`
- [ ] Test on mobile devices
- [ ] Verify all API calls work
- [ ] Check real-time updates
- [ ] Test with 100+ stocks
- [ ] Measure chart render time (<500ms)
- [ ] Verify dark theme
- [ ] Test all filters and sorting
- [ ] Deploy to Vercel

---

## Future Enhancements

1. **WebSocket Support** - Replace polling with WebSocket for real-time updates
2. **Dark/Light Theme Toggle** - User preference
3. **Advanced Charting** - Drawing tools, more indicators
4. **Customizable Dashboard** - Drag-and-drop widgets
5. **Keyboard Shortcuts** - Power user features
6. **Export to PDF/Excel** - Reports and analysis
7. **Alerts System** - Price alerts, signal notifications
8. **Multi-Language** - i18n support

---

## Support

For questions:
- Check component source code
- Review SWR documentation: https://swr.vercel.app
- Review Zustand documentation: https://zustand-demo.pmnd.rs

**Happy Trading! 📈**

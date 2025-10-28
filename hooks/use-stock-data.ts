/**
 * Data Fetching Hooks (SWR)
 *
 * Hooks for fetching stock data with automatic revalidation
 */

import useSWR from 'swr';
import type { SWRConfiguration } from 'swr';

// ============================================================================
// Fetcher
// ============================================================================

const fetcher = async (url: string) => {
  const res = await fetch(url);

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'An error occurred');
  }

  return res.json();
};

// ============================================================================
// Stock Data Hooks
// ============================================================================

/**
 * Fetch quote for a single stock
 * Refreshes every 15 seconds
 */
export function useStockQuote(symbol: string | null, options?: SWRConfiguration) {
  return useSWR(
    symbol ? `/api/stocks/${symbol}/quote` : null,
    fetcher,
    {
      refreshInterval: 15000, // 15 seconds
      revalidateOnFocus: true,
      ...options,
    }
  );
}

/**
 * Fetch signals for a single stock
 * Refreshes every 1 minute
 */
export function useStockSignals(symbol: string | null, options?: SWRConfiguration) {
  return useSWR(
    symbol ? `/api/stocks/${symbol}/signals` : null,
    fetcher,
    {
      refreshInterval: 60000, // 1 minute
      revalidateOnFocus: false,
      ...options,
    }
  );
}

/**
 * Fetch news for a single stock
 * Refreshes every 30 minutes
 */
export function useStockNews(symbol: string | null, options?: SWRConfiguration) {
  return useSWR(
    symbol ? `/api/stocks/${symbol}/news` : null,
    fetcher,
    {
      refreshInterval: 1800000, // 30 minutes
      revalidateOnFocus: false,
      ...options,
    }
  );
}

/**
 * Fetch chart data for a single stock
 * Refreshes every 5 minutes
 */
export function useChartData(
  symbol: string | null,
  interval: string = '1hour',
  limit: number = 100,
  options?: SWRConfiguration
) {
  return useSWR(
    symbol ? `/api/stocks/${symbol}/chart-data?interval=${interval}&limit=${limit}` : null,
    fetcher,
    {
      refreshInterval: 300000, // 5 minutes
      revalidateOnFocus: false,
      ...options,
    }
  );
}

/**
 * Fetch multiple stocks analysis
 * Refreshes every 15 seconds
 */
export function useStocksAnalysis(
  symbols: string[],
  includeSentiment: boolean = true,
  includeTechnicals: boolean = true,
  options?: SWRConfiguration
) {
  const shouldFetch = symbols.length > 0;

  return useSWR(
    shouldFetch
      ? [`/api/stocks/analyze`, symbols, includeSentiment, includeTechnicals]
      : null,
    ([url, syms, sentiment, technicals]) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbols: syms,
          includeSentiment: sentiment,
          includeTechnicals: technicals,
          timeframe: '1HOUR',
        }),
      }).then((res) => {
        if (!res.ok) throw new Error('Failed to fetch');
        return res.json();
      }),
    {
      refreshInterval: 15000, // 15 seconds
      revalidateOnFocus: true,
      ...options,
    }
  );
}

/**
 * Fetch screener results
 * Manual refresh only
 */
export function useScreener(
  criteria: {
    riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
    signalType?: 'BUY' | 'SELL';
    minConfidence?: number;
    sortBy?: string;
  },
  enabled: boolean = true,
  options?: SWRConfiguration
) {
  return useSWR(
    enabled ? ['/api/stocks/screener', criteria] : null,
    ([url, crit]) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(crit),
      }).then((res) => {
        if (!res.ok) throw new Error('Failed to fetch');
        return res.json();
      }),
    {
      revalidateOnFocus: false,
      ...options,
    }
  );
}

/**
 * Fetch portfolio performance
 * Refreshes every 5 minutes
 */
export function usePortfolio(options?: SWRConfiguration) {
  return useSWR('/api/portfolio/performance', fetcher, {
    refreshInterval: 300000, // 5 minutes
    revalidateOnFocus: true,
    ...options,
  });
}

/**
 * Fetch backtest results
 * No auto-refresh
 */
export function useBacktest(
  config: {
    symbols: string[];
    startDate: string;
    endDate: string;
    strategy: any;
  } | null,
  options?: SWRConfiguration
) {
  return useSWR(
    config ? ['/api/backtest', config] : null,
    ([url, cfg]) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      }).then((res) => {
        if (!res.ok) throw new Error('Failed to fetch');
        return res.json();
      }),
    {
      revalidateOnFocus: false,
      ...options,
    }
  );
}

// ============================================================================
// Utility Hooks
// ============================================================================

/**
 * Preload data for a symbol
 * Useful for prefetching on hover
 */
export function preloadStockData(symbol: string) {
  // Preload quote
  fetch(`/api/stocks/${symbol}/quote`).catch(() => {});
  // Preload signals
  fetch(`/api/stocks/${symbol}/signals`).catch(() => {});
}

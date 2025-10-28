/**
 * Stocks Store (Zustand)
 *
 * Global state for stocks, signals, and filters
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ============================================================================
// Types
// ============================================================================

export interface Stock {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  rsi?: number;
  signal?: 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';
  confidence?: number;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  sentiment?: number;
}

export interface StockSignal {
  symbol: string;
  type: string;
  confidence: number;
  entryPrice: number;
  targetPrice: number;
  stopLoss: number;
  riskReward: number;
  riskLevel: string;
  reasoning: string[];
  timestamp: string;
}

export interface ChartData {
  symbol: string;
  interval: string;
  candles: Array<{
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>;
}

// ============================================================================
// Stocks Store
// ============================================================================

interface StocksState {
  // Data
  stocks: Stock[];
  selectedSymbol: string | null;
  signals: Map<string, StockSignal>;
  chartData: Map<string, ChartData>;

  // Filters
  filters: {
    signalType: 'ALL' | 'BUY' | 'SELL';
    riskLevel: 'ALL' | 'LOW' | 'MEDIUM' | 'HIGH';
    minConfidence: number;
    searchQuery: string;
  };

  // Sorting
  sortBy: keyof Stock;
  sortOrder: 'asc' | 'desc';

  // Actions
  setStocks: (stocks: Stock[]) => void;
  updateStock: (symbol: string, data: Partial<Stock>) => void;
  setSelectedSymbol: (symbol: string | null) => void;
  setSignal: (symbol: string, signal: StockSignal) => void;
  setChartData: (symbol: string, data: ChartData) => void;
  setFilter: (key: keyof StocksState['filters'], value: any) => void;
  setSorting: (sortBy: keyof Stock, sortOrder?: 'asc' | 'desc') => void;
  resetFilters: () => void;

  // Computed
  getFilteredStocks: () => Stock[];
  getSortedStocks: (stocks: Stock[]) => Stock[];
}

export const useStocksStore = create<StocksState>()(
  persist(
    (set, get) => ({
      // Initial state
      stocks: [],
      selectedSymbol: null,
      signals: new Map(),
      chartData: new Map(),

      filters: {
        signalType: 'ALL',
        riskLevel: 'ALL',
        minConfidence: 0,
        searchQuery: '',
      },

      sortBy: 'symbol',
      sortOrder: 'asc',

      // Actions
      setStocks: (stocks) => set({ stocks }),

      updateStock: (symbol, data) =>
        set((state) => ({
          stocks: state.stocks.map((stock) =>
            stock.symbol === symbol ? { ...stock, ...data } : stock
          ),
        })),

      setSelectedSymbol: (symbol) => set({ selectedSymbol: symbol }),

      setSignal: (symbol, signal) =>
        set((state) => {
          const newSignals = new Map(state.signals);
          newSignals.set(symbol, signal);
          return { signals: newSignals };
        }),

      setChartData: (symbol, data) =>
        set((state) => {
          const newChartData = new Map(state.chartData);
          newChartData.set(symbol, data);
          return { chartData: newChartData };
        }),

      setFilter: (key, value) =>
        set((state) => ({
          filters: { ...state.filters, [key]: value },
        })),

      setSorting: (sortBy, sortOrder) =>
        set((state) => ({
          sortBy,
          sortOrder: sortOrder || (state.sortBy === sortBy && state.sortOrder === 'asc' ? 'desc' : 'asc'),
        })),

      resetFilters: () =>
        set({
          filters: {
            signalType: 'ALL',
            riskLevel: 'ALL',
            minConfidence: 0,
            searchQuery: '',
          },
        }),

      // Computed functions
      getFilteredStocks: () => {
        const { stocks, filters } = get();

        return stocks.filter((stock) => {
          // Search query
          if (filters.searchQuery && !stock.symbol.toLowerCase().includes(filters.searchQuery.toLowerCase())) {
            return false;
          }

          // Signal type
          if (filters.signalType !== 'ALL') {
            if (filters.signalType === 'BUY' && stock.signal !== 'BUY' && stock.signal !== 'STRONG_BUY') {
              return false;
            }
            if (filters.signalType === 'SELL' && stock.signal !== 'SELL' && stock.signal !== 'STRONG_SELL') {
              return false;
            }
          }

          // Risk level
          if (filters.riskLevel !== 'ALL' && stock.riskLevel !== filters.riskLevel) {
            return false;
          }

          // Min confidence
          if (stock.confidence !== undefined && stock.confidence < filters.minConfidence) {
            return false;
          }

          return true;
        });
      },

      getSortedStocks: (stocks) => {
        const { sortBy, sortOrder } = get();

        return [...stocks].sort((a, b) => {
          const aVal = a[sortBy];
          const bVal = b[sortBy];

          if (aVal === undefined || bVal === undefined) return 0;

          if (typeof aVal === 'string' && typeof bVal === 'string') {
            return sortOrder === 'asc'
              ? aVal.localeCompare(bVal)
              : bVal.localeCompare(aVal);
          }

          if (typeof aVal === 'number' && typeof bVal === 'number') {
            return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
          }

          return 0;
        });
      },
    }),
    {
      name: 'stocks-storage',
      partialize: (state) => ({
        filters: state.filters,
        sortBy: state.sortBy,
        sortOrder: state.sortOrder,
      }),
    }
  )
);

// ============================================================================
// Portfolio Store
// ============================================================================

export interface Position {
  symbol: string;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  marketValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
}

interface PortfolioState {
  positions: Position[];
  cash: number;
  totalValue: number;
  totalPnL: number;
  totalPnLPercent: number;

  setPositions: (positions: Position[]) => void;
  updatePosition: (symbol: string, data: Partial<Position>) => void;
  setMetrics: (metrics: { cash: number; totalValue: number; totalPnL: number; totalPnLPercent: number }) => void;
}

export const usePortfolioStore = create<PortfolioState>((set) => ({
  positions: [],
  cash: 0,
  totalValue: 0,
  totalPnL: 0,
  totalPnLPercent: 0,

  setPositions: (positions) => set({ positions }),

  updatePosition: (symbol, data) =>
    set((state) => ({
      positions: state.positions.map((pos) =>
        pos.symbol === symbol ? { ...pos, ...data } : pos
      ),
    })),

  setMetrics: (metrics) => set(metrics),
}));

// ============================================================================
// Charts Store
// ============================================================================

interface ChartsState {
  selectedTimeframe: '5MIN' | '15MIN' | '1HOUR' | 'DAILY';
  indicators: {
    rsi: boolean;
    macd: boolean;
    bollingerBands: boolean;
  };
  setTimeframe: (timeframe: ChartsState['selectedTimeframe']) => void;
  toggleIndicator: (indicator: keyof ChartsState['indicators']) => void;
}

export const useChartsStore = create<ChartsState>()(
  persist(
    (set) => ({
      selectedTimeframe: '1HOUR',
      indicators: {
        rsi: true,
        macd: true,
        bollingerBands: false,
      },

      setTimeframe: (timeframe) => set({ selectedTimeframe: timeframe }),

      toggleIndicator: (indicator) =>
        set((state) => ({
          indicators: {
            ...state.indicators,
            [indicator]: !state.indicators[indicator],
          },
        })),
    }),
    {
      name: 'charts-storage',
    }
  )
);

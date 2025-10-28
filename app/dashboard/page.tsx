/**
 * Dashboard Page
 *
 * Main trading dashboard with charts, signals, and stock list
 */

'use client';

import { useState, useEffect } from 'react';
import { StockChart } from '@/components/charts/StockChart';
import { SignalCard } from '@/components/cards/SignalCard';
import { useStocksStore } from '@/lib/stores/stocks-store';
import { useStocksAnalysis } from '@/hooks/use-stock-data';

// Sample stock symbols
const STOCK_SYMBOLS = [
  'RELIANCE', 'TCS', 'INFY', 'HDFC', 'ICICI',
  'SBIN', 'BHARTI', 'ITC', 'HCLT', 'WIPRO',
];

export default function DashboardPage() {
  const { selectedSymbol, setSelectedSymbol, stocks, setStocks, filters, setFilter } = useStocksStore();

  // Fetch stock analysis
  const { data: analysisData, error, isLoading } = useStocksAnalysis(STOCK_SYMBOLS);

  // Update stocks store when data arrives
  useEffect(() => {
    if (analysisData?.data) {
      const stocksData = analysisData.data.map((item: any) => ({
        symbol: item.symbol,
        price: item.quote?.price || 0,
        change: item.quote?.change || 0,
        changePercent: item.quote?.changePercent || 0,
        volume: item.quote?.volume || 0,
        rsi: item.technicals?.rsi,
        signal: item.signal?.signal?.type,
        confidence: item.signal?.signal?.confidence,
        riskLevel: item.signal?.signal?.riskLevel,
        sentiment: item.sentiment?.score,
      }));
      setStocks(stocksData);

      // Auto-select first stock if none selected
      if (!selectedSymbol && stocksData.length > 0) {
        setSelectedSymbol(stocksData[0].symbol);
      }
    }
  }, [analysisData, setStocks, selectedSymbol, setSelectedSymbol]);

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">Trading Dashboard</h1>
              <p className="text-sm text-gray-400 mt-1">Real-time market analysis</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-sm">
                <div className="text-gray-400">Market Status</div>
                <div className="text-green-400 font-semibold">● OPEN</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Chart and Stock List */}
          <div className="lg:col-span-2 space-y-6">
            {/* Chart */}
            {selectedSymbol && (
              <div className="bg-gray-900 rounded-lg p-6">
                <StockChart symbol={selectedSymbol} height={500} />
              </div>
            )}

            {/* Stock List */}
            <div className="bg-gray-900 rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Watchlist</h2>
                <div className="flex gap-2">
                  <select
                    value={filters.signalType}
                    onChange={(e) => setFilter('signalType', e.target.value)}
                    className="bg-gray-800 text-white rounded px-3 py-1 text-sm border border-gray-700 focus:outline-none focus:border-blue-500"
                  >
                    <option value="ALL">All Signals</option>
                    <option value="BUY">Buy Only</option>
                    <option value="SELL">Sell Only</option>
                  </select>
                  <select
                    value={filters.riskLevel}
                    onChange={(e) => setFilter('riskLevel', e.target.value)}
                    className="bg-gray-800 text-white rounded px-3 py-1 text-sm border border-gray-700 focus:outline-none focus:border-blue-500"
                  >
                    <option value="ALL">All Risk Levels</option>
                    <option value="LOW">Low Risk</option>
                    <option value="MEDIUM">Medium Risk</option>
                    <option value="HIGH">High Risk</option>
                  </select>
                </div>
              </div>

              {/* Loading State */}
              {isLoading && (
                <div className="text-center py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
                  <p className="text-gray-400 mt-4">Loading stocks...</p>
                </div>
              )}

              {/* Error State */}
              {error && (
                <div className="text-center py-12">
                  <p className="text-red-500">Failed to load stocks</p>
                </div>
              )}

              {/* Stock Table */}
              {!isLoading && !error && stocks.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-800">
                        <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Symbol</th>
                        <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Price</th>
                        <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Change</th>
                        <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Volume</th>
                        <th className="text-center py-3 px-4 text-sm font-semibold text-gray-400">Signal</th>
                        <th className="text-center py-3 px-4 text-sm font-semibold text-gray-400">Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stocks.map((stock) => (
                        <tr
                          key={stock.symbol}
                          onClick={() => setSelectedSymbol(stock.symbol)}
                          className={`border-b border-gray-800 cursor-pointer transition-colors ${
                            selectedSymbol === stock.symbol
                              ? 'bg-blue-900/20'
                              : 'hover:bg-gray-800/50'
                          }`}
                        >
                          <td className="py-3 px-4">
                            <span className="font-semibold">{stock.symbol}</span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            ₹{stock.price.toFixed(2)}
                          </td>
                          <td className={`py-3 px-4 text-right ${
                            stock.changePercent >= 0 ? 'text-green-400' : 'text-red-400'
                          }`}>
                            {stock.changePercent >= 0 ? '+' : ''}
                            {stock.changePercent.toFixed(2)}%
                          </td>
                          <td className="py-3 px-4 text-right text-sm text-gray-400">
                            {(stock.volume / 1000000).toFixed(2)}M
                          </td>
                          <td className="py-3 px-4 text-center">
                            {stock.signal && (
                              <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                stock.signal.includes('BUY')
                                  ? 'bg-green-900/50 text-green-400'
                                  : stock.signal.includes('SELL')
                                  ? 'bg-red-900/50 text-red-400'
                                  : 'bg-gray-700 text-gray-300'
                              }`}>
                                {stock.signal}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {stock.riskLevel && (
                              <span className={`px-2 py-1 rounded text-xs font-medium ${
                                stock.riskLevel === 'LOW'
                                  ? 'bg-green-900/30 text-green-400'
                                  : stock.riskLevel === 'MEDIUM'
                                  ? 'bg-yellow-900/30 text-yellow-400'
                                  : 'bg-red-900/30 text-red-400'
                              }`}>
                                {stock.riskLevel}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Column - Signal Card */}
          <div className="lg:col-span-1">
            {selectedSymbol && (
              <div className="sticky top-6">
                <SignalCard
                  symbol={selectedSymbol}
                  onTrade={() => alert(`Execute trade for ${selectedSymbol}`)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

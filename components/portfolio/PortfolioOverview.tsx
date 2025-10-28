/**
 * PortfolioOverview Component
 *
 * Display current positions, P&L, and allocation
 */

'use client';

import { usePortfolio } from '@/hooks/use-stock-data';

export function PortfolioOverview() {
  const { data: portfolioData, error, isLoading } = usePortfolio();

  if (isLoading) {
    return (
      <div className="bg-gray-900 rounded-lg p-6 animate-pulse">
        <div className="h-8 bg-gray-800 rounded w-1/3 mb-6"></div>
        <div className="space-y-4">
          <div className="h-24 bg-gray-800 rounded"></div>
          <div className="h-24 bg-gray-800 rounded"></div>
        </div>
      </div>
    );
  }

  if (error || !portfolioData) {
    return (
      <div className="bg-gray-900 rounded-lg p-6">
        <p className="text-red-500">Failed to load portfolio</p>
      </div>
    );
  }

  const { holdings, metrics, performance, topGainers, topLosers } = portfolioData;

  return (
    <div className="space-y-6">
      {/* Portfolio Metrics */}
      <div className="bg-gray-900 rounded-lg p-6">
        <h3 className="text-xl font-bold text-white mb-6">Portfolio Overview</h3>

        {/* Total Value & P&L */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-gray-800 rounded-lg p-4">
            <div className="text-sm text-gray-400 mb-1">Total Value</div>
            <div className="text-2xl font-bold text-white">
              ₹{metrics.totalValue.toLocaleString()}
            </div>
          </div>
          <div className={`rounded-lg p-4 ${metrics.totalPnL >= 0 ? 'bg-green-900/30' : 'bg-red-900/30'}`}>
            <div className="text-sm text-gray-400 mb-1">Total P&L</div>
            <div className={`text-2xl font-bold ${metrics.totalPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {metrics.totalPnL >= 0 ? '+' : ''}₹{metrics.totalPnL.toLocaleString()}
            </div>
            <div className={`text-sm ${metrics.totalPnL >= 0 ? 'text-green-300' : 'text-red-300'}`}>
              {metrics.totalPnLPercent >= 0 ? '+' : ''}{metrics.totalPnLPercent.toFixed(2)}%
            </div>
          </div>
          <div className={`rounded-lg p-4 ${metrics.todayPnL >= 0 ? 'bg-green-900/30' : 'bg-red-900/30'}`}>
            <div className="text-sm text-gray-400 mb-1">Today's P&L</div>
            <div className={`text-2xl font-bold ${metrics.todayPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {metrics.todayPnL >= 0 ? '+' : ''}₹{metrics.todayPnL.toLocaleString()}
            </div>
            <div className={`text-sm ${metrics.todayPnL >= 0 ? 'text-green-300' : 'text-red-300'}`}>
              {metrics.todayPnLPercent >= 0 ? '+' : ''}{metrics.todayPnLPercent.toFixed(2)}%
            </div>
          </div>
        </div>

        {/* Performance Metrics */}
        <div className="grid grid-cols-5 gap-2 mb-6">
          {Object.entries(performance).map(([period, value]) => (
            <div key={period} className="bg-gray-800 rounded p-3 text-center">
              <div className="text-xs text-gray-400 mb-1">{period.toUpperCase()}</div>
              <div className={`text-lg font-bold ${(value as number) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {(value as number) >= 0 ? '+' : ''}{(value as number).toFixed(1)}%
              </div>
            </div>
          ))}
        </div>

        {/* Allocation */}
        <div className="mb-6">
          <div className="text-sm text-gray-400 mb-2">Allocation</div>
          <div className="flex gap-2 h-4 rounded-full overflow-hidden">
            <div
              className="bg-blue-500"
              style={{ width: `${metrics.allocation.stocks}%` }}
              title={`Stocks: ${metrics.allocation.stocks.toFixed(1)}%`}
            />
            <div
              className="bg-gray-600"
              style={{ width: `${metrics.allocation.cash}%` }}
              title={`Cash: ${metrics.allocation.cash.toFixed(1)}%`}
            />
          </div>
          <div className="flex justify-between text-xs text-gray-500 mt-1">
            <span>Stocks: {metrics.allocation.stocks.toFixed(1)}%</span>
            <span>Cash: {metrics.allocation.cash.toFixed(1)}%</span>
          </div>
        </div>
      </div>

      {/* Holdings Table */}
      <div className="bg-gray-900 rounded-lg p-6">
        <h4 className="text-lg font-bold text-white mb-4">Current Positions</h4>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-800">
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-400">Symbol</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Qty</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Avg Cost</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Current</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Value</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">P&L</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-400">Day Change</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((position: any) => (
                <tr key={position.symbol} className="border-b border-gray-800 hover:bg-gray-800/50">
                  <td className="py-3 px-4 font-semibold text-white">{position.symbol}</td>
                  <td className="py-3 px-4 text-right text-gray-300">{position.quantity}</td>
                  <td className="py-3 px-4 text-right text-gray-300">₹{position.avgCost.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right text-white">₹{position.currentPrice.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right text-white">₹{position.marketValue.toLocaleString()}</td>
                  <td className={`py-3 px-4 text-right font-semibold ${position.unrealizedPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {position.unrealizedPnL >= 0 ? '+' : ''}₹{position.unrealizedPnL.toFixed(2)}
                    <div className="text-xs">
                      ({position.unrealizedPnLPercent >= 0 ? '+' : ''}{position.unrealizedPnLPercent.toFixed(2)}%)
                    </div>
                  </td>
                  <td className={`py-3 px-4 text-right ${position.dayChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {position.dayChange >= 0 ? '+' : ''}{position.dayChangePercent.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top Gainers & Losers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Top Gainers */}
        <div className="bg-gray-900 rounded-lg p-6">
          <h4 className="text-lg font-bold text-green-400 mb-4">Top Gainers</h4>
          <div className="space-y-3">
            {topGainers.map((position: any) => (
              <div key={position.symbol} className="flex items-center justify-between bg-green-900/20 rounded p-3">
                <span className="font-semibold text-white">{position.symbol}</span>
                <div className="text-right">
                  <div className="text-green-400 font-bold">
                    +{position.unrealizedPnLPercent.toFixed(2)}%
                  </div>
                  <div className="text-xs text-green-300">
                    +₹{position.unrealizedPnL.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Losers */}
        <div className="bg-gray-900 rounded-lg p-6">
          <h4 className="text-lg font-bold text-red-400 mb-4">Top Losers</h4>
          <div className="space-y-3">
            {topLosers.map((position: any) => (
              <div key={position.symbol} className="flex items-center justify-between bg-red-900/20 rounded p-3">
                <span className="font-semibold text-white">{position.symbol}</span>
                <div className="text-right">
                  <div className="text-red-400 font-bold">
                    {position.unrealizedPnLPercent.toFixed(2)}%
                  </div>
                  <div className="text-xs text-red-300">
                    ₹{position.unrealizedPnL.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

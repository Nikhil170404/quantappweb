/**
 * RiskMatrix Component
 *
 * Visual grid of stocks by risk level with color-coded tiles
 */

'use client';

import { useStocksStore } from '@/lib/stores/stocks-store';

export function RiskMatrix() {
  const { stocks, setSelectedSymbol } = useStocksStore();

  // Group stocks by risk level
  const lowRisk = stocks.filter((s) => s.riskLevel === 'LOW');
  const mediumRisk = stocks.filter((s) => s.riskLevel === 'MEDIUM');
  const highRisk = stocks.filter((s) => s.riskLevel === 'HIGH');

  const RiskTile = ({ stock }: { stock: any }) => {
    const tileColors = {
      LOW: 'bg-green-900/30 border-green-500 hover:bg-green-900/50',
      MEDIUM: 'bg-yellow-900/30 border-yellow-500 hover:bg-yellow-900/50',
      HIGH: 'bg-red-900/30 border-red-500 hover:bg-red-900/50',
    };

    const textColors = {
      LOW: 'text-green-400',
      MEDIUM: 'text-yellow-400',
      HIGH: 'text-red-400',
    };

    return (
      <button
        onClick={() => setSelectedSymbol(stock.symbol)}
        className={`p-4 rounded-lg border-2 transition-all cursor-pointer ${
          tileColors[stock.riskLevel as keyof typeof tileColors]
        }`}
      >
        <div className="font-bold text-white mb-1">{stock.symbol}</div>
        <div className={`text-sm ${textColors[stock.riskLevel as keyof typeof textColors]}`}>
          {stock.signal || 'HOLD'}
        </div>
        {stock.confidence && (
          <div className="text-xs text-gray-400 mt-1">{stock.confidence}% conf</div>
        )}
      </button>
    );
  };

  return (
    <div className="bg-gray-900 rounded-lg p-6">
      <h3 className="text-xl font-bold text-white mb-6">Risk Matrix</h3>

      {/* Low Risk */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-green-400">
            Low Risk ({lowRisk.length})
          </h4>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {lowRisk.map((stock) => (
            <RiskTile key={stock.symbol} stock={stock} />
          ))}
          {lowRisk.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-4">
              No low risk stocks
            </div>
          )}
        </div>
      </div>

      {/* Medium Risk */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-yellow-400">
            Medium Risk ({mediumRisk.length})
          </h4>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {mediumRisk.map((stock) => (
            <RiskTile key={stock.symbol} stock={stock} />
          ))}
          {mediumRisk.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-4">
              No medium risk stocks
            </div>
          )}
        </div>
      </div>

      {/* High Risk */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-red-400">
            High Risk ({highRisk.length})
          </h4>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {highRisk.map((stock) => (
            <RiskTile key={stock.symbol} stock={stock} />
          ))}
          {highRisk.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-4">
              No high risk stocks
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

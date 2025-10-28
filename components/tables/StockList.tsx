/**
 * StockList Component
 *
 * Virtualized table for 500+ stocks with sorting and filtering
 */

'use client';

import { useMemo, useState } from 'react';
import { FixedSizeList as List } from 'react-window';
import { useStocksStore } from '@/lib/stores/stocks-store';

export function StockList() {
  const {
    stocks,
    selectedSymbol,
    setSelectedSymbol,
    sortBy,
    sortOrder,
    setSorting,
    getFilteredStocks,
    getSortedStocks,
  } = useStocksStore();

  const [searchQuery, setSearchQuery] = useState('');

  // Get filtered and sorted stocks
  const displayStocks = useMemo(() => {
    let filtered = getFilteredStocks();

    // Apply local search
    if (searchQuery) {
      filtered = filtered.filter((stock) =>
        stock.symbol.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    return getSortedStocks(filtered);
  }, [stocks, searchQuery, sortBy, sortOrder, getFilteredStocks, getSortedStocks]);

  // Column definitions
  const columns = [
    { key: 'symbol' as const, label: 'Symbol', width: 120, align: 'left' },
    { key: 'price' as const, label: 'Price', width: 100, align: 'right' },
    { key: 'changePercent' as const, label: 'Change %', width: 100, align: 'right' },
    { key: 'volume' as const, label: 'Volume', width: 120, align: 'right' },
    { key: 'rsi' as const, label: 'RSI', width: 80, align: 'right' },
    { key: 'signal' as const, label: 'Signal', width: 120, align: 'center' },
    { key: 'confidence' as const, label: 'Conf %', width: 80, align: 'right' },
    { key: 'riskLevel' as const, label: 'Risk', width: 100, align: 'center' },
  ];

  // Row renderer
  const Row = ({ index, style }: { index: number; style: React.CSSProperties }) => {
    const stock = displayStocks[index];
    const isSelected = selectedSymbol === stock.symbol;

    return (
      <div
        style={style}
        onClick={() => setSelectedSymbol(stock.symbol)}
        className={`flex items-center border-b border-gray-800 cursor-pointer transition-colors ${
          isSelected ? 'bg-blue-900/20' : 'hover:bg-gray-800/50'
        }`}
      >
        {/* Symbol */}
        <div className="px-4 font-semibold text-white" style={{ width: columns[0].width }}>
          {stock.symbol}
        </div>

        {/* Price */}
        <div className="px-4 text-right text-white" style={{ width: columns[1].width }}>
          ₹{stock.price.toFixed(2)}
        </div>

        {/* Change % */}
        <div
          className={`px-4 text-right font-semibold ${
            stock.changePercent >= 0 ? 'text-green-400' : 'text-red-400'
          }`}
          style={{ width: columns[2].width }}
        >
          {stock.changePercent >= 0 ? '+' : ''}
          {stock.changePercent.toFixed(2)}%
        </div>

        {/* Volume */}
        <div className="px-4 text-right text-sm text-gray-400" style={{ width: columns[3].width }}>
          {(stock.volume / 1000000).toFixed(2)}M
        </div>

        {/* RSI */}
        <div
          className={`px-4 text-right text-sm ${
            stock.rsi && stock.rsi < 30
              ? 'text-green-400'
              : stock.rsi && stock.rsi > 70
              ? 'text-red-400'
              : 'text-gray-300'
          }`}
          style={{ width: columns[4].width }}
        >
          {stock.rsi?.toFixed(0) || '-'}
        </div>

        {/* Signal */}
        <div className="px-4 text-center" style={{ width: columns[5].width }}>
          {stock.signal && (
            <span
              className={`px-2 py-1 rounded text-xs font-semibold ${
                stock.signal.includes('BUY')
                  ? 'bg-green-900/50 text-green-400'
                  : stock.signal.includes('SELL')
                  ? 'bg-red-900/50 text-red-400'
                  : 'bg-gray-700 text-gray-300'
              }`}
            >
              {stock.signal}
            </span>
          )}
        </div>

        {/* Confidence */}
        <div className="px-4 text-right text-sm text-gray-300" style={{ width: columns[6].width }}>
          {stock.confidence ? `${stock.confidence}%` : '-'}
        </div>

        {/* Risk Level */}
        <div className="px-4 text-center" style={{ width: columns[7].width }}>
          {stock.riskLevel && (
            <span
              className={`px-2 py-1 rounded text-xs font-medium ${
                stock.riskLevel === 'LOW'
                  ? 'bg-green-900/30 text-green-400'
                  : stock.riskLevel === 'MEDIUM'
                  ? 'bg-yellow-900/30 text-yellow-400'
                  : 'bg-red-900/30 text-red-400'
              }`}
            >
              {stock.riskLevel}
            </span>
          )}
        </div>
      </div>
    );
  };

  // Export to CSV
  const exportToCSV = () => {
    const headers = columns.map((col) => col.label).join(',');
    const rows = displayStocks.map((stock) =>
      [
        stock.symbol,
        stock.price,
        stock.changePercent,
        stock.volume,
        stock.rsi || '',
        stock.signal || '',
        stock.confidence || '',
        stock.riskLevel || '',
      ].join(',')
    );

    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stocks-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalWidth = columns.reduce((sum, col) => sum + col.width, 0);

  return (
    <div className="bg-gray-900 rounded-lg p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-white">
          Stock List ({displayStocks.length})
        </h3>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Search symbols..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-gray-800 text-white rounded px-3 py-1 text-sm border border-gray-700 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={exportToCSV}
            className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-1 rounded transition-colors"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Table Header */}
      <div className="flex items-center bg-gray-800 rounded-t-lg" style={{ width: totalWidth }}>
        {columns.map((column) => (
          <button
            key={column.key}
            onClick={() => setSorting(column.key)}
            className={`py-3 px-4 text-sm font-semibold text-gray-400 hover:text-white transition-colors ${
              column.align === 'right' ? 'text-right' : column.align === 'center' ? 'text-center' : 'text-left'
            }`}
            style={{ width: column.width }}
          >
            {column.label}
            {sortBy === column.key && (
              <span className="ml-1">{sortOrder === 'asc' ? '↑' : '↓'}</span>
            )}
          </button>
        ))}
      </div>

      {/* Virtualized List */}
      {displayStocks.length > 0 ? (
        <List
          height={600}
          itemCount={displayStocks.length}
          itemSize={50}
          width={totalWidth}
          className="rounded-b-lg overflow-hidden"
        >
          {Row}
        </List>
      ) : (
        <div className="text-center py-12 text-gray-500">
          No stocks match the current filters
        </div>
      )}
    </div>
  );
}

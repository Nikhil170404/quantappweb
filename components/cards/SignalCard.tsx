/**
 * SignalCard Component
 *
 * Display trading signal with confidence, entry/target/stop, and reasoning
 */

'use client';

import { useStockSignals } from '@/hooks/use-stock-data';
import { ArrowUpIcon, ArrowDownIcon, MinusIcon } from '@heroicons/react/24/solid';

interface SignalCardProps {
  symbol: string;
  onTrade?: () => void;
}

export function SignalCard({ symbol, onTrade }: SignalCardProps) {
  const { data: signalData, error, isLoading } = useStockSignals(symbol);

  if (isLoading) {
    return (
      <div className="bg-gray-900 rounded-lg p-6 animate-pulse">
        <div className="h-8 bg-gray-800 rounded w-1/3 mb-4"></div>
        <div className="space-y-3">
          <div className="h-4 bg-gray-800 rounded"></div>
          <div className="h-4 bg-gray-800 rounded w-5/6"></div>
        </div>
      </div>
    );
  }

  if (error || !signalData) {
    return (
      <div className="bg-gray-900 rounded-lg p-6">
        <p className="text-red-500 text-sm">Failed to load signal</p>
      </div>
    );
  }

  const { signal, reasoning, timestamp } = signalData;

  // Signal type styling
  const signalColors = {
    STRONG_BUY: 'bg-green-600 text-white',
    BUY: 'bg-green-500 text-white',
    HOLD: 'bg-gray-600 text-white',
    SELL: 'bg-red-500 text-white',
    STRONG_SELL: 'bg-red-600 text-white',
  };

  const signalIcons = {
    STRONG_BUY: <ArrowUpIcon className="w-5 h-5" />,
    BUY: <ArrowUpIcon className="w-5 h-5" />,
    HOLD: <MinusIcon className="w-5 h-5" />,
    SELL: <ArrowDownIcon className="w-5 h-5" />,
    STRONG_SELL: <ArrowDownIcon className="w-5 h-5" />,
  };

  const potentialGain = ((signal.targetPrice - signal.entryPrice) / signal.entryPrice) * 100;
  const potentialLoss = ((signal.entryPrice - signal.stopLoss) / signal.entryPrice) * 100;

  return (
    <div className="bg-gray-900 rounded-lg p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-2xl font-bold text-white">{symbol}</h3>
          <p className="text-sm text-gray-400">
            Updated: {new Date(timestamp).toLocaleTimeString()}
          </p>
        </div>
        <div
          className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
            signalColors[signal.type as keyof typeof signalColors]
          }`}
        >
          {signalIcons[signal.type as keyof typeof signalIcons]}
          <span className="font-bold">{signal.type.replace('_', ' ')}</span>
        </div>
      </div>

      {/* Confidence Meter */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-gray-400">Confidence</span>
          <span className="text-lg font-bold text-white">{signal.confidence}%</span>
        </div>
        <div className="h-3 bg-gray-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              signal.confidence >= 70
                ? 'bg-green-500'
                : signal.confidence >= 50
                ? 'bg-yellow-500'
                : 'bg-red-500'
            }`}
            style={{ width: `${signal.confidence}%` }}
          />
        </div>
      </div>

      {/* Price Levels */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-400 mb-1">Entry</p>
          <p className="text-lg font-bold text-white">₹{signal.entryPrice.toFixed(2)}</p>
        </div>
        <div className="bg-green-900/30 rounded-lg p-4">
          <p className="text-xs text-green-400 mb-1">Target</p>
          <p className="text-lg font-bold text-green-400">₹{signal.targetPrice.toFixed(2)}</p>
          <p className="text-xs text-green-300">+{potentialGain.toFixed(2)}%</p>
        </div>
        <div className="bg-red-900/30 rounded-lg p-4">
          <p className="text-xs text-red-400 mb-1">Stop Loss</p>
          <p className="text-lg font-bold text-red-400">₹{signal.stopLoss.toFixed(2)}</p>
          <p className="text-xs text-red-300">-{potentialLoss.toFixed(2)}%</p>
        </div>
      </div>

      {/* Risk/Reward */}
      <div className="bg-gray-800 rounded-lg p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-400">Risk/Reward Ratio</span>
          <span className="text-xl font-bold text-white">{signal.riskReward.toFixed(2)}:1</span>
        </div>
        <div className="mt-2 text-xs text-gray-500">
          {signal.riskReward >= 2
            ? '✓ Favorable risk/reward'
            : signal.riskReward >= 1.5
            ? '⚠ Acceptable risk/reward'
            : '✗ Unfavorable risk/reward'}
        </div>
      </div>

      {/* Risk Level */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-400">Risk Level</span>
        <span
          className={`px-3 py-1 rounded-full text-xs font-medium ${
            signal.riskLevel === 'LOW'
              ? 'bg-green-900/50 text-green-400'
              : signal.riskLevel === 'MEDIUM'
              ? 'bg-yellow-900/50 text-yellow-400'
              : 'bg-red-900/50 text-red-400'
          }`}
        >
          {signal.riskLevel}
        </span>
      </div>

      {/* Reasoning */}
      <div>
        <h4 className="text-sm font-semibold text-white mb-3">Key Factors</h4>
        <ul className="space-y-2">
          {reasoning.slice(0, 3).map((reason: string, index: number) => (
            <li key={index} className="flex gap-2 text-sm text-gray-300">
              <span className="text-blue-400 flex-shrink-0">{index + 1}.</span>
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Trade Button */}
      {onTrade && (
        <button
          onClick={onTrade}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg transition-colors"
        >
          Execute Trade
        </button>
      )}
    </div>
  );
}

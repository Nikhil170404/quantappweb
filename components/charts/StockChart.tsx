/**
 * StockChart Component
 *
 * TradingView Lightweight Charts with real-time updates
 */

'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, IChartApi, ISeriesApi } from 'lightweight-charts';
import { useChartData } from '@/hooks/use-stock-data';
import { useChartsStore } from '@/lib/stores/stocks-store';

interface StockChartProps {
  symbol: string;
  height?: number;
}

export function StockChart({ symbol, height = 400 }: StockChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlestickSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const { selectedTimeframe, indicators, setTimeframe, toggleIndicator } = useChartsStore();

  // Fetch chart data
  const intervalMap = {
    '5MIN': '5min',
    '15MIN': '15min',
    '1HOUR': '1hour',
    'DAILY': '1day',
  };

  const { data: chartData, error, isLoading } = useChartData(
    symbol,
    intervalMap[selectedTimeframe],
    200
  );

  // Initialize chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#1a1a1a' },
        textColor: '#d1d4dc',
      },
      grid: {
        vertLines: { color: '#2a2a2a' },
        horzLines: { color: '#2a2a2a' },
      },
      width: chartContainerRef.current.clientWidth,
      height,
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        mode: 1,
      },
    });

    chartRef.current = chart;

    // Candlestick series
    const candlestickSeries = chart.addCandlestickSeries({
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: false,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    });

    candlestickSeriesRef.current = candlestickSeries;

    // Volume series
    const volumeSeries = chart.addHistogramSeries({
      color: '#26a69a',
      priceFormat: {
        type: 'volume',
      },
      priceScaleId: '',
    });

    chart.priceScale('').applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });

    volumeSeriesRef.current = volumeSeries;

    // Handle resize
    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
        });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [height]);

  // Update chart data
  useEffect(() => {
    if (!chartData || !candlestickSeriesRef.current || !volumeSeriesRef.current) return;

    const { candles } = chartData;

    if (candles.length === 0) return;

    // Format data for lightweight-charts
    const candlestickData = candles.map((c: any) => ({
      time: Math.floor(c.timestamp / 1000), // Convert to seconds
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    const volumeData = candles.map((c: any) => ({
      time: Math.floor(c.timestamp / 1000),
      value: c.volume,
      color: c.close >= c.open ? '#26a69a55' : '#ef535055',
    }));

    candlestickSeriesRef.current.setData(candlestickData);
    volumeSeriesRef.current.setData(volumeData);

    // Fit content
    chartRef.current?.timeScale().fitContent();
  }, [chartData]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-96 bg-gray-900 rounded-lg">
        <p className="text-red-500">Failed to load chart data</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96 bg-gray-900 rounded-lg">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Timeframe Selector */}
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {(['5MIN', '15MIN', '1HOUR', 'DAILY'] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                selectedTimeframe === tf
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        {/* Indicator Toggles */}
        <div className="flex gap-2">
          {Object.entries(indicators).map(([key, value]) => (
            <button
              key={key}
              onClick={() => toggleIndicator(key as any)}
              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                value
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Chart Container */}
      <div ref={chartContainerRef} className="bg-gray-900 rounded-lg" />

      {/* Chart Info */}
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>Symbol: {symbol}</span>
        <span>Candles: {chartData?.candles?.length || 0}</span>
        <span>Interval: {selectedTimeframe}</span>
      </div>
    </div>
  );
}

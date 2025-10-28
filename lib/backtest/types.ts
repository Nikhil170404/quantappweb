/**
 * Backtesting System Types
 * Complete type definitions for backtesting engine
 */

import { OHLCV } from '../indicators/types';
import { TradingSignal, SignalType } from '../strategies/types';

// ============================================================================
// CORE TYPES
// ============================================================================

export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT' | 'STOP';
export type OrderStatus = 'PENDING' | 'FILLED' | 'PARTIAL' | 'CANCELLED' | 'REJECTED';
export type PositionSide = 'LONG' | 'SHORT';
export type Timeframe = '5m' | '15m' | '1h' | '4h' | '1d';

// ============================================================================
// BACKTESTING CONFIGURATION
// ============================================================================

export interface BacktestConfig {
  // Capital Settings
  startingCapital: number;
  maxPositions: number; // Max concurrent positions

  // Position Sizing
  positionSizing: {
    type: 'FIXED_AMOUNT' | 'FIXED_PERCENTAGE' | 'RISK_BASED' | 'KELLY';
    value: number; // Dollar amount or percentage (0-100)
    maxRiskPerTrade?: number; // Max % of capital to risk per trade
  };

  // Cost Model
  commission: {
    type: 'FIXED' | 'PERCENTAGE';
    value: number; // $ per trade or % of trade value
  };
  slippage: {
    type: 'FIXED' | 'PERCENTAGE';
    value: number; // $ or %
  };

  // Risk Management
  stopLoss?: {
    type: 'FIXED_PERCENTAGE' | 'ATR_MULTIPLE' | 'TRAILING';
    value: number;
  };
  takeProfit?: {
    type: 'FIXED_PERCENTAGE' | 'RISK_REWARD_RATIO';
    value: number;
  };

  // Time Period
  startDate: Date;
  endDate: Date;
  timeframe: Timeframe;

  // Walk-Forward Optimization
  walkForward?: {
    enabled: boolean;
    inSamplePeriod: number; // Days for training
    outSamplePeriod: number; // Days for testing
    stepSize: number; // Days to move forward
  };

  // Execution Settings
  allowShortSelling: boolean;
  useMarketOrders: boolean;
  fillAssumption: 'OPTIMISTIC' | 'PESSIMISTIC' | 'REALISTIC';
}

// ============================================================================
// ORDERS & POSITIONS
// ============================================================================

export interface Order {
  id: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  price?: number; // For limit orders
  stopPrice?: number; // For stop orders
  timestamp: Date;
  status: OrderStatus;
  filledQuantity: number;
  filledPrice: number;
  commission: number;
  slippage: number;
  reason: string; // Why this order was placed
}

export interface Position {
  id: string;
  symbol: string;
  side: PositionSide;
  entryPrice: number;
  entryTime: Date;
  quantity: number;
  currentPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  unrealizedPnL: number;
  realizedPnL: number;
  commissions: number;
  holdingPeriod: number; // Bars held
  signal: TradingSignal; // Original signal that triggered entry
}

export interface ClosedPosition extends Omit<Position, 'unrealizedPnL' | 'currentPrice'> {
  exitPrice: number;
  exitTime: Date;
  exitReason: 'STOP_LOSS' | 'TAKE_PROFIT' | 'SIGNAL' | 'END_OF_BACKTEST';
  pnl: number;
  pnlPercentage: number;
  rMultiple: number; // P&L in terms of initial risk
}

// ============================================================================
// PORTFOLIO STATE
// ============================================================================

export interface PortfolioSnapshot {
  timestamp: Date;
  cash: number;
  equity: number; // Cash + unrealized P&L
  openPositions: Position[];
  totalValue: number;
  drawdown: number;
  drawdownPercentage: number;
  leverage: number;
}

// ============================================================================
// BACKTEST RESULTS
// ============================================================================

export interface BacktestResult {
  config: BacktestConfig;

  // Core Metrics
  totalReturn: number; // %
  totalReturnDollar: number;
  annualizedReturn: number; // %

  // Risk Metrics
  maxDrawdown: number; // %
  maxDrawdownDollar: number;
  avgDrawdown: number;
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number; // Return / Max DD
  recoveryFactor: number; // Net profit / Max DD

  // Trade Statistics
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number; // %
  avgWin: number;
  avgLoss: number;
  largestWin: number;
  largestLoss: number;
  profitFactor: number; // Gross profit / Gross loss
  avgRMultiple: number; // Average R:R achieved

  // Duration Metrics
  avgHoldingPeriod: number; // Average bars held
  avgWinningHoldingPeriod: number;
  avgLosingHoldingPeriod: number;

  // Position Metrics
  maxConcurrentPositions: number;
  avgPositionSize: number;

  // Time-based
  tradingDays: number;
  tradesPerDay: number;

  // Detailed Data
  trades: ClosedPosition[];
  equityCurve: PortfolioSnapshot[];
  monthlyReturns: MonthlyReturn[];
  drawdownPeriods: DrawdownPeriod[];

  // Walk-Forward Results (if enabled)
  walkForwardResults?: WalkForwardResult[];

  // Monte Carlo (if enabled)
  monteCarloResults?: MonteCarloResult;
}

export interface MonthlyReturn {
  year: number;
  month: number;
  return: number; // %
  trades: number;
}

export interface DrawdownPeriod {
  startDate: Date;
  endDate: Date;
  duration: number; // Days
  drawdown: number; // %
  recovery: boolean;
  recoveryDate?: Date;
}

export interface WalkForwardResult {
  period: {
    inSample: { start: Date; end: Date };
    outSample: { start: Date; end: Date };
  };
  inSampleMetrics: PerformanceMetrics;
  outSampleMetrics: PerformanceMetrics;
  degradation: number; // % difference between in/out sample
}

export interface PerformanceMetrics {
  totalReturn: number;
  sharpeRatio: number;
  maxDrawdown: number;
  winRate: number;
  profitFactor: number;
  totalTrades: number;
}

export interface MonteCarloResult {
  runs: number;
  confidence95: {
    minReturn: number;
    maxReturn: number;
    minDrawdown: number;
    maxDrawdown: number;
  };
  confidence99: {
    minReturn: number;
    maxReturn: number;
    minDrawdown: number;
    maxDrawdown: number;
  };
  probabilityOfRuin: number; // % chance of losing > 50% of capital
  expectedReturn: number; // Mean of all runs
  expectedDrawdown: number; // Mean max DD across runs
}

// ============================================================================
// STRATEGY INTERFACE
// ============================================================================

export interface BacktestStrategy {
  name: string;
  description: string;

  /**
   * Generate trading signal for current bar
   * @param data - Historical data up to current bar (NO LOOKAHEAD)
   * @param currentIndex - Current bar index
   * @param portfolio - Current portfolio state
   * @returns Trading signal or null
   */
  generateSignal(
    data: OHLCV[],
    currentIndex: number,
    portfolio: PortfolioSnapshot
  ): TradingSignal | null;

  /**
   * Optional: Custom exit logic (overrides stop/target)
   * @returns true to close position, false to hold
   */
  shouldExit?(
    position: Position,
    currentBar: OHLCV,
    portfolio: PortfolioSnapshot
  ): boolean;
}

// ============================================================================
// EXECUTION SIMULATION
// ============================================================================

export interface ExecutionResult {
  success: boolean;
  order: Order;
  position?: Position;
  message: string;
}

export interface SlippageModel {
  calculate(
    orderSide: OrderSide,
    price: number,
    quantity: number,
    volume: number
  ): number;
}

export interface CommissionModel {
  calculate(orderValue: number): number;
}

// ============================================================================
// UTILITIES
// ============================================================================

export interface TradeDistribution {
  pnlBuckets: { min: number; max: number; count: number }[];
  winLossRatio: number;
  expectancy: number; // Average $ per trade
  stdDev: number;
}

export interface EquityMetrics {
  peak: number;
  trough: number;
  currentDrawdown: number;
  timeUnderwater: number; // Bars since last peak
  consecutiveWins: number;
  consecutiveLosses: number;
  currentStreak: number;
}

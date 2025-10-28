/**
 * Trade Execution Simulator
 * Simulates realistic order execution with slippage and commissions
 */

import { OHLCV } from '../indicators/types';
import {
  BacktestConfig,
  Order,
  OrderSide,
  OrderStatus,
  Position,
  PositionSide,
  ExecutionResult,
  SlippageModel,
  CommissionModel,
} from './types';
import { TradingSignal } from '../strategies/types';

// ============================================================================
// SLIPPAGE MODELS
// ============================================================================

/**
 * Fixed percentage slippage
 */
export class PercentageSlippageModel implements SlippageModel {
  constructor(private percentage: number) {}

  calculate(orderSide: OrderSide, price: number, quantity: number, volume: number): number {
    // Slippage is worse when buying (pay more) or selling (get less)
    const slippage = price * (this.percentage / 100);
    return orderSide === 'BUY' ? slippage : -slippage;
  }
}

/**
 * Fixed dollar slippage
 */
export class FixedSlippageModel implements SlippageModel {
  constructor(private amount: number) {}

  calculate(orderSide: OrderSide, price: number, quantity: number, volume: number): number {
    return orderSide === 'BUY' ? this.amount : -this.amount;
  }
}

/**
 * Volume-based slippage (more realistic)
 * Larger orders relative to volume = more slippage
 */
export class VolumeBasedSlippageModel implements SlippageModel {
  constructor(private basePercentage: number = 0.1) {}

  calculate(orderSide: OrderSide, price: number, quantity: number, volume: number): number {
    // Market impact increases with order size relative to volume
    const orderValue = price * quantity;
    const volumeValue = price * volume;
    const impactFactor = orderValue / volumeValue;

    // Slippage increases exponentially with market impact
    const slippagePercentage = this.basePercentage * (1 + impactFactor * 2);
    const slippage = price * (slippagePercentage / 100);

    return orderSide === 'BUY' ? slippage : -slippage;
  }
}

// ============================================================================
// COMMISSION MODELS
// ============================================================================

/**
 * Fixed dollar commission per trade
 */
export class FixedCommissionModel implements CommissionModel {
  constructor(private amount: number) {}

  calculate(orderValue: number): number {
    return this.amount;
  }
}

/**
 * Percentage-based commission
 */
export class PercentageCommissionModel implements CommissionModel {
  constructor(private percentage: number) {}

  calculate(orderValue: number): number {
    return orderValue * (this.percentage / 100);
  }
}

/**
 * Tiered commission (common with brokers)
 */
export class TieredCommissionModel implements CommissionModel {
  private tiers = [
    { max: 10000, rate: 0.1 }, // 0.1% for trades up to $10k
    { max: 50000, rate: 0.075 }, // 0.075% for $10k-$50k
    { max: Infinity, rate: 0.05 }, // 0.05% for $50k+
  ];

  calculate(orderValue: number): number {
    for (const tier of this.tiers) {
      if (orderValue <= tier.max) {
        return orderValue * (tier.rate / 100);
      }
    }
    return orderValue * 0.05; // Default
  }
}

// ============================================================================
// ORDER EXECUTION
// ============================================================================

export class OrderExecutor {
  private slippageModel: SlippageModel;
  private commissionModel: CommissionModel;

  constructor(config: BacktestConfig) {
    // Initialize slippage model
    if (config.slippage.type === 'PERCENTAGE') {
      this.slippageModel = new PercentageSlippageModel(config.slippage.value);
    } else {
      this.slippageModel = new FixedSlippageModel(config.slippage.value);
    }

    // Initialize commission model
    if (config.commission.type === 'PERCENTAGE') {
      this.commissionModel = new PercentageCommissionModel(config.commission.value);
    } else {
      this.commissionModel = new FixedCommissionModel(config.commission.value);
    }
  }

  /**
   * Execute a market order
   */
  executeMarketOrder(
    symbol: string,
    side: OrderSide,
    quantity: number,
    currentBar: OHLCV,
    signal: TradingSignal,
    reason: string
  ): ExecutionResult {
    // Determine execution price based on fill assumption
    let executionPrice = currentBar.close;

    // Pessimistic: Use worst price
    // Optimistic: Use best price
    // Realistic: Use close price

    // Calculate slippage
    const slippage = this.slippageModel.calculate(
      side,
      executionPrice,
      quantity,
      currentBar.volume
    );

    // Apply slippage
    const filledPrice = executionPrice + slippage;
    const orderValue = filledPrice * quantity;

    // Calculate commission
    const commission = this.commissionModel.calculate(orderValue);

    // Create order
    const order: Order = {
      id: `${symbol}_${Date.now()}_${Math.random()}`,
      symbol,
      side,
      type: 'MARKET',
      quantity,
      timestamp: new Date(currentBar.timestamp),
      status: 'FILLED',
      filledQuantity: quantity,
      filledPrice,
      commission,
      slippage: Math.abs(slippage),
      reason,
    };

    // Create position
    const position: Position = {
      id: order.id,
      symbol,
      side: side === 'BUY' ? 'LONG' : 'SHORT',
      entryPrice: filledPrice,
      entryTime: order.timestamp,
      quantity,
      currentPrice: filledPrice,
      stopLoss: signal.stopLoss,
      takeProfit: signal.targetPrice,
      unrealizedPnL: 0,
      realizedPnL: 0,
      commissions: commission,
      holdingPeriod: 0,
      signal,
    };

    return {
      success: true,
      order,
      position,
      message: `Order filled at ${filledPrice.toFixed(2)} (slippage: ${slippage.toFixed(2)}, commission: ${commission.toFixed(2)})`,
    };
  }

  /**
   * Check if stop loss or take profit is hit
   */
  checkStopAndTarget(
    position: Position,
    currentBar: OHLCV
  ): { hitStop: boolean; hitTarget: boolean; exitPrice: number } {
    let hitStop = false;
    let hitTarget = false;
    let exitPrice = currentBar.close;

    if (position.side === 'LONG') {
      // Long position
      if (position.stopLoss && currentBar.low <= position.stopLoss) {
        hitStop = true;
        exitPrice = position.stopLoss;
      } else if (position.takeProfit && currentBar.high >= position.takeProfit) {
        hitTarget = true;
        exitPrice = position.takeProfit;
      }
    } else {
      // Short position
      if (position.stopLoss && currentBar.high >= position.stopLoss) {
        hitStop = true;
        exitPrice = position.stopLoss;
      } else if (position.takeProfit && currentBar.low <= position.takeProfit) {
        hitTarget = true;
        exitPrice = position.takeProfit;
      }
    }

    return { hitStop, hitTarget, exitPrice };
  }

  /**
   * Close a position
   */
  closePosition(
    position: Position,
    currentBar: OHLCV,
    exitPrice?: number,
    reason?: string
  ): ExecutionResult {
    const side: OrderSide = position.side === 'LONG' ? 'SELL' : 'BUY';
    const price = exitPrice || currentBar.close;

    // Calculate slippage
    const slippage = this.slippageModel.calculate(
      side,
      price,
      position.quantity,
      currentBar.volume
    );

    const filledPrice = price + slippage;
    const orderValue = filledPrice * position.quantity;

    // Calculate commission
    const commission = this.commissionModel.calculate(orderValue);

    // Create order
    const order: Order = {
      id: `${position.symbol}_${Date.now()}_${Math.random()}`,
      symbol: position.symbol,
      side,
      type: 'MARKET',
      quantity: position.quantity,
      timestamp: new Date(currentBar.timestamp),
      status: 'FILLED',
      filledQuantity: position.quantity,
      filledPrice,
      commission,
      slippage: Math.abs(slippage),
      reason: reason || 'Close position',
    };

    return {
      success: true,
      order,
      message: `Position closed at ${filledPrice.toFixed(2)} (slippage: ${slippage.toFixed(2)}, commission: ${commission.toFixed(2)})`,
    };
  }
}

// ============================================================================
// POSITION SIZING
// ============================================================================

export class PositionSizer {
  constructor(private config: BacktestConfig) {}

  /**
   * Calculate position size based on configuration
   */
  calculatePositionSize(
    signal: TradingSignal,
    availableCapital: number,
    currentPrice: number
  ): number {
    const { positionSizing } = this.config;

    let size = 0;

    switch (positionSizing.type) {
      case 'FIXED_AMOUNT':
        // Fixed dollar amount
        size = Math.floor(positionSizing.value / currentPrice);
        break;

      case 'FIXED_PERCENTAGE':
        // Fixed percentage of capital
        const dollarAmount = (availableCapital * positionSizing.value) / 100;
        size = Math.floor(dollarAmount / currentPrice);
        break;

      case 'RISK_BASED':
        // Size based on risk per trade
        if (signal.stopLoss) {
          const riskPerShare = Math.abs(currentPrice - signal.stopLoss);
          if (riskPerShare > 0) {
            const maxRisk = (availableCapital * (positionSizing.maxRiskPerTrade || 1)) / 100;
            size = Math.floor(maxRisk / riskPerShare);
          }
        } else {
          // Fallback to fixed percentage
          const dollarAmount = (availableCapital * positionSizing.value) / 100;
          size = Math.floor(dollarAmount / currentPrice);
        }
        break;

      case 'KELLY':
        // Kelly Criterion: f = (bp - q) / b
        // where b = win/loss ratio, p = win probability, q = 1 - p
        const winRate = signal.confidence / 100;
        const lossRate = 1 - winRate;
        const avgWinLoss = signal.riskReward; // R:R ratio as proxy

        if (avgWinLoss > 0) {
          const kellyPercentage = (avgWinLoss * winRate - lossRate) / avgWinLoss;
          // Use half-Kelly for safety
          const adjustedKelly = Math.max(0, Math.min(kellyPercentage / 2, 0.25)); // Cap at 25%
          const dollarAmount = availableCapital * adjustedKelly;
          size = Math.floor(dollarAmount / currentPrice);
        }
        break;
    }

    // Ensure minimum of 1 share
    return Math.max(1, size);
  }

  /**
   * Validate if position size is acceptable
   */
  validatePositionSize(
    quantity: number,
    price: number,
    availableCapital: number
  ): { valid: boolean; reason?: string } {
    const orderValue = quantity * price;

    // Check if we have enough capital
    if (orderValue > availableCapital) {
      return {
        valid: false,
        reason: `Insufficient capital: need $${orderValue.toFixed(2)}, have $${availableCapital.toFixed(2)}`,
      };
    }

    // Check if position is too small
    if (orderValue < 100) {
      return {
        valid: false,
        reason: 'Position too small (minimum $100)',
      };
    }

    // Check if position is too large (no more than 50% of capital in one trade)
    if (orderValue > availableCapital * 0.5) {
      return {
        valid: false,
        reason: 'Position too large (maximum 50% of capital per trade)',
      };
    }

    return { valid: true };
  }
}

// ============================================================================
// UTILITIES
// ============================================================================

/**
 * Calculate P&L for a position
 */
export function calculatePositionPnL(
  position: Position,
  currentPrice: number,
  includeCosts: boolean = true
): number {
  let pnl = 0;

  if (position.side === 'LONG') {
    pnl = (currentPrice - position.entryPrice) * position.quantity;
  } else {
    // Short position
    pnl = (position.entryPrice - currentPrice) * position.quantity;
  }

  // Subtract costs
  if (includeCosts) {
    pnl -= position.commissions;
  }

  return pnl;
}

/**
 * Update position with current market price
 */
export function updatePosition(position: Position, currentPrice: number, barsHeld: number): Position {
  return {
    ...position,
    currentPrice,
    unrealizedPnL: calculatePositionPnL(position, currentPrice, true),
    holdingPeriod: barsHeld,
  };
}

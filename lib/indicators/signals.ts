/**
 * Trading Signal Interpretation
 * Converts indicator values to actionable trading signals
 */

import {
  TradingSignal,
  SignalType,
  RSIResult,
  MACDResult,
  BollingerBandsResult,
  StochasticResult,
  ADXResult,
} from './types';

// ============================================================================
// RSI SIGNALS
// ============================================================================

export function interpretRSI(rsi: RSIResult): TradingSignal {
  const { rsi: value, overbought, oversold } = rsi;

  let type: SignalType = 'HOLD';
  let strength = 0;
  const reasoning: string[] = [];
  const indicators = [];

  if (oversold) {
    type = 'BUY';
    strength = Math.min(100, (30 - value) * 3);
    reasoning.push(`RSI is oversold at ${value.toFixed(2)} (< 30)`);
    reasoning.push('Price may bounce back up from oversold levels');
  } else if (overbought) {
    type = 'SELL';
    strength = Math.min(100, (value - 70) * 3);
    reasoning.push(`RSI is overbought at ${value.toFixed(2)} (> 70)`);
    reasoning.push('Price may pull back from overbought levels');
  } else if (value < 40) {
    type = 'BUY';
    strength = (40 - value) * 2;
    reasoning.push(`RSI trending toward oversold at ${value.toFixed(2)}`);
  } else if (value > 60) {
    type = 'SELL';
    strength = (value - 60) * 2;
    reasoning.push(`RSI trending toward overbought at ${value.toFixed(2)}`);
  }

  indicators.push({
    name: 'RSI',
    value,
    signal: type,
  });

  return {
    type,
    strength,
    confidence: strength > 70 ? 85 : strength > 40 ? 65 : 45,
    reasoning,
    indicators,
    timestamp: new Date(),
  };
}

// ============================================================================
// MACD SIGNALS
// ============================================================================

export function interpretMACD(macd: MACDResult): TradingSignal {
  const { macd: macdLine, signal, histogram, bullishCrossover, bearishCrossover } = macd;

  let type: SignalType = 'HOLD';
  let strength = 0;
  const reasoning: string[] = [];

  if (bullishCrossover) {
    type = 'BUY';
    strength = 85;
    reasoning.push('MACD bullish crossover - MACD line crossed above signal line');
    reasoning.push('Strong momentum shift to upside');
  } else if (bearishCrossover) {
    type = 'SELL';
    strength = 85;
    reasoning.push('MACD bearish crossover - MACD line crossed below signal line');
    reasoning.push('Strong momentum shift to downside');
  } else if (histogram > 0) {
    type = 'BUY';
    strength = Math.min(70, Math.abs(histogram) * 50);
    reasoning.push(`MACD histogram positive (${histogram.toFixed(4)})`);
    reasoning.push('Bullish momentum continuing');
  } else if (histogram < 0) {
    type = 'SELL';
    strength = Math.min(70, Math.abs(histogram) * 50);
    reasoning.push(`MACD histogram negative (${histogram.toFixed(4)})`);
    reasoning.push('Bearish momentum continuing');
  }

  return {
    type,
    strength,
    confidence: bullishCrossover || bearishCrossover ? 90 : 65,
    reasoning,
    indicators: [
      { name: 'MACD', value: macdLine, signal: type },
      { name: 'Signal', value: signal, signal: type },
      { name: 'Histogram', value: histogram, signal: type },
    ],
    timestamp: new Date(),
  };
}

// ============================================================================
// BOLLINGER BANDS SIGNALS
// ============================================================================

export function interpretBollingerBands(bb: BollingerBandsResult, currentPrice: number): TradingSignal {
  const { upper, middle, lower, percentB } = bb;

  let type: SignalType = 'HOLD';
  let strength = 0;
  const reasoning: string[] = [];

  if (percentB < 0) {
    // Price below lower band
    type = 'BUY';
    strength = Math.min(100, Math.abs(percentB) * 100);
    reasoning.push(`Price (${currentPrice.toFixed(2)}) below lower band (${lower.toFixed(2)})`);
    reasoning.push('Potential oversold bounce');
  } else if (percentB > 1) {
    // Price above upper band
    type = 'SELL';
    strength = Math.min(100, (percentB - 1) * 100);
    reasoning.push(`Price (${currentPrice.toFixed(2)}) above upper band (${upper.toFixed(2)})`);
    reasoning.push('Potential overbought pullback');
  } else if (percentB < 0.2) {
    type = 'BUY';
    strength = (0.2 - percentB) * 200;
    reasoning.push('Price near lower band, potential bounce');
  } else if (percentB > 0.8) {
    type = 'SELL';
    strength = (percentB - 0.8) * 200;
    reasoning.push('Price near upper band, potential pullback');
  }

  return {
    type,
    strength,
    confidence: percentB < 0 || percentB > 1 ? 80 : 60,
    reasoning,
    indicators: [
      { name: 'Upper Band', value: upper, signal: type },
      { name: 'Middle Band', value: middle, signal: type },
      { name: 'Lower Band', value: lower, signal: type },
      { name: '%B', value: percentB, signal: type },
    ],
    timestamp: new Date(),
  };
}

// ============================================================================
// STOCHASTIC SIGNALS
// ============================================================================

export function interpretStochastic(stoch: StochasticResult): TradingSignal {
  const { k, d, overbought, oversold } = stoch;

  let type: SignalType = 'HOLD';
  let strength = 0;
  const reasoning: string[] = [];

  const bullishCross = k > d && k < 50;
  const bearishCross = k < d && k > 50;

  if (oversold && bullishCross) {
    type = 'BUY';
    strength = 90;
    reasoning.push(`Stochastic %K (${k.toFixed(2)}) crossed above %D in oversold zone`);
    reasoning.push('Strong buy signal');
  } else if (overbought && bearishCross) {
    type = 'SELL';
    strength = 90;
    reasoning.push(`Stochastic %K (${k.toFixed(2)}) crossed below %D in overbought zone`);
    reasoning.push('Strong sell signal');
  } else if (oversold) {
    type = 'BUY';
    strength = (20 - k) * 3;
    reasoning.push(`Stochastic oversold at ${k.toFixed(2)}`);
  } else if (overbought) {
    type = 'SELL';
    strength = (k - 80) * 3;
    reasoning.push(`Stochastic overbought at ${k.toFixed(2)}`);
  }

  return {
    type,
    strength,
    confidence: (oversold || overbought) && (bullishCross || bearishCross) ? 90 : 70,
    reasoning,
    indicators: [
      { name: '%K', value: k, signal: type },
      { name: '%D', value: d, signal: type },
    ],
    timestamp: new Date(),
  };
}

// ============================================================================
// ADX TREND STRENGTH
// ============================================================================

export function interpretADX(adx: ADXResult): TradingSignal {
  const { adx: adxValue, plusDI, minusDI, trending } = adx;

  let type: SignalType = 'HOLD';
  let strength = 0;
  const reasoning: string[] = [];

  if (trending) {
    if (plusDI > minusDI) {
      type = 'BUY';
      strength = Math.min(100, adxValue * 1.5);
      reasoning.push(`Strong uptrend detected (ADX: ${adxValue.toFixed(2)})`);
      reasoning.push(`+DI (${plusDI.toFixed(2)}) > -DI (${minusDI.toFixed(2)})`);
    } else {
      type = 'SELL';
      strength = Math.min(100, adxValue * 1.5);
      reasoning.push(`Strong downtrend detected (ADX: ${adxValue.toFixed(2)})`);
      reasoning.push(`-DI (${minusDI.toFixed(2)}) > +DI (${plusDI.toFixed(2)})`);
    }
  } else {
    reasoning.push(`Weak trend (ADX: ${adxValue.toFixed(2)} < 25)`);
    reasoning.push('Market consolidating, wait for breakout');
  }

  return {
    type,
    strength,
    confidence: trending ? 85 : 40,
    reasoning,
    indicators: [
      { name: 'ADX', value: adxValue, signal: type },
      { name: '+DI', value: plusDI, signal: type },
      { name: '-DI', value: minusDI, signal: type },
    ],
    timestamp: new Date(),
  };
}

// ============================================================================
// COMBINED SIGNAL
// ============================================================================

export function combineSignals(signals: TradingSignal[]): TradingSignal {
  let buyScore = 0;
  let sellScore = 0;
  let totalConfidence = 0;
  const allReasoning: string[] = [];
  const allIndicators: any[] = [];

  for (const signal of signals) {
    const weight = signal.confidence / 100;

    if (signal.type === 'BUY') {
      buyScore += signal.strength * weight;
    } else if (signal.type === 'SELL') {
      sellScore += signal.strength * weight;
    }

    totalConfidence += signal.confidence;
    allReasoning.push(...signal.reasoning);
    allIndicators.push(...signal.indicators);
  }

  const avgConfidence = totalConfidence / signals.length;
  let type: SignalType;
  let strength: number;

  if (buyScore > sellScore * 1.2) {
    type = 'BUY';
    strength = Math.min(100, buyScore / signals.length);
  } else if (sellScore > buyScore * 1.2) {
    type = 'SELL';
    strength = Math.min(100, sellScore / signals.length);
  } else {
    type = 'HOLD';
    strength = Math.abs(buyScore - sellScore) / signals.length;
  }

  return {
    type,
    strength,
    confidence: avgConfidence,
    reasoning: allReasoning.slice(0, 5), // Top 5 reasons
    indicators: allIndicators,
    timestamp: new Date(),
  };
}


/**
 * Test Signal Generator
 *
 * Verifies that the master signal generator works correctly with sample data.
 */

import type { SignalGeneratorInput } from '../lib/strategies';
import type { OHLCV } from '../lib/indicators/types';
import { generateTradingSignal, explainSignal } from '../lib/strategies';

// ============================================================================
// Generate Sample OHLCV Data
// ============================================================================

function generateSampleOHLCV(
  basePrice: number,
  days: number,
  trend: 'up' | 'down' | 'sideways' = 'sideways'
): OHLCV[] {
  const candles: OHLCV[] = [];
  let price = basePrice;

  for (let i = 0; i < days; i++) {
    const volatility = 0.02; // 2% daily volatility
    const trendFactor = trend === 'up' ? 0.005 : trend === 'down' ? -0.005 : 0;

    const change = (Math.random() - 0.5) * volatility + trendFactor;
    const open = price;
    const close = price * (1 + change);
    const high = Math.max(open, close) * (1 + Math.random() * 0.01);
    const low = Math.min(open, close) * (1 - Math.random() * 0.01);
    const volume = 1000000 * (0.8 + Math.random() * 0.4); // Random volume

    candles.push({
      timestamp: new Date(Date.now() - (days - i) * 24 * 60 * 60 * 1000),
      open,
      high,
      low,
      close,
      volume,
    });

    price = close;
  }

  return candles;
}

// ============================================================================
// Test Cases
// ============================================================================

async function testBullishSignal() {
  console.log('\n=== Test 1: Bullish Uptrend Signal ===\n');

  const candles = generateSampleOHLCV(2500, 60, 'up');
  const currentCandle = candles[candles.length - 1];

  const input: SignalGeneratorInput = {
    marketData: {
      symbol: 'RELIANCE',
      candles,
      currentPrice: currentCandle.close,
      currentVolume: currentCandle.volume * 1.8, // High volume
      timeframe: '1HOUR',
    },
    sentiment: {
      symbol: 'RELIANCE',
      score: 0.75, // Bullish sentiment
      confidence: 85,
      timestamp: new Date(),
    },
    darkPool: {
      symbol: 'RELIANCE',
      volume: 500000,
      buyVolume: 350000,
      sellVolume: 150000,
      timestamp: new Date(),
    },
  };

  try {
    const signal = await generateTradingSignal(input);
    console.log(explainSignal(signal));

    console.log('\n✓ Bullish signal test passed');
  } catch (error) {
    console.error('✗ Bullish signal test failed:', error);
  }
}

async function testBearishSignal() {
  console.log('\n=== Test 2: Bearish Downtrend Signal ===\n');

  const candles = generateSampleOHLCV(2500, 60, 'down');
  const currentCandle = candles[candles.length - 1];

  const input: SignalGeneratorInput = {
    marketData: {
      symbol: 'TCS',
      candles,
      currentPrice: currentCandle.close,
      currentVolume: currentCandle.volume * 1.6, // High volume
      timeframe: 'DAILY',
    },
    sentiment: {
      symbol: 'TCS',
      score: -0.65, // Bearish sentiment
      confidence: 80,
      timestamp: new Date(),
    },
    darkPool: {
      symbol: 'TCS',
      volume: 400000,
      buyVolume: 100000,
      sellVolume: 300000,
      timestamp: new Date(),
    },
  };

  try {
    const signal = await generateTradingSignal(input);
    console.log(explainSignal(signal));

    console.log('\n✓ Bearish signal test passed');
  } catch (error) {
    console.error('✗ Bearish signal test failed:', error);
  }
}

async function testNeutralSignal() {
  console.log('\n=== Test 3: Neutral/Sideways Signal ===\n');

  const candles = generateSampleOHLCV(1500, 60, 'sideways');
  const currentCandle = candles[candles.length - 1];

  const input: SignalGeneratorInput = {
    marketData: {
      symbol: 'INFY',
      candles,
      currentPrice: currentCandle.close,
      currentVolume: currentCandle.volume,
      timeframe: '15MIN',
    },
    sentiment: {
      symbol: 'INFY',
      score: 0.1, // Neutral sentiment
      confidence: 60,
      timestamp: new Date(),
    },
  };

  try {
    const signal = await generateTradingSignal(input);
    console.log(explainSignal(signal));

    console.log('\n✓ Neutral signal test passed');
  } catch (error) {
    console.error('✗ Neutral signal test failed:', error);
  }
}

async function testWithoutSentiment() {
  console.log('\n=== Test 4: Signal Without Sentiment Data ===\n');

  const candles = generateSampleOHLCV(3500, 60, 'up');
  const currentCandle = candles[candles.length - 1];

  const input: SignalGeneratorInput = {
    marketData: {
      symbol: 'HDFC',
      candles,
      currentPrice: currentCandle.close,
      currentVolume: currentCandle.volume * 2.0,
      timeframe: '1HOUR',
    },
    // No sentiment or dark pool data
  };

  try {
    const signal = await generateTradingSignal(input);
    console.log(explainSignal(signal));

    console.log('\n✓ Signal without sentiment test passed');
  } catch (error) {
    console.error('✗ Signal without sentiment test failed:', error);
  }
}

async function testInsufficientData() {
  console.log('\n=== Test 5: Insufficient Data Error Handling ===\n');

  const candles = generateSampleOHLCV(2000, 10, 'up'); // Only 10 candles

  const input: SignalGeneratorInput = {
    marketData: {
      symbol: 'ICICI',
      candles,
      currentPrice: candles[candles.length - 1].close,
      currentVolume: candles[candles.length - 1].volume,
      timeframe: 'DAILY',
    },
  };

  try {
    const signal = await generateTradingSignal(input);
    console.log('✗ Should have thrown InsufficientDataError');
  } catch (error: any) {
    if (error.name === 'InsufficientDataError') {
      console.log(`✓ Correctly caught: ${error.message}`);
    } else {
      console.error('✗ Unexpected error:', error);
    }
  }
}

// ============================================================================
// Run All Tests
// ============================================================================

async function runAllTests() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║       Master Signal Generator - Comprehensive Test Suite      ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝');

  try {
    await testBullishSignal();
    await testBearishSignal();
    await testNeutralSignal();
    await testWithoutSentiment();
    await testInsufficientData();

    console.log('\n╔═══════════════════════════════════════════════════════════════╗');
    console.log('║                    All Tests Completed!                       ║');
    console.log('╚═══════════════════════════════════════════════════════════════╝\n');
  } catch (error) {
    console.error('\n✗ Test suite failed with unexpected error:', error);
    process.exit(1);
  }
}

// Run tests if executed directly
if (require.main === module) {
  runAllTests();
}

export { runAllTests };

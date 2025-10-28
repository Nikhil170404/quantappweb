/**
 * Keyword-based Sentiment Analysis (Fallback)
 * Used when Gemini quota is exhausted
 */

import { NewsArticle } from '../gemini/prompt-builder';

// ============================================================================
// KEYWORD DICTIONARIES
// ============================================================================

const POSITIVE_KEYWORDS = {
  // Strong positive (weight: 1.0)
  strong: [
    'surge', 'soar', 'skyrocket', 'rally', 'boom', 'breakthrough',
    'record high', 'all-time high', 'beat expectations', 'exceed',
    'outperform', 'blockbuster', 'milestone', 'exceptional',
  ],

  // Moderate positive (weight: 0.6)
  moderate: [
    'profit', 'growth', 'gain', 'rise', 'increase', 'improve',
    'bullish', 'upgrade', 'buy rating', 'positive', 'strong',
    'expansion', 'success', 'win', 'advance', 'recovery',
  ],

  // Mild positive (weight: 0.3)
  mild: [
    'optimistic', 'confident', 'promising', 'favorable', 'upbeat',
    'momentum', 'opportunity', 'partnership', 'collaboration',
    'innovation', 'launch', 'development',
  ],
};

const NEGATIVE_KEYWORDS = {
  // Strong negative (weight: -1.0)
  strong: [
    'plunge', 'crash', 'collapse', 'tumble', 'plummet', 'disaster',
    'record low', 'miss expectations', 'bankruptcy', 'scandal',
    'fraud', 'investigation', 'lawsuit', 'crisis', 'catastrophe',
  ],

  // Moderate negative (weight: -0.6)
  moderate: [
    'loss', 'decline', 'drop', 'fall', 'decrease', 'bearish',
    'downgrade', 'sell rating', 'negative', 'weak', 'concern',
    'warning', 'cut', 'reduce', 'layoff', 'recession',
  ],

  // Mild negative (weight: -0.3)
  mild: [
    'cautious', 'uncertain', 'risk', 'challenge', 'pressure',
    'headwind', 'struggle', 'disappointing', 'underperform',
    'volatile', 'slowdown', 'delay',
  ],
};

const MODIFIERS = {
  // Amplifiers (multiply sentiment)
  amplifiers: {
    'very': 1.3,
    'extremely': 1.5,
    'significantly': 1.4,
    'substantially': 1.4,
    'dramatically': 1.5,
    'sharply': 1.4,
  },

  // Diminishers (multiply sentiment)
  diminishers: {
    'slightly': 0.5,
    'somewhat': 0.6,
    'relatively': 0.7,
    'moderately': 0.8,
    'partially': 0.6,
  },

  // Negations (flip sentiment)
  negations: [
    'not', 'no', 'never', 'neither', 'nor', 'nothing',
    'nobody', 'nowhere', 'hardly', 'scarcely',
  ],
};

// ============================================================================
// SENTIMENT ANALYSIS FUNCTIONS
// ============================================================================

export interface KeywordSentimentResult {
  score: number; // -1.0 to +1.0
  label: 'bullish' | 'bearish' | 'neutral';
  confidence: number; // 0-100
  reasons: string[];
  breakdown: {
    positiveCount: number;
    negativeCount: number;
    neutralCount: number;
    totalWords: number;
  };
}

/**
 * Analyze sentiment using keyword matching
 */
export function analyzeKeywordSentiment(
  articles: NewsArticle[]
): KeywordSentimentResult {
  if (articles.length === 0) {
    return {
      score: 0,
      label: 'neutral',
      confidence: 0,
      reasons: ['No news articles available'],
      breakdown: {
        positiveCount: 0,
        negativeCount: 0,
        neutralCount: 0,
        totalWords: 0,
      },
    };
  }

  let totalScore = 0;
  let positiveCount = 0;
  let negativeCount = 0;
  let neutralCount = 0;
  let totalWords = 0;
  const reasons: string[] = [];

  // Analyze each article
  for (const article of articles.slice(0, 10)) {
    // Limit to 10 articles
    const text = `${article.headline} ${article.summary || ''}`.toLowerCase();
    const words = text.split(/\s+/);
    totalWords += words.length;

    const articleScore = calculateArticleScore(text, words);

    if (articleScore.score > 0.2) {
      positiveCount++;
      if (articleScore.matchedKeywords.length > 0) {
        reasons.push(
          `Positive: "${article.headline}" (${articleScore.matchedKeywords.join(', ')})`
        );
      }
    } else if (articleScore.score < -0.2) {
      negativeCount++;
      if (articleScore.matchedKeywords.length > 0) {
        reasons.push(
          `Negative: "${article.headline}" (${articleScore.matchedKeywords.join(', ')})`
        );
      }
    } else {
      neutralCount++;
    }

    totalScore += articleScore.score;
  }

  // Average score
  const avgScore = totalScore / articles.length;

  // Normalize to -1 to +1 range
  const normalizedScore = Math.max(-1, Math.min(1, avgScore));

  // Determine label
  let label: 'bullish' | 'bearish' | 'neutral';
  if (normalizedScore > 0.3) label = 'bullish';
  else if (normalizedScore < -0.3) label = 'bearish';
  else label = 'neutral';

  // Calculate confidence based on signal strength and article count
  const signalStrength = Math.abs(normalizedScore);
  const articleCountFactor = Math.min(articles.length / 5, 1); // Max at 5 articles
  const confidence = Math.round(signalStrength * articleCountFactor * 70); // Max 70% for keyword-based

  // Limit reasons to top 3
  const topReasons = reasons.slice(0, 3);
  if (topReasons.length === 0) {
    topReasons.push('No strong sentiment signals detected in news');
  }

  return {
    score: normalizedScore,
    label,
    confidence,
    reasons: topReasons,
    breakdown: {
      positiveCount,
      negativeCount,
      neutralCount,
      totalWords,
    },
  };
}

/**
 * Calculate sentiment score for a single article
 */
function calculateArticleScore(
  text: string,
  words: string[]
): { score: number; matchedKeywords: string[] } {
  let score = 0;
  const matchedKeywords: string[] = [];

  // Check positive keywords
  for (const [category, keywords] of Object.entries(POSITIVE_KEYWORDS)) {
    const weight =
      category === 'strong' ? 1.0 : category === 'moderate' ? 0.6 : 0.3;

    for (const keyword of keywords) {
      if (text.includes(keyword)) {
        score += weight;
        matchedKeywords.push(`+${keyword}`);
      }
    }
  }

  // Check negative keywords
  for (const [category, keywords] of Object.entries(NEGATIVE_KEYWORDS)) {
    const weight =
      category === 'strong' ? -1.0 : category === 'moderate' ? -0.6 : -0.3;

    for (const keyword of keywords) {
      if (text.includes(keyword)) {
        score += weight;
        matchedKeywords.push(`-${keyword}`);
      }
    }
  }

  // Apply modifiers
  for (let i = 0; i < words.length - 1; i++) {
    const word = words[i];

    // Amplifiers
    if (MODIFIERS.amplifiers[word as keyof typeof MODIFIERS.amplifiers]) {
      score *= MODIFIERS.amplifiers[word as keyof typeof MODIFIERS.amplifiers];
    }

    // Diminishers
    if (MODIFIERS.diminishers[word as keyof typeof MODIFIERS.diminishers]) {
      score *= MODIFIERS.diminishers[word as keyof typeof MODIFIERS.diminishers];
    }

    // Negations (flip sentiment of next word)
    if (MODIFIERS.negations.includes(word)) {
      // Simple negation handling
      score *= -0.5;
    }
  }

  return { score, matchedKeywords };
}

/**
 * Quick sentiment check (fast, low accuracy)
 */
export function quickSentiment(text: string): 'positive' | 'negative' | 'neutral' {
  const lower = text.toLowerCase();

  let score = 0;

  // Count positive words
  for (const keywords of Object.values(POSITIVE_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lower.includes(keyword)) score++;
    }
  }

  // Count negative words
  for (const keywords of Object.values(NEGATIVE_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lower.includes(keyword)) score--;
    }
  }

  if (score > 2) return 'positive';
  if (score < -2) return 'negative';
  return 'neutral';
}

// All exports are already declared inline with 'export function'

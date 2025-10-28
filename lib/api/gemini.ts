import axios, { AxiosInstance, AxiosError } from 'axios';
import { APIError, GeminiSentimentRequest, GeminiSentimentResponse } from '@/types';
import { createGeminiRateLimiter } from '@/lib/rate-limiter';
import { getCache, setCache, CachePrefix, CacheTTL } from '@/lib/cache/redis';

const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiClient {
  private client: AxiosInstance;
  private apiKey: string;
  private model: string;
  private rateLimiter;

  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY || '';
    this.model = process.env.GEMINI_MODEL || 'gemini-2.0-flash-lite';
    this.rateLimiter = createGeminiRateLimiter();

    if (!this.apiKey) {
      throw new APIError('Gemini API key not configured', 500, 'gemini');
    }

    this.client = axios.create({
      baseURL: GEMINI_API_BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response) {
          const status = error.response.status;
          const data = error.response.data as any;

          if (status === 429) {
            throw new APIError('Gemini rate limit exceeded', 429, 'gemini');
          }

          if (status === 401 || status === 403) {
            throw new APIError('Gemini authentication failed', 401, 'gemini');
          }

          throw new APIError(
            data?.error?.message || 'Gemini API request failed',
            status,
            'gemini'
          );
        }

        throw new APIError('Gemini API network error', 500, 'gemini');
      }
    );
  }

  /**
   * Analyze sentiment of text related to a stock
   */
  async analyzeSentiment(request: GeminiSentimentRequest): Promise<GeminiSentimentResponse> {
    const cacheKey = `${CachePrefix.SENTIMENT}${request.symbol || 'general'}:${this.hashText(request.text)}`;

    // Check cache first
    const cached = await getCache<GeminiSentimentResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    // Check rate limit
    const rateLimitResult = await this.rateLimiter.consume();
    if (!rateLimitResult.success) {
      throw new APIError(
        `Gemini rate limit exceeded. Retry after ${rateLimitResult.retryAfter}s`,
        429,
        'gemini'
      );
    }

    const prompt = this.buildSentimentPrompt(request);

    try {
      const response = await this.client.post(
        `/models/${this.model}:generateContent?key=${this.apiKey}`,
        {
          contents: [
            {
              parts: [
                {
                  text: prompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 500,
          },
        }
      );

      const text = response.data.candidates[0]?.content?.parts[0]?.text;

      if (!text) {
        throw new APIError('Empty response from Gemini', 500, 'gemini');
      }

      const sentiment = this.parseSentimentResponse(text);

      // Cache the result
      await setCache(cacheKey, sentiment, CacheTTL.SENTIMENT);

      return sentiment;
    } catch (error) {
      if (error instanceof APIError) throw error;

      throw new APIError(
        `Failed to analyze sentiment: ${error instanceof Error ? error.message : 'Unknown error'}`,
        500,
        'gemini'
      );
    }
  }

  /**
   * Analyze multiple texts in batch (sequential to respect rate limits)
   */
  async analyzeSentimentBatch(
    requests: GeminiSentimentRequest[]
  ): Promise<GeminiSentimentResponse[]> {
    const results: GeminiSentimentResponse[] = [];

    for (const request of requests) {
      try {
        const sentiment = await this.analyzeSentiment(request);
        results.push(sentiment);

        // Add small delay between requests to avoid rate limiting
        await this.delay(1000);
      } catch (error) {
        console.error('Batch sentiment analysis error:', error);
        // Return neutral sentiment on error
        results.push({
          score: 0,
          magnitude: 0,
          label: 'neutral',
          confidence: 0,
          reasoning: 'Error during analysis',
        });
      }
    }

    return results;
  }

  /**
   * Generate trading insights for a symbol
   */
  async generateTradingInsights(symbol: string, context: string): Promise<string> {
    // Check rate limit
    const rateLimitResult = await this.rateLimiter.consume();
    if (!rateLimitResult.success) {
      throw new APIError(
        `Gemini rate limit exceeded. Retry after ${rateLimitResult.retryAfter}s`,
        429,
        'gemini'
      );
    }

    const prompt = `You are a quantitative trading analyst. Analyze the following market data and news for ${symbol}:

${context}

Provide:
1. Key insights (3-5 bullet points)
2. Technical signals
3. Risk factors
4. Trade recommendation (buy/sell/hold) with reasoning

Keep the response concise and actionable. Format in markdown.`;

    try {
      const response = await this.client.post(
        `/models/${this.model}:generateContent?key=${this.apiKey}`,
        {
          contents: [
            {
              parts: [
                {
                  text: prompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 1000,
          },
        }
      );

      const text = response.data.candidates[0]?.content?.parts[0]?.text;

      if (!text) {
        throw new APIError('Empty response from Gemini', 500, 'gemini');
      }

      return text;
    } catch (error) {
      if (error instanceof APIError) throw error;

      throw new APIError(
        `Failed to generate insights: ${error instanceof Error ? error.message : 'Unknown error'}`,
        500,
        'gemini'
      );
    }
  }

  /**
   * Build sentiment analysis prompt
   */
  private buildSentimentPrompt(request: GeminiSentimentRequest): string {
    const symbolContext = request.symbol ? ` about ${request.symbol}` : '';

    return `Analyze the sentiment of the following text${symbolContext} for stock trading purposes.

Text: "${request.text}"

Provide a JSON response with the following structure:
{
  "score": <number between -1 (very bearish) and 1 (very bullish)>,
  "magnitude": <number between 0 and 1 indicating strength>,
  "label": <"bullish", "bearish", or "neutral">,
  "confidence": <number between 0 and 1>,
  "reasoning": <brief explanation>
}

Rules:
- Score > 0.3: bullish
- Score < -0.3: bearish
- Otherwise: neutral
- Consider market sentiment, tone, and key phrases
- Be objective and conservative in assessment

Respond ONLY with valid JSON, no additional text.`;
  }

  /**
   * Parse sentiment response from Gemini
   */
  private parseSentimentResponse(text: string): GeminiSentimentResponse {
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // Validate and normalize
      const score = Math.max(-1, Math.min(1, parsed.score || 0));
      const magnitude = Math.max(0, Math.min(1, parsed.magnitude || 0));
      const confidence = Math.max(0, Math.min(1, parsed.confidence || 0));

      let label: 'bullish' | 'bearish' | 'neutral' = parsed.label || 'neutral';

      // Ensure label matches score
      if (score > 0.3) label = 'bullish';
      else if (score < -0.3) label = 'bearish';
      else label = 'neutral';

      return {
        score,
        magnitude,
        label,
        confidence,
        reasoning: parsed.reasoning || '',
      };
    } catch (error) {
      console.error('Failed to parse sentiment response:', error);
      // Return neutral sentiment on parse error
      return {
        score: 0,
        magnitude: 0,
        label: 'neutral',
        confidence: 0,
        reasoning: 'Failed to parse response',
      };
    }
  }

  /**
   * Hash text for caching
   */
  private hashText(text: string): string {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  }

  /**
   * Delay helper
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Singleton instance
 */
let geminiClient: GeminiClient | null = null;

export function getGeminiClient(): GeminiClient {
  if (!geminiClient) {
    geminiClient = new GeminiClient();
  }
  return geminiClient;
}

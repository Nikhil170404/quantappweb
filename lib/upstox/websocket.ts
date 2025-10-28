/**
 * Upstox WebSocket Client
 * Real-time market data streaming with auto-reconnect
 */

import { EventEmitter } from 'events';
import WebSocket from 'ws';
import { Mode, WebSocketFeed, WebSocketFeedData, InstrumentKey } from './types';

// ============================================================================
// TYPES
// ============================================================================

export interface WebSocketConfig {
  accessToken: string;
  apiKey: string;
  maxReconnectAttempts?: number;
  reconnectDelay?: number;
  maxSymbols?: number;
  heartbeatInterval?: number;
}

export interface SubscriptionRequest {
  guid: string;
  method: 'sub' | 'unsub';
  data: {
    mode: Mode;
    instrumentKeys: InstrumentKey[];
  };
}

export type WebSocketEvent =
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'data'
  | 'subscribed'
  | 'unsubscribed'
  | 'reconnecting';

// ============================================================================
// WEBSOCKET CLIENT CLASS
// ============================================================================

export class UpstoxWebSocketClient extends EventEmitter {
  private config: Required<WebSocketConfig>;
  private ws: WebSocket | null = null;
  private subscribedSymbols: Set<InstrumentKey> = new Set();
  private reconnectAttempts = 0;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private isManualClose = false;
  private connectionState: 'disconnected' | 'connecting' | 'connected' = 'disconnected';

  constructor(config: WebSocketConfig) {
    super();

    this.config = {
      maxReconnectAttempts: 5,
      reconnectDelay: 2000,
      maxSymbols: 100,
      heartbeatInterval: 30000,
      ...config,
    };

    if (!this.config.accessToken || !this.config.apiKey) {
      throw new Error('Access token and API key are required');
    }
  }

  // ============================================================================
  // PUBLIC METHODS
  // ============================================================================

  /**
   * Connect to WebSocket
   */
  async connect(): Promise<void> {
    if (this.connectionState === 'connected' || this.connectionState === 'connecting') {
      console.log('Already connected or connecting');
      return;
    }

    this.connectionState = 'connecting';
    this.isManualClose = false;

    return new Promise((resolve, reject) => {
      try {
        // Build WebSocket URL with authorization
        const wsUrl = this.buildWebSocketURL();

        this.ws = new WebSocket(wsUrl, {
          headers: {
            'Api-Version': '2.0',
            'Authorization': `Bearer ${this.config.accessToken}`,
          },
        });

        this.ws.on('open', () => {
          console.log('✅ WebSocket connected');
          this.connectionState = 'connected';
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          this.emit('connected');
          resolve();
        });

        this.ws.on('message', (data: Buffer) => {
          this.handleMessage(data);
        });

        this.ws.on('error', (error) => {
          console.error('❌ WebSocket error:', error);
          this.emit('error', error);

          if (this.connectionState === 'connecting') {
            reject(error);
          }
        });

        this.ws.on('close', (code, reason) => {
          console.log(`WebSocket closed: ${code} - ${reason}`);
          this.connectionState = 'disconnected';
          this.stopHeartbeat();
          this.emit('disconnected', { code, reason: reason.toString() });

          if (!this.isManualClose) {
            this.attemptReconnect();
          }
        });
      } catch (error) {
        this.connectionState = 'disconnected';
        reject(error);
      }
    });
  }

  /**
   * Disconnect WebSocket
   */
  disconnect(): void {
    this.isManualClose = true;
    this.connectionState = 'disconnected';

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    this.stopHeartbeat();

    if (this.ws) {
      this.ws.close(1000, 'Manual disconnect');
      this.ws = null;
    }

    this.subscribedSymbols.clear();
    console.log('WebSocket disconnected');
  }

  /**
   * Subscribe to instruments
   */
  async subscribe(instrumentKeys: InstrumentKey[], mode: Mode = 'ltpc'): Promise<void> {
    if (!this.isConnected()) {
      throw new Error('WebSocket is not connected');
    }

    // Check max symbols limit
    const newTotal = this.subscribedSymbols.size + instrumentKeys.length;
    if (newTotal > this.config.maxSymbols) {
      throw new Error(
        `Cannot subscribe to more than ${this.config.maxSymbols} instruments`
      );
    }

    const request: SubscriptionRequest = {
      guid: this.generateGUID(),
      method: 'sub',
      data: {
        mode,
        instrumentKeys,
      },
    };

    this.sendMessage(request);

    // Add to subscribed set
    instrumentKeys.forEach((key) => this.subscribedSymbols.add(key));

    console.log(`Subscribed to ${instrumentKeys.length} instruments`);
    this.emit('subscribed', instrumentKeys);
  }

  /**
   * Unsubscribe from instruments
   */
  async unsubscribe(instrumentKeys: InstrumentKey[]): Promise<void> {
    if (!this.isConnected()) {
      throw new Error('WebSocket is not connected');
    }

    const request: SubscriptionRequest = {
      guid: this.generateGUID(),
      method: 'unsub',
      data: {
        mode: 'ltpc',
        instrumentKeys,
      },
    };

    this.sendMessage(request);

    // Remove from subscribed set
    instrumentKeys.forEach((key) => this.subscribedSymbols.delete(key));

    console.log(`Unsubscribed from ${instrumentKeys.length} instruments`);
    this.emit('unsubscribed', instrumentKeys);
  }

  /**
   * Change subscription mode
   */
  async changeMode(instrumentKeys: InstrumentKey[], mode: Mode): Promise<void> {
    // Unsubscribe and resubscribe with new mode
    await this.unsubscribe(instrumentKeys);
    await this.subscribe(instrumentKeys, mode);
  }

  /**
   * Get subscribed instruments
   */
  getSubscribedInstruments(): InstrumentKey[] {
    return Array.from(this.subscribedSymbols);
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connectionState === 'connected' && this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Get connection state
   */
  getConnectionState(): 'disconnected' | 'connecting' | 'connected' {
    return this.connectionState;
  }

  /**
   * Get subscription count
   */
  getSubscriptionCount(): number {
    return this.subscribedSymbols.size;
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Build WebSocket URL
   */
  private buildWebSocketURL(): string {
    // Upstox WebSocket URL (v2)
    return 'wss://api.upstox.com/v2/feed/market-data-feed';
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(data: Buffer): void {
    try {
      // Check if binary or text
      if (this.isBinaryData(data)) {
        // Parse binary feed data
        const feedData = this.parseBinaryFeed(data);
        if (feedData) {
          this.emit('data', feedData);
        }
      } else {
        // Parse text message
        const message = JSON.parse(data.toString());

        if (message.type === 'connected') {
          console.log('Feed connected');
        } else if (message.type === 'subscribed') {
          console.log('Subscription confirmed');
        } else if (message.type === 'error') {
          console.error('Feed error:', message);
          this.emit('error', new Error(message.message));
        }
      }
    } catch (error) {
      console.error('Error handling message:', error);
      this.emit('error', error);
    }
  }

  /**
   * Check if data is binary
   */
  private isBinaryData(data: Buffer): boolean {
    // Binary data starts with specific byte patterns
    return data.length > 0 && data[0] !== 0x7b; // Not '{'
  }

  /**
   * Parse binary feed data
   * Note: Upstox binary format needs to be decoded according to their protocol
   */
  private parseBinaryFeed(data: Buffer): WebSocketFeed | null {
    try {
      // This is a simplified version - actual implementation depends on Upstox binary protocol
      // You'll need to implement the actual binary parsing based on Upstox documentation

      // For now, return null if binary parsing is not implemented
      console.warn('Binary feed parsing not fully implemented');
      return null;

      // Example structure (needs actual implementation):
      // const feeds: { [key: string]: WebSocketFeedData } = {};
      // Parse buffer according to Upstox protocol
      // return { feeds };
    } catch (error) {
      console.error('Error parsing binary feed:', error);
      return null;
    }
  }

  /**
   * Send message to WebSocket
   */
  private sendMessage(message: any): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not open');
    }

    const payload = JSON.stringify(message);
    this.ws.send(payload);
  }

  /**
   * Attempt to reconnect
   */
  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      console.error('Max reconnect attempts reached');
      this.emit('error', new Error('Max reconnect attempts reached'));
      return;
    }

    this.reconnectAttempts++;
    const delay = this.config.reconnectDelay * this.reconnectAttempts;

    console.log(
      `Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts})...`
    );

    this.emit('reconnecting', {
      attempt: this.reconnectAttempts,
      maxAttempts: this.config.maxReconnectAttempts,
      delay,
    });

    this.reconnectTimeout = setTimeout(() => {
      this.connect()
        .then(() => {
          // Resubscribe to all instruments
          if (this.subscribedSymbols.size > 0) {
            const symbols = Array.from(this.subscribedSymbols);
            this.subscribedSymbols.clear(); // Clear first to allow resubscription
            this.subscribe(symbols, 'ltpc').catch((error) => {
              console.error('Resubscription error:', error);
            });
          }
        })
        .catch((error) => {
          console.error('Reconnection failed:', error);
          this.attemptReconnect();
        });
    }, delay);
  }

  /**
   * Start heartbeat to keep connection alive
   */
  private startHeartbeat(): void {
    this.stopHeartbeat();

    this.heartbeatInterval = setInterval(() => {
      if (this.isConnected()) {
        try {
          // Send ping
          this.ws?.ping();
        } catch (error) {
          console.error('Heartbeat error:', error);
        }
      }
    }, this.config.heartbeatInterval);
  }

  /**
   * Stop heartbeat
   */
  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Generate unique GUID for requests
   */
  private generateGUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Create WebSocket client instance
 */
export function createWebSocketClient(config: WebSocketConfig): UpstoxWebSocketClient {
  return new UpstoxWebSocketClient(config);
}

/**
 * Singleton instance
 */
let wsClientInstance: UpstoxWebSocketClient | null = null;

export function getWebSocketClient(): UpstoxWebSocketClient {
  if (!wsClientInstance) {
    const config: WebSocketConfig = {
      accessToken: process.env.UPSTOX_ACCESS_TOKEN || '',
      apiKey: process.env.UPSTOX_API_KEY || '',
    };

    wsClientInstance = new UpstoxWebSocketClient(config);
  }

  return wsClientInstance;
}

// ============================================================================
// EXPORTS
// ============================================================================

export { UpstoxWebSocketClient };

/**
 * Multi-instance Realtime Pub/Sub adapter abstraction for DARKORIA WebSocket server.
 *
 * - Current zero-cost single-instance deployment uses InMemoryPubSubAdapter.
 * - Future horizontal scaling (2+ Node.js instances) can plug in a Redis/Upstash adapter
 *   implementing RealtimePubSubAdapter without modifying gameplay room logic.
 */

export type PubSubHandler = (channel: string, message: string) => void;

export interface RealtimePubSubAdapter {
  readonly kind: 'memory' | 'redis';
  publish(channel: string, message: string): Promise<void>;
  subscribe(channel: string, handler: PubSubHandler): () => void;
  close(): Promise<void>;
}

export class InMemoryPubSubAdapter implements RealtimePubSubAdapter {
  readonly kind = 'memory' as const;
  private readonly channels = new Map<string, Set<PubSubHandler>>();

  async publish(channel: string, message: string): Promise<void> {
    const handlers = this.channels.get(channel);
    if (!handlers || handlers.size === 0) return;
    for (const handler of handlers) {
      try {
        handler(channel, message);
      } catch (err) {
        console.error('[pubsub] Listener error on channel', channel, err);
      }
    }
  }

  subscribe(channel: string, handler: PubSubHandler): () => void {
    let set = this.channels.get(channel);
    if (!set) {
      set = new Set();
      this.channels.set(channel, set);
    }
    set.add(handler);
    return () => {
      const current = this.channels.get(channel);
      if (!current) return;
      current.delete(handler);
      if (current.size === 0) {
        this.channels.delete(channel);
      }
    };
  }

  async close(): Promise<void> {
    this.channels.clear();
  }
}

export function createDefaultPubSubAdapter(): RealtimePubSubAdapter {
  return new InMemoryPubSubAdapter();
}

import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const KEY_PREFIX = 'qriodine:public:';
const MAX_MEMORY_KEYS = 10_000;

/**
 * Fixed-window limiter for unauthenticated endpoints.
 * Uses Redis when it is connected, otherwise per-process memory, so guests are
 * never locked out of a menu because Redis is down.
 */
@Injectable()
export class PublicRateLimitService implements OnModuleDestroy {
  private readonly logger = new Logger(PublicRateLimitService.name);
  private readonly redis: Redis | null = null;
  private readonly memory = new Map<string, { count: number; resetAt: number }>();
  private warned = false;

  constructor(config: ConfigService) {
    const url = config.get<string>('redis.url');
    if (!url || config.get<string>('app.nodeEnv') === 'test') return;

    this.redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (attempt) => Math.min(attempt * 1000, 30_000),
    });
    this.redis.on('ready', () => (this.warned = false));
    this.redis.on('error', (error: Error) => {
      if (this.warned) return;
      this.warned = true;
      this.logger.warn(`Redis unavailable, limiting in memory: ${error.message}`);
    });
  }

  onModuleDestroy(): void {
    this.redis?.disconnect();
  }

  /** Records one hit; returns false once `limit` is exceeded within the window. */
  async hit(bucket: string, client: string, limit: number, windowSeconds: number): Promise<boolean> {
    const key = `${KEY_PREFIX}${bucket}:${client}`;

    if (this.redis?.status === 'ready') {
      try {
        const count = await this.redis.incr(key);
        if (count === 1) await this.redis.expire(key, windowSeconds);
        return count <= limit;
      } catch {
        // Connection dropped mid-request: fall back to memory below.
      }
    }

    return this.hitMemory(key, limit, windowSeconds);
  }

  private hitMemory(key: string, limit: number, windowSeconds: number): boolean {
    const now = Date.now();
    const entry = this.memory.get(key);
    if (entry && entry.resetAt > now) {
      entry.count += 1;
      return entry.count <= limit;
    }

    if (this.memory.size >= MAX_MEMORY_KEYS) {
      for (const [k, v] of this.memory) if (v.resetAt <= now) this.memory.delete(k);
      if (this.memory.size >= MAX_MEMORY_KEYS) this.memory.clear();
    }
    this.memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return limit >= 1;
  }
}

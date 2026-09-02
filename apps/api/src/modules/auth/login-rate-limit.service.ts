import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/** SECURITY.md — 5 login attempts per 15 minutes per IP. */
const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const KEY_PREFIX = 'dinely:auth:login:';

@Injectable()
export class LoginRateLimitService implements OnModuleDestroy {
  private readonly redis: Redis | null;
  private readonly memoryCounts = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('redis.url');
    if (redisUrl && this.configService.get<string>('app.nodeEnv') !== 'test') {
      this.redis = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
    } else {
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis?.quit();
  }

  /**
   * Records a login attempt and returns whether the request is allowed.
   * Returns false when the IP exceeded the threshold (6th attempt → block).
   */
  async recordAttempt(ipAddress: string): Promise<boolean> {
    const key = `${KEY_PREFIX}${ipAddress || 'unknown'}`;

    if (this.redis) {
      try {
        if (this.redis.status !== 'ready') {
          await this.redis.connect();
        }
        const count = await this.redis.incr(key);
        if (count === 1) {
          await this.redis.expire(key, LOGIN_WINDOW_SECONDS);
        }
        return count <= LOGIN_LIMIT;
      } catch {
        return this.recordAttemptInMemory(key);
      }
    }

    return this.recordAttemptInMemory(key);
  }

  private recordAttemptInMemory(key: string): boolean {
    const now = Date.now();
    const existing = this.memoryCounts.get(key);

    if (!existing || existing.resetAt <= now) {
      this.memoryCounts.set(key, {
        count: 1,
        resetAt: now + LOGIN_WINDOW_SECONDS * 1000,
      });
      return true;
    }

    existing.count += 1;
    return existing.count <= LOGIN_LIMIT;
  }
}

export { LOGIN_LIMIT, LOGIN_WINDOW_SECONDS };

import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { filter, map, Observable, Subject } from 'rxjs';

export interface OrderEvent {
  type: 'order.created' | 'order.updated';
  orderId: string;
}

const CHANNEL = 'qriodine:orders';

/**
 * Tells dashboards that an order changed; they then fetch it. Uses Redis so every API
 * instance hears about it. Without Redis it reaches this instance only, and dashboards
 * still catch up through their regular refresh.
 */
@Injectable()
export class OrderEventsService implements OnModuleDestroy {
  private readonly logger = new Logger(OrderEventsService.name);
  private readonly events = new Subject<OrderEvent & { restaurantId: string }>();
  private readonly publisher: Redis | null = null;
  private readonly subscriber: Redis | null = null;

  constructor(config: ConfigService) {
    const url = config.get<string>('redis.url');
    if (!url || config.get<string>('app.nodeEnv') === 'test') return;

    const options = {
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt: number) => Math.min(attempt * 1000, 30_000),
    };
    this.publisher = new Redis(url, { ...options, enableOfflineQueue: false });
    this.subscriber = new Redis(url, options);
    // PublicRateLimitService already warns about a missing Redis.
    this.publisher.on('error', () => undefined);
    this.subscriber.on('error', () => undefined);
    this.subscriber.on('ready', () => {
      this.subscriber?.subscribe(CHANNEL).catch((error: Error) => {
        this.logger.warn(`Live orders limited to this server: ${error.message}`);
      });
    });
    this.subscriber.on('message', (_channel, message) => {
      this.events.next(JSON.parse(message) as OrderEvent & { restaurantId: string });
    });
  }

  onModuleDestroy(): void {
    this.events.complete();
    this.publisher?.disconnect();
    this.subscriber?.disconnect();
  }

  /** Call after the transaction has committed. Never throws. */
  async emit(restaurantId: string, event: OrderEvent): Promise<void> {
    const message = { ...event, restaurantId };
    if (this.publisher?.status === 'ready' && this.subscriber?.status === 'ready') {
      try {
        await this.publisher.publish(CHANNEL, JSON.stringify(message));
        return;
      } catch {
        // Connection dropped: deliver locally below.
      }
    }
    this.events.next(message);
  }

  /** Only this restaurant's events. */
  stream(restaurantId: string): Observable<OrderEvent> {
    return this.events.pipe(
      filter((event) => event.restaurantId === restaurantId),
      map(({ type, orderId }) => ({ type, orderId })),
    );
  }
}

'use client';

import { Button } from '@qriodine/ui';
import { Badge, Empty, Loaded, Page } from '@qriodine/ui/portal';
import {
  NEXT,
  OrderLines,
  OrderNote,
  STATUS,
  useMinutesSince,
  useOrderActions,
  Waiting,
} from '@/components/orders';
import { useRestaurant } from '@/components/RestaurantApp';
import { useLiveOrders } from '@/lib/live-orders';

/** Big text and one button per order, for a screen on the kitchen wall. */
export default function KitchenPage() {
  const { orders, error, reload } = useLiveOrders();
  const { restaurant } = useRestaurant();
  const { move, busy } = useOrderActions();
  const minutesSince = useMinutesSince();
  const promised = restaurant.settings?.orderPreparationTimeMinutes ?? 20;

  return (
    <Page title="Kitchen" intro="Accepted orders, oldest first.">
      <Loaded source={{ data: orders, error, reload }}>
        {(list) => {
          const cooking = list.filter(({ status }) => status === 'ACCEPTED' || status === 'PREPARING');
          if (cooking.length === 0) return <Empty title="Nothing to cook right now" />;
          return (
            <ul className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {cooking.map((order) => {
                const next = NEXT[order.status]!;
                const minutes = minutesSince(order.placedAt);
                return (
                  <li key={order.id} className="rounded-2xl bg-[var(--color-deep-navy)] p-5">
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-heading text-2xl font-semibold">{order.tableName}</p>
                        <p className="text-sm text-[var(--color-soft-gray)]">{order.orderNumber}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <Badge tone={order.status === 'ACCEPTED' ? 'warn' : 'teal'}>
                          {order.status === 'ACCEPTED' ? 'To start' : STATUS[order.status].label}
                        </Badge>
                        <Waiting minutes={minutes} isLate={minutes > promised} />
                      </div>
                    </div>
                    <OrderLines order={order} large />
                    <OrderNote order={order} />
                    <Button
                      size="lg"
                      className="mt-5 w-full"
                      disabled={busy}
                      onClick={() => void move(order, next.status)}
                    >
                      {next.label}
                    </Button>
                  </li>
                );
              })}
            </ul>
          );
        }}
      </Loaded>
    </Page>
  );
}

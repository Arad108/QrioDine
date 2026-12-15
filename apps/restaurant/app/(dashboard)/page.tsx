'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@qriodine/ui';
import { Empty, formatMoney, Loaded, Notice, Page } from '@qriodine/ui/portal';
import {
  NEXT,
  OrderDialog,
  OrderLines,
  OrderNote,
  PaymentBadge,
  useMinutesSince,
  useOrderActions,
  Waiting,
} from '@/components/orders';
import { useRestaurant } from '@/components/RestaurantApp';
import { useLiveOrders } from '@/lib/live-orders';
import { Order, OrderStatus } from '@/lib/types';

const COLUMNS: { title: string; statuses: OrderStatus[] }[] = [
  { title: 'New', statuses: ['NEW'] },
  { title: 'In the kitchen', statuses: ['ACCEPTED', 'PREPARING'] },
  { title: 'Ready to serve', statuses: ['READY'] },
  { title: 'Served, not paid', statuses: ['SERVED'] },
];

export default function LiveOrdersPage() {
  const { orders, error, reload, connected, sound } = useLiveOrders();
  const [opened, setOpened] = useState<Order | null>(null);

  return (
    <Page
      title="Live orders"
      actions={
        <>
          <Button variant="secondary" size="sm" onClick={sound.toggle} aria-pressed={sound.isOn}>
            Sound {sound.isOn ? 'on' : 'off'}
          </Button>
          <Button asChild size="sm">
            <Link href="/take-order">Take order</Link>
          </Button>
        </>
      }
    >
      {orders && !connected && (
        <Notice>Live connection lost. Orders still refresh every 30 seconds.</Notice>
      )}
      <Loaded source={{ data: orders, error, reload }}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="No open orders">
              When a guest orders from a table, it appears here by itself.
            </Empty>
          ) : (
            <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-4">
              {COLUMNS.map(({ title, statuses }) => {
                const here = list.filter(({ status }) => statuses.includes(status));
                return (
                  <section key={title} className={here.length === 0 ? 'hidden md:block' : undefined}>
                    <h2 className="mb-3 font-heading text-sm font-semibold">
                      {title}{' '}
                      <span className="font-normal text-[var(--color-soft-gray)]">{here.length}</span>
                    </h2>
                    <ul className="space-y-3">
                      {here.map((order) => (
                        <OrderCard key={order.id} order={order} onOpen={() => setOpened(order)} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )
        }
      </Loaded>
      {opened && <OrderDialog order={opened} onClose={() => setOpened(null)} />}
    </Page>
  );
}

function OrderCard({ order, onOpen }: { order: Order; onOpen: () => void }) {
  const { restaurant } = useRestaurant();
  const { move, busy } = useOrderActions();
  const minutes = useMinutesSince()(order.placedAt);
  const next = NEXT[order.status];
  const promised = restaurant.settings?.orderPreparationTimeMinutes ?? 20;
  const isCooking = order.status !== 'READY' && order.status !== 'SERVED';

  return (
    <li
      className={`rounded-2xl bg-[var(--color-deep-navy)] p-4 ${
        order.status === 'NEW' ? 'ring-1 ring-[var(--color-warm-gold)]' : ''
      }`}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-heading text-lg font-semibold">{order.tableName}</p>
          <p className="text-xs text-[var(--color-soft-gray)]">{order.orderNumber}</p>
          {order.takenBy && (
            <p className="truncate text-xs text-[var(--color-soft-gray)]">Taken by {order.takenBy}</p>
          )}
        </div>
        <Waiting minutes={minutes} isLate={isCooking && minutes > promised} />
      </div>
      <OrderLines order={order} />
      <OrderNote order={order} />
      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="font-semibold">{formatMoney(order.total, restaurant.currency)}</span>
        <PaymentBadge order={order} />
      </div>
      <div className="mt-4 flex gap-2">
        {next && (
          <Button
            size="sm"
            className="flex-1 whitespace-nowrap !px-3"
            disabled={busy}
            onClick={() => void move(order, next.status)}
          >
            {next.label}
          </Button>
        )}
        <Button size="sm" variant="secondary" className="flex-1 !px-3" onClick={onOpen}>
          {next ? 'Details' : 'Take payment'}
        </Button>
      </div>
    </li>
  );
}

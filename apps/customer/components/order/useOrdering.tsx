'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { OpeningCart } from '@/components/opening';
import { fetchOrder, type GuestOrder, type MenuItem, type TableData } from '@/lib/api';
import {
  addToCart,
  cartPaise,
  findItem,
  formatPrice,
  hasOptions,
  keepOrderable,
  quantitiesByItem,
  removeOne,
} from '@qriodine/utils';
import { EMPTY_VISIT, type GuestVisit, loadVisit, saveVisit } from '@/lib/guest-storage';
import { CheckoutSheet } from './CheckoutSheet';
import { OptionsSheet } from './OptionsSheet';
import { isStopped, OrderSheet, progressText } from './OrderSheet';

const POLL_MS = 8_000;

const isSettled = (order: GuestOrder) =>
  isStopped(order) ||
  (order.status === 'SERVED' && ['SUCCESS', 'REFUNDED'].includes(order.payment?.status ?? ''));

type Open = { name: 'options'; item: MenuItem } | { name: 'checkout' } | { name: 'order'; id: string };

/**
 * Everything between the menu and the kitchen. Returns the cart the menu's ADD buttons use,
 * and the bars and sheets to show over the menu once it is open.
 */
export function useOrdering(
  token: string,
  table: TableData | null,
  onMenuStale: () => void,
): { cart: OpeningCart | undefined; layer: ReactNode } {
  const [visit, setVisit] = useState<GuestVisit>(EMPTY_VISIT);
  const [orders, setOrders] = useState<GuestOrder[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const canOrder = table?.context.ordering.enabled ?? false;
  const menu = table?.menu ?? null;

  useEffect(() => setVisit(loadVisit(token)), [token]);

  const update = useCallback(
    (change: (visit: GuestVisit) => Partial<GuestVisit>) =>
      setVisit((old) => {
        const next = { ...old, ...change(old) };
        saveVisit(token, next);
        return next;
      }),
    [token],
  );

  // A saved cart can be older than the menu.
  useEffect(() => {
    if (menu) update(({ lines }) => ({ lines: keepOrderable(lines, menu) }));
  }, [menu, update]);

  const idsText = visit.orderIds.join();
  const reload = useCallback(async () => {
    const ids = idsText ? idsText.split(',') : [];
    const found = await Promise.allSettled(ids.map((id) => fetchOrder(id)));
    setOrders((old) =>
      ids.flatMap((id, index) => {
        const result = found[index];
        // A missed answer keeps the last known state on screen.
        if (result?.status === 'fulfilled') return [result.value];
        return old.filter((order) => order.id === id);
      }),
    );
  }, [idsText]);

  const isFollowing = visit.orderIds.length > 0 && !(orders.length > 0 && orders.every(isSettled));
  useEffect(() => {
    if (!isFollowing) return;
    void reload();
    const refresh = () => document.visibilityState === 'visible' && void reload();
    const timer = setInterval(refresh, POLL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [isFollowing, reload]);

  const { lines, unanswered } = visit;
  const cart = useMemo<OpeningCart | undefined>(() => {
    if (!canOrder || !menu) return undefined;
    const quantities = quantitiesByItem(lines);
    return {
      quantities,
      onChange: ({ id }, quantity) => {
        const item = findItem(menu, id);
        if (!item) return;
        if (quantity < (quantities[id] ?? 0)) update((old) => ({ lines: removeOne(old.lines, id) }));
        else if (hasOptions(item)) setOpen({ name: 'options', item });
        else {
          const added = { menuItemId: id, optionIds: [], quantity: 1 };
          update((old) => ({ lines: addToCart(old.lines, added) }));
        }
      },
    };
  }, [canOrder, menu, lines, update]);

  if (!table || !menu) return { cart, layer: null };

  const count = lines.reduce((sum, { quantity }) => sum + quantity, 0);
  const latest = orders.at(-1);
  const opened = open?.name === 'order' ? orders.find(({ id }) => id === open.id) : undefined;

  const layer = (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-xl flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] [&>*]:pointer-events-auto">
        {latest && (
          <OrdersBar orders={orders} onOpen={(id) => setOpen({ name: 'order', id })} />
        )}
        {canOrder && (count > 0 || unanswered) && (
          <button
            type="button"
            onClick={() => setOpen({ name: 'checkout' })}
            className="rise flex h-14 items-center justify-between rounded-2xl bg-[var(--color-qrio-teal)] px-5 font-semibold text-[var(--color-midnight-navy)] shadow-xl shadow-black/50"
          >
            {unanswered ? (
              <span>Finish sending your order</span>
            ) : (
              <>
                <span>
                  {count} {count === 1 ? 'dish' : 'dishes'} ·{' '}
                  {formatPrice(cartPaise(lines, menu) / 100, menu.currency)}
                </span>
                <span>View order</span>
              </>
            )}
          </button>
        )}
      </div>
      {open?.name === 'options' && (
        <OptionsSheet
          item={open.item}
          currency={menu.currency}
          onClose={() => setOpen(null)}
          onAdd={(line) => {
            update((old) => ({ lines: addToCart(old.lines, line) }));
            setOpen(null);
          }}
        />
      )}
      {open?.name === 'checkout' && (
        <CheckoutSheet
          token={token}
          table={table}
          lines={lines}
          onLinesChange={(next) => {
            update(() => ({ lines: next }));
            if (next.length === 0) setOpen(null);
          }}
          unanswered={unanswered}
          onUnanswered={(request) => update(() => ({ unanswered: request }))}
          onMenuStale={onMenuStale}
          onClose={() => setOpen(null)}
          onPlaced={(order) => {
            setOrders((old) => [...old.filter(({ id }) => id !== order.id), order]);
            update((old) => ({
              lines: [],
              unanswered: null,
              orderIds: [...old.orderIds.filter((id) => id !== order.id), order.id],
            }));
            setOpen({ name: 'order', id: order.id });
          }}
        />
      )}
      {opened && (
        <OrderSheet
          key={opened.id}
          order={opened}
          restaurantName={table.context.restaurant.name}
          onChanged={reload}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
  return { cart, layer };
}

function OrdersBar({ orders, onOpen }: { orders: GuestOrder[]; onOpen: (id: string) => void }) {
  return (
    <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
      {[...orders].reverse().map((order) => (
        <li key={order.id} className="min-w-[75%] flex-1">
          <button
            type="button"
            onClick={() => onOpen(order.id)}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[var(--color-deep-navy)] px-5 py-2 text-left text-sm shadow-xl shadow-black/50"
          >
            <span>
              <span className="block text-xs text-[var(--color-soft-gray)]">{order.orderNumber}</span>
              <span aria-live="polite" className="font-medium">
                {progressText(order)}
              </span>
            </span>
            <span className="shrink-0 text-[var(--color-aqua-teal)]">Details</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

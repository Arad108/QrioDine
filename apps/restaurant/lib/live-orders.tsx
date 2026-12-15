'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLoad, useSession } from '@qriodine/ui/portal';
import { ME, Order } from './types';
import { useOrderSound } from './order-sound';
import { readEvents } from './sse';

/** Reloading this often as well means a dropped connection can only delay an order briefly. */
const SAFETY_RELOAD_MS = 30_000;
const RECONNECT_MS = 3_000;

interface LiveOrders {
  orders: Order[] | null;
  error: string | null;
  /** False while updates arrive by the slower safety reload only. */
  connected: boolean;
  reload: () => Promise<void>;
  sound: ReturnType<typeof useOrderSound>;
}
const LiveOrdersContext = createContext<LiveOrders | null>(null);

export function useLiveOrders(): LiveOrders {
  const live = useContext(LiveOrdersContext);
  if (!live) throw new Error('useLiveOrders needs a LiveOrdersProvider');
  return live;
}

/** Wraps the whole dashboard, so a new order is heard on every page. */
export function LiveOrdersProvider({ children }: { children: React.ReactNode }) {
  const { api } = useSession();
  const { data: orders, error, reload } = useLoad<Order[]>(`${ME}/orders/live`);
  const [connected, setConnected] = useState(false);
  const sound = useOrderSound();

  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    async function listen() {
      while (!signal.aborted) {
        try {
          const response = await api.request(`${ME}/orders/stream`, { signal });
          setConnected(true);
          void reload(); // whatever happened while disconnected
          await readEvents(response.body!, (type) => {
            if (type.startsWith('order.')) void reload();
          });
        } catch {
          // Falls through to another try; the safety reload covers the gap.
        }
        if (signal.aborted) return;
        setConnected(false);
        await new Promise((resolve) => setTimeout(resolve, RECONNECT_MS));
      }
    }
    void listen();

    const timer = setInterval(() => void reload(), SAFETY_RELOAD_MS);
    const onVisible = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stop.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [api, reload]);

  const heard = useRef<Set<string> | null>(null);
  const { play } = sound;
  useEffect(() => {
    if (!orders) return;
    const isNew = heard.current && orders.some(({ id }) => !heard.current?.has(id));
    heard.current = new Set([...(heard.current ?? []), ...orders.map(({ id }) => id)]);
    if (isNew) play();
  }, [orders, play]);

  // Keeps calling until somebody answers the waiting order.
  const isWaiting = orders?.some(({ status }) => status === 'NEW') ?? false;
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(play, 20_000);
    return () => clearInterval(timer);
  }, [isWaiting, play]);

  return (
    <LiveOrdersContext.Provider value={{ orders, error, connected, reload, sound }}>
      {children}
    </LiveOrdersContext.Provider>
  );
}

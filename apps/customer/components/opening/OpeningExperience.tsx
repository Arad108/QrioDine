'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Family } from '@/lib/reveal/families';
import { randomSeed } from '@/lib/reveal/random';
import { MenuReveal } from './MenuReveal';
import { OpeningStage } from './OpeningStage';
import type { OpeningCart, OpeningItem, OpeningMenu, OpeningRestaurant, OpeningResult } from './types';
import { useDish } from './useDish';

export interface OpeningExperienceProps {
  /** Null while loading. The logo plays meanwhile. */
  restaurant: OpeningRestaurant | null;
  tableName?: string | null;
  /** Null while loading. */
  menu: OpeningMenu | null;
  /**
   * The dish to reveal, chosen by the host from the restaurant's own menu. `undefined` while
   * undecided, `null` if the restaurant has no suitable dish. Keep it stable once set.
   */
  dish: OpeningItem | null | undefined;
  cart?: OpeningCart | undefined;
  footer?: ReactNode;
  /** Replays a run exactly. Random by default. */
  seed?: number | undefined;
  /** Forces one of the six motion families. Chosen by the seed by default. */
  family?: Family | undefined;
  debug?: boolean;
  /** Called once, when the menu takes over, however the opening ended. */
  onFinish?: (result: OpeningResult) => void;
}

/** The whole opening: logo, dish, menu. Errors such as a revoked QR are the host's to handle. */
export function OpeningExperience(props: OpeningExperienceProps) {
  const { restaurant, tableName = null, menu, dish, cart, footer, seed, family, debug = false } = props;
  const dishState = useDish(dish && dish.imageUrl ? dish.imageUrl : dish === undefined ? undefined : null);
  /** Decided in the browser only, so the server and the first client render agree. */
  const [runSeed, setRunSeed] = useState<number | null>(null);
  const [result, setResult] = useState<OpeningResult | null>(null);
  const onFinishRef = useRef(props.onFinish);
  onFinishRef.current = props.onFinish;

  const finish = useCallback((next: OpeningResult) => {
    setResult(next);
    onFinishRef.current?.(next);
  }, []);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish({ outcome: 'reduced-motion', dishRect: null, nameRect: null, family: null, frames: null });
    } else {
      setRunSeed(seed ?? randomSeed());
    }
  }, [seed, finish]);

  if (!result) {
    return runSeed === null ? null : (
      <OpeningStage
        seed={runSeed}
        family={family}
        debug={debug}
        dish={dishState}
        restaurantName={restaurant?.name ?? null}
        dishName={dish?.name ?? null}
        onFinish={finish}
      />
    );
  }

  if (!restaurant || !menu) {
    return (
      <p role="status" className="grid min-h-dvh place-items-center text-[var(--color-soft-gray)]">
        Opening the menu…
      </p>
    );
  }

  return (
    <MenuReveal
      restaurant={restaurant}
      tableName={tableName}
      menu={menu}
      featured={dish && dishState.status === 'ready' ? { item: dish, asset: dishState.asset } : null}
      result={result}
      cart={cart}
      footer={footer}
    />
  );
}

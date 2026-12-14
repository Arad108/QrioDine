'use client';

import { useEffect, useState } from 'react';
import { loadDish, type DishAsset } from '@/lib/reveal/dish';

export type DishState =
  | { status: 'loading' }
  | { status: 'ready'; asset: DishAsset }
  /** No dish was chosen, or its photo cannot be used. */
  | { status: 'none' };

const LOADING: DishState = { status: 'loading' };
const NONE: DishState = { status: 'none' };

/**
 * Downloads a dish photo, cuts out its silhouette and prepares it for the opening.
 * `undefined` means the host has not decided yet; `null` means there is no dish.
 */
export function useDish(imageUrl: string | null | undefined): DishState {
  const [loaded, setLoaded] = useState<{ url: string; state: DishState } | null>(null);

  useEffect(() => {
    if (!imageUrl) return;
    let cancelled = false;
    const settle = (state: DishState) => {
      if (!cancelled) setLoaded({ url: imageUrl, state });
    };
    loadDish(imageUrl).then(
      (asset) => settle({ status: 'ready', asset }),
      () => settle(NONE),
    );
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  if (imageUrl === undefined) return LOADING;
  if (imageUrl === null) return NONE;
  return loaded?.url === imageUrl ? loaded.state : LOADING;
}

import type { Family } from '@/lib/reveal/families';

/**
 * Data the opening needs. These are deliberately subsets of the public API's types in
 * lib/api.ts, so API objects can be passed in unchanged.
 */
export interface OpeningRestaurant {
  name: string;
  logoUrl: string | null;
}

export interface OpeningItem {
  id: string;
  name: string;
  description: string | null;
  /** Decimal string, e.g. "149.00". */
  price: string;
  imageUrl: string | null;
  dietaryType: 'veg' | 'non_veg' | 'vegan' | 'egg' | null;
  isAvailable: boolean;
}

export interface OpeningMenu {
  /** ISO 4217 code. */
  currency: string;
  categories: {
    id: string;
    name: string;
    description: string | null;
    items: OpeningItem[];
  }[];
}

/** Quantities and changes. The host owns the cart; without one, no ADD buttons are shown. */
export interface OpeningCart {
  quantities: Readonly<Record<string, number>>;
  onChange: (item: OpeningItem, quantity: number) => void;
}

export type OpeningOutcome =
  /** Played to the end. */
  | 'completed'
  /** The guest pressed Skip. */
  | 'skipped'
  /** The guest's device asks for reduced motion. */
  | 'reduced-motion'
  /** No usable dish photo, so the opening ended after the logo. */
  | 'no-dish'
  /** WebGL is missing or failed, or the photo took too long. */
  | 'unavailable';

export interface OpeningResult {
  outcome: OpeningOutcome;
  /** Where the dish and the restaurant name were on screen. Only when completed. */
  dishRect: DOMRect | null;
  nameRect: DOMRect | null;
  family: Family | null;
  frames: { count: number; averageMs: number; worstMs: number; cubes: number; pixelRatio: number } | null;
}

import type { Menu, MenuItem } from './api';

/** Dishes that may star in the reveal: orderable, photographed and not opted out. */
export function eligibleDishes(menu: Menu): MenuItem[] {
  return menu.categories
    .flatMap((category) => category.items)
    .filter((item) => item.isAvailable && item.imageUrl && item.featuredWeight > 0);
}

/** Weighted pick that avoids showing the same dish twice in a row when there is a choice. */
export function selectDish(
  menu: Menu,
  lastDishId: string | null,
  random: () => number,
): MenuItem | null {
  const all = eligibleDishes(menu);
  const fresh = all.filter((item) => item.id !== lastDishId);
  const pool = fresh.length > 0 ? fresh : all;

  let remaining = random() * pool.reduce((sum, item) => sum + item.featuredWeight, 0);
  for (const item of pool) {
    remaining -= item.featuredWeight;
    if (remaining < 0) return item;
  }
  return pool[pool.length - 1] ?? null;
}

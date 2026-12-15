import type { Menu, MenuItem } from './api';

/** One dish with one set of choices. The same dish with other choices is another line. */
export interface CartLine {
  menuItemId: string;
  optionIds: string[];
  quantity: number;
}

/** The API refuses more than this of one line. */
export const MAX_QUANTITY = 50;

const isSame = (a: CartLine, b: Omit<CartLine, 'quantity'>) =>
  a.menuItemId === b.menuItemId &&
  a.optionIds.length === b.optionIds.length &&
  a.optionIds.every((id) => b.optionIds.includes(id));

export const lineKey = (line: CartLine) => [line.menuItemId, ...line.optionIds].join('+');

export const hasOptions = (item: MenuItem) => item.variantGroups.length + item.addonGroups.length > 0;

export const findItem = (menu: Menu, id: string): MenuItem | undefined =>
  menu.categories.flatMap(({ items }) => items).find((item) => item.id === id);

export function addToCart(lines: CartLine[], added: CartLine): CartLine[] {
  const known = lines.find((line) => isSame(line, added));
  if (!known) return [...lines, added];
  return setLineQuantity(lines, known, known.quantity + added.quantity);
}

export function setLineQuantity(lines: CartLine[], target: CartLine, quantity: number): CartLine[] {
  if (quantity <= 0) return lines.filter((line) => !isSame(line, target));
  return lines.map((line) =>
    isSame(line, target) ? { ...line, quantity: Math.min(quantity, MAX_QUANTITY) } : line,
  );
}

/** The minus button on the menu does not know about choices, so it takes from the newest line. */
export function removeOne(lines: CartLine[], menuItemId: string): CartLine[] {
  const newest = lines.findLast((line) => line.menuItemId === menuItemId);
  return newest ? setLineQuantity(lines, newest, newest.quantity - 1) : lines;
}

export function quantitiesByItem(lines: CartLine[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const { menuItemId, quantity } of lines) {
    totals[menuItemId] = (totals[menuItemId] ?? 0) + quantity;
  }
  return totals;
}

export function isValidChoice(item: MenuItem, optionIds: string[]): boolean {
  let known = 0;
  for (const group of [...item.variantGroups, ...item.addonGroups]) {
    const chosen = group.options.filter(({ id }) => optionIds.includes(id)).length;
    if (chosen < group.minSelect || chosen > group.maxSelect) return false;
    known += chosen;
  }
  return known === optionIds.length;
}

/** Drops what can no longer be ordered, for example after a dish sells out. */
export function keepOrderable(lines: CartLine[], menu: Menu): CartLine[] {
  return lines.filter((line) => {
    const item = findItem(menu, line.menuItemId);
    return item?.isAvailable && isValidChoice(item, line.optionIds);
  });
}

const toPaise = (price: string) => Math.round(Number(price) * 100);

/** Price of one, in hundredths. Only an estimate for the screen: the server sets the real price. */
export function unitPaise(item: MenuItem, optionIds: string[]): number {
  const options = [...item.variantGroups, ...item.addonGroups].flatMap((group) => group.options);
  return options
    .filter(({ id }) => optionIds.includes(id))
    .reduce((sum, { price }) => sum + toPaise(price), toPaise(item.price));
}

export function cartPaise(lines: CartLine[], menu: Menu): number {
  return lines.reduce((sum, line) => {
    const item = findItem(menu, line.menuItemId);
    return item ? sum + unitPaise(item, line.optionIds) * line.quantity : sum;
  }, 0);
}

export function optionNames(item: MenuItem, optionIds: string[]): string[] {
  return [...item.variantGroups, ...item.addonGroups]
    .flatMap((group) => group.options)
    .filter(({ id }) => optionIds.includes(id))
    .map(({ name }) => name);
}

export function formatPrice(price: string | number, currency: string): string {
  const amount = Number(price);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

export interface ChoiceGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  /** `price` is added to the dish price. */
  options: { id: string; name: string; price: string }[];
}

/** What a cart needs to know of a dish. Guests and staff each have more on theirs. */
export interface CartDish {
  id: string;
  price: string;
  isAvailable: boolean;
  variantGroups: ChoiceGroup[];
  addonGroups: ChoiceGroup[];
}

export interface CartMenu<Dish extends CartDish = CartDish> {
  categories: { items: Dish[] }[];
}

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

export const choiceGroups = (item: CartDish) => [item.variantGroups, item.addonGroups].flat();

export const hasOptions = (item: CartDish) => choiceGroups(item).length > 0;

export const findItem = <Dish extends CartDish>(menu: CartMenu<Dish>, id: string): Dish | undefined =>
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
  const newest = lines.filter((line) => line.menuItemId === menuItemId).at(-1);
  return newest ? setLineQuantity(lines, newest, newest.quantity - 1) : lines;
}

export function quantitiesByItem(lines: CartLine[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const { menuItemId, quantity } of lines) {
    totals[menuItemId] = (totals[menuItemId] ?? 0) + quantity;
  }
  return totals;
}

/** "Choose 1", "Optional, up to 3" */
export function choiceHint({ minSelect, maxSelect }: ChoiceGroup): string {
  if (minSelect === 0) return maxSelect === 1 ? 'Optional' : `Optional, up to ${maxSelect}`;
  return minSelect === maxSelect ? `Choose ${minSelect}` : `Choose ${minSelect} to ${maxSelect}`;
}

/** Where exactly one must be chosen, the first is ready and can be changed. */
export const startingChoice = (item: CartDish): string[] =>
  choiceGroups(item).flatMap(({ minSelect, maxSelect, options }) =>
    minSelect === 1 && maxSelect === 1 && options[0] ? [options[0].id] : [],
  );

export function toggleChoice(chosen: string[], group: ChoiceGroup, id: string): string[] {
  const ofGroup = group.options.map((option) => option.id);
  if (chosen.includes(id)) {
    const isOnlyOne = group.minSelect === 1 && group.maxSelect === 1;
    return isOnlyOne ? chosen : chosen.filter((entry) => entry !== id);
  }
  if (group.maxSelect === 1) return [...chosen.filter((entry) => !ofGroup.includes(entry)), id];
  const count = chosen.filter((entry) => ofGroup.includes(entry)).length;
  return count < group.maxSelect ? [...chosen, id] : chosen;
}

export function isValidChoice(item: CartDish, optionIds: string[]): boolean {
  let known = 0;
  for (const group of choiceGroups(item)) {
    const chosen = group.options.filter(({ id }) => optionIds.includes(id)).length;
    if (chosen < group.minSelect || chosen > group.maxSelect) return false;
    known += chosen;
  }
  return known === optionIds.length;
}

/** Drops what can no longer be ordered, for example after a dish sells out. */
export function keepOrderable(lines: CartLine[], menu: CartMenu): CartLine[] {
  return lines.filter((line) => {
    const item = findItem(menu, line.menuItemId);
    return item?.isAvailable && isValidChoice(item, line.optionIds);
  });
}

const toPaise = (price: string) => Math.round(Number(price) * 100);

/** Price of one, in hundredths. Only an estimate for the screen: the server sets the real price. */
export function unitPaise(item: CartDish, optionIds: string[]): number {
  const options = choiceGroups(item).flatMap((group) => group.options);
  return options
    .filter(({ id }) => optionIds.includes(id))
    .reduce((sum, { price }) => sum + toPaise(price), toPaise(item.price));
}

export function cartPaise(lines: CartLine[], menu: CartMenu): number {
  return lines.reduce((sum, line) => {
    const item = findItem(menu, line.menuItemId);
    return item ? sum + unitPaise(item, line.optionIds) * line.quantity : sum;
  }, 0);
}

export function optionNames(item: CartDish, optionIds: string[]): string[] {
  return choiceGroups(item)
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

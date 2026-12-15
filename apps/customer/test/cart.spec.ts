import { describe, expect, it } from 'vitest';
import { type Menu, type MenuItem, newId } from '@/lib/api';
import {
  addToCart,
  cartPaise,
  isValidChoice,
  keepOrderable,
  MAX_QUANTITY,
  quantitiesByItem,
  removeOne,
  setLineQuantity,
} from '@qriodine/utils';

const dish = (id: string, changes: Partial<MenuItem> = {}): MenuItem => ({
  id,
  name: id,
  description: null,
  price: '100.10',
  imageUrl: null,
  dietaryType: null,
  isAvailable: true,
  isSpecial: false,
  featuredWeight: 0,
  variantGroups: [],
  addonGroups: [],
  ...changes,
});

const sized = dish('sized', {
  variantGroups: [
    {
      id: 'size',
      name: 'Size',
      minSelect: 1,
      maxSelect: 1,
      options: [
        { id: 'half', name: 'Half', price: '0.00' },
        { id: 'full', name: 'Full', price: '50.20' },
      ],
    },
  ],
  addonGroups: [
    {
      id: 'extras',
      name: 'Extras',
      minSelect: 0,
      maxSelect: 2,
      options: [
        { id: 'a', name: 'A', price: '10.00' },
        { id: 'b', name: 'B', price: '20.00' },
        { id: 'c', name: 'C', price: '30.00' },
      ],
    },
  ],
});

const menuOf = (...items: MenuItem[]): Menu => ({
  currency: 'INR',
  categories: [{ id: 'all', name: 'All', description: null, items }],
});
const line = (menuItemId: string, quantity = 1, optionIds: string[] = []) => ({
  menuItemId,
  quantity,
  optionIds,
});

describe('cart', () => {
  it('joins the same dish with the same choices, in any order, and keeps others apart', () => {
    let lines = addToCart([], line('sized', 1, ['full', 'a']));
    lines = addToCart(lines, line('sized', 2, ['a', 'full']));
    lines = addToCart(lines, line('sized', 1, ['half']));
    expect(lines.map(({ quantity }) => quantity)).toEqual([3, 1]);
    expect(quantitiesByItem(lines)).toEqual({ sized: 4 });
  });

  it('takes one away from the newest line and drops empty lines', () => {
    const lines = [line('sized', 2, ['full']), line('sized', 1, ['half'])];
    const once = removeOne(lines, 'sized');
    expect(once).toEqual([line('sized', 2, ['full'])]);
    expect(removeOne(once, 'sized')).toEqual([line('sized', 1, ['full'])]);
    expect(removeOne(lines, 'other')).toBe(lines);
  });

  it('never goes over the most the API accepts', () => {
    const lines = addToCart([line('tea', 49)], line('tea', 5));
    expect(lines).toEqual([line('tea', MAX_QUANTITY)]);
    expect(setLineQuantity(lines, line('tea'), 0)).toEqual([]);
  });

  it('adds prices without rounding errors', () => {
    const lines = [line('tea', 3), line('sized', 1, ['full', 'a'])];
    expect(cartPaise(lines, menuOf(dish('tea'), sized))).toBe(30030 + 16030);
  });

  it('checks choices the way the API does', () => {
    expect(isValidChoice(sized, ['half'])).toBe(true);
    expect(isValidChoice(sized, [])).toBe(false);
    expect(isValidChoice(sized, ['half', 'full'])).toBe(false);
    expect(isValidChoice(sized, ['half', 'a', 'b', 'c'])).toBe(false);
    expect(isValidChoice(sized, ['half', 'unknown'])).toBe(false);
  });

  it('drops dishes that sold out, left the menu or changed their choices', () => {
    const lines = [line('tea'), line('gone'), line('soldOut'), line('sized', 1, ['old'])];
    const menu = menuOf(dish('tea'), dish('soldOut', { isAvailable: false }), sized);
    expect(keepOrderable(lines, menu)).toEqual([line('tea')]);
  });
});

it('makes ids the API accepts as UUIDs', () => {
  expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(newId()).not.toBe(newId());
});

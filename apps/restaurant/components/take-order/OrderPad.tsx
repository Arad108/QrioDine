'use client';

import { useMemo, useState } from 'react';
import { Button } from '@qriodine/ui';
import { Badge, Empty, formatMoney, TextField } from '@qriodine/ui/portal';
import {
  addToCart,
  cartPaise,
  hasOptions,
  keepOrderable,
  quantitiesByItem,
  removeOne,
} from '@qriodine/utils';
import { Order, OrderDish, OrderMenu } from '@/lib/types';
import { DIETARY } from '../DishForm';
import { ChoicesDialog } from './ChoicesDialog';
import { type Draft, useDraft } from './draft';
import { ReviewDialog } from './ReviewDialog';
import { Stepper } from './Stepper';

/** The menu as a waiter uses it: find a dish, tap it, send the order. */
export function OrderPad({
  tableId,
  tableName,
  menu: whole,
  onMenuStale,
  onPlaced,
}: {
  tableId: string;
  tableName: string;
  menu: OrderMenu;
  onMenuStale: () => void;
  onPlaced: (order: Order) => void;
}) {
  const { draft, save } = useDraft(tableId);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<OrderDish | null>(null);
  const [reviewing, setReviewing] = useState(false);

  // Hidden dishes cannot be ordered by anyone.
  const menu = useMemo<OrderMenu>(
    () => ({
      ...whole,
      categories: whole.categories
        .filter(({ isActive }) => isActive)
        .map((category) => ({
          ...category,
          items: category.items.filter(({ isActive }) => isActive),
        }))
        .filter(({ items }) => items.length > 0),
    }),
    [whole],
  );
  const lines = useMemo(() => keepOrderable(draft.lines, menu), [draft.lines, menu]);
  const quantities = quantitiesByItem(lines);
  const count = lines.reduce((sum, { quantity }) => sum + quantity, 0);

  if (menu.categories.length === 0) {
    return <Empty title="The menu is empty">Dishes added under Menu can be ordered here.</Empty>;
  }

  const change = (next: Draft) => {
    save(next);
    if (next.lines.length === 0 && !next.unanswered) setReviewing(false);
  };
  const setLines = (next: Draft['lines']) => {
    // Changing an order that may already be in the kitchen could order it twice.
    if (draft.unanswered) setReviewing(true);
    else change({ lines: next, unanswered: null });
  };
  const add = (dish: OrderDish) => {
    if (hasOptions(dish) && !draft.unanswered) setChoosing(dish);
    else setLines(addToCart(lines, { menuItemId: dish.id, optionIds: [], quantity: 1 }));
  };

  const text = search.trim().toLowerCase();
  const shown = menu.categories
    .filter(({ id }) => text || !categoryId || id === categoryId)
    .map((category) => ({
      ...category,
      items: category.items.filter(({ name }) => name.toLowerCase().includes(text)),
    }))
    .filter(({ items }) => items.length > 0);

  return (
    <>
      <div className="max-w-sm">
        <TextField
          label="Find a dish"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {!text && (
        <div
          role="group"
          aria-label="Category"
          className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {[{ id: null, name: 'All' }, ...menu.categories].map(({ id, name }) => (
            <button
              key={id ?? 'all'}
              type="button"
              aria-pressed={categoryId === id}
              onClick={() => setCategoryId(id)}
              className={`h-11 shrink-0 rounded-full px-5 text-sm font-medium ${
                categoryId === id
                  ? 'bg-[var(--color-qrio-teal)] text-[var(--color-midnight-navy)]'
                  : 'bg-[var(--color-deep-navy)] hover:brightness-125'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 space-y-8">
        {shown.length === 0 && <Empty title={`No dish matches “${search.trim()}”`} />}
        {shown.map((category) => (
          <section key={category.id}>
            <h2 className="mb-3 font-heading text-lg font-semibold">{category.name}</h2>
            <ul className="grid gap-x-4 gap-y-2 lg:grid-cols-2">
              {category.items.map((dish) => {
                const quantity = quantities[dish.id];
                return (
                  <li
                    key={dish.id}
                    className="flex min-h-16 items-center justify-between gap-4 rounded-2xl bg-[var(--color-deep-navy)] px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-medium leading-snug">{dish.name}</p>
                      <p className="text-sm text-[var(--color-soft-gray)]">
                        {formatMoney(dish.price, menu.currency)}
                        {dish.dietaryType && ` · ${DIETARY[dish.dietaryType]}`}
                      </p>
                    </div>
                    {!dish.isAvailable ? (
                      <Badge tone="bad">Sold out</Badge>
                    ) : quantity ? (
                      <Stepper
                        name={dish.name}
                        quantity={quantity}
                        onChange={(next) =>
                          next > quantity ? add(dish) : setLines(removeOne(lines, dish.id))
                        }
                      />
                    ) : (
                      <Button
                        variant="outline"
                        className="shrink-0"
                        aria-label={`Add ${dish.name}`}
                        onClick={() => add(dish)}
                      >
                        Add
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {(count > 0 || draft.unanswered) && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-6 bg-[var(--color-midnight-navy)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <Button size="lg" className="w-full !justify-between !px-5" onClick={() => setReviewing(true)}>
            {draft.unanswered ? (
              <span>Finish sending this order</span>
            ) : (
              <>
                <span>
                  {count} {count === 1 ? 'dish' : 'dishes'} ·{' '}
                  {formatMoney(cartPaise(lines, menu) / 100, menu.currency)}
                </span>
                <span>Review order</span>
              </>
            )}
          </Button>
        </div>
      )}

      {choosing && (
        <ChoicesDialog
          dish={choosing}
          currency={menu.currency}
          onClose={() => setChoosing(null)}
          onAdd={(line) => {
            setLines(addToCart(lines, line));
            setChoosing(null);
          }}
        />
      )}
      {reviewing && (
        <ReviewDialog
          tableId={tableId}
          tableName={tableName}
          menu={menu}
          lines={lines}
          unanswered={draft.unanswered}
          onSave={change}
          onMenuStale={onMenuStale}
          onClose={() => setReviewing(false)}
          onPlaced={(order) => {
            save({ lines: [], unanswered: null });
            onPlaced(order);
          }}
        />
      )}
    </>
  );
}

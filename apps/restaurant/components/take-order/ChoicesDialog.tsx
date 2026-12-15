'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import { formatMoney, Modal } from '@qriodine/ui/portal';
import {
  type CartLine,
  choiceGroups,
  choiceHint,
  isValidChoice,
  MAX_QUANTITY,
  startingChoice,
  toggleChoice,
  unitPaise,
} from '@qriodine/utils';
import { OrderDish } from '@/lib/types';
import { Stepper } from './Stepper';

/** Size, extras and how many, before the dish goes into the order. */
export function ChoicesDialog({
  dish,
  currency,
  onAdd,
  onClose,
}: {
  dish: OrderDish;
  currency: string;
  onAdd: (line: CartLine) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(() => startingChoice(dish));
  const [quantity, setQuantity] = useState(1);

  return (
    <Modal title={dish.name} onClose={onClose}>
      <div className="space-y-6">
        {choiceGroups(dish).map((group) => {
          const count = group.options.filter(({ id }) => chosen.includes(id)).length;
          return (
            <fieldset key={group.id}>
              <legend className="flex w-full items-baseline justify-between gap-3">
                <span className="font-medium">{group.name}</span>
                <span className="text-sm text-[var(--color-soft-gray)]">{choiceHint(group)}</span>
              </legend>
              <ul className="mt-1 divide-y divide-white/10">
                {group.options.map(({ id, name, price }) => {
                  const isChosen = chosen.includes(id);
                  const isFull = group.maxSelect > 1 && !isChosen && count >= group.maxSelect;
                  return (
                    <li key={id}>
                      <label
                        className={`flex min-h-12 items-center gap-3 py-2 ${isFull ? 'opacity-40' : ''}`}
                      >
                        <input
                          // Checkboxes even for "choose one", so an optional choice can be undone.
                          type="checkbox"
                          checked={isChosen}
                          disabled={isFull}
                          onChange={() => setChosen(toggleChoice(chosen, group, id))}
                          className="h-5 w-5 accent-[var(--color-qrio-teal)]"
                        />
                        <span className="flex-1">{name}</span>
                        {Number(price) > 0 && (
                          <span className="text-sm text-[var(--color-soft-gray)]">
                            +{formatMoney(price, currency)}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          );
        })}
      </div>
      <div className="mt-6 flex items-center gap-3">
        <Stepper
          name={dish.name}
          quantity={quantity}
          min={1}
          onChange={(next) => setQuantity(Math.min(next, MAX_QUANTITY))}
        />
        <Button
          className="flex-1"
          disabled={!isValidChoice(dish, chosen)}
          onClick={() => onAdd({ menuItemId: dish.id, optionIds: chosen, quantity })}
        >
          Add · {formatMoney((unitPaise(dish, chosen) * quantity) / 100, currency)}
        </Button>
      </div>
    </Modal>
  );
}

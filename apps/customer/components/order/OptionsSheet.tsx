'use client';

import { useState } from 'react';
import type { MenuItem, OptionGroup } from '@/lib/api';
import { type CartLine, formatPrice, isValidChoice, unitPaise } from '@/lib/cart';
import { BottomSheet, PRIMARY, Stepper } from './BottomSheet';

const instruction = ({ minSelect, maxSelect }: OptionGroup) => {
  if (minSelect === 0) return maxSelect === 1 ? 'Optional' : `Optional, up to ${maxSelect}`;
  return minSelect === maxSelect ? `Choose ${minSelect}` : `Choose ${minSelect} to ${maxSelect}`;
};

/** Asks for size, extras and how many before a dish goes into the order. */
export function OptionsSheet({
  item,
  currency,
  onAdd,
  onClose,
}: {
  item: MenuItem;
  currency: string;
  onAdd: (line: CartLine) => void;
  onClose: () => void;
}) {
  const groups = [...item.variantGroups, ...item.addonGroups];
  // Where exactly one must be chosen, the first is ready; the guest can change it.
  const [chosen, setChosen] = useState<string[]>(() =>
    groups.flatMap(({ minSelect, maxSelect, options }) =>
      minSelect === 1 && maxSelect === 1 && options[0] ? [options[0].id] : [],
    ),
  );
  const [quantity, setQuantity] = useState(1);
  const isReady = isValidChoice(item, chosen);

  function toggle(group: OptionGroup, id: string) {
    const ofGroup = group.options.map((option) => option.id);
    if (chosen.includes(id)) {
      const isOnlyOne = group.minSelect === 1 && group.maxSelect === 1;
      if (!isOnlyOne) setChosen(chosen.filter((entry) => entry !== id));
    } else if (group.maxSelect === 1) {
      setChosen([...chosen.filter((entry) => !ofGroup.includes(entry)), id]);
    } else if (chosen.filter((entry) => ofGroup.includes(entry)).length < group.maxSelect) {
      setChosen([...chosen, id]);
    }
  }

  return (
    <BottomSheet
      title={item.name}
      onClose={onClose}
      footer={
        <div className="flex items-center gap-3">
          <Stepper name={item.name} quantity={quantity} onChange={(next) => setQuantity(Math.max(1, next))} />
          <button
            type="button"
            className={PRIMARY}
            disabled={!isReady}
            onClick={() => onAdd({ menuItemId: item.id, optionIds: chosen, quantity })}
          >
            Add · {formatPrice((unitPaise(item, chosen) * quantity) / 100, currency)}
          </button>
        </div>
      }
    >
      {item.description && (
        <p className="text-sm leading-relaxed text-[var(--color-soft-gray)]">{item.description}</p>
      )}
      {groups.map((group) => {
        const count = group.options.filter(({ id }) => chosen.includes(id)).length;
        return (
          <fieldset key={group.id} className="mt-6">
            <legend className="flex w-full items-baseline justify-between gap-3">
              <span className="font-medium">{group.name}</span>
              <span className="text-sm text-[var(--color-soft-gray)]">{instruction(group)}</span>
            </legend>
            <ul className="mt-2 divide-y divide-white/10">
              {group.options.map((option) => {
                const isChosen = chosen.includes(option.id);
                const isFull = group.maxSelect > 1 && !isChosen && count >= group.maxSelect;
                return (
                  <li key={option.id}>
                    <label className={`flex min-h-12 items-center gap-3 py-2 ${isFull ? 'opacity-40' : ''}`}>
                      <input
                        // Checkboxes even for "choose one", so an optional choice can be undone.
                        type="checkbox"
                        checked={isChosen}
                        disabled={isFull}
                        onChange={() => toggle(group, option.id)}
                        className="h-5 w-5 accent-[var(--color-qrio-teal)]"
                      />
                      <span className="flex-1">{option.name}</span>
                      {Number(option.price) > 0 && (
                        <span className="text-sm text-[var(--color-soft-gray)]">
                          +{formatPrice(option.price, currency)}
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
    </BottomSheet>
  );
}

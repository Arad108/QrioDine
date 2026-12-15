'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, fetchMenu, fetchTable, type MenuItem, type TableData } from '@/lib/api';
import type { Family } from '@/lib/reveal/families';
import { createRandom, randomSeed } from '@/lib/reveal/random';
import { selectDish } from '@/lib/select-dish';
import { Notice } from './Notice';
import { OpeningExperience } from './opening';
import { useOrdering } from './order/useOrdering';

const ERRORS: Record<string, { title: string; message: string }> = {
  QR_INVALID: {
    title: "We don't recognise this QR code",
    message: 'Please scan the code on your table again, or ask a member of staff.',
  },
  QR_REVOKED: {
    title: 'This QR code has been replaced',
    message: 'Please scan the newest code on your table, or ask a member of staff.',
  },
  QR_OFF: {
    title: 'This QR code is switched off',
    message: 'Please ask a member of staff. They can take your order at the table.',
  },
  TABLE_INACTIVE: {
    title: 'This table is not in service',
    message: 'Please ask a member of staff to help you.',
  },
  RESTAURANT_INACTIVE: {
    title: 'This menu is not available right now',
    message: 'Please ask a member of staff for a menu.',
  },
  TOO_MANY_REQUESTS: { title: 'One moment', message: 'Too many scans at once. Try again in a minute.' },
};
const UNKNOWN_ERROR = {
  title: "We couldn't load the menu",
  message: 'Check your connection and try again.',
};
const FINAL_ERRORS = ['QR_INVALID', 'QR_REVOKED', 'TABLE_INACTIVE'];

/** Last featured dish per restaurant. Storage can be blocked; the reveal works without it. */
const lastDish = {
  get: (slug: string): string | null => {
    try {
      return localStorage.getItem(`qriodine:last-dish:${slug}`);
    } catch {
      return null;
    }
  },
  set: (slug: string, id: string): void => {
    try {
      localStorage.setItem(`qriodine:last-dish:${slug}`, id);
    } catch {
      // Private mode: the same dish may simply repeat.
    }
  },
};

interface GuestExperienceProps {
  token: string;
  seed: number | undefined;
  family: Family | undefined;
  debug: boolean;
}

/** A table's page: loads its menu, picks the dish for the opening, and explains any problem. */
export function GuestExperience({ token, seed, family, debug }: GuestExperienceProps) {
  const [attempt, setAttempt] = useState(0);
  const [table, setTable] = useState<{ data: TableData; dish: MenuItem | null } | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Only the menu is replaced: the opening needs its dish to stay the same object.
  const reloadMenu = useCallback(() => {
    fetchMenu(token).then(
      (menu) => setTable((old) => old && { ...old, data: { ...old.data, menu } }),
      () => undefined, // the guest still sees the last menu, and the server checks every order
    );
  }, [token]);
  const { cart, layer } = useOrdering(token, table?.data ?? null, reloadMenu);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setErrorCode(null);

    fetchTable(token, signal).then(
      (data) => {
        if (signal.aborted) return;
        const { slug } = data.context.restaurant;
        // A fixed seed must replay the same dish, so it ignores what was shown last.
        const previous = seed === undefined ? lastDish.get(slug) : null;
        const dish = selectDish(data.menu, previous, createRandom((seed ?? randomSeed()) ^ 0x5eed));
        if (dish) lastDish.set(slug, dish.id);
        setTable({ data, dish });
      },
      (error: unknown) => {
        if (!signal.aborted) setErrorCode(error instanceof ApiError ? error.code : 'UNKNOWN');
      },
    );
    return () => controller.abort();
  }, [token, seed, attempt]);

  if (errorCode) {
    const copy = ERRORS[errorCode] ?? UNKNOWN_ERROR;
    const retry = { label: 'Try again', onClick: () => setAttempt((count) => count + 1) };
    return <Notice {...copy} {...(FINAL_ERRORS.includes(errorCode) ? {} : { action: retry })} />;
  }

  return (
    <>
      <OpeningExperience
        restaurant={table?.data.context.restaurant ?? null}
        tableName={table?.data.context.table.name ?? null}
        menu={table?.data.menu ?? null}
        dish={table ? table.dish : undefined}
        cart={cart}
        seed={seed}
        family={family}
        debug={debug}
        onFinish={() => setIsMenuOpen(true)}
        // Leaves room to scroll the last dish above the order bars.
        footer={
          cart ? <div className="h-28" /> : 'Ready to order? Please tell a member of staff.'
        }
      />
      {isMenuOpen && layer}
    </>
  );
}

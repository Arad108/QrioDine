import { useCallback, useState } from 'react';
import type { CartLine } from '@qriodine/utils';

export interface OrderRequest {
  items: CartLine[];
  couponCode?: string;
  phone?: string;
  name?: string;
  note?: string;
  idempotencyKey: string;
  expectedTotal: string;
}

export interface Draft {
  lines: CartLine[];
  /** Sent, but not answered yet. Sending the same request again cannot order twice. */
  unanswered: OrderRequest | null;
}
const EMPTY: Draft = { lines: [], unanswered: null };

const load = (key: string): Draft => {
  try {
    return { ...EMPTY, ...(JSON.parse(sessionStorage.getItem(key) ?? '{}') as Partial<Draft>) };
  } catch {
    return EMPTY;
  }
};

/** One unfinished order per table, kept while this tab is open so a waiter can look elsewhere. */
export function useDraft(tableId: string) {
  const key = `qriodine-draft-${tableId}`;
  const [draft, setDraft] = useState(() => load(key));
  const save = useCallback(
    (next: Draft) => {
      if (next.lines.length === 0 && !next.unanswered) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(next));
      setDraft(next);
    },
    [key],
  );
  return { draft, save };
}

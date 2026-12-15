import type { OrderRequest } from './api';
import type { CartLine } from '@qriodine/utils';

/** A meal is over by then, and the next guest at this table starts fresh. */
const KEEP_MS = 4 * 60 * 60 * 1000;

export interface GuestVisit {
  lines: CartLine[];
  /** Orders placed from this phone, oldest first. */
  orderIds: string[];
  /**
   * An order that was sent but never answered. It may or may not have arrived, so only this
   * exact order may be sent again: the server recognises its key and never makes it twice.
   */
  unanswered: OrderRequest | null;
}

export const EMPTY_VISIT: GuestVisit = { lines: [], orderIds: [], unanswered: null };

const key = (token: string) => `qriodine:visit:${token}`;

/** Storage can be blocked in private mode. Ordering then works until the page is closed. */
export function loadVisit(token: string): GuestVisit {
  try {
    const saved = JSON.parse(localStorage.getItem(key(token)) ?? 'null') as
      | (GuestVisit & { savedAt: number })
      | null;
    if (!saved || Date.now() - saved.savedAt > KEEP_MS) return EMPTY_VISIT;
    const { lines, orderIds, unanswered } = saved;
    return { lines, orderIds, unanswered };
  } catch {
    return EMPTY_VISIT;
  }
}

export function saveVisit(token: string, visit: GuestVisit): void {
  try {
    localStorage.setItem(key(token), JSON.stringify({ ...visit, savedAt: Date.now() }));
  } catch {
    // Nothing to do: see loadVisit.
  }
}

/** The guest's own details, offered again next time on this phone. */
export interface GuestDetails {
  name: string;
  phone: string;
}
const DETAILS_KEY = 'qriodine:guest';

export function loadDetails(): GuestDetails {
  try {
    const saved = JSON.parse(localStorage.getItem(DETAILS_KEY) ?? '{}') as Partial<GuestDetails>;
    return { name: saved.name ?? '', phone: saved.phone ?? '' };
  } catch {
    return { name: '', phone: '' };
  }
}

export function saveDetails(details: GuestDetails): void {
  try {
    localStorage.setItem(DETAILS_KEY, JSON.stringify(details));
  } catch {
    // Nothing to do: see loadVisit.
  }
}

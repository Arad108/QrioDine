export type DietaryType = 'veg' | 'non_veg' | 'vegan' | 'egg';

export interface OptionGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  /** `price` is added to the dish price. */
  options: { id: string; name: string; price: string }[];
}

export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  dietaryType: DietaryType | null;
  isAvailable: boolean;
  isSpecial: boolean;
  featuredWeight: number;
  variantGroups: OptionGroup[];
  addonGroups: OptionGroup[];
}

export interface MenuCategory {
  id: string;
  name: string;
  description: string | null;
  items: MenuItem[];
}

export interface Menu {
  currency: string;
  categories: MenuCategory[];
}

export interface QrContext {
  restaurant: {
    name: string;
    slug: string;
    description: string | null;
    logoUrl: string | null;
    primaryColor: string | null;
  };
  table: { name: string };
  ordering: { enabled: boolean; requirePhone: boolean; loyalty: boolean };
}

export interface CartRequest {
  items: { menuItemId: string; optionIds: string[]; quantity: number }[];
  couponCode?: string;
  phone?: string;
}

export interface OrderRequest extends CartRequest {
  idempotencyKey: string;
  expectedTotal: string;
  name?: string;
  note?: string;
}

export interface Quote {
  subtotal: string;
  discount: { name: string; code: string | null; amount: string } | null;
  tax: string;
  total: string;
}

export interface GuestOrder {
  id: string;
  orderNumber: string;
  status: 'NEW' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED' | 'REJECTED';
  tableName: string;
  reason: string | null;
  currency: string;
  preparationMinutes: number | null;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  payment: { status: string } | null;
  canPayOnline: boolean;
  items: { id: string; name: string; quantity: number; choices: string[]; total: string }[];
  feedback: { rating: number; comment: string | null } | null;
}

export interface OnlinePayment {
  keyId: string;
  gatewayOrderId: string;
  /** In the currency's smallest unit. */
  amount: number;
  currency: string;
  orderNumber: string;
}

/** `code` is the API's own, or NETWORK when no answer arrived. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 12_000;

async function call<T>(path: string, options: { signal?: AbortSignal; body?: object } = {}): Promise<T> {
  const { signal, body } = options;
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  signal?.addEventListener('abort', abort);
  try {
    const response = await fetch(`/api/v1/public${path}`, {
      signal: controller.signal,
      cache: 'no-store',
      ...(body
        ? {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (response.status === 204) return undefined as T;
    const reply = await response.json().catch(() => null);
    if (!response.ok || !reply?.success) {
      // A reply that is not ours comes from something in between, so the request may be lost.
      if (!reply?.error) throw new ApiError('NETWORK', 'Could not reach the restaurant.');
      throw new ApiError(reply.error.code ?? 'SERVER', reply.error.message ?? 'Something went wrong.');
    }
    return reply.data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('NETWORK', 'Could not reach the restaurant.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export interface TableData {
  context: QrContext;
  menu: Menu;
}

const tablePath = (token: string) => `/qr/${encodeURIComponent(token)}`;

export const fetchMenu = (token: string, signal?: AbortSignal): Promise<Menu> =>
  call<Menu>(`${tablePath(token)}/menu`, { signal });

export async function fetchTable(token: string, signal: AbortSignal): Promise<TableData> {
  const [context, menu] = await Promise.all([
    call<QrContext>(tablePath(token), { signal }),
    fetchMenu(token, signal),
  ]);
  return { context, menu };
}

export const fetchQuote = (token: string, body: CartRequest, signal: AbortSignal): Promise<Quote> =>
  call<Quote>(`${tablePath(token)}/quote`, { body, signal });

export const placeOrder = (token: string, body: OrderRequest): Promise<GuestOrder> =>
  call<GuestOrder>(`${tablePath(token)}/orders`, { body });

export const fetchOrder = (id: string, signal?: AbortSignal): Promise<GuestOrder> =>
  call<GuestOrder>(`/orders/${id}`, { signal });

export const sendFeedback = (id: string, body: { rating: number; comment?: string }): Promise<void> =>
  call<void>(`/orders/${id}/feedback`, { body });

export const startPayment = (id: string): Promise<OnlinePayment> =>
  call<OnlinePayment>(`/orders/${id}/pay`, { body: {} });

export const checkPayment = (id: string): Promise<{ paid: boolean }> =>
  call<{ paid: boolean }>(`/orders/${id}/pay/check`, { body: {} });

/** crypto.randomUUID exists only on https; a phone on the local network may be on http. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

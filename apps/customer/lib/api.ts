export type DietaryType = 'veg' | 'non_veg' | 'vegan' | 'egg';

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
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 12_000;

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  signal.addEventListener('abort', abort);
  try {
    const response = await fetch(`/api/v1/public${path}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.success) {
      throw new ApiError(body?.error?.code ?? 'SERVER', body?.error?.message ?? 'Something went wrong.');
    }
    return body.data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('NETWORK', 'Could not reach the restaurant.');
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

export interface TableData {
  context: QrContext;
  menu: Menu;
}

export async function fetchTable(token: string, signal: AbortSignal): Promise<TableData> {
  const path = `/qr/${encodeURIComponent(token)}`;
  const [context, menu] = await Promise.all([
    get<QrContext>(path, signal),
    get<Menu>(`${path}/menu`, signal),
  ]);
  return { context, menu };
}

import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';

/**
 * Prisma delegate keys for entities that carry `restaurantId` (tenant-owned).
 * Excludes platform-wide models (User, RefreshToken, etc.) per MULTI-TENANCY.md §2.
 */
export type TenantScopedModel =
  | 'restaurantStaff'
  | 'restaurantSettings'
  | 'subscription'
  | 'accessKey'
  | 'restaurantTable'
  | 'qrCode'
  | 'menuCategory'
  | 'menuItem'
  | 'variantGroup'
  | 'variant'
  | 'addonGroup'
  | 'addon'
  | 'order'
  | 'orderItem'
  | 'payment'
  | 'customer'
  | 'loyaltyConfig'
  | 'loyaltyAccount'
  | 'loyaltyTransaction'
  | 'reward'
  | 'offer'
  | 'coupon'
  | 'offerUsage'
  | 'upsellRule'
  | 'feedback'
  | 'auditLog'
  | 'mediaAsset'
  | 'licensedDevice';

/** Minimal delegate surface used by BaseRepository at runtime. */
export interface TenantScopedDelegate {
  findMany(args: { where?: Record<string, unknown> }): Promise<unknown[]>;
  findFirst(args: { where?: Record<string, unknown> }): Promise<unknown | null>;
  create(args: { data: Record<string, unknown> }): Promise<unknown>;
  updateMany(args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }): Promise<{ count: number }>;
  deleteMany(args: { where: Record<string, unknown> }): Promise<{ count: number }>;
}

export type TenantFindManyArgs<M extends TenantScopedModel> =
  M extends 'menuCategory'
    ? Prisma.MenuCategoryFindManyArgs
    : M extends 'menuItem'
      ? Prisma.MenuItemFindManyArgs
      : M extends 'order'
        ? Prisma.OrderFindManyArgs
        : M extends 'restaurantStaff'
          ? Prisma.RestaurantStaffFindManyArgs
          : Record<string, unknown>;

export type TenantFindFirstArgs<M extends TenantScopedModel> =
  M extends 'menuCategory'
    ? Prisma.MenuCategoryFindFirstArgs
    : M extends 'menuItem'
      ? Prisma.MenuItemFindFirstArgs
      : M extends 'order'
        ? Prisma.OrderFindFirstArgs
        : M extends 'restaurantStaff'
          ? Prisma.RestaurantStaffFindFirstArgs
          : Record<string, unknown>;

export type TenantFindFirstWhere<M extends TenantScopedModel> =
  TenantFindFirstArgs<M> extends { where?: infer W } ? NonNullable<W> : never;

export type TenantCreateData<M extends TenantScopedModel> =
  M extends 'menuCategory'
    ? Omit<Prisma.MenuCategoryCreateInput, 'restaurant'>
    : M extends 'menuItem'
      ? Omit<Prisma.MenuItemCreateInput, 'restaurant'>
      : Record<string, unknown>;

export type TenantUpdateManyData<M extends TenantScopedModel> =
  M extends 'menuCategory'
    ? Prisma.MenuCategoryUpdateManyMutationInput
    : M extends 'menuItem'
      ? Prisma.MenuItemUpdateManyMutationInput
      : Record<string, unknown>;

export function getTenantDelegate(
  prisma: PrismaService,
  model: TenantScopedModel,
): TenantScopedDelegate {
  return prisma[model] as unknown as TenantScopedDelegate;
}

/** Record IDs used in composite unique filters must not override trusted tenant scope. */
export function mergeTenantWhere<T extends Record<string, unknown>>(
  restaurantId: string,
  where?: T,
): T & { restaurantId: string } {
  if (!where) {
    return { restaurantId } as T & { restaurantId: string };
  }

  const merged = { ...where, restaurantId } as T & { restaurantId: string };

  for (const [key, value] of Object.entries(where)) {
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      'restaurantId' in value
    ) {
      (merged as Record<string, unknown>)[key] = {
        ...(value as Record<string, unknown>),
        restaurantId,
      };
    }
  }

  return merged;
}

/** Strips caller-supplied restaurantId so only trusted tenant context is persisted. */
export function mergeTenantCreateData<T extends Record<string, unknown>>(
  restaurantId: string,
  data: T,
): T & { restaurantId: string } {
  const { restaurantId: _ignored, ...rest } = data;
  return { ...rest, restaurantId } as T & { restaurantId: string };
}

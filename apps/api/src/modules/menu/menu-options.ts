import { Prisma } from '@prisma/client';

const ORDER = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];
const ACTIVE = { isActive: true };

/** Loads a dish together with the choices a guest can make on it. */
export const ITEM_OPTIONS = {
  variantGroups: {
    where: ACTIVE,
    orderBy: ORDER,
    include: { variants: { where: ACTIVE, orderBy: ORDER } },
  },
  addonGroups: {
    where: ACTIVE,
    orderBy: ORDER,
    include: { addons: { where: ACTIVE, orderBy: ORDER } },
  },
} satisfies Prisma.MenuItemInclude;

export type MenuItemWithOptions = Prisma.MenuItemGetPayload<{ include: typeof ITEM_OPTIONS }>;

export interface OptionGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  /** `price` is added to the dish price. Decimal string. */
  options: { id: string; name: string; price: string }[];
}

/** The column defaults to 1 even on optional groups, so `isRequired` decides. */
const minimumChoices = (group: { isRequired: boolean; minSelect: number }): number =>
  group.isRequired ? Math.max(1, group.minSelect) : 0;

/** Variants and add-ons share one shape outside the database. */
export function toOptionGroups(item: MenuItemWithOptions): {
  variantGroups: OptionGroup[];
  addonGroups: OptionGroup[];
} {
  return {
    variantGroups: item.variantGroups.map((group) => ({
      id: group.id,
      name: group.name,
      minSelect: minimumChoices(group),
      maxSelect: group.maxSelect,
      options: group.variants.map(({ id, name, priceDelta }) => ({
        id,
        name,
        price: priceDelta.toFixed(2),
      })),
    })),
    addonGroups: item.addonGroups.map((group) => ({
      id: group.id,
      name: group.name,
      minSelect: minimumChoices(group),
      maxSelect: group.maxSelect,
      options: group.addons.map(({ id, name, price }) => ({ id, name, price: price.toFixed(2) })),
    })),
  };
}

import { Injectable } from '@nestjs/common';
import { Customer, Prisma, Restaurant, RestaurantSettings } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { unprocessable } from '../../common/utils/errors.util';
import { Money, ZERO } from '../../common/utils/money.util';
import { mergeTenantWhere } from '../../database/tenant-scoped.models';
import { ITEM_OPTIONS, MenuItemWithOptions, OptionGroup, toOptionGroups } from '../menu/menu-options';
import { AppliedDiscount, OffersService } from '../offers/offers.service';
import { CartItemDto } from './cart.dto';
import { computeTotals, OrderTotals } from './totals.util';

type ChosenOption = { id: string; name: string; price: Prisma.Decimal };

export interface PricedLine {
  item: MenuItemWithOptions;
  quantity: number;
  note: string | null;
  variants: ChosenOption[];
  addons: ChosenOption[];
  variantTotal: Money;
  addonTotal: Money;
  total: Money;
}

export interface PricedCart extends OrderTotals {
  lines: PricedLine[];
  subtotal: Money;
  discount: AppliedDiscount | null;
}

export interface PricingRequest {
  restaurant: Restaurant & { settings: RestaurantSettings | null };
  items: CartItemDto[];
  couponCode: string | null;
  hasPhone: boolean;
  customer: Customer | null;
}

/** The only place an order's price is worked out, always from the database. */
@Injectable()
export class PricingService {
  constructor(private readonly offers: OffersService) {}

  async price(db: Prisma.TransactionClient, request: PricingRequest): Promise<PricedCart> {
    const { restaurant } = request;
    const found = await db.menuItem.findMany({
      where: mergeTenantWhere(restaurant.id, {
        id: { in: request.items.map(({ menuItemId }) => menuItemId) },
        isActive: true,
        deletedAt: null,
        category: { isActive: true, deletedAt: null },
      }),
      include: ITEM_OPTIONS,
    });
    const menu = new Map(found.map((item) => [item.id, item]));

    const missing = request.items.filter(({ menuItemId }) => !menu.get(menuItemId)?.isAvailable);
    if (missing.length > 0) {
      const names = missing.map(({ menuItemId }) => menu.get(menuItemId)?.name ?? 'A dish');
      throw unprocessable(
        ErrorCode.ITEM_UNAVAILABLE,
        `No longer available: ${[...new Set(names)].join(', ')}`,
        missing.map(({ menuItemId }) => ({ menuItemId })),
      );
    }

    const lines = request.items.map((cartItem) =>
      priceLine(menu.get(cartItem.menuItemId) as MenuItemWithOptions, cartItem),
    );
    const subtotal = lines.reduce((sum, line) => sum.add(line.total), ZERO);
    const discount = await this.offers.findDiscount(db, {
      restaurantId: restaurant.id,
      timeZone: restaurant.timezone,
      lines: lines.map(({ item, total }) => ({
        menuItemId: item.id,
        categoryId: item.categoryId,
        total,
      })),
      couponCode: request.couponCode,
      hasPhone: request.hasPhone,
      customer: request.customer,
    });

    return {
      lines,
      subtotal,
      discount,
      ...computeTotals(subtotal, [discount?.amount ?? ZERO], restaurant.settings),
    };
  }
}

function priceLine(item: MenuItemWithOptions, cartItem: CartItemDto): PricedLine {
  const { variantGroups, addonGroups } = toOptionGroups(item);
  const wanted = new Set(cartItem.optionIds);
  const variants = choose(item, variantGroups, wanted);
  const addons = choose(item, addonGroups, wanted);
  if (wanted.size > 0) throw optionsChanged(item);

  const sum = (options: ChosenOption[]) => options.reduce((total, { price }) => total.add(price), ZERO);
  const variantTotal = sum(variants);
  const addonTotal = sum(addons);
  return {
    item,
    quantity: cartItem.quantity,
    note: cartItem.note ?? null,
    variants,
    addons,
    variantTotal,
    addonTotal,
    total: item.basePrice.add(variantTotal).add(addonTotal).mul(cartItem.quantity),
  };
}

/** Takes this dish's options out of `wanted`; whatever is left belongs to no group. */
function choose(item: MenuItemWithOptions, groups: OptionGroup[], wanted: Set<string>): ChosenOption[] {
  return groups.flatMap((group) => {
    const chosen = group.options.filter(({ id }) => wanted.delete(id));
    if (chosen.length < group.minSelect || chosen.length > group.maxSelect) throw optionsChanged(item);
    return chosen.map(({ id, name, price }) => ({ id, name, price: new Prisma.Decimal(price) }));
  });
}

const optionsChanged = (item: MenuItemWithOptions) =>
  unprocessable(
    ErrorCode.ITEM_UNAVAILABLE,
    `The choices for ${item.name} have changed. Please add it again.`,
    [{ menuItemId: item.id }],
  );

import { RestaurantSettings } from '@prisma/client';
import { Money, percentOf, ZERO } from '../../common/utils/money.util';

export interface OrderTotals {
  taxAmount: Money;
  totalAmount: Money;
}

/** GST is added on top of what is left after discounts. */
export function computeTotals(
  subtotal: Money,
  discounts: Money[],
  settings: Pick<RestaurantSettings, 'gstEnabled' | 'gstPercentage'> | null,
): OrderTotals {
  const net = discounts.reduce((left, discount) => left.sub(discount), subtotal);
  const payable = net.isNegative() ? ZERO : net;
  const taxAmount = settings?.gstEnabled ? percentOf(payable, settings.gstPercentage) : ZERO;
  return { taxAmount, totalAmount: payable.add(taxAmount) };
}

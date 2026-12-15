import { Offer, OfferApplicableTo, OfferType } from '@prisma/client';
import { localTime } from '../../common/utils/local-time.util';
import { minMoney, Money, money, percentOf, ZERO } from '../../common/utils/money.util';

export interface DiscountLine {
  menuItemId: string;
  categoryId: string;
  total: Money;
}

const minutesOf = (time: Date) => time.getUTCHours() * 60 + time.getUTCMinutes();

/** Dates, weekdays and hours, all in the restaurant's own time. */
export function isOfferRunning(offer: Offer, now: Date, timeZone: string): boolean {
  if (!offer.isActive || offer.deletedAt) return false;
  if (offer.startAt && now < offer.startAt) return false;
  if (offer.endAt && now >= offer.endAt) return false;

  const { weekday, minutes } = localTime(now, timeZone);
  if (offer.daysOfWeek.length > 0 && !offer.daysOfWeek.includes(weekday)) return false;
  if (!offer.timeStart || !offer.timeEnd) return true;

  const start = minutesOf(offer.timeStart);
  const end = minutesOf(offer.timeEnd);
  // 22:00 to 02:00 runs past midnight.
  return start <= end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

/** What the offer takes off this cart. Zero when the cart does not qualify. */
export function offerDiscount(offer: Offer, lines: DiscountLine[]): Money {
  const sum = (some: DiscountLine[]) => some.reduce((total, line) => total.add(line.total), ZERO);
  if (sum(lines).lessThan(offer.minOrderAmount)) return ZERO;

  const eligible = sum(
    lines.filter((line) => {
      if (offer.applicableTo === OfferApplicableTo.item) return offer.itemIds.includes(line.menuItemId);
      if (offer.applicableTo === OfferApplicableTo.category) {
        return offer.categoryIds.includes(line.categoryId);
      }
      return true;
    }),
  );

  let discount: Money;
  if (offer.type === OfferType.percentage) discount = percentOf(eligible, offer.value);
  else if (offer.type === OfferType.flat) discount = money(offer.value);
  else return ZERO; // free_item and buy_x_get_y cannot be created yet

  if (offer.maxDiscountAmount) discount = minMoney(discount, offer.maxDiscountAmount);
  return minMoney(discount, eligible);
}

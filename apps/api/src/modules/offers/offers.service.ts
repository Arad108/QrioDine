import { Injectable } from '@nestjs/common';
import { Coupon, Customer, CustomerEligibility, Offer, Prisma } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  conflict,
  isUniqueViolation,
  notFound,
  unprocessable,
} from '../../common/utils/errors.util';
import { Money, ZERO } from '../../common/utils/money.util';
import { ACTIVE_RECORD_FILTER, BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { DiscountLine, isOfferRunning, offerDiscount } from './offer-rules';
import { SaveOfferDto } from './offers.dto';

type Db = Prisma.TransactionClient;

export interface DiscountRequest {
  restaurantId: string;
  timeZone: string;
  lines: DiscountLine[];
  couponCode: string | null;
  /** True when a phone number was given, even if this guest is new. */
  hasPhone: boolean;
  customer: Customer | null;
}

export interface AppliedDiscount {
  offer: Offer;
  coupon: Coupon | null;
  amount: Money;
}

@Injectable()
export class OffersService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
  ) {
    super(prisma);
  }

  async list(restaurantId: string) {
    const offers = await this.prisma.offer.findMany({
      where: this.buildTenantWhere(restaurantId, { ...ACTIVE_RECORD_FILTER }),
      orderBy: { createdAt: 'desc' },
      include: { coupons: { where: { isActive: true } } },
    });
    return offers.map(({ coupons, timeStart, timeEnd, ...offer }) => ({
      ...offer,
      code: coupons[0]?.code ?? null,
      timeStart: timeStart?.toISOString().slice(11, 16) ?? null,
      timeEnd: timeEnd?.toISOString().slice(11, 16) ?? null,
    }));
  }

  async save(restaurantId: string, offerId: string | null, dto: SaveOfferDto) {
    await this.subscriptions.assertFeature(restaurantId, 'couponsEnabled');
    if (dto.type === 'percentage' && Number(dto.value) > 100) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'A percentage cannot be more than 100');
    }
    if (Number(dto.value) <= 0) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'The discount must be more than 0');
    }
    if (Boolean(dto.timeStart) !== Boolean(dto.timeEnd)) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Set both a start and an end time');
    }

    const { code, timeStart, timeEnd, startAt, endAt, ...fields } = dto;
    const clock = (time?: string | null) => (time ? new Date(`1970-01-01T${time}:00Z`) : null);
    const data = {
      ...fields,
      startAt: startAt ? new Date(startAt) : null,
      endAt: endAt ? new Date(endAt) : null,
      timeStart: clock(timeStart),
      timeEnd: clock(timeEnd),
      usageLimit: dto.usageLimit ?? null,
    };

    try {
      const id = await this.prisma.$transaction(async (tx) => {
        let id = offerId;
        if (id) {
          const { count } = await tx.offer.updateMany({
            where: this.buildTenantWhere(restaurantId, { id, ...ACTIVE_RECORD_FILTER }),
            data,
          });
          if (count === 0) throw notFound('Offer');
        } else {
          id = (await tx.offer.create({ data: { restaurantId, ...data } })).id;
        }
        await this.saveCode(tx, restaurantId, id, code ?? null);
        return id;
      });
      return (await this.list(restaurantId)).find((offer) => offer.id === id);
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict(`The code ${code} is already used`);
      throw error;
    }
  }

  async remove(restaurantId: string, offerId: string): Promise<void> {
    if (!(await this.scopedDelete('offer', restaurantId, { id: offerId }, { soft: true }))) {
      throw notFound('Offer');
    }
    // Frees the code for a later offer.
    await this.prisma.$transaction((tx) => this.saveCode(tx, restaurantId, offerId, null));
  }

  /**
   * The one discount for this cart: the typed code if there is one, otherwise the best
   * automatic offer. Discounts never stack. A bad code is an error, so the guest learns why.
   */
  async findDiscount(db: Db, request: DiscountRequest): Promise<AppliedDiscount | null> {
    const { restaurantId, couponCode } = request;
    if (!(await this.subscriptions.hasFeature(restaurantId, 'couponsEnabled'))) {
      if (couponCode) throw unprocessable(ErrorCode.COUPON_INVALID, 'This code is not valid');
      return null;
    }

    if (couponCode) {
      const coupon = await db.coupon.findFirst({
        where: this.buildTenantWhere(restaurantId, {
          code: couponCode.trim().toUpperCase(),
          isActive: true,
        }),
        include: { offer: true },
      });
      if (!coupon) throw unprocessable(ErrorCode.COUPON_INVALID, 'This code is not valid');
      const { offer, ...plain } = coupon;
      const refusal = await this.refusal(db, offer, request);
      if (refusal) throw unprocessable(refusal.code, refusal.message);
      return { offer, coupon: plain, amount: offerDiscount(offer, request.lines) };
    }

    const automatic = await db.offer.findMany({
      where: this.buildTenantWhere(restaurantId, {
        ...ACTIVE_RECORD_FILTER,
        isActive: true,
        coupons: { none: { isActive: true } },
      }),
    });
    let best: AppliedDiscount | null = null;
    for (const offer of automatic) {
      const amount = offerDiscount(offer, request.lines);
      if (amount.lessThanOrEqualTo(best?.amount ?? ZERO)) continue;
      if (await this.refusal(db, offer, request)) continue;
      best = { offer, coupon: null, amount };
    }
    return best;
  }

  /** Counts the use. Returns false if the last one went to someone else meanwhile. */
  async recordUse(
    tx: Db,
    { offer, coupon, amount }: AppliedDiscount,
    order: { restaurantId: string; orderId: string; customerId: string | null },
  ): Promise<boolean> {
    const { count } = await tx.offer.updateMany({
      where: {
        id: offer.id,
        OR: [{ usageLimit: null }, { usageCount: { lt: this.prisma.offer.fields.usageLimit } }],
      },
      data: { usageCount: { increment: 1 } },
    });
    if (count === 0) return false;
    await tx.offerUsage.create({
      data: { ...order, offerId: offer.id, couponId: coupon?.id, discountAmount: amount },
    });
    return true;
  }

  /** A cancelled order gives its uses back. */
  async releaseUses(tx: Db, restaurantId: string, orderId: string): Promise<void> {
    const where = this.buildTenantWhere(restaurantId, { orderId });
    for (const { offerId } of await tx.offerUsage.findMany({ where })) {
      await tx.offer.update({ where: { id: offerId }, data: { usageCount: { decrement: 1 } } });
    }
    await tx.offerUsage.deleteMany({ where });
  }

  private async refusal(
    db: Db,
    offer: Offer,
    { timeZone, lines, hasPhone, customer }: DiscountRequest,
  ): Promise<{ code: ErrorCode; message: string } | null> {
    if (!isOfferRunning(offer, new Date(), timeZone)) {
      return { code: ErrorCode.COUPON_EXPIRED, message: 'This code is not active right now' };
    }
    if (offer.usageLimit !== null && offer.usageCount >= offer.usageLimit) {
      return { code: ErrorCode.COUPON_USAGE_LIMIT_REACHED, message: 'This code is fully used' };
    }
    if (offerDiscount(offer, lines).isZero()) {
      const minimum = offer.minOrderAmount.isZero()
        ? 'These dishes do not qualify for this code'
        : `This code needs an order of at least ${offer.minOrderAmount.toFixed(2)} with qualifying dishes`;
      return { code: ErrorCode.COUPON_NOT_ELIGIBLE, message: minimum };
    }

    const firstOrderOnly = offer.customerEligibility === CustomerEligibility.first_order;
    if ((firstOrderOnly || offer.perCustomerLimit > 0) && !hasPhone) {
      return { code: ErrorCode.PHONE_REQUIRED, message: 'Add your phone number to use this code' };
    }
    if (firstOrderOnly && customer && customer.totalOrders > 0) {
      return { code: ErrorCode.COUPON_NOT_ELIGIBLE, message: 'This code is for a first order' };
    }
    if (offer.perCustomerLimit > 0 && customer) {
      const used = await db.offerUsage.count({
        where: { offerId: offer.id, customerId: customer.id },
      });
      if (used >= offer.perCustomerLimit) {
        return {
          code: ErrorCode.COUPON_USAGE_LIMIT_REACHED,
          message: 'You have already used this code',
        };
      }
    }
    return null;
  }

  /** An offer has at most one code. Old codes stay on past orders but stop working. */
  private async saveCode(tx: Db, restaurantId: string, offerId: string, code: string | null) {
    const mine = this.buildTenantWhere(restaurantId, { offerId });
    const current = await tx.coupon.findFirst({ where: { ...mine, isActive: true } });
    if (current && code) {
      await tx.coupon.update({ where: { id: current.id }, data: { code } });
    } else if (code) {
      await tx.coupon.create({ data: { restaurantId, offerId, code } });
    } else if (current) {
      const isReferenced =
        (await tx.order.count({ where: { couponId: current.id } })) +
        (await tx.offerUsage.count({ where: { couponId: current.id } }));
      if (isReferenced) {
        // Renamed so the code can be reused; orders keep their own copy of the original.
        await tx.coupon.update({
          where: { id: current.id },
          data: { isActive: false, code: `OLD-${current.id}` },
        });
      } else {
        await tx.coupon.delete({ where: { id: current.id } });
      }
    }
  }
}

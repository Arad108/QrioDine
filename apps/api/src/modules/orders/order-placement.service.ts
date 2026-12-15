import { Injectable } from '@nestjs/common';
import {
  Customer,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  Restaurant,
  RestaurantSettings,
} from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { conflict, isUniqueViolation, unprocessable } from '../../common/utils/errors.util';
import { localTime } from '../../common/utils/local-time.util';
import { ZERO } from '../../common/utils/money.util';
import { normalizePhone } from '../../common/utils/phone.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { OffersService } from '../offers/offers.service';
import { OrderEventsService } from '../realtime/order-events.service';
import { PlaceOrderDto, QuoteDto } from './cart.dto';
import { PricedCart, PricingService } from './pricing.service';

type Tx = Prisma.TransactionClient;
type OrderingRestaurant = Restaurant & { settings: RestaurantSettings | null };

/** Where an order comes from. The caller has already checked all of it. */
export interface OrderSpot {
  restaurant: OrderingRestaurant;
  tableId: string;
  /** The code the guest scanned. Null when staff take the order. */
  qrCodeId: string | null;
  /** The member of staff who took the order. Null when the guest did it. */
  placedById: string | null;
  /** True sends it straight to the kitchen. */
  accepted: boolean;
  requirePhone: boolean;
}

/** Turns a cart into an order. Guests and staff both order through here, at the same prices. */
@Injectable()
export class OrderPlacementService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly offers: OffersService,
    private readonly events: OrderEventsService,
  ) {
    super(prisma);
  }

  /** The bill as it would be right now. Changes nothing. */
  async quote(restaurant: OrderingRestaurant, dto: QuoteDto) {
    const phone = parsePhone(dto.phone);
    const cart = await this.pricing.price(this.prisma, {
      restaurant,
      items: dto.items,
      couponCode: dto.couponCode ?? null,
      hasPhone: phone !== null,
      customer: phone ? await this.findCustomer(restaurant.id, phone) : null,
    });
    return toQuote(cart);
  }

  /** Returns the order's id. */
  async place(spot: OrderSpot, dto: PlaceOrderDto): Promise<string> {
    const { restaurant, tableId } = spot;
    const restaurantId = restaurant.id;
    const phone = parsePhone(dto.phone);
    if (!phone && spot.requirePhone) {
      throw unprocessable(ErrorCode.PHONE_REQUIRED, 'Please add your phone number to order');
    }

    let orderId: string;
    try {
      orderId = await this.prisma.$transaction(async (tx) => {
        // Locks this guest's row, so "once per customer" holds under simultaneous orders.
        const customer = phone ? await this.touchCustomer(tx, restaurantId, phone, dto.name) : null;
        const cart = await this.pricing.price(tx, {
          restaurant,
          items: dto.items,
          couponCode: dto.couponCode ?? null,
          hasPhone: phone !== null,
          customer,
        });
        if (cart.totalAmount.toFixed(2) !== dto.expectedTotal) {
          throw conflict(
            'The total has changed. Please check it before ordering.',
            ErrorCode.ORDER_TOTAL_CHANGED,
          );
        }

        const now = new Date();
        const accepted = spot.accepted;
        const discount = cart.discount?.amount ?? ZERO;
        const coupon = cart.discount?.coupon ?? null;
        const order = await tx.order.create({
          data: {
            restaurantId,
            tableId,
            qrCodeId: spot.qrCodeId,
            placedById: spot.placedById,
            customerId: customer?.id,
            orderNumber: await nextOrderNumber(tx, restaurantId, restaurant.timezone, now),
            status: accepted ? OrderStatus.ACCEPTED : OrderStatus.NEW,
            acceptedAt: accepted ? now : null,
            subtotalAmount: cart.subtotal,
            discountAmount: coupon ? ZERO : discount,
            couponDiscountAmount: coupon ? discount : ZERO,
            couponId: coupon?.id,
            couponCode: coupon?.code,
            taxAmount: cart.taxAmount,
            totalAmount: cart.totalAmount,
            specialInstructions: dto.note,
            idempotencyKey: dto.idempotencyKey,
            payments: {
              create: {
                restaurantId,
                status: PaymentStatus.PAY_AT_RESTAURANT,
                method: PaymentMethod.counter,
                amount: cart.totalAmount,
                currency: restaurant.currency,
                idempotencyKey: dto.idempotencyKey,
              },
            },
          },
        });
        for (const [index, line] of cart.lines.entries()) {
          await tx.orderItem.create({
            data: {
              restaurantId,
              orderId: order.id,
              menuItemId: line.item.id,
              itemName: line.item.name,
              unitPriceSnapshot: line.item.basePrice,
              variantPriceSnapshot: line.variantTotal,
              addonTotalSnapshot: line.addonTotal,
              quantity: line.quantity,
              lineTotal: line.total,
              specialInstructions: line.note,
              // One millisecond apart, so dishes keep the order the guest chose.
              createdAt: new Date(now.getTime() + index),
              variants: {
                create: line.variants.map(({ id, name, price }) => ({
                  variantId: id,
                  variantName: name,
                  priceDeltaSnapshot: price,
                })),
              },
              addons: {
                create: line.addons.map(({ id, name, price }) => ({
                  addonId: id,
                  addonName: name,
                  priceSnapshot: price,
                })),
              },
            },
          });
        }

        if (cart.discount) {
          const use = { restaurantId, orderId: order.id, customerId: customer?.id ?? null };
          if (!(await this.offers.recordUse(tx, cart.discount, use))) {
            throw conflict('This offer has just run out', ErrorCode.ORDER_TOTAL_CHANGED);
          }
        }
        if (customer) {
          await tx.customer.update({
            where: { id: customer.id },
            data: {
              totalOrders: { increment: 1 },
              firstOrderAt: customer.firstOrderAt ?? now,
              lastOrderAt: now,
            },
          });
        }
        return order.id;
      });
    } catch (error) {
      // The same order sent twice at once: the second attempt gets the first one's order.
      const winner = isUniqueViolation(error)
        ? await this.findRepeat(dto.idempotencyKey, tableId)
        : null;
      if (winner) return winner.id;
      throw error;
    }

    await this.events.emit(restaurantId, { type: 'order.created', orderId });
    return orderId;
  }

  /** The order this key already made, if the request is being sent again. */
  async findRepeat(idempotencyKey: string, tableId: string) {
    const order = await this.prisma.order.findUnique({ where: { idempotencyKey } });
    if (order && order.tableId !== tableId) {
      throw conflict('This order was already placed', ErrorCode.ORDER_DUPLICATE);
    }
    return order;
  }

  private findCustomer(restaurantId: string, phone: string): Promise<Customer | null> {
    return this.prisma.customer.findUnique({
      where: { restaurantId_phone: { restaurantId, phone } },
    });
  }

  private async touchCustomer(tx: Tx, restaurantId: string, phone: string, name?: string | null) {
    await tx.$executeRaw`
      INSERT INTO customers (restaurant_id, phone, name, updated_at)
      VALUES (${restaurantId}::uuid, ${phone}, ${name ?? null}, now())
      ON CONFLICT (restaurant_id, phone)
      DO UPDATE SET name = COALESCE(EXCLUDED.name, customers.name), updated_at = now()`;
    return tx.customer.findUniqueOrThrow({
      where: { restaurantId_phone: { restaurantId, phone } },
    });
  }
}

function parsePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const phone = normalizePhone(input);
  if (!phone) throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Enter a valid mobile number');
  return phone;
}

/** ORD-20261215-0042: counts from 1 each local day in each restaurant. */
async function nextOrderNumber(
  tx: Tx,
  restaurantId: string,
  timeZone: string,
  now: Date,
): Promise<string> {
  const day = localTime(now, timeZone).date.replaceAll('-', '');
  const [counter] = await tx.$queryRaw<{ last_number: number }[]>`
    INSERT INTO order_counters (restaurant_id, day, last_number)
    VALUES (${restaurantId}::uuid, ${day}, 1)
    ON CONFLICT (restaurant_id, day)
    DO UPDATE SET last_number = order_counters.last_number + 1
    RETURNING last_number`;
  return `ORD-${day}-${String(counter?.last_number).padStart(4, '0')}`;
}

function toQuote(cart: PricedCart) {
  return {
    items: cart.lines.map(({ total }) => ({ total: total.toFixed(2) })),
    subtotal: cart.subtotal.toFixed(2),
    discount: cart.discount
      ? {
          name: cart.discount.offer.name,
          code: cart.discount.coupon?.code ?? null,
          amount: cart.discount.amount.toFixed(2),
        }
      : null,
    tax: cart.taxAmount.toFixed(2),
    total: cart.totalAmount.toFixed(2),
  };
}

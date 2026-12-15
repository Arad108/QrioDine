import { Injectable } from '@nestjs/common';
import {
  Customer,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  conflict,
  forbidden,
  isUniqueViolation,
  notFound,
  unprocessable,
} from '../../common/utils/errors.util';
import { localTime } from '../../common/utils/local-time.util';
import { ZERO } from '../../common/utils/money.util';
import { normalizePhone } from '../../common/utils/phone.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { OffersService } from '../offers/offers.service';
import { QrCodesService } from '../qr-codes/qr-codes.service';
import { OrderEventsService } from '../realtime/order-events.service';
import { PlaceOrderDto, QuoteDto } from './cart.dto';
import { VOID_STATUSES } from './order-status';
import { ORDER_DETAILS, OrderWithDetails, toOrderSummary } from './order.mapper';
import { PricedCart, PricingService } from './pricing.service';

type Tx = Prisma.TransactionClient;

/** Ordering from the table. The QR token is the only thing that decides the restaurant. */
@Injectable()
export class GuestOrdersService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly qrCodes: QrCodesService,
    private readonly pricing: PricingService,
    private readonly offers: OffersService,
    private readonly events: OrderEventsService,
  ) {
    super(prisma);
  }

  /** The bill as it would be right now. Changes nothing. */
  async quote(token: string, dto: QuoteDto) {
    const { restaurantId } = await this.qrCodes.resolve(token);
    const restaurant = await this.orderingRestaurant(restaurantId);
    const phone = parsePhone(dto.phone);
    const cart = await this.pricing.price(this.prisma, {
      restaurant,
      items: dto.items,
      couponCode: dto.couponCode ?? null,
      hasPhone: phone !== null,
      customer: phone ? await this.findCustomer(restaurantId, phone) : null,
    });
    return toQuote(cart);
  }

  async place(token: string, dto: PlaceOrderDto) {
    const { restaurantId, tableId, qrCodeId } = await this.qrCodes.resolve(token);
    const repeat = await this.findRepeat(dto.idempotencyKey, tableId);
    if (repeat) return this.view(repeat);

    const restaurant = await this.orderingRestaurant(restaurantId);
    const phone = parsePhone(dto.phone);
    if (!phone && restaurant.settings?.requirePhoneForOrder) {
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
        const accepted = restaurant.settings?.autoAcceptOrders ?? false;
        const discount = cart.discount?.amount ?? ZERO;
        const coupon = cart.discount?.coupon ?? null;
        const order = await tx.order.create({
          data: {
            restaurantId,
            tableId,
            qrCodeId,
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
      if (winner) return this.view(winner);
      throw error;
    }

    await this.events.emit(restaurantId, { type: 'order.created', orderId });
    return this.get(orderId);
  }

  /** The order's id is unguessable and is the guest's key to it. */
  async get(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_DETAILS,
    });
    if (!order) throw notFound('Order');
    return this.view(order);
  }

  async leaveFeedback(orderId: string, rating: number, comment: string | null): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw notFound('Order');
    if (order.status !== OrderStatus.SERVED) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'You can rate this order once it is served');
    }
    await this.prisma.feedback.upsert({
      where: { orderId },
      create: {
        restaurantId: order.restaurantId,
        orderId,
        customerId: order.customerId,
        rating,
        comment,
      },
      update: { rating, comment },
    });
  }

  private async view(order: OrderWithDetails) {
    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: order.restaurantId },
      include: {
        settings: true,
        subscriptions: { orderBy: { createdAt: 'desc' }, take: 1, include: { plan: true } },
      },
    });
    const status = order.payments[0]?.status;
    const isOwed = status === PaymentStatus.PAY_AT_RESTAURANT || status === PaymentStatus.PENDING;
    return {
      ...toOrderSummary(order),
      currency: restaurant.currency,
      preparationMinutes: restaurant.settings?.orderPreparationTimeMinutes ?? null,
      canPayOnline:
        isOwed &&
        !VOID_STATUSES.includes(order.status) &&
        order.totalAmount.greaterThanOrEqualTo(1) &&
        Boolean(restaurant.settings?.razorpayKeyId && restaurant.settings.razorpayKeySecretEncrypted) &&
        restaurant.subscriptions[0]?.status !== SubscriptionStatus.SUSPENDED &&
        (restaurant.subscriptions[0]?.plan.onlinePaymentEnabled ?? false),
    };
  }

  private async findRepeat(idempotencyKey: string, tableId: string) {
    const order = await this.prisma.order.findUnique({
      where: { idempotencyKey },
      include: ORDER_DETAILS,
    });
    if (order && order.tableId !== tableId) {
      throw conflict('This order was already placed', ErrorCode.ORDER_DUPLICATE);
    }
    return order;
  }

  private async orderingRestaurant(restaurantId: string) {
    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      include: { settings: true },
    });
    if (!restaurant.settings?.allowGuestOrdering) {
      throw forbidden(
        ErrorCode.ORDERING_DISABLED,
        'Ordering from the table is off right now. Please ask a member of staff.',
      );
    }
    return restaurant;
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

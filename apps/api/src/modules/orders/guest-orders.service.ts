import { Injectable } from '@nestjs/common';
import { OrderStatus, PaymentStatus, SubscriptionStatus } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { forbidden, notFound, unprocessable } from '../../common/utils/errors.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { QrCodesService } from '../qr-codes/qr-codes.service';
import { PlaceOrderDto, QuoteDto } from './cart.dto';
import { OrderPlacementService } from './order-placement.service';
import { VOID_STATUSES } from './order-status';
import { ORDER_DETAILS, OrderWithDetails, toOrderSummary } from './order.mapper';

/** Ordering from the table. The QR token is the only thing that decides the restaurant. */
@Injectable()
export class GuestOrdersService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly qrCodes: QrCodesService,
    private readonly placement: OrderPlacementService,
  ) {
    super(prisma);
  }

  async quote(token: string, dto: QuoteDto) {
    const { restaurantId } = await this.qrCodes.resolve(token);
    return this.placement.quote(await this.orderingRestaurant(restaurantId), dto);
  }

  async place(token: string, dto: PlaceOrderDto) {
    const { restaurantId, tableId, qrCodeId } = await this.qrCodes.resolve(token);
    const repeat = await this.placement.findRepeat(dto.idempotencyKey, tableId);
    if (repeat) return this.get(repeat.id);

    const restaurant = await this.orderingRestaurant(restaurantId);
    const orderId = await this.placement.place(
      {
        restaurant,
        tableId,
        qrCodeId,
        placedById: null,
        accepted: restaurant.settings?.autoAcceptOrders ?? false,
        requirePhone: restaurant.settings?.requirePhoneForOrder ?? false,
      },
      dto,
    );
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
}

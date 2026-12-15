import { Injectable } from '@nestjs/common';
import { OrderStatus, PaymentStatus, UserRole } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { conflict, forbidden, notFound, unprocessable } from '../../common/utils/errors.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/auth.types';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { OffersService } from '../offers/offers.service';
import { PaymentsService } from '../payments/payments.service';
import { OrderEventsService } from '../realtime/order-events.service';
import { canMove, OPEN_STATUSES, STATUS_TIMESTAMP, VOID_STATUSES } from './order-status';
import { ORDER_DETAILS, RestaurantOrder, toRestaurantOrder } from './order.mapper';
import { OrderHistoryDto } from './orders.dto';

const PAGE_SIZE = 30;
const OWED: PaymentStatus[] = [PaymentStatus.PAY_AT_RESTAURANT, PaymentStatus.PENDING];
/** Served but unpaid orders stay on the board this long. */
const UNPAID_WINDOW_MS = 24 * 60 * 60 * 1000;

/** The restaurant's side of an order. */
@Injectable()
export class OrdersService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly loyalty: LoyaltyService,
    private readonly offers: OffersService,
    private readonly events: OrderEventsService,
    private readonly audit: AuditService,
  ) {
    super(prisma);
  }

  /** Everything staff still have to do something about, oldest first. */
  async live(restaurantId: string): Promise<RestaurantOrder[]> {
    const orders = await this.prisma.order.findMany({
      where: this.buildTenantWhere(restaurantId, {
        OR: [
          { status: { in: OPEN_STATUSES } },
          {
            status: OrderStatus.SERVED,
            createdAt: { gte: new Date(Date.now() - UNPAID_WINDOW_MS) },
            payments: { some: { status: { in: OWED } } },
          },
        ],
      }),
      orderBy: { createdAt: 'asc' },
      take: 300,
      include: ORDER_DETAILS,
    });
    return orders.map(toRestaurantOrder);
  }

  async history(restaurantId: string, query: OrderHistoryDto) {
    const search = query.search?.trim();
    const where = this.buildTenantWhere(restaurantId, {
      ...(query.status ? { status: query.status } : {}),
      ...(query.tableId ? { tableId: query.tableId } : {}),
      ...(search ? { orderNumber: { contains: search, mode: 'insensitive' as const } } : {}),
    });
    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: ORDER_DETAILS,
      }),
    ]);
    return { orders: orders.map(toRestaurantOrder), total, pageSize: PAGE_SIZE };
  }

  async get(restaurantId: string, orderId: string): Promise<RestaurantOrder> {
    const order = await this.prisma.order.findFirst({
      where: this.buildTenantWhere(restaurantId, { id: orderId }),
      include: ORDER_DETAILS,
    });
    if (!order) throw notFound('Order');
    return toRestaurantOrder(order);
  }

  async setStatus(
    restaurantId: string,
    orderId: string,
    user: JwtPayload,
    status: OrderStatus,
    reason: string | null,
  ): Promise<RestaurantOrder> {
    const order = await this.prisma.order.findFirst({
      where: this.buildTenantWhere(restaurantId, { id: orderId }),
    });
    if (!order) throw notFound('Order');
    if (order.status === status) return this.get(restaurantId, orderId);
    if (!canMove(order.status, status)) {
      throw unprocessable(
        ErrorCode.INVALID_ORDER_STATUS_TRANSITION,
        `This order is already ${order.status.toLowerCase()}`,
      );
    }

    const isVoid = VOID_STATUSES.includes(status);
    if (status === OrderStatus.CANCELLED && user.role === UserRole.RESTAURANT_STAFF) {
      throw forbidden(ErrorCode.FORBIDDEN, 'Only the owner can cancel an order');
    }
    if (isVoid && !reason) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Please give a reason');
    }
    if (isVoid) await this.payments.assertNothingPaid(restaurantId, orderId);

    const stamp = STATUS_TIMESTAMP[status];
    const moved = await this.prisma.$transaction(async (tx) => {
      // `status` in the condition: if two people act at once, only the first one counts.
      const { count } = await tx.order.updateMany({
        where: { id: orderId, restaurantId, status: order.status },
        data: {
          status,
          ...(stamp ? { [stamp]: new Date() } : {}),
          ...(status === OrderStatus.CANCELLED ? { cancelledReason: reason } : {}),
          ...(status === OrderStatus.REJECTED ? { rejectedReason: reason } : {}),
        },
      });
      if (count === 0) return false;
      if (!isVoid) return true;

      await tx.payment.updateMany({
        where: { orderId, status: { in: OWED } },
        data: { status: PaymentStatus.NOT_REQUIRED },
      });
      await this.offers.releaseUses(tx, restaurantId, orderId);
      // Read again now that the row is ours: a reward may just have been used on it.
      const current = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
      await this.loyalty.returnRedeemed(tx, current);
      if (current.customerId) {
        await tx.customer.update({
          where: { id: current.customerId },
          data: { totalOrders: { decrement: 1 } },
        });
      }
      return true;
    });
    if (!moved) {
      throw conflict(
        'Someone else just updated this order',
        ErrorCode.INVALID_ORDER_STATUS_TRANSITION,
      );
    }

    await this.audit.record({
      restaurantId,
      userId: user.sub,
      action: 'order.status_changed',
      entityType: 'order',
      entityId: orderId,
      oldValue: { status: order.status },
      newValue: { status, ...(reason ? { reason } : {}) },
    });
    await this.events.emit(restaurantId, { type: 'order.updated', orderId });
    return this.get(restaurantId, orderId);
  }

  async feedback(restaurantId: string) {
    const where = this.buildTenantWhere(restaurantId);
    const [summary, entries] = await Promise.all([
      this.prisma.feedback.aggregate({ where, _avg: { rating: true }, _count: true }),
      this.prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          order: { select: { orderNumber: true, table: { select: { name: true } } } },
        },
      }),
    ]);
    return { average: summary._avg.rating, count: summary._count, entries };
  }
}

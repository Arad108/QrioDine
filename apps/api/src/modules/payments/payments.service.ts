import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Order, Payment, PaymentMethod, PaymentStatus, Prisma } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { conflict, notFound, unprocessable } from '../../common/utils/errors.util';
import { Money } from '../../common/utils/money.util';
import { decryptSecret } from '../../common/utils/secret-box.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { VOID_STATUSES } from '../orders/order-status';
import { OrderEventsService } from '../realtime/order-events.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { RazorpayClient, RazorpayCredentials, RazorpayPayment } from './razorpay.client';

const OWED: PaymentStatus[] = [PaymentStatus.PAY_AT_RESTAURANT, PaymentStatus.PENDING];
const paise = (amount: Money): number => amount.mul(100).toNumber();
const alreadyPaid = () => conflict('This order is already paid', ErrorCode.ORDER_ALREADY_PAID);

type OrderWithPayment = { order: Order; payment: Payment };

/** How a payment was made, recorded when it succeeds. */
interface Receipt {
  method: PaymentMethod;
  gatewayPaymentId?: string;
  gatewayResponse?: Prisma.InputJsonValue;
}

@Injectable()
export class PaymentsService extends BaseRepository {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    prisma: PrismaService,
    private readonly razorpay: RazorpayClient,
    private readonly loyalty: LoyaltyService,
    private readonly subscriptions: SubscriptionsService,
    private readonly events: OrderEventsService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {
    super(prisma);
  }

  /** Staff took the money at the table or counter. */
  async markPaid(
    restaurantId: string,
    orderId: string,
    userId: string,
    method: PaymentMethod,
  ): Promise<void> {
    const found = await this.find(orderId, restaurantId);
    if (VOID_STATUSES.includes(found.order.status)) throw conflict('This order was cancelled');
    if (await this.syncWithGateway(found)) throw alreadyPaid();
    if (!(await this.settle(found, { method }))) throw alreadyPaid();
    await this.audit.record({
      restaurantId,
      userId,
      action: 'order.paid',
      entityType: 'order',
      entityId: orderId,
      newValue: { method },
    });
  }

  /** Gives the money back: through Razorpay if it came that way, otherwise staff hand it over. */
  async refund(restaurantId: string, orderId: string, userId: string): Promise<void> {
    const { order, payment } = await this.find(orderId, restaurantId);
    if (payment.status !== PaymentStatus.SUCCESS) throw conflict('This order has not been paid');

    let refundId: string | null = null;
    if (payment.method === PaymentMethod.razorpay && payment.gatewayPaymentId) {
      const credentials = await this.credentials(restaurantId);
      if (!credentials) {
        throw unprocessable(
          ErrorCode.FEATURE_NOT_AVAILABLE,
          'Add your Razorpay keys in Settings to refund this payment',
        );
      }
      refundId = (
        await this.razorpay.refund(credentials, payment.gatewayPaymentId, paise(payment.amount))
      ).id;
    }

    const refunded = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.SUCCESS },
        data: {
          status: PaymentStatus.REFUNDED,
          refundId,
          refundAmount: payment.amount,
          refundedAt: new Date(),
        },
      });
      if (count === 0) return false;
      await this.loyalty.takeBackEarned(tx, order);
      await this.addToSpent(tx, order, payment.amount.negated());
      return true;
    });
    if (!refunded) throw conflict('This order was already refunded');

    await this.audit.record({
      restaurantId,
      userId,
      action: 'order.refunded',
      entityType: 'order',
      entityId: orderId,
      newValue: { amount: payment.amount.toFixed(2), method: payment.method },
    });
    await this.events.emit(restaurantId, { type: 'order.updated', orderId });
  }

  /** Opens an online payment for a guest's order. Safe to call again after closing it. */
  async startOnline(orderId: string) {
    const found = await this.find(orderId);
    const { order, payment } = found;
    if (VOID_STATUSES.includes(order.status)) throw conflict('This order was cancelled');
    if (await this.syncWithGateway(found)) throw alreadyPaid();
    if (!OWED.includes(payment.status)) throw alreadyPaid();

    const credentials = await this.credentials(order.restaurantId);
    if (
      !credentials ||
      !(await this.subscriptions.hasFeature(order.restaurantId, 'onlinePaymentEnabled'))
    ) {
      throw unprocessable(ErrorCode.FEATURE_NOT_AVAILABLE, 'Please pay at the counter');
    }

    const amount = paise(payment.amount);
    let gatewayOrderId = payment.gatewayOrderId;
    if (!gatewayOrderId) {
      const created = await this.razorpay.createOrder(credentials, {
        amount,
        currency: payment.currency,
        receipt: order.orderNumber,
      });
      // `amount` in the condition: staff may have applied a reward a moment ago.
      const { count } = await this.prisma.payment.updateMany({
        where: {
          id: payment.id,
          status: PaymentStatus.PAY_AT_RESTAURANT,
          gatewayOrderId: null,
          amount: payment.amount,
        },
        data: {
          status: PaymentStatus.PENDING,
          method: PaymentMethod.razorpay,
          gatewayOrderId: created.id,
        },
      });
      if (count === 0) throw conflict('Your bill just changed. Please try again.');
      gatewayOrderId = created.id;
    }
    return {
      keyId: credentials.keyId,
      gatewayOrderId,
      amount,
      currency: payment.currency,
      orderNumber: order.orderNumber,
    };
  }

  /** Asks Razorpay itself whether the order is paid; the browser's word is never used. */
  async checkOnline(orderId: string, restaurantId?: string): Promise<{ paid: boolean }> {
    const found = await this.find(orderId, restaurantId);
    return { paid: await this.isPaid(found) };
  }

  /**
   * Before an order is cancelled: money already taken must be refunded first, and an
   * online payment that is still open must be checked.
   */
  async assertNothingPaid(restaurantId: string, orderId: string): Promise<void> {
    if (await this.isPaid(await this.find(orderId, restaurantId))) {
      throw conflict('This order is paid. Refund it first.', ErrorCode.ORDER_ALREADY_PAID);
    }
  }

  private async isPaid(found: OrderWithPayment): Promise<boolean> {
    return (await this.syncWithGateway(found)) || found.payment.status === PaymentStatus.SUCCESS;
  }

  /** Returns true when Razorpay holds a completed payment for this order. */
  private async syncWithGateway(found: OrderWithPayment): Promise<boolean> {
    const { order, payment } = found;
    if (!payment.gatewayOrderId || payment.status === PaymentStatus.REFUNDED) return false;
    if (payment.method === PaymentMethod.razorpay && payment.status === PaymentStatus.SUCCESS) {
      return true;
    }

    const credentials = await this.credentials(order.restaurantId);
    if (!credentials) return false;
    const amount = paise(payment.amount);
    const attempts = await this.razorpay.orderPayments(credentials, payment.gatewayOrderId);
    const inState = (status: RazorpayPayment['status']) =>
      attempts.find((attempt) => attempt.status === status && attempt.amount === amount);

    let paid = inState('captured');
    const held = inState('authorized');
    if (!paid && held) {
      paid = await this.razorpay.capture(credentials, held.id, {
        amount,
        currency: payment.currency,
      });
    }
    if (!paid) return false;

    const settled = await this.settle(found, {
      method: PaymentMethod.razorpay,
      gatewayPaymentId: paid.id,
      gatewayResponse: { id: paid.id, status: paid.status, amount: paid.amount },
    });
    if (!settled) {
      this.logger.error(
        { orderId: order.id, gatewayPaymentId: paid.id },
        'Order was paid online and also at the counter: refund one of them',
      );
    }
    return true;
  }

  /** Records the money once. Returns false if the order was already paid or its bill changed. */
  private async settle({ order, payment }: OrderWithPayment, receipt: Receipt): Promise<boolean> {
    const isVoid = VOID_STATUSES.includes(order.status);
    const settled = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: {
          id: payment.id,
          // NOT_REQUIRED: the guest paid online just as the order was cancelled.
          status: { in: isVoid ? [...OWED, PaymentStatus.NOT_REQUIRED] : OWED },
          amount: payment.amount,
        },
        data: { ...receipt, status: PaymentStatus.SUCCESS, paidAt: new Date() },
      });
      if (count === 0) return false;
      if (!isVoid) await this.loyalty.awardForOrder(tx, order);
      await this.addToSpent(tx, order, payment.amount);
      return true;
    });
    if (settled) {
      await this.events.emit(order.restaurantId, { type: 'order.updated', orderId: order.id });
    }
    return settled;
  }

  private async addToSpent(
    tx: Prisma.TransactionClient,
    order: Order,
    amount: Money,
  ): Promise<void> {
    if (!order.customerId) return;
    await tx.customer.update({
      where: { id: order.customerId },
      data: { totalSpent: { increment: amount } },
    });
  }

  /** Without `restaurantId` the caller must hold the order's unguessable id (guests). */
  private async find(orderId: string, restaurantId?: string): Promise<OrderWithPayment> {
    const order = await this.prisma.order.findFirst({
      where:
        restaurantId === undefined
          ? { id: orderId }
          : this.buildTenantWhere(restaurantId, { id: orderId }),
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    const payment = order?.payments[0];
    if (!order || !payment) throw notFound('Order');
    return { order, payment };
  }

  private async credentials(restaurantId: string): Promise<RazorpayCredentials | null> {
    const settings = await this.prisma.restaurantSettings.findUnique({ where: { restaurantId } });
    const key = this.config.get<string>('app.encryptionKey');
    if (!settings?.razorpayKeyId || !settings.razorpayKeySecretEncrypted || !key) return null;
    return {
      keyId: settings.razorpayKeyId,
      keySecret: decryptSecret(settings.razorpayKeySecretEncrypted, key),
    };
  }
}

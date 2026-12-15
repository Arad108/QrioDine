import { Injectable } from '@nestjs/common';
import {
  LoyaltyAccount,
  LoyaltyTransactionType,
  Order,
  PaymentStatus,
  Prisma,
  RewardType,
} from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { conflict, notFound, unprocessable } from '../../common/utils/errors.util';
import { minMoney, Money, money, percentOf } from '../../common/utils/money.util';
import { assertTenantId, BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { computeTotals } from '../orders/totals.util';
import { VOID_STATUSES } from '../orders/order-status';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { AdjustPointsDto, LoyaltyConfigDto, SaveRewardDto } from './loyalty.dto';

type Tx = Prisma.TransactionClient;

interface LedgerEntry {
  type: LoyaltyTransactionType;
  /** Positive adds, negative takes away. */
  points: number;
  description: string;
  orderId?: string;
  createdById?: string;
}

/**
 * Points belong to one guest at one restaurant, and every change is a ledger row.
 * Guests identify themselves with a phone number nobody has verified, so they can only
 * earn by themselves. Spending points is done by staff, who can see who is asking.
 */
@Injectable()
export class LoyaltyService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
    private readonly audit: AuditService,
  ) {
    super(prisma);
  }

  async overview(restaurantId: string) {
    const where = this.buildTenantWhere(restaurantId);
    const [config, rewards] = await Promise.all([
      this.prisma.loyaltyConfig.findUnique({ where: { restaurantId } }),
      this.prisma.reward.findMany({
        where,
        orderBy: { pointsRequired: 'asc' },
        include: { freeItem: { select: { name: true } } },
      }),
    ]);
    return { config, rewards };
  }

  async saveConfig(restaurantId: string, dto: LoyaltyConfigDto) {
    assertTenantId(restaurantId);
    if (dto.isEnabled) await this.subscriptions.assertFeature(restaurantId, 'loyaltyEnabled');
    return this.prisma.loyaltyConfig.upsert({
      where: { restaurantId },
      create: { restaurantId, ...dto },
      update: { ...dto },
    });
  }

  async saveReward(restaurantId: string, rewardId: string | null, dto: SaveRewardDto) {
    const isFreeItem = dto.rewardType === RewardType.free_item;
    if (dto.rewardType === RewardType.percentage_discount && Number(dto.rewardValue) > 100) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'A percentage cannot be more than 100');
    }
    if (isFreeItem) {
      const item = await this.prisma.menuItem.findFirst({
        where: this.buildTenantWhere(restaurantId, { id: dto.freeItemId, deletedAt: null }),
      });
      if (!item) throw notFound('Dish');
    }
    const data = {
      name: dto.name,
      pointsRequired: dto.pointsRequired,
      rewardType: dto.rewardType,
      rewardValue: isFreeItem ? '0' : (dto.rewardValue as string),
      freeItemId: isFreeItem ? dto.freeItemId : null,
      isActive: dto.isActive,
    };
    if (!rewardId) {
      assertTenantId(restaurantId);
      return this.prisma.reward.create({ data: { restaurantId, ...data } });
    }
    const { count } = await this.prisma.reward.updateMany({
      where: this.buildTenantWhere(restaurantId, { id: rewardId }),
      data,
    });
    if (count === 0) throw notFound('Reward');
    return { id: rewardId };
  }

  async deleteReward(restaurantId: string, rewardId: string): Promise<void> {
    if (!(await this.scopedDelete('reward', restaurantId, { id: rewardId }))) {
      throw notFound('Reward');
    }
  }

  /** Newest first; search matches part of a name or phone number. */
  async customers(restaurantId: string, search?: string) {
    const text = search?.trim();
    return this.prisma.customer.findMany({
      where: this.buildTenantWhere(restaurantId, {
        ...(text
          ? {
              OR: [
                { name: { contains: text, mode: 'insensitive' as const } },
                { phone: { contains: text.replace(/[\s-]/g, '') } },
              ],
            }
          : {}),
      }),
      orderBy: { lastOrderAt: { sort: 'desc', nulls: 'last' } },
      take: 100,
      select: {
        id: true,
        name: true,
        phone: true,
        totalOrders: true,
        totalSpent: true,
        lastOrderAt: true,
        loyaltyAccount: { select: { pointsBalance: true, lifetimePointsEarned: true } },
      },
    });
  }

  async history(restaurantId: string, customerId: string) {
    return this.prisma.loyaltyTransaction.findMany({
      where: this.buildTenantWhere(restaurantId, { loyaltyAccount: { customerId } }),
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, type: true, points: true, balanceAfter: true, description: true, createdAt: true },
    });
  }

  async adjust(restaurantId: string, customerId: string, userId: string, dto: AdjustPointsDto) {
    await this.prisma.$transaction(async (tx) => {
      const account = await this.lockAccount(tx, restaurantId, customerId);
      await this.post(tx, account, {
        type: LoyaltyTransactionType.ADJUST,
        points: dto.points,
        description: dto.reason,
        createdById: userId,
      });
    });
    await this.audit.record({
      restaurantId,
      userId,
      action: 'loyalty.adjusted',
      entityType: 'customer',
      entityId: customerId,
      newValue: { points: dto.points, reason: dto.reason },
    });
  }

  /** Staff spend a guest's points on an unpaid order, which lowers its bill. */
  async redeem(restaurantId: string, orderId: string, rewardId: string, userId: string) {
    await this.subscriptions.assertFeature(restaurantId, 'loyaltyEnabled');
    await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOrder(tx, restaurantId, orderId);
      const payment = await tx.payment.findFirst({ where: { orderId }, orderBy: { createdAt: 'desc' } });
      if (!order.customerId) {
        throw unprocessable(ErrorCode.PHONE_REQUIRED, 'This order has no phone number on it');
      }
      if (order.loyaltyPointsRedeemed > 0) throw conflict('A reward is already used on this order');
      if (VOID_STATUSES.includes(order.status) || payment?.status !== PaymentStatus.PAY_AT_RESTAURANT) {
        throw conflict('Rewards can only be used before the order is paid', ErrorCode.ORDER_ALREADY_PAID);
      }

      const reward = await tx.reward.findFirst({
        where: this.buildTenantWhere(restaurantId, { id: rewardId, isActive: true }),
      });
      if (!reward) throw notFound('Reward');

      const net = order.subtotalAmount.sub(order.discountAmount).sub(order.couponDiscountAmount);
      let value: Money;
      if (reward.rewardType === RewardType.free_item) {
        const line = await tx.orderItem.findFirst({
          where: { orderId, menuItemId: reward.freeItemId },
          orderBy: { unitPriceSnapshot: 'asc' },
        });
        if (!line) {
          throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Add the free dish to the order first');
        }
        value = line.unitPriceSnapshot;
      } else if (reward.rewardType === RewardType.percentage_discount) {
        value = percentOf(net, reward.rewardValue);
      } else {
        value = money(reward.rewardValue);
      }
      const amount = minMoney(value, net);

      const account = await this.lockAccount(tx, restaurantId, order.customerId);
      if (account.pointsBalance < reward.pointsRequired) {
        throw unprocessable(
          ErrorCode.INSUFFICIENT_LOYALTY_POINTS,
          `This guest has ${account.pointsBalance} points and needs ${reward.pointsRequired}`,
        );
      }
      await this.post(tx, account, {
        type: LoyaltyTransactionType.REDEEM,
        points: -reward.pointsRequired,
        description: `${reward.name} on ${order.orderNumber}`,
        orderId,
        createdById: userId,
      });

      const settings = await tx.restaurantSettings.findUnique({ where: { restaurantId } });
      const totals = computeTotals(net, [amount], settings);
      await tx.order.update({
        where: { id: orderId },
        data: {
          loyaltyRedemptionAmount: amount,
          loyaltyPointsRedeemed: reward.pointsRequired,
          ...totals,
        },
      });
      await tx.payment.update({ where: { id: payment.id }, data: { amount: totals.totalAmount } });
    });
    await this.audit.record({
      restaurantId,
      userId,
      action: 'loyalty.redeemed',
      entityType: 'order',
      entityId: orderId,
    });
  }

  /** Called once, when an order is paid. */
  async awardForOrder(tx: Tx, order: Order): Promise<void> {
    if (!order.customerId) return;
    const config = await tx.loyaltyConfig.findUnique({ where: { restaurantId: order.restaurantId } });
    if (!config?.isEnabled || order.totalAmount.lessThan(config.minOrderAmountToEarn)) return;
    if (!(await this.subscriptions.hasFeature(order.restaurantId, 'loyaltyEnabled'))) return;

    const points = order.totalAmount
      .div(config.earnAmountDivisor)
      .mul(config.earnPointsPerAmount)
      .floor()
      .toNumber();
    if (points <= 0) return;

    const account = await this.lockAccount(tx, order.restaurantId, order.customerId);
    await this.post(tx, account, {
      type: LoyaltyTransactionType.EARN,
      points,
      description: `Earned on ${order.orderNumber}`,
      orderId: order.id,
    });
    await tx.order.update({ where: { id: order.id }, data: { loyaltyPointsEarned: points } });
  }

  /** A refund takes back what the order earned, as far as the guest still has it. */
  async takeBackEarned(tx: Tx, order: Order): Promise<void> {
    if (!order.customerId || order.loyaltyPointsEarned === 0) return;
    const account = await this.lockAccount(tx, order.restaurantId, order.customerId);
    const points = Math.min(order.loyaltyPointsEarned, account.pointsBalance);
    if (points === 0) return;
    await this.post(tx, account, {
      type: LoyaltyTransactionType.ADJUST,
      points: -points,
      description: `Refund of ${order.orderNumber}`,
      orderId: order.id,
    });
  }

  /** A cancelled order returns the points spent on it. */
  async returnRedeemed(tx: Tx, order: Order): Promise<void> {
    if (!order.customerId || order.loyaltyPointsRedeemed === 0) return;
    const account = await this.lockAccount(tx, order.restaurantId, order.customerId);
    await this.post(tx, account, {
      type: LoyaltyTransactionType.ADJUST,
      points: order.loyaltyPointsRedeemed,
      description: `${order.orderNumber} was cancelled`,
      orderId: order.id,
    });
  }

  private async lockOrder(tx: Tx, restaurantId: string, orderId: string): Promise<Order> {
    assertTenantId(restaurantId);
    await tx.$queryRaw`
      SELECT id FROM orders
      WHERE id = ${orderId}::uuid AND restaurant_id = ${restaurantId}::uuid FOR UPDATE`;
    const order = await tx.order.findFirst({ where: { id: orderId, restaurantId } });
    if (!order) throw notFound('Order');
    return order;
  }

  /** Opens the guest's account if needed and locks it, so the balance cannot be spent twice. */
  private async lockAccount(tx: Tx, restaurantId: string, customerId: string): Promise<LoyaltyAccount> {
    const customer = await tx.customer.findFirst({
      where: this.buildTenantWhere(restaurantId, { id: customerId }),
    });
    if (!customer) throw notFound('Guest');
    await tx.$executeRaw`
      INSERT INTO loyalty_accounts (restaurant_id, customer_id, updated_at)
      VALUES (${restaurantId}::uuid, ${customerId}::uuid, now())
      ON CONFLICT (customer_id) DO UPDATE SET updated_at = now()`;
    return tx.loyaltyAccount.findUniqueOrThrow({ where: { customerId } });
  }

  private async post(tx: Tx, account: LoyaltyAccount, entry: LedgerEntry): Promise<void> {
    const balanceAfter = account.pointsBalance + entry.points;
    if (balanceAfter < 0) {
      throw unprocessable(
        ErrorCode.INSUFFICIENT_LOYALTY_POINTS,
        `This guest only has ${account.pointsBalance} points`,
      );
    }
    await tx.loyaltyTransaction.create({
      data: {
        ...entry,
        restaurantId: account.restaurantId,
        loyaltyAccountId: account.id,
        balanceAfter,
      },
    });
    await tx.loyaltyAccount.update({
      where: { id: account.id },
      data: {
        pointsBalance: balanceAfter,
        ...(entry.type === LoyaltyTransactionType.EARN
          ? { lifetimePointsEarned: { increment: entry.points } }
          : {}),
        ...(entry.type === LoyaltyTransactionType.REDEEM
          ? { lifetimePointsRedeemed: { increment: -entry.points } }
          : {}),
      },
    });
  }
}

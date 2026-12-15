import { Injectable } from '@nestjs/common';
import { AccessKeyStatus, AccessKeyType, Prisma, SubscriptionStatus } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { forbidden, unprocessable } from '../../common/utils/errors.util';
import { hashToken } from '../../common/utils/hash.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { normalizeAccessKey } from './access-key.util';

type Feature = 'loyaltyEnabled' | 'couponsEnabled' | 'onlinePaymentEnabled';
type Limit = 'maxTables' | 'maxStaffAccounts' | 'maxMenuItems';

const DAY_MS = 24 * 60 * 60 * 1000;
const LIMIT_NAMES: Record<Limit, string> = {
  maxTables: 'tables',
  maxStaffAccounts: 'staff accounts',
  maxMenuItems: 'dishes',
};

export type CurrentSubscription = Prisma.SubscriptionGetPayload<{ include: { plan: true } }>;

@Injectable()
export class SubscriptionsService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly audit: AuditService,
  ) {
    super(prisma);
  }

  current(restaurantId: string): Promise<CurrentSubscription | null> {
    return this.prisma.subscription.findFirst({
      where: this.buildTenantWhere(restaurantId),
      orderBy: { createdAt: 'desc' },
      include: { plan: true },
    });
  }

  async hasFeature(restaurantId: string, feature: Feature): Promise<boolean> {
    return (await this.current(restaurantId))?.plan[feature] ?? false;
  }

  async assertFeature(restaurantId: string, feature: Feature): Promise<void> {
    if (!(await this.hasFeature(restaurantId, feature))) {
      throw forbidden(ErrorCode.FEATURE_NOT_AVAILABLE, 'Your plan does not include this feature');
    }
  }

  /** Throws when `wanted` is more than the plan allows. */
  async assertLimit(restaurantId: string, limit: Limit, wanted: number): Promise<void> {
    const max = (await this.current(restaurantId))?.plan[limit];
    if (max !== undefined && wanted > max) {
      throw forbidden(
        ErrorCode.PLAN_LIMIT_REACHED,
        `Your plan allows ${max} ${LIMIT_NAMES[limit]}. Contact QrioDine to raise it.`,
      );
    }
  }

  /** Turns a key issued by the platform into days of service for this restaurant. */
  async redeemKey(restaurantId: string, userId: string, rawKey: string) {
    await this.prisma.$transaction((tx) => this.useKey(tx, restaurantId, rawKey));
    await this.audit.record({ restaurantId, userId, action: 'subscription.key_redeemed' });
    return this.current(restaurantId);
  }

  async useKey(tx: Prisma.TransactionClient, restaurantId: string, rawKey: string): Promise<void> {
    const invalid = () =>
      unprocessable(ErrorCode.VALIDATION_ERROR, 'This licence key is not valid for your restaurant');

    const key = await tx.accessKey.findFirst({
      where: this.buildTenantWhere(restaurantId, {
        keyHash: hashToken(normalizeAccessKey(rawKey)),
      }),
    });
    if (!key || key.status !== AccessKeyStatus.ACTIVE) throw invalid();
    if (key.expiresAt && key.expiresAt <= new Date()) throw invalid();

    // Conditional update: the same key submitted twice at once counts once.
    const claimed = await tx.accessKey.updateMany({
      where: { id: key.id, status: AccessKeyStatus.ACTIVE },
      data: { status: AccessKeyStatus.USED, usedAt: new Date() },
    });
    if (claimed.count === 0) throw invalid();

    const subscription = await tx.subscription.findFirst({
      where: { restaurantId },
      orderBy: { createdAt: 'desc' },
    });
    if (!subscription) throw invalid();

    const isPaid = key.type === AccessKeyType.ACTIVATION;
    const runningUntil = isPaid ? subscription.currentPeriodEnd : subscription.trialEndsAt;
    const from = runningUntil && runningUntil > new Date() ? runningUntil : new Date();
    const until = new Date(from.getTime() + key.durationDays * DAY_MS);
    await tx.subscription.update({
      where: { id: subscription.id },
      data: isPaid
        ? {
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: subscription.currentPeriodStart ?? new Date(),
            currentPeriodEnd: until,
          }
        : { status: SubscriptionStatus.TRIAL, trialEndsAt: until },
    });
  }
}

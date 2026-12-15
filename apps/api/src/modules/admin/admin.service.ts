import { Injectable } from '@nestjs/common';
import {
  AccessKeyStatus,
  AccessKeyType,
  OrderStatus,
  Prisma,
  RestaurantStaffRole,
  SubscriptionStatus,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  conflict,
  isUniqueViolation,
  notFound,
  unprocessable,
} from '../../common/utils/errors.util';
import { hashToken } from '../../common/utils/hash.util';
import { endOfTerm } from '../../common/utils/licence.util';
import { ACTIVE_RECORD_FILTER } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { generateQrToken } from '../qr-codes/qr-token.util';
import { StaffService } from '../staff/staff.service';
import { generateAccessKey, maskAccessKey } from '../subscriptions/access-key.util';
import {
  AdminUpdateRestaurantDto,
  CreateAccessKeyDto,
  CreateRestaurantDto,
  SavePlanDto,
  UpdateSubscriptionDto,
} from './admin.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

const LATEST_SUBSCRIPTION = {
  orderBy: { createdAt: 'desc' as const },
  take: 1,
  include: { plan: { select: { id: true, name: true, monthlyPrice: true } } },
} satisfies Prisma.Restaurant$subscriptionsArgs;

/** Stored for security checks, but far too many to read through. */
const ROUTINE_ACTIONS = [
  'auth.login.success',
  'auth.logout',
  'auth.refresh.rotation',
  'auth.super_admin.restaurant_access',
];

/**
 * The platform's own view across all restaurants. Every route is SUPER_ADMIN only, which is
 * why these queries are deliberately not limited to one tenant.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly staff: StaffService,
    private readonly audit: AuditService,
  ) {}

  async overview() {
    const monthAgo = daysFromNow(-30);
    const [restaurants, orders] = await Promise.all([
      this.prisma.restaurant.findMany({
        where: ACTIVE_RECORD_FILTER,
        select: { id: true, name: true, isActive: true, subscriptions: LATEST_SUBSCRIPTION },
      }),
      this.prisma.order.aggregate({
        where: {
          createdAt: { gte: monthAgo },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        },
        _count: true,
        _sum: { totalAmount: true },
      }),
    ]);

    const current = restaurants.flatMap(({ id, name, subscriptions: [subscription] }) =>
      subscription ? [{ id, name, subscription }] : [],
    );
    const withStatus = (status: SubscriptionStatus) =>
      current.filter(({ subscription }) => subscription.status === status);
    const paying = withStatus(SubscriptionStatus.ACTIVE);
    const soon = daysFromNow(14);

    return {
      restaurants: restaurants.length,
      active: restaurants.filter(({ isActive }) => isActive).length,
      onTrial: withStatus(SubscriptionStatus.TRIAL).length,
      paying: paying.length,
      monthlyRevenue: paying
        .reduce((sum, { subscription }) => sum.add(subscription.plan.monthlyPrice), new Prisma.Decimal(0))
        .toFixed(2),
      ordersLast30Days: orders._count,
      salesLast30Days: (orders._sum.totalAmount ?? new Prisma.Decimal(0)).toFixed(2),
      /** Ended or ending soon. Nothing is switched off automatically: that is the admin's call. */
      endingSoon: current
        .map(({ id, name, subscription }) => ({
          id,
          name,
          status: subscription.status,
          endsAt: endOfTerm(subscription),
        }))
        .filter(({ endsAt }) => endsAt && endsAt <= soon)
        .sort((a, b) => Number(a.endsAt) - Number(b.endsAt)),
    };
  }

  async restaurants(search?: string) {
    const text = search?.trim();
    const contains = { contains: text, mode: 'insensitive' as const };
    const found = await this.prisma.restaurant.findMany({
      where: {
        ...ACTIVE_RECORD_FILTER,
        ...(text ? { OR: [{ name: contains }, { city: contains }, { slug: contains }] } : {}),
      },
      orderBy: { name: 'asc' },
      take: 500,
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        isActive: true,
        createdAt: true,
        subscriptions: LATEST_SUBSCRIPTION,
        _count: {
          select: {
            tables: { where: ACTIVE_RECORD_FILTER },
            menuItems: { where: ACTIVE_RECORD_FILTER },
            orders: true,
          },
        },
      },
    });
    return found.map(({ subscriptions: [subscription], _count, ...restaurant }) => ({
      ...restaurant,
      tables: _count.tables,
      dishes: _count.menuItems,
      orders: _count.orders,
      status: subscription?.status ?? null,
      plan: subscription?.plan.name ?? null,
      endsAt: subscription ? endOfTerm(subscription) : null,
    }));
  }

  async restaurant(id: string) {
    const restaurant = await this.prisma.restaurant.findFirst({
      where: { id, ...ACTIVE_RECORD_FILTER },
      include: {
        subscriptions: LATEST_SUBSCRIPTION,
        accessKeys: {
          orderBy: { createdAt: 'desc' },
          omit: { keyHash: true },
        },
        licensedDevices: {
          where: { removedAt: null },
          orderBy: { activatedAt: 'desc' },
          select: { id: true, name: true, activatedAt: true, lastSeenAt: true },
        },
        _count: {
          select: {
            tables: { where: ACTIVE_RECORD_FILTER },
            menuItems: { where: ACTIVE_RECORD_FILTER },
            orders: true,
          },
        },
      },
    });
    if (!restaurant) throw notFound('Restaurant');
    const { subscriptions, _count, ...profile } = restaurant;
    return {
      ...profile,
      subscription: subscriptions[0] ?? null,
      tables: _count.tables,
      dishes: _count.menuItems,
      orders: _count.orders,
      people: await this.staff.list(id),
    };
  }

  /** Everything a new restaurant needs, or nothing at all if any part fails. */
  async createRestaurant(userId: string, dto: CreateRestaurantDto) {
    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { id: dto.planId, isActive: true },
    });
    if (!plan) throw notFound('Plan');
    if (dto.tableCount > plan.maxTables) {
      throw unprocessable(
        ErrorCode.PLAN_LIMIT_REACHED,
        `The ${plan.name} plan allows ${plan.maxTables} tables`,
      );
    }

    const licenceKey = plan.trialDays > 0 ? generateAccessKey() : null;
    const result = await this.prisma.$transaction(
      async (tx) => {
        const restaurant = await tx.restaurant.create({
          data: {
            name: dto.name,
            slug: await this.freeSlug(tx, dto.name),
            city: dto.city,
            ownerName: [dto.owner.firstName, dto.owner.lastName].filter(Boolean).join(' '),
            email: dto.owner.email,
            phone: dto.owner.phone,
            settings: { create: {} },
            subscriptions: {
              create: {
                planId: plan.id,
                status: SubscriptionStatus.TRIAL,
                // With a trial, the clock starts when the licence key is first used.
                trialEndsAt: licenceKey ? null : new Date(),
              },
            },
            ...(licenceKey
              ? {
                  accessKeys: {
                    create: {
                      keyHash: hashToken(licenceKey),
                      keyDisplay: maskAccessKey(licenceKey),
                      type: AccessKeyType.TRIAL,
                      status: AccessKeyStatus.ACTIVE,
                      durationDays: plan.trialDays,
                      createdById: userId,
                    },
                  },
                }
              : {}),
          },
        });
        for (let index = 0; index < dto.tableCount; index += 1) {
          await tx.restaurantTable.create({
            data: {
              restaurantId: restaurant.id,
              name: `Table ${index + 1}`,
              sortOrder: index,
              qrCodes: { create: { restaurantId: restaurant.id, token: generateQrToken() } },
            },
          });
        }
        const owner = await this.staff.createMember(
          tx,
          restaurant.id,
          RestaurantStaffRole.OWNER,
          dto.owner,
        );
        return { id: restaurant.id, owner, licenceKey };
      },
      { timeout: 30_000 },
    );
    await this.record(userId, 'admin.restaurant_created', result.id, { name: dto.name });
    return result;
  }

  async updateRestaurant(userId: string, id: string, dto: AdminUpdateRestaurantDto) {
    const { count } = await this.prisma.restaurant.updateMany({
      where: { id, ...ACTIVE_RECORD_FILTER },
      data: { ...dto },
    });
    if (count === 0) throw notFound('Restaurant');
    await this.record(userId, 'admin.restaurant_updated', id, { fields: Object.keys(dto) });
    return this.restaurant(id);
  }

  async updateSubscription(userId: string, id: string, dto: UpdateSubscriptionDto) {
    const { subscription } = await this.restaurant(id);
    if (dto.planId && !(await this.prisma.subscriptionPlan.findUnique({ where: { id: dto.planId } }))) {
      throw notFound('Plan');
    }
    const toDate = (value?: string | null) => (value ? new Date(value) : value);
    const data = {
      status: dto.status,
      planId: dto.planId,
      trialEndsAt: toDate(dto.trialEndsAt),
      currentPeriodEnd: toDate(dto.currentPeriodEnd),
      ...(dto.status === SubscriptionStatus.CANCELLED ? { cancelledAt: new Date() } : {}),
      ...(dto.status === SubscriptionStatus.ACTIVE && !subscription?.currentPeriodStart
        ? { currentPeriodStart: new Date() }
        : {}),
    };
    if (subscription) {
      await this.prisma.subscription.update({ where: { id: subscription.id }, data });
    } else {
      if (!dto.planId) throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Choose a plan');
      await this.prisma.subscription.create({
        data: {
          ...data,
          planId: dto.planId,
          restaurantId: id,
          status: dto.status ?? SubscriptionStatus.TRIAL,
        },
      });
    }
    await this.record(userId, 'admin.subscription_updated', id, { ...dto });
    return this.restaurant(id);
  }

  /** The full key is returned here once and cannot be shown again. */
  async createAccessKey(userId: string, restaurantId: string, dto: CreateAccessKeyDto) {
    await this.restaurant(restaurantId);
    const key = generateAccessKey();
    await this.prisma.accessKey.create({
      data: {
        ...dto,
        restaurantId,
        keyHash: hashToken(key),
        keyDisplay: maskAccessKey(key),
        status: AccessKeyStatus.ACTIVE,
        createdById: userId,
      },
    });
    await this.record(userId, 'admin.access_key_created', restaurantId, {
      type: dto.type,
      durationDays: dto.durationDays,
    });
    return { key };
  }

  async revokeAccessKey(userId: string, keyId: string): Promise<void> {
    const key = await this.prisma.accessKey.findUnique({ where: { id: keyId } });
    if (!key) throw notFound('Access key');
    const { count } = await this.prisma.accessKey.updateMany({
      where: { id: keyId, status: AccessKeyStatus.ACTIVE },
      data: { status: AccessKeyStatus.REVOKED },
    });
    if (count === 0) throw conflict('Only an unused key can be revoked');
    await this.record(userId, 'admin.access_key_revoked', key.restaurantId, {
      key: key.keyDisplay,
    });
  }

  /** Locks the software on one computer or phone, which also frees its place. */
  async removeDevice(userId: string, restaurantId: string, deviceId: string): Promise<void> {
    const device = await this.prisma.licensedDevice.findFirst({
      where: { id: deviceId, restaurantId, removedAt: null },
    });
    if (!device) throw notFound('Device');
    await this.prisma.licensedDevice.update({
      where: { id: deviceId },
      data: { removedAt: new Date() },
    });
    await this.record(userId, 'admin.device_removed', restaurantId, { device: device.name });
  }

  plans() {
    return this.prisma.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: 'asc' }, { monthlyPrice: 'asc' }],
      include: { _count: { select: { subscriptions: true } } },
    });
  }

  async savePlan(userId: string, planId: string | null, dto: SavePlanDto) {
    try {
      const plan = planId
        ? await this.prisma.subscriptionPlan.update({ where: { id: planId }, data: { ...dto } })
        : await this.prisma.subscriptionPlan.create({ data: { ...dto, slug: toSlug(dto.name) } });
      await this.audit.record({
        userId,
        action: planId ? 'admin.plan_updated' : 'admin.plan_created',
        entityType: 'plan',
        entityId: plan.id,
        newValue: { ...dto },
      });
      return plan;
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('There is already a plan with this name');
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw notFound('Plan');
      }
      throw error;
    }
  }

  activity(restaurantId?: string) {
    return this.prisma.auditLog.findMany({
      where: {
        action: { notIn: ROUTINE_ACTIONS },
        ...(restaurantId ? { restaurantId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        action: true,
        newValue: true,
        createdAt: true,
        restaurant: { select: { id: true, name: true } },
        user: { select: { email: true } },
      },
    });
  }

  private record(
    userId: string,
    action: string,
    restaurantId: string,
    newValue: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record({
      userId,
      restaurantId,
      action,
      entityType: 'restaurant',
      entityId: restaurantId,
      newValue,
    });
  }

  private async freeSlug(tx: Prisma.TransactionClient, name: string): Promise<string> {
    const slug = toSlug(name);
    const taken = await tx.restaurant.findUnique({ where: { slug } });
    return taken ? `${slug}-${randomBytes(3).toString('hex')}` : slug;
  }
}

/** "Café 99 & Co." → "cafe-99-co". Names in other scripts fall back to a random one. */
function toSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || `restaurant-${randomBytes(4).toString('hex')}`;
}

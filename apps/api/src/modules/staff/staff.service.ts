import { Injectable } from '@nestjs/common';
import { Prisma, RestaurantStaffRole, UserRole } from '@prisma/client';
import { conflict, isUniqueViolation, notFound } from '../../common/utils/errors.util';
import { hashPassword } from '../../common/utils/hash.util';
import { generateTemporaryPassword } from '../../common/utils/password.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { normalizeEmail } from '../users/users.types';

export interface NewAccount {
  email: string;
  firstName: string;
  lastName?: string | null;
  phone?: string | null;
}

/** Shown once to whoever created the account, then only its hash exists. */
export interface AccountCredentials {
  userId: string;
  email: string;
  temporaryPassword: string;
}

const USER_FIELDS = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  isActive: true,
  lastLoginAt: true,
} satisfies Prisma.UserSelect;

/** People who can sign in to one restaurant's dashboard. Also used by the admin panel. */
@Injectable()
export class StaffService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly subscriptions: SubscriptionsService,
  ) {
    super(prisma);
  }

  async list(restaurantId: string) {
    const members = await this.prisma.restaurantStaff.findMany({
      where: this.buildTenantWhere(restaurantId, { user: { deletedAt: null } }),
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      select: { role: true, user: { select: USER_FIELDS } },
    });
    return members.map(({ role, user }) => ({ ...user, role }));
  }

  async add(
    restaurantId: string,
    actorId: string,
    role: RestaurantStaffRole,
    account: NewAccount,
  ): Promise<AccountCredentials> {
    if (role === RestaurantStaffRole.STAFF) {
      const count = await this.prisma.restaurantStaff.count({
        where: this.buildTenantWhere(restaurantId, {
          role: RestaurantStaffRole.STAFF,
          user: { deletedAt: null },
        }),
      });
      await this.subscriptions.assertLimit(restaurantId, 'maxStaffAccounts', count + 1);
    }

    const created = await this.createMember(this.prisma, restaurantId, role, account);
    await this.audit.record({
      restaurantId,
      userId: actorId,
      action: 'staff.added',
      entityType: 'user',
      entityId: created.userId,
      newValue: { role },
    });
    return created;
  }

  /** Accepts a transaction so a new restaurant and its owner appear together or not at all. */
  async createMember(
    db: Prisma.TransactionClient,
    restaurantId: string,
    role: RestaurantStaffRole,
    account: NewAccount,
  ): Promise<AccountCredentials> {
    const temporaryPassword = generateTemporaryPassword();
    const email = normalizeEmail(account.email);
    try {
      const { id } = await db.user.create({
        data: {
          email,
          passwordHash: await hashPassword(temporaryPassword),
          role:
            role === RestaurantStaffRole.OWNER
              ? UserRole.RESTAURANT_OWNER
              : UserRole.RESTAURANT_STAFF,
          firstName: account.firstName,
          lastName: account.lastName,
          phone: account.phone,
          restaurantStaff: { create: { restaurantId, role } },
        },
      });
      return { userId: id, email, temporaryPassword };
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('Someone already signs in with this email');
      throw error;
    }
  }

  async resetPassword(
    restaurantId: string,
    actorId: string,
    userId: string,
    roles: RestaurantStaffRole[],
  ): Promise<AccountCredentials> {
    const user = await this.findMember(restaurantId, userId, roles);
    const temporaryPassword = generateTemporaryPassword();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(temporaryPassword) },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.record({
      restaurantId,
      userId: actorId,
      action: 'staff.password_reset',
      entityType: 'user',
      entityId: userId,
    });
    return { userId, email: user.email, temporaryPassword };
  }

  /** Deactivated people are signed out at once: every request checks `isActive`. */
  async setActive(
    restaurantId: string,
    actorId: string,
    userId: string,
    isActive: boolean,
    roles: RestaurantStaffRole[],
  ): Promise<void> {
    await this.findMember(restaurantId, userId, roles);
    await this.prisma.user.update({ where: { id: userId }, data: { isActive } });
    await this.audit.record({
      restaurantId,
      userId: actorId,
      action: isActive ? 'staff.activated' : 'staff.deactivated',
      entityType: 'user',
      entityId: userId,
    });
  }

  private async findMember(restaurantId: string, userId: string, roles: RestaurantStaffRole[]) {
    const member = await this.prisma.restaurantStaff.findFirst({
      where: this.buildTenantWhere(restaurantId, {
        userId,
        role: { in: roles },
        user: { deletedAt: null },
      }),
      select: { user: { select: USER_FIELDS } },
    });
    if (!member) throw notFound('Account');
    return member.user;
  }
}

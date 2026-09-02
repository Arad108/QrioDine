import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { User, UserRole } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { hashPassword } from '../../common/utils/hash.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { CreateUserInput, normalizeEmail } from './users.types';

const ACTIVE_USER_FILTER = { deletedAt: null } as const;

@Injectable()
export class UsersRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  /**
   * Platform-wide lookup for authentication (unscoped).
   * Email is normalized to lowercase per DATABASE.md.
   */
  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findFirst({
      where: {
        email: normalizeEmail(email),
        ...ACTIVE_USER_FILTER,
      },
    });
  }

  /**
   * Platform-wide lookup by primary key (unscoped).
   * Used by auth and SUPER_ADMIN flows — not for cross-tenant restaurant data.
   */
  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findFirst({
      where: {
        id,
        ...ACTIVE_USER_FILTER,
      },
    });
  }

  /**
   * Tenant-scoped lookup: user must have an active staff membership at the restaurant.
   */
  async findByIdForRestaurant(
    restaurantId: string,
    userId: string,
  ): Promise<User | null> {
    return this.prisma.user.findFirst({
      where: {
        id: userId,
        ...ACTIVE_USER_FILTER,
        restaurantStaff: {
          some: {
            restaurantId,
            isActive: true,
          },
        },
      },
    });
  }

  /**
   * Tenant-scoped staff listing for a restaurant.
   */
  async findStaffByRestaurant(restaurantId: string): Promise<User[]> {
    return this.prisma.user.findMany({
      where: {
        ...ACTIVE_USER_FILTER,
        restaurantStaff: {
          some: {
            restaurantId,
            isActive: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createUser(input: CreateUserInput): Promise<User> {
    const email = normalizeEmail(input.email);
    const passwordHash = await hashPassword(input.password);

    try {
      return await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          role: input.role,
          firstName: input.firstName,
          lastName: input.lastName,
          phone: input.phone,
          isActive: input.isActive ?? true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          code: ErrorCode.DUPLICATE_ENTRY,
          message: 'A user with this email already exists',
        });
      }
      throw error;
    }
  }

  async updatePassword(id: string, passwordHash: string): Promise<User> {
    try {
      return await this.prisma.user.update({
        where: { id },
        data: { passwordHash },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'User not found',
        });
      }
      throw error;
    }
  }

  async updateLastLogin(id: string): Promise<User> {
    try {
      return await this.prisma.user.update({
        where: { id },
        data: { lastLoginAt: new Date() },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'User not found',
        });
      }
      throw error;
    }
  }

  /**
   * SUPER_ADMIN-only unscoped listing. Caller must enforce authorization.
   */
  async findAllPlatformUsers(options?: {
    role?: UserRole;
    limit?: number;
  }): Promise<User[]> {
    return this.prisma.user.findMany({
      where: {
        ...ACTIVE_USER_FILTER,
        ...(options?.role ? { role: options.role } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: options?.limit,
    });
  }
}

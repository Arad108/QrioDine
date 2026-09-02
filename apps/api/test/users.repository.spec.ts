import 'reflect-metadata';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserRole, Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersRepository } from '../src/modules/users/users.repository';
import { PrismaService } from '../src/database/prisma.service';

const mockUser = {
  id: 'user-1',
  email: 'owner@test.dinely.local',
  passwordHash: '$2b$12$abcdefghijklmnopqrstuv',
  role: UserRole.RESTAURANT_OWNER,
  firstName: 'Test',
  lastName: 'Owner',
  phone: null,
  isActive: true,
  emailVerifiedAt: null,
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
};

function createMockPrisma() {
  return {
    user: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
}

describe('UsersRepository', () => {
  let repository: UsersRepository;
  let prisma: ReturnType<typeof createMockPrisma>;

  beforeEach(() => {
    prisma = createMockPrisma();
    repository = new UsersRepository(prisma as unknown as PrismaService);
  });

  it('findByEmail normalizes email to lowercase', async () => {
    prisma.user.findFirst.mockResolvedValue(mockUser);

    await repository.findByEmail('  Owner@TEST.dinely.local  ');

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        email: 'owner@test.dinely.local',
        deletedAt: null,
      },
    });
  });

  it('findById excludes soft-deleted users', async () => {
    prisma.user.findFirst.mockResolvedValue(mockUser);

    await repository.findById('user-1');

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: 'user-1', deletedAt: null },
    });
  });

  it('findByIdForRestaurant scopes via active restaurant_staff', async () => {
    prisma.user.findFirst.mockResolvedValue(mockUser);

    await repository.findByIdForRestaurant('rest-1', 'user-1');

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'user-1',
        deletedAt: null,
        restaurantStaff: {
          some: {
            restaurantId: 'rest-1',
            isActive: true,
          },
        },
      },
    });
  });

  it('createUser stores bcrypt hash and normalized email', async () => {
    prisma.user.create.mockResolvedValue(mockUser);

    const result = await repository.createUser({
      email: 'NewUser@Example.com',
      password: 'SecurePass123',
      role: UserRole.RESTAURANT_STAFF,
    });

    expect(result).toEqual(mockUser);
    expect(prisma.user.create).toHaveBeenCalledOnce();
    const createArg = prisma.user.create.mock.calls[0][0];
    expect(createArg.data.email).toBe('newuser@example.com');
    expect(createArg.data.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(createArg.data.role).toBe(UserRole.RESTAURANT_STAFF);
  });

  it('createUser throws ConflictException on duplicate email', async () => {
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '6.0.0',
      }),
    );

    await expect(
      repository.createUser({
        email: 'dup@test.dinely.local',
        password: 'SecurePass123',
        role: UserRole.RESTAURANT_STAFF,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('updateLastLogin sets lastLoginAt', async () => {
    const updated = { ...mockUser, lastLoginAt: new Date() };
    prisma.user.update.mockResolvedValue(updated);

    const result = await repository.updateLastLogin('user-1');

    expect(result.lastLoginAt).toBeTruthy();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { lastLoginAt: expect.any(Date) },
    });
  });

  it('updateLastLogin throws NotFoundException when user missing', async () => {
    prisma.user.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: '6.0.0',
      }),
    );

    await expect(repository.updateLastLogin('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('findAllPlatformUsers returns unscoped active users', async () => {
    prisma.user.findMany.mockResolvedValue([mockUser]);

    await repository.findAllPlatformUsers({ role: UserRole.SUPER_ADMIN, limit: 10 });

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, role: UserRole.SUPER_ADMIN },
      orderBy: { createdAt: 'asc' },
      take: 10,
    });
  });
});

import 'reflect-metadata';
import { UserRole } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database/prisma.service';
import { UsersRepository } from '../src/modules/users/users.repository';
import { isBcryptCost12 } from '../src/common/utils/hash.util';

function assertDinelyTestDatabase(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('/dinely') || !url.includes(':5433')) {
    throw new Error(
      'Integration tests require DineLy DATABASE_URL on port 5433',
    );
  }
}

describe('UsersRepository (integration — DineLy DB)', () => {
  let prisma: PrismaService;
  let repository: UsersRepository;
  const testEmail = `auth001-${Date.now()}@test.dinely.local`;
  let createdUserId: string | undefined;

  beforeAll(async () => {
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://dinely:dinely_dev_password@localhost:5433/dinely';
    assertDinelyTestDatabase();

    prisma = new PrismaService();
    await prisma.$connect();
    repository = new UsersRepository(prisma);
  });

  afterAll(async () => {
    if (createdUserId) {
      await prisma.user.delete({ where: { id: createdUserId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it('createUser stores bcrypt cost-12 hash and lowercase email', async () => {
    const user = await repository.createUser({
      email: `  ${testEmail.toUpperCase()}  `,
      password: 'IntegrationTest1',
      role: UserRole.RESTAURANT_STAFF,
      firstName: 'Auth',
      lastName: 'Test',
    });
    createdUserId = user.id;

    expect(user.email).toBe(testEmail.toLowerCase());
    expect(isBcryptCost12(user.passwordHash)).toBe(true);
  });

  it('findByEmail is case-insensitive', async () => {
    const found = await repository.findByEmail(testEmail.toUpperCase());
    expect(found?.id).toBe(createdUserId);
  });

  it('updateLastLogin persists timestamp', async () => {
    const updated = await repository.updateLastLogin(createdUserId!);
    expect(updated.lastLoginAt).toBeTruthy();
  });

  it('findByIdForRestaurant enforces tenant boundary on seed data', async () => {
    const spiceGardenId = '10000000-0000-4000-8000-000000000001';
    const coastalCafeId = '20000000-0000-4000-8000-000000000001';
    const spiceOwnerId = '10000000-0000-4000-8000-000000000011';

    const inTenant = await repository.findByIdForRestaurant(
      spiceGardenId,
      spiceOwnerId,
    );
    const crossTenant = await repository.findByIdForRestaurant(
      coastalCafeId,
      spiceOwnerId,
    );

    expect(inTenant?.id).toBe(spiceOwnerId);
    expect(crossTenant).toBeNull();
  });
});

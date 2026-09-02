import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import {
  ACTIVE_RECORD_FILTER,
  createPlatformAccessContext,
  PlatformAccessContext,
} from '../src/database/tenant.context';
import { BaseRepository } from '../src/database/base.repository';
import { PrismaService } from '../src/database/prisma.service';
import { SEED_IDS } from '../prisma/seed/constants';

function assertDinelyTestDatabase(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('/dinely') || !url.includes(':5433')) {
    throw new Error(
      'Integration tests require DineLy DATABASE_URL on port 5433 (/dinely)',
    );
  }
}

class MenuCategoryTenantRepository extends BaseRepository {
  scopedFindManyCategories(
    restaurantId: string,
    args?: Prisma.MenuCategoryFindManyArgs,
  ) {
    return this.scopedFindMany('menuCategory', restaurantId, args);
  }

  scopedFindFirstCategory(
    restaurantId: string,
    args: Prisma.MenuCategoryFindFirstArgs,
  ) {
    return this.scopedFindFirst('menuCategory', restaurantId, args);
  }

  scopedFindUniqueCategory(
    restaurantId: string,
    where: Prisma.MenuCategoryWhereInput & { id: string },
  ) {
    return this.scopedFindUnique('menuCategory', restaurantId, where);
  }

  scopedCreateCategory(
    restaurantId: string,
    data: Omit<Prisma.MenuCategoryCreateInput, 'restaurant' | 'restaurantId'>,
  ) {
    return this.scopedCreate('menuCategory', restaurantId, { data });
  }

  scopedUpdateCategory(
    restaurantId: string,
    where: { id: string },
    data: Prisma.MenuCategoryUpdateManyMutationInput,
  ) {
    return this.scopedUpdate('menuCategory', restaurantId, where, data);
  }

  scopedDeleteCategory(
    restaurantId: string,
    where: { id: string },
    options?: { soft?: boolean },
  ) {
    return this.scopedDelete('menuCategory', restaurantId, where, options);
  }

  unscopedCategories(platformAccess: PlatformAccessContext) {
    return this.unscopedFindMany(platformAccess, 'menuCategory');
  }

  scopedFindStaff(
    restaurantId: string,
    userId: string,
  ) {
    return this.scopedFindUnique('restaurantStaff', restaurantId, {
      userId,
    });
  }
}

describe('BaseRepository (integration — DineLy DB)', () => {
  let prisma: PrismaService;
  let repository: MenuCategoryTenantRepository;
  let createdCategoryId: string | undefined;

  const spiceGardenId = SEED_IDS.spiceGarden.restaurant;
  const coastalCafeId = SEED_IDS.coastalCafe.restaurant;
  const spiceCategoryId = SEED_IDS.spiceGarden.categoryStarters;
  const coastalCategoryId = SEED_IDS.coastalCafe.categoryBreakfast;
  const spiceOwnerId = SEED_IDS.spiceGarden.owner;

  beforeAll(async () => {
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://dinely:dinely_dev_password@localhost:5433/dinely';
    assertDinelyTestDatabase();

    prisma = new PrismaService();
    await prisma.$connect();
    repository = new MenuCategoryTenantRepository(prisma);
  });

  afterAll(async () => {
    if (createdCategoryId) {
      await prisma.menuCategory
        .delete({ where: { id: createdCategoryId } })
        .catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it('1. scopedFindMany only returns records for the supplied tenant', async () => {
    const spiceCategories = await repository.scopedFindManyCategories(
      spiceGardenId,
      { where: { ...ACTIVE_RECORD_FILTER } },
    );
    const coastalCategories = await repository.scopedFindManyCategories(
      coastalCafeId,
      { where: { ...ACTIVE_RECORD_FILTER } },
    );

    expect(spiceCategories.every((c) => c.restaurantId === spiceGardenId)).toBe(
      true,
    );
    expect(
      coastalCategories.every((c) => c.restaurantId === coastalCafeId),
    ).toBe(true);
    expect(spiceCategories.some((c) => c.id === spiceCategoryId)).toBe(true);
    expect(spiceCategories.some((c) => c.id === coastalCategoryId)).toBe(
      false,
    );
  });

  it('2. scopedFindUnique cannot retrieve another tenant record', async () => {
    const crossTenant = await repository.scopedFindUniqueCategory(
      spiceGardenId,
      { id: coastalCategoryId },
    );
    expect(crossTenant).toBeNull();
  });

  it('3. scopedFindFirst cannot retrieve another tenant record', async () => {
    const crossTenant = await repository.scopedFindFirstCategory(spiceGardenId, {
      where: { id: coastalCategoryId },
    });
    expect(crossTenant).toBeNull();
  });

  it('4. scopedCreate automatically associates the correct restaurantId', async () => {
    const created = await repository.scopedCreateCategory(spiceGardenId, {
      name: `TENANT-001-test-${Date.now()}`,
      sortOrder: 99,
    });
    createdCategoryId = created.id;

    expect(created.restaurantId).toBe(spiceGardenId);

    const coastalView = await repository.scopedFindUniqueCategory(
      coastalCafeId,
      { id: created.id },
    );
    expect(coastalView).toBeNull();
  });

  it('5. scopedUpdate cannot update another restaurant record', async () => {
    const original = await prisma.menuCategory.findUniqueOrThrow({
      where: { id: coastalCategoryId },
    });

    const updated = await repository.scopedUpdateCategory(
      spiceGardenId,
      { id: coastalCategoryId },
      { name: 'Cross-tenant hijack' },
    );
    expect(updated).toBeNull();

    const unchanged = await prisma.menuCategory.findUniqueOrThrow({
      where: { id: coastalCategoryId },
    });
    expect(unchanged.name).toBe(original.name);
  });

  it('6. scopedDelete cannot delete another restaurant record', async () => {
    const deleted = await repository.scopedDeleteCategory(spiceGardenId, {
      id: coastalCategoryId,
    });
    expect(deleted).toBe(false);

    const stillExists = await prisma.menuCategory.findUnique({
      where: { id: coastalCategoryId },
    });
    expect(stillExists).not.toBeNull();
  });

  it('7. missing tenant context is rejected', async () => {
    await expect(
      repository.scopedFindManyCategories(null as unknown as string),
    ).rejects.toThrow();
  });

  it('8. empty and invalid tenant IDs are rejected', async () => {
    await expect(repository.scopedFindManyCategories('')).rejects.toThrow();
    await expect(
      repository.scopedFindManyCategories('invalid-tenant'),
    ).rejects.toThrow();
  });

  it('9. SUPER_ADMIN unscoped path returns cross-tenant data explicitly', async () => {
    const platformAccess = createPlatformAccessContext({
      sub: SEED_IDS.superAdmin,
      role: UserRole.SUPER_ADMIN,
    });

    const allCategories = await repository.unscopedCategories(platformAccess);
    const tenantIds = new Set(allCategories.map((c) => c.restaurantId));

    expect(tenantIds.has(spiceGardenId)).toBe(true);
    expect(tenantIds.has(coastalCafeId)).toBe(true);
  });

  it('10. normal restaurant users cannot create platform access context', () => {
    expect(() =>
      createPlatformAccessContext({
        sub: spiceOwnerId,
        role: UserRole.RESTAURANT_OWNER,
      }),
    ).toThrow(ForbiddenException);
  });

  it('11. scoped queries always include tenant filter even when caller omits it', async () => {
    const categories = await repository.scopedFindManyCategories(spiceGardenId);
    expect(categories.length).toBeGreaterThan(0);
    expect(categories.every((c) => c.restaurantId === spiceGardenId)).toBe(true);
  });

  it('12. soft-deleted records are excluded when ACTIVE_RECORD_FILTER is applied', async () => {
    const softDeleteTarget = await repository.scopedCreateCategory(spiceGardenId, {
      name: `TENANT-001-soft-${Date.now()}`,
      sortOrder: 100,
    });

    const softDeleted = await repository.scopedDeleteCategory(
      spiceGardenId,
      { id: softDeleteTarget.id },
      { soft: true },
    );
    expect(softDeleted).toBe(true);

    const activeOnly = await repository.scopedFindManyCategories(spiceGardenId, {
      where: { ...ACTIVE_RECORD_FILTER },
    });
    expect(activeOnly.some((c) => c.id === softDeleteTarget.id)).toBe(false);

    const includingDeleted = await repository.scopedFindManyCategories(
      spiceGardenId,
      { where: { id: softDeleteTarget.id } },
    );
    expect(includingDeleted.some((c) => c.id === softDeleteTarget.id)).toBe(
      true,
    );

    await prisma.menuCategory
      .delete({ where: { id: softDeleteTarget.id } })
      .catch(() => undefined);
  });

  it('13. composite unique lookups remain tenant-safe', async () => {
    const inTenant = await repository.scopedFindStaff(
      spiceGardenId,
      spiceOwnerId,
    );
    const crossTenantComposite = await repository.scopedFindStaff(
      coastalCafeId,
      spiceOwnerId,
    );

    expect(inTenant?.restaurantId).toBe(spiceGardenId);
    expect(crossTenantComposite).toBeNull();
  });

  it('14. Restaurant A cannot access Restaurant B records (isolation demo)', async () => {
    const spiceItem = await repository.scopedFindUniqueCategory(spiceGardenId, {
      id: spiceCategoryId,
    });
    const coastalAttempt = await repository.scopedFindUniqueCategory(
      coastalCafeId,
      { id: spiceCategoryId },
    );

    expect(spiceItem?.id).toBe(spiceCategoryId);
    expect(coastalAttempt).toBeNull();
  });
});

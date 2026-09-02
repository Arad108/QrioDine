import 'reflect-metadata';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVE_RECORD_FILTER,
  assertTenantId,
  createPlatformAccessContext,
  PlatformAccessContext,
} from '../src/database/tenant.context';
import { mergeTenantWhere } from '../src/database/tenant-scoped.models';
import { BaseRepository } from '../src/database/base.repository';
import { PrismaService } from '../src/database/prisma.service';

const SPICE_GARDEN_ID = '10000000-0000-4000-8000-000000000001';
const COASTAL_CAFE_ID = '20000000-0000-4000-8000-000000000001';
const SPICE_CATEGORY_ID = '10000000-0000-4000-8000-000000000041';
const COASTAL_CATEGORY_ID = '20000000-0000-4000-8000-000000000041';

/** Exposes protected BaseRepository methods for unit testing. */
class TestTenantRepository extends BaseRepository {
  findMany<M extends 'menuCategory'>(
    model: M,
    restaurantId: string,
    args?: Parameters<BaseRepository['scopedFindMany']>[2],
  ) {
    return this.scopedFindMany(model, restaurantId, args);
  }

  findFirst<M extends 'menuCategory'>(
    model: M,
    restaurantId: string,
    args?: Parameters<BaseRepository['scopedFindFirst']>[2],
  ) {
    return this.scopedFindFirst(model, restaurantId, args);
  }

  findUnique<M extends 'menuCategory'>(
    model: M,
    restaurantId: string,
    where: { id: string },
  ) {
    return this.scopedFindUnique(model, restaurantId, where);
  }

  create<M extends 'menuCategory'>(
    model: M,
    restaurantId: string,
    data: { name: string; sortOrder?: number },
  ) {
    return this.scopedCreate(model, restaurantId, { data });
  }

  update<M extends 'menuCategory'>(
    model: M,
    restaurantId: string,
    where: { id: string },
    data: { name?: string },
  ) {
    return this.scopedUpdate(model, restaurantId, where, data);
  }

  delete<M extends 'menuCategory'>(
    model: M,
    restaurantId: string,
    where: { id: string },
    options?: { soft?: boolean },
  ) {
    return this.scopedDelete(model, restaurantId, where, options);
  }

  findManyUnscoped(
    platformAccess: PlatformAccessContext,
    args?: Parameters<BaseRepository['unscopedFindMany']>[2],
  ) {
    return this.unscopedFindMany(platformAccess, 'menuCategory', args);
  }
}

describe('tenant.context', () => {
  it('assertTenantId rejects null, empty, and invalid UUIDs', () => {
    expect(() => assertTenantId(null)).toThrow(BadRequestException);
    expect(() => assertTenantId(undefined)).toThrow(BadRequestException);
    expect(() => assertTenantId('')).toThrow(BadRequestException);
    expect(() => assertTenantId('   ')).toThrow(BadRequestException);
    expect(() => assertTenantId('not-a-uuid')).toThrow(BadRequestException);
  });

  it('assertTenantId accepts valid UUID', () => {
    expect(() => assertTenantId(SPICE_GARDEN_ID)).not.toThrow();
  });

  it('createPlatformAccessContext requires SUPER_ADMIN', () => {
    expect(() =>
      createPlatformAccessContext({
        sub: 'user-1',
        role: UserRole.RESTAURANT_OWNER,
      }),
    ).toThrow(ForbiddenException);

    const ctx = createPlatformAccessContext({
      sub: 'admin-1',
      role: UserRole.SUPER_ADMIN,
    });
    expect(ctx._brand).toBe('PlatformAccessContext');
    expect(ctx.userId).toBe('admin-1');
  });
});

describe('mergeTenantWhere', () => {
  it('overrides caller-supplied restaurantId with trusted tenant', () => {
    const where = mergeTenantWhere(SPICE_GARDEN_ID, {
      restaurantId: COASTAL_CAFE_ID,
      id: SPICE_CATEGORY_ID,
    });
    expect(where.restaurantId).toBe(SPICE_GARDEN_ID);
  });

  it('enforces tenant in composite unique filters', () => {
    const where = mergeTenantWhere(SPICE_GARDEN_ID, {
      restaurantId_userId: {
        restaurantId: COASTAL_CAFE_ID,
        userId: '10000000-0000-4000-8000-000000000011',
      },
    });
    expect(where.restaurantId_userId).toEqual({
      restaurantId: SPICE_GARDEN_ID,
      userId: '10000000-0000-4000-8000-000000000011',
    });
  });
});

describe('BaseRepository (unit — mocked Prisma)', () => {
  let repository: TestTenantRepository;
  let menuCategoryDelegate: {
    findMany: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    updateMany: ReturnType<typeof vi.fn>;
    deleteMany: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    menuCategoryDelegate = {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    };

    const prisma = {
      menuCategory: menuCategoryDelegate,
    } as unknown as PrismaService;

    repository = new TestTenantRepository(prisma);
  });

  it('scopedFindMany injects restaurantId and rejects missing tenant', async () => {
    menuCategoryDelegate.findMany.mockResolvedValue([]);

    await repository.findMany('menuCategory', SPICE_GARDEN_ID, {
      where: { isActive: true },
    });

    expect(menuCategoryDelegate.findMany).toHaveBeenCalledWith({
      where: { isActive: true, restaurantId: SPICE_GARDEN_ID },
    });

    await expect(
      repository.findMany('menuCategory', null as unknown as string),
    ).rejects.toThrow(BadRequestException);
  });

  it('scopedFindUnique uses tenant-scoped findFirst semantics', async () => {
    menuCategoryDelegate.findFirst.mockResolvedValue(null);

    await repository.findUnique('menuCategory', SPICE_GARDEN_ID, {
      id: COASTAL_CATEGORY_ID,
    });

    expect(menuCategoryDelegate.findFirst).toHaveBeenCalledWith({
      where: { id: COASTAL_CATEGORY_ID, restaurantId: SPICE_GARDEN_ID },
    });
  });

  it('scopedCreate injects restaurantId and ignores caller override', async () => {
    menuCategoryDelegate.create.mockResolvedValue({ id: 'new-id' });

    await repository.create('menuCategory', SPICE_GARDEN_ID, {
      name: 'Test Category',
    });

    expect(menuCategoryDelegate.create).toHaveBeenCalledWith({
      data: { name: 'Test Category', restaurantId: SPICE_GARDEN_ID },
    });
  });

  it('scopedUpdate uses updateMany with tenant filter', async () => {
    menuCategoryDelegate.updateMany.mockResolvedValue({ count: 1 });
    menuCategoryDelegate.findFirst.mockResolvedValue({ id: SPICE_CATEGORY_ID });

    await repository.update('menuCategory', SPICE_GARDEN_ID, {
      id: COASTAL_CATEGORY_ID,
    }, { name: 'Hacked' });

    expect(menuCategoryDelegate.updateMany).toHaveBeenCalledWith({
      where: { id: COASTAL_CATEGORY_ID, restaurantId: SPICE_GARDEN_ID },
      data: { name: 'Hacked' },
    });
  });

  it('scopedDelete uses deleteMany with tenant filter', async () => {
    menuCategoryDelegate.deleteMany.mockResolvedValue({ count: 0 });

    const deleted = await repository.delete('menuCategory', SPICE_GARDEN_ID, {
      id: COASTAL_CATEGORY_ID,
    });

    expect(deleted).toBe(false);
    expect(menuCategoryDelegate.deleteMany).toHaveBeenCalledWith({
      where: { id: COASTAL_CATEGORY_ID, restaurantId: SPICE_GARDEN_ID },
    });
  });

  it('unscopedFindMany requires valid PlatformAccessContext', async () => {
    menuCategoryDelegate.findMany.mockResolvedValue([{ id: '1' }, { id: '2' }]);

    const platformAccess = createPlatformAccessContext({
      sub: 'admin-1',
      role: UserRole.SUPER_ADMIN,
    });

    const rows = await repository.findManyUnscoped(platformAccess);
    expect(rows).toHaveLength(2);
    expect(menuCategoryDelegate.findMany).toHaveBeenCalledWith({});

    await expect(
      repository.findManyUnscoped({
        _brand: 'fake',
        userId: 'fake',
        role: UserRole.SUPER_ADMIN,
      } as PlatformAccessContext),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      repository.findManyUnscoped({
        _brand: 'PlatformAccessContext',
        userId: 'fake',
        role: UserRole.RESTAURANT_OWNER,
      } as unknown as PlatformAccessContext),
    ).rejects.toThrow(ForbiddenException);
  });

  it('buildTenantWhere is available to subclasses', () => {
    class WhereRepository extends BaseRepository {
      buildWhere(restaurantId: string) {
        return this.buildTenantWhere(restaurantId, { isActive: true });
      }
    }

    const repo = new WhereRepository({} as PrismaService);
    expect(repo.buildWhere(SPICE_GARDEN_ID)).toEqual({
      isActive: true,
      restaurantId: SPICE_GARDEN_ID,
    });
  });

  it('ACTIVE_RECORD_FILTER excludes soft-deleted rows when merged into where', async () => {
    menuCategoryDelegate.findMany.mockResolvedValue([]);

    await repository.findMany('menuCategory', SPICE_GARDEN_ID, {
      where: { ...ACTIVE_RECORD_FILTER },
    });

    expect(menuCategoryDelegate.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, restaurantId: SPICE_GARDEN_ID },
    });
  });
});

import { PrismaService } from './prisma.service';
import {
  assertPlatformAccess,
  assertTenantId,
  PlatformAccessContext,
} from './tenant.context';
import {
  getTenantDelegate,
  mergeTenantCreateData,
  mergeTenantWhere,
  TenantCreateData,
  TenantFindFirstArgs,
  TenantFindFirstWhere,
  TenantFindManyArgs,
  TenantScopedModel,
  TenantUpdateManyData,
} from './tenant-scoped.models';

/**
 * Base repository enforcing tenant-scoped Prisma access for restaurant-owned entities.
 *
 * Restaurant-context code must use scoped* methods — never call `prisma.model.findMany()`
 * directly on tenant-owned tables.
 *
 * Platform-wide entities (User, RefreshToken, etc.) remain unscoped in their own repositories.
 *
 * @see docs/MULTI-TENANCY.md §5
 */
export abstract class BaseRepository {
  constructor(protected readonly prisma: PrismaService) {}

  /**
   * Builds a Prisma `where` clause with mandatory tenant scope.
   * Trusted `restaurantId` always wins over any caller-supplied value.
   */
  protected buildTenantWhere<T extends Record<string, unknown>>(
    restaurantId: string,
    additionalWhere?: T,
  ): T & { restaurantId: string } {
    assertTenantId(restaurantId);
    return mergeTenantWhere(restaurantId, additionalWhere);
  }

  protected async scopedFindMany<M extends TenantScopedModel>(
    model: M,
    restaurantId: string,
    args: TenantFindManyArgs<M> = {} as TenantFindManyArgs<M>,
  ): Promise<unknown[]> {
    assertTenantId(restaurantId);
    const delegate = getTenantDelegate(this.prisma, model);
    const findArgs = args as { where?: Record<string, unknown> };

    return delegate.findMany({
      ...findArgs,
      where: mergeTenantWhere(restaurantId, findArgs.where),
    });
  }

  protected async scopedFindFirst<M extends TenantScopedModel>(
    model: M,
    restaurantId: string,
    args: TenantFindFirstArgs<M> = {} as TenantFindFirstArgs<M>,
  ): Promise<unknown | null> {
    assertTenantId(restaurantId);
    const delegate = getTenantDelegate(this.prisma, model);
    const findArgs = args as { where?: Record<string, unknown> };

    return delegate.findFirst({
      ...findArgs,
      where: mergeTenantWhere(restaurantId, findArgs.where),
    });
  }

  /**
   * Unique lookup with ownership verification — implemented as findFirst + tenant filter
   * so composite keys cannot bypass isolation.
   */
  protected scopedFindUnique<M extends TenantScopedModel>(
    model: M,
    restaurantId: string,
    where: TenantFindFirstWhere<M>,
    args?: Omit<TenantFindFirstArgs<M>, 'where'>,
  ): Promise<unknown | null> {
    assertTenantId(restaurantId);
    return this.scopedFindFirst(model, restaurantId, {
      ...args,
      where,
    } as unknown as TenantFindFirstArgs<M>);
  }

  protected async scopedCreate<M extends TenantScopedModel>(
    model: M,
    restaurantId: string,
    args: {
      data: TenantCreateData<M>;
    } & Record<string, unknown>,
  ): Promise<unknown> {
    assertTenantId(restaurantId);
    const delegate = getTenantDelegate(this.prisma, model);

    return delegate.create({
      ...args,
      data: mergeTenantCreateData(
        restaurantId,
        args.data as Record<string, unknown>,
      ),
    });
  }

  protected async scopedUpdate<M extends TenantScopedModel>(
    model: M,
    restaurantId: string,
    where: Record<string, unknown>,
    data: TenantUpdateManyData<M>,
  ): Promise<unknown | null> {
    assertTenantId(restaurantId);
    const delegate = getTenantDelegate(this.prisma, model);
    const scopedWhere = mergeTenantWhere(restaurantId, where);

    const { restaurantId: _ignored, ...safeData } = data as Record<
      string,
      unknown
    > & { restaurantId?: string };

    const result = await delegate.updateMany({
      where: scopedWhere,
      data: safeData,
    });

    if (result.count === 0) {
      return null;
    }

    return delegate.findFirst({ where: scopedWhere });
  }

  protected async scopedDelete<M extends TenantScopedModel>(
    model: M,
    restaurantId: string,
    where: Record<string, unknown>,
    options?: { soft?: boolean },
  ): Promise<boolean> {
    assertTenantId(restaurantId);
    const delegate = getTenantDelegate(this.prisma, model);
    const scopedWhere = mergeTenantWhere(restaurantId, where);

    if (options?.soft) {
      const result = await delegate.updateMany({
        where: {
          ...scopedWhere,
          deletedAt: null,
        },
        data: { deletedAt: new Date() },
      });
      return result.count > 0;
    }

    const result = await delegate.deleteMany({ where: scopedWhere });
    return result.count > 0;
  }

  /**
   * SUPER_ADMIN platform-wide query — explicit, auditable bypass path.
   * Requires {@link PlatformAccessContext} from {@link createPlatformAccessContext}.
   * Never call from restaurant-context services.
   */
  protected async unscopedFindMany<M extends TenantScopedModel>(
    platformAccess: PlatformAccessContext,
    model: M,
    args: TenantFindManyArgs<M> = {} as TenantFindManyArgs<M>,
  ): Promise<unknown[]> {
    assertPlatformAccess(platformAccess);
    const delegate = getTenantDelegate(this.prisma, model);
    return delegate.findMany(args as { where?: Record<string, unknown> });
  }
}

export {
  ACTIVE_RECORD_FILTER,
  assertTenantId,
  createPlatformAccessContext,
} from './tenant.context';

export type { PlatformAccessContext } from './tenant.context';

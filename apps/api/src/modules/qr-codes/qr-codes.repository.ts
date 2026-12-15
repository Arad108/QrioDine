import { Injectable } from '@nestjs/common';
import { Prisma, QrCode, RestaurantTable } from '@prisma/client';
import {
  ACTIVE_RECORD_FILTER,
  assertTenantId,
  BaseRepository,
} from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { LICENCE_COLUMNS } from '../../common/utils/licence.util';

const RESOLVE_INCLUDE = {
  table: true,
  restaurant: {
    include: {
      settings: {
        select: { primaryColor: true, allowGuestOrdering: true, requirePhoneForOrder: true },
      },
      subscriptions: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { ...LICENCE_COLUMNS, plan: { select: { loyaltyEnabled: true } } },
      },
      loyaltyConfig: { select: { isEnabled: true } },
    },
  },
} satisfies Prisma.QrCodeInclude;

export type QrCodeWithContext = Prisma.QrCodeGetPayload<{ include: typeof RESOLVE_INCLUDE }>;
export type TableWithActiveQr = RestaurantTable & { qrCodes: QrCode[] };

@Injectable()
export class QrCodesRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  /**
   * Unscoped by design: the opaque token is what establishes the tenant for a guest.
   * Callers must use the returned restaurantId for every later query.
   */
  findByToken(token: string): Promise<QrCodeWithContext | null> {
    return this.prisma.qrCode.findUnique({ where: { token }, include: RESOLVE_INCLUDE });
  }

  async findTables(restaurantId: string): Promise<TableWithActiveQr[]> {
    return (await this.scopedFindMany('restaurantTable', restaurantId, {
      where: { ...ACTIVE_RECORD_FILTER },
      include: { qrCodes: { where: { isActive: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    })) as TableWithActiveQr[];
  }

  async findTable(restaurantId: string, tableId: string): Promise<TableWithActiveQr | null> {
    return (await this.scopedFindFirst('restaurantTable', restaurantId, {
      where: { id: tableId, ...ACTIVE_RECORD_FILTER },
      include: { qrCodes: { where: { isActive: true } } },
    })) as TableWithActiveQr | null;
  }

  /** Returns the names of the tables that were changed. */
  async setQrEnabled(
    restaurantId: string,
    qrEnabled: boolean,
    tableIds?: string[],
  ): Promise<string[]> {
    const changed = await this.prisma.restaurantTable.updateManyAndReturn({
      where: this.buildTenantWhere(restaurantId, {
        ...ACTIVE_RECORD_FILTER,
        qrEnabled: !qrEnabled,
        ...(tableIds ? { id: { in: tableIds } } : {}),
      }),
      data: { qrEnabled },
      select: { name: true },
    });
    return changed.map(({ name }) => name);
  }

  /**
   * Revokes the table's live QR and, when `newToken` is given, issues a replacement.
   * The row lock serialises concurrent calls for one table. Returns false if the
   * table does not exist in this restaurant.
   */
  async replaceActiveQr(
    restaurantId: string,
    tableId: string,
    newToken: string | null,
  ): Promise<boolean> {
    assertTenantId(restaurantId);

    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM tables
        WHERE id = ${tableId}::uuid AND restaurant_id = ${restaurantId}::uuid AND deleted_at IS NULL
        FOR UPDATE`;
      if (locked.length === 0) return false;

      await tx.qrCode.updateMany({
        where: { restaurantId, tableId, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      });
      if (newToken) {
        await tx.qrCode.create({ data: { restaurantId, tableId, token: newToken } });
      }
      return true;
    });
  }
}

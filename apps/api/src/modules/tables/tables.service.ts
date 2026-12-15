import { Injectable } from '@nestjs/common';
import { conflict, notFound } from '../../common/utils/errors.util';
import { ACTIVE_RECORD_FILTER, BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { QrCodesService } from '../qr-codes/qr-codes.service';
import { generateQrToken } from '../qr-codes/qr-token.util';
import { TableQr } from '../qr-codes/qr-codes.types';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { CreateTablesDto, UpdateTableDto } from './dto/tables.dto';

const nameKey = (name: string) => name.toLowerCase();

@Injectable()
export class TablesService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly qrCodes: QrCodesService,
    private readonly subscriptions: SubscriptionsService,
    private readonly audit: AuditService,
  ) {
    super(prisma);
  }

  async create(restaurantId: string, userId: string, dto: CreateTablesDto): Promise<TableQr[]> {
    const existing = await this.activeTables(restaurantId);
    const taken = new Set(existing.map((table) => nameKey(table.name)));
    for (const name of dto.names) {
      if (taken.has(nameKey(name))) throw conflict(`There is already a table called "${name}"`);
      taken.add(nameKey(name));
    }
    await this.subscriptions.assertLimit(
      restaurantId,
      'maxTables',
      existing.length + dto.names.length,
    );

    const nextOrder = Math.max(-1, ...existing.map((table) => table.sortOrder)) + 1;
    const ids = await this.prisma.$transaction(
      dto.names.map((name, index) =>
        this.prisma.restaurantTable.create({
          data: {
            restaurantId,
            name,
            capacity: dto.capacity ?? null,
            sortOrder: nextOrder + index,
            qrCodes: { create: { restaurantId, token: generateQrToken() } },
          },
          select: { id: true },
        }),
      ),
    );
    await this.audit.record({
      restaurantId,
      userId,
      action: 'tables.created',
      entityType: 'table',
      newValue: { names: dto.names },
    });

    const created = new Set(ids.map(({ id }) => id));
    return (await this.qrCodes.listTables(restaurantId)).filter(({ tableId }) =>
      created.has(tableId),
    );
  }

  async update(restaurantId: string, tableId: string, dto: UpdateTableDto): Promise<TableQr> {
    if (dto.name) {
      const name = nameKey(dto.name);
      const clash = (await this.activeTables(restaurantId)).some(
        (table) => table.id !== tableId && nameKey(table.name) === name,
      );
      if (clash) throw conflict(`There is already a table called "${dto.name}"`);
    }
    const { count } = await this.prisma.restaurantTable.updateMany({
      where: this.buildTenantWhere(restaurantId, { id: tableId, ...ACTIVE_RECORD_FILTER }),
      data: { name: dto.name, capacity: dto.capacity, isActive: dto.isActive },
    });
    if (count === 0) throw notFound('Table');
    return this.qrCodes.getTableQr(restaurantId, tableId);
  }

  /** Soft delete: past orders still point at the table. Its printed QR stops working. */
  async remove(restaurantId: string, tableId: string, userId: string): Promise<void> {
    const where = this.buildTenantWhere(restaurantId, { id: tableId, ...ACTIVE_RECORD_FILTER });
    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const { count } = await tx.restaurantTable.updateMany({ where, data: { deletedAt: now } });
      if (count === 0) throw notFound('Table');
      await tx.qrCode.updateMany({
        where: { restaurantId, tableId, isActive: true },
        data: { isActive: false, revokedAt: now },
      });
    });
    await this.audit.record({
      restaurantId,
      userId,
      action: 'table.deleted',
      entityType: 'table',
      entityId: tableId,
    });
  }

  private activeTables(restaurantId: string) {
    return this.prisma.restaurantTable.findMany({
      where: this.buildTenantWhere(restaurantId, { ...ACTIVE_RECORD_FILTER }),
      select: { id: true, name: true, sortOrder: true },
    });
  }
}

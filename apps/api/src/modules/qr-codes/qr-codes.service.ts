import {
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as QRCode from 'qrcode';
import { ErrorCode } from '../../common/constants/error-codes';
import { licenceState } from '../../common/utils/licence.util';
import { AuditService } from '../audit/audit.service';
import { QrCodesRepository, TableWithActiveQr } from './qr-codes.repository';
import { QrImageFormat, ResolvedQr, TableQr } from './qr-codes.types';
import { generateQrToken, isQrTokenShaped } from './qr-token.util';

@Injectable()
export class QrCodesService {
  private readonly logger = new Logger(QrCodesService.name);

  constructor(
    private readonly repository: QrCodesRepository,
    private readonly auditService: AuditService,
    private readonly config: ConfigService,
  ) {}

  /** Turns a scanned token into a trusted restaurant + table, or a specific error. */
  async resolve(token: string): Promise<ResolvedQr> {
    const qr = isQrTokenShaped(token) ? await this.repository.findByToken(token) : null;
    if (!qr) {
      throw new NotFoundException({
        code: ErrorCode.QR_INVALID,
        message: 'This QR code is not recognised',
      });
    }

    const { restaurant, table } = qr;
    if (table.restaurantId !== qr.restaurantId) {
      this.logger.error({ qrCodeId: qr.id }, 'QR code and table belong to different restaurants');
      throw new NotFoundException({
        code: ErrorCode.QR_INVALID,
        message: 'This QR code is not recognised',
      });
    }
    if (!qr.isActive || qr.revokedAt) {
      throw new GoneException({
        code: ErrorCode.QR_REVOKED,
        message: 'This QR code has been replaced',
      });
    }
    if (!table.isActive || table.deletedAt) {
      throw new NotFoundException({
        code: ErrorCode.TABLE_INACTIVE,
        message: 'This table is not in service',
      });
    }
    if (!table.qrEnabled) {
      throw new ServiceUnavailableException({
        code: ErrorCode.QR_OFF,
        message: 'Ordering from this QR code is switched off. Please ask a member of staff.',
      });
    }
    if (licenceState(restaurant, restaurant.subscriptions[0]) !== 'ok') {
      throw new ServiceUnavailableException({
        code: ErrorCode.RESTAURANT_INACTIVE,
        message: 'This restaurant is not available right now',
      });
    }

    return {
      restaurantId: restaurant.id,
      tableId: table.id,
      qrCodeId: qr.id,
      currency: restaurant.currency,
      context: {
        restaurant: {
          name: restaurant.name,
          slug: restaurant.slug,
          description: restaurant.description,
          logoUrl: restaurant.logoUrl,
          primaryColor: restaurant.settings?.primaryColor ?? null,
        },
        table: { name: table.name },
        ordering: {
          enabled: restaurant.settings?.allowGuestOrdering ?? false,
          requirePhone: restaurant.settings?.requirePhoneForOrder ?? false,
          loyalty: Boolean(
            restaurant.loyaltyConfig?.isEnabled && restaurant.subscriptions[0]?.plan.loyaltyEnabled,
          ),
        },
      },
    };
  }

  async listTables(restaurantId: string): Promise<TableQr[]> {
    return (await this.repository.findTables(restaurantId)).map((table) => this.toTableQr(table));
  }

  async getTableQr(restaurantId: string, tableId: string): Promise<TableQr> {
    const table = await this.repository.findTable(restaurantId, tableId);
    if (!table) throw this.tableNotFound();
    return this.toTableQr(table);
  }

  /** Turns the codes of some or all tables off or on. The printed codes stay the same. */
  async setEnabled(
    restaurantId: string,
    userId: string,
    enabled: boolean,
    tableIds?: string[],
  ): Promise<TableQr[]> {
    const changed = await this.repository.setQrEnabled(restaurantId, enabled, tableIds);
    if (changed.length > 0) {
      await this.auditService.record({
        restaurantId,
        userId,
        action: enabled ? 'qr.turned_on' : 'qr.turned_off',
        newValue: { tables: changed },
      });
    }
    return this.listTables(restaurantId);
  }

  /** Issues a new QR and kills the old one, so a lost or copied card stops working. */
  async regenerate(restaurantId: string, tableId: string, userId: string): Promise<TableQr> {
    const replaced = await this.repository.replaceActiveQr(
      restaurantId,
      tableId,
      generateQrToken(),
    );
    if (!replaced) throw this.tableNotFound();
    await this.auditService.logQrChange('qr.regenerated', { restaurantId, userId, tableId });
    return this.getTableQr(restaurantId, tableId);
  }

  async revoke(restaurantId: string, tableId: string, userId: string): Promise<TableQr> {
    if (!(await this.repository.replaceActiveQr(restaurantId, tableId, null))) {
      throw this.tableNotFound();
    }
    await this.auditService.logQrChange('qr.revoked', { restaurantId, userId, tableId });
    return this.getTableQr(restaurantId, tableId);
  }

  async renderImage(
    restaurantId: string,
    tableId: string,
    format: QrImageFormat,
  ): Promise<{ body: Buffer; contentType: string; filename: string }> {
    const { qr, tableName } = await this.getTableQr(restaurantId, tableId);
    if (!qr) {
      throw new ConflictException({
        code: ErrorCode.QR_REVOKED,
        message: 'This table has no active QR code. Generate one first.',
      });
    }

    const filename = `qr-${tableName.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.${format}`;
    // Level Q survives ~25% damage (stains, scratches); margin 4 is the spec's quiet zone.
    const options = { errorCorrectionLevel: 'Q', margin: 4 } as const;
    if (format === 'svg') {
      const svg = await QRCode.toString(qr.url, { ...options, type: 'svg' });
      return { body: Buffer.from(svg), contentType: 'image/svg+xml', filename };
    }
    const png = await QRCode.toBuffer(qr.url, { ...options, width: 1200 });
    return { body: png, contentType: 'image/png', filename };
  }

  private toTableQr(table: TableWithActiveQr): TableQr {
    const qr = table.qrCodes[0];
    return {
      tableId: table.id,
      tableName: table.name,
      capacity: table.capacity,
      isActive: table.isActive,
      qrEnabled: table.qrEnabled,
      qr: qr ? { token: qr.token, url: this.buildUrl(qr.token), generatedAt: qr.generatedAt } : null,
    };
  }

  private buildUrl(token: string): string {
    const base = this.config.getOrThrow<string>('app.customerAppUrl').replace(/\/+$/, '');
    return `${base}/q/${token}`;
  }

  private tableNotFound(): NotFoundException {
    return new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Table not found' });
  }
}

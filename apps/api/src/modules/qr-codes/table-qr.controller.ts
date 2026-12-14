import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { QrDownloadDto } from './dto/qr-download.dto';
import { QrCodesService } from './qr-codes.service';
import { TableQr } from './qr-codes.types';

interface FileReply {
  header(name: string, value: string): FileReply;
  send(body: Buffer): unknown;
}

/** Restaurant-side QR management. Staff can view and print; only owners can replace. */
@Controller('restaurants/me/tables')
@UseGuards(JwtAuthGuard, RolesGuard, TenantGuard)
@Roles(UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF)
export class TableQrController {
  constructor(private readonly qrCodesService: QrCodesService) {}

  @Get()
  list(@CurrentTenant() restaurantId: string): Promise<TableQr[]> {
    return this.qrCodesService.listTables(restaurantId);
  }

  @Get(':tableId/qr')
  get(
    @CurrentTenant() restaurantId: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ): Promise<TableQr> {
    return this.qrCodesService.getTableQr(restaurantId, tableId);
  }

  @Post(':tableId/regenerate-qr')
  @HttpCode(200)
  @Roles(UserRole.RESTAURANT_OWNER)
  regenerate(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ): Promise<TableQr> {
    return this.qrCodesService.regenerate(restaurantId, tableId, user.sub);
  }

  @Post(':tableId/revoke-qr')
  @HttpCode(200)
  @Roles(UserRole.RESTAURANT_OWNER)
  revoke(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ): Promise<TableQr> {
    return this.qrCodesService.revoke(restaurantId, tableId, user.sub);
  }

  @Get(':tableId/qr-download')
  async download(
    @CurrentTenant() restaurantId: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @Query() query: QrDownloadDto,
    @Res() reply: FileReply,
  ): Promise<void> {
    const image = await this.qrCodesService.renderImage(restaurantId, tableId, query.format);
    reply
      .header('Content-Type', image.contentType)
      .header('Content-Disposition', `attachment; filename="${image.filename}"`)
      .header('Cache-Control', 'no-store')
      .send(image.body);
  }
}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { OwnerOnly, RestaurantAccess } from '../../common/decorators/restaurant-access.decorator';
import { QrDownloadDto } from './dto/qr-download.dto';
import { QrSwitchDto } from './dto/qr-switch.dto';
import { QrCodesService } from './qr-codes.service';
import { TableQr } from './qr-codes.types';

interface FileReply {
  header(name: string, value: string): FileReply;
  send(body: Buffer): unknown;
}

/** Restaurant-side QR management. Staff can view, print and switch codes off; only owners can replace. */
@Controller('restaurants/me/tables')
@RestaurantAccess()
export class TableQrController {
  constructor(private readonly qrCodesService: QrCodesService) {}

  @Get()
  list(@CurrentTenant() restaurantId: string): Promise<TableQr[]> {
    return this.qrCodesService.listTables(restaurantId);
  }

  @Put('qr-enabled')
  setEnabled(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: QrSwitchDto,
  ): Promise<TableQr[]> {
    return this.qrCodesService.setEnabled(restaurantId, user.sub, dto.enabled, dto.tableIds);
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
  @OwnerOnly()
  regenerate(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ): Promise<TableQr> {
    return this.qrCodesService.regenerate(restaurantId, tableId, user.sub);
  }

  @Post(':tableId/revoke-qr')
  @HttpCode(200)
  @OwnerOnly()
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

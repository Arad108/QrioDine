import { Controller, Get, Header, Param, UseGuards } from '@nestjs/common';
import {
  PublicRateLimit,
  PublicRateLimitGuard,
} from '../../common/rate-limit/public-rate-limit.guard';
import { MenuService } from '../menu/menu.service';
import { PublicMenu } from '../menu/menu.types';
import { PublicQrContext } from './qr-codes.types';
import { QrCodesService } from './qr-codes.service';

/** Unauthenticated guest endpoints. The token is the only tenant input accepted. */
@Controller('public/qr')
@UseGuards(PublicRateLimitGuard)
export class PublicQrController {
  constructor(
    private readonly qrCodesService: QrCodesService,
    private readonly menuService: MenuService,
  ) {}

  @Get(':token')
  @PublicRateLimit('qr', 60)
  @Header('Cache-Control', 'no-store')
  async resolve(@Param('token') token: string): Promise<PublicQrContext> {
    return (await this.qrCodesService.resolve(token)).context;
  }

  @Get(':token/menu')
  @PublicRateLimit('menu', 120)
  @Header('Cache-Control', 'no-store')
  async menu(@Param('token') token: string): Promise<PublicMenu> {
    const { restaurantId, currency } = await this.qrCodesService.resolve(token);
    return this.menuService.getPublicMenu(restaurantId, currency);
  }
}

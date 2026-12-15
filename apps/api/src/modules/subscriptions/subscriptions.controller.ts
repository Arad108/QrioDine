import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { OwnerAccess } from '../../common/decorators/restaurant-access.decorator';
import { SubscriptionsService } from './subscriptions.service';

class RedeemKeyDto {
  @IsString()
  @MinLength(10)
  @MaxLength(60)
  key!: string;
}

@Controller('restaurants/me/subscription')
@OwnerAccess()
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  current(@CurrentTenant() restaurantId: string) {
    return this.subscriptions.current(restaurantId);
  }

  @Post('redeem-key')
  @HttpCode(200)
  redeem(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: RedeemKeyDto,
  ) {
    return this.subscriptions.redeemKey(restaurantId, user.sub, dto.key);
  }
}

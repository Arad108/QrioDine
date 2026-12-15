import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { OwnerOnly, RestaurantAccess } from '../../common/decorators/restaurant-access.decorator';
import {
  AdjustPointsDto,
  CustomerSearchDto,
  LoyaltyConfigDto,
  SaveRewardDto,
} from './loyalty.dto';
import { LoyaltyService } from './loyalty.service';

/** Staff can see the rewards, because they redeem them on orders. */
@Controller('restaurants/me')
@RestaurantAccess()
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get('loyalty')
  overview(@CurrentTenant() restaurantId: string) {
    return this.loyalty.overview(restaurantId);
  }

  @Put('loyalty/config')
  @OwnerOnly()
  saveConfig(@CurrentTenant() restaurantId: string, @Body() dto: LoyaltyConfigDto) {
    return this.loyalty.saveConfig(restaurantId, dto);
  }

  @Post('loyalty/rewards')
  @OwnerOnly()
  createReward(@CurrentTenant() restaurantId: string, @Body() dto: SaveRewardDto) {
    return this.loyalty.saveReward(restaurantId, null, dto);
  }

  @Put('loyalty/rewards/:rewardId')
  @OwnerOnly()
  updateReward(
    @CurrentTenant() restaurantId: string,
    @Param('rewardId', ParseUUIDPipe) rewardId: string,
    @Body() dto: SaveRewardDto,
  ) {
    return this.loyalty.saveReward(restaurantId, rewardId, dto);
  }

  @Delete('loyalty/rewards/:rewardId')
  @HttpCode(204)
  @OwnerOnly()
  deleteReward(
    @CurrentTenant() restaurantId: string,
    @Param('rewardId', ParseUUIDPipe) rewardId: string,
  ) {
    return this.loyalty.deleteReward(restaurantId, rewardId);
  }

  @Get('customers')
  @OwnerOnly()
  customers(@CurrentTenant() restaurantId: string, @Query() query: CustomerSearchDto) {
    return this.loyalty.customers(restaurantId, query.search);
  }

  @Get('customers/:customerId/points')
  @OwnerOnly()
  history(
    @CurrentTenant() restaurantId: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.loyalty.history(restaurantId, customerId);
  }

  @Post('customers/:customerId/points')
  @HttpCode(204)
  @OwnerOnly()
  adjust(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: AdjustPointsDto,
  ) {
    return this.loyalty.adjust(restaurantId, customerId, user.sub, dto);
  }
}

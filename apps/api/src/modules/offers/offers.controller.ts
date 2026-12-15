import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { OwnerAccess } from '../../common/decorators/restaurant-access.decorator';
import { SaveOfferDto } from './offers.dto';
import { OffersService } from './offers.service';

@Controller('restaurants/me/offers')
@OwnerAccess()
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Get()
  list(@CurrentTenant() restaurantId: string) {
    return this.offers.list(restaurantId);
  }

  @Post()
  create(@CurrentTenant() restaurantId: string, @Body() dto: SaveOfferDto) {
    return this.offers.save(restaurantId, null, dto);
  }

  @Put(':offerId')
  update(
    @CurrentTenant() restaurantId: string,
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() dto: SaveOfferDto,
  ) {
    return this.offers.save(restaurantId, offerId, dto);
  }

  @Delete(':offerId')
  @HttpCode(204)
  remove(
    @CurrentTenant() restaurantId: string,
    @Param('offerId', ParseUUIDPipe) offerId: string,
  ) {
    return this.offers.remove(restaurantId, offerId);
  }
}

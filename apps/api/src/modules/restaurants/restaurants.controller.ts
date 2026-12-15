import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { OwnerOnly, RestaurantAccess } from '../../common/decorators/restaurant-access.decorator';
import { UpdateRestaurantDto, UpdateSettingsDto } from './dto/restaurant.dto';
import { RestaurantsService } from './restaurants.service';

@Controller('restaurants/me')
@RestaurantAccess()
export class RestaurantsController {
  constructor(private readonly restaurants: RestaurantsService) {}

  @Get()
  get(@CurrentTenant() restaurantId: string) {
    return this.restaurants.get(restaurantId);
  }

  @Patch()
  @OwnerOnly()
  update(@CurrentTenant() restaurantId: string, @Body() dto: UpdateRestaurantDto) {
    return this.restaurants.update(restaurantId, dto);
  }

  @Patch('settings')
  @OwnerOnly()
  updateSettings(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateSettingsDto,
  ) {
    return this.restaurants.updateSettings(restaurantId, user.sub, dto);
  }
}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { RestaurantStaffRole } from '@prisma/client';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { OwnerAccess } from '../../common/decorators/restaurant-access.decorator';
import { NewAccountDto, SetActiveDto } from './staff.dto';
import { StaffService } from './staff.service';

const { STAFF } = RestaurantStaffRole;

/** Owners manage staff here. Owner accounts themselves are managed by the platform admin. */
@Controller('restaurants/me/staff')
@OwnerAccess()
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@CurrentTenant() restaurantId: string) {
    return this.staff.list(restaurantId);
  }

  @Post()
  add(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: NewAccountDto,
  ) {
    return this.staff.add(restaurantId, user.sub, STAFF, dto);
  }

  @Patch(':userId')
  @HttpCode(204)
  setActive(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetActiveDto,
  ) {
    return this.staff.setActive(restaurantId, user.sub, userId, dto.isActive, [STAFF]);
  }

  @Post(':userId/reset-password')
  @HttpCode(200)
  resetPassword(
    @CurrentTenant() restaurantId: string,
    @CurrentUser() user: JwtPayload,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.staff.resetPassword(restaurantId, user.sub, userId, [STAFF]);
  }
}

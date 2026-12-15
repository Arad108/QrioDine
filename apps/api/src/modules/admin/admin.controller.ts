import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { RestaurantStaffRole } from '@prisma/client';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { PlatformAccess } from '../../common/decorators/restaurant-access.decorator';
import { NewAccountDto, SetActiveDto } from '../staff/staff.dto';
import { StaffService } from '../staff/staff.service';
import {
  ActivityDto,
  AdminUpdateRestaurantDto,
  CreateAccessKeyDto,
  CreateRestaurantDto,
  SavePlanDto,
  SearchDto,
  UpdateSubscriptionDto,
} from './admin.dto';
import { QrSwitchDto } from '../qr-codes/dto/qr-switch.dto';
import { QrCodesService } from '../qr-codes/qr-codes.service';
import { AdminService } from './admin.service';

const { OWNER, STAFF } = RestaurantStaffRole;

@Controller('admin')
@PlatformAccess()
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly staff: StaffService,
    private readonly qrCodes: QrCodesService,
  ) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('restaurants')
  restaurants(@Query() query: SearchDto) {
    return this.admin.restaurants(query.search);
  }

  @Post('restaurants')
  createRestaurant(@CurrentUser() user: JwtPayload, @Body() dto: CreateRestaurantDto) {
    return this.admin.createRestaurant(user.sub, dto);
  }

  @Get('restaurants/:id')
  restaurant(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.restaurant(id);
  }

  @Patch('restaurants/:id')
  updateRestaurant(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateRestaurantDto,
  ) {
    return this.admin.updateRestaurant(user.sub, id, dto);
  }

  @Patch('restaurants/:id/subscription')
  updateSubscription(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubscriptionDto,
  ) {
    return this.admin.updateSubscription(user.sub, id, dto);
  }

  @Post('restaurants/:id/owners')
  async addOwner(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NewAccountDto,
  ) {
    await this.admin.restaurant(id); // 404 for an unknown restaurant
    return this.staff.add(id, user.sub, OWNER, dto);
  }

  @Post('restaurants/:id/people/:userId/reset-password')
  @HttpCode(200)
  resetPassword(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.staff.resetPassword(id, user.sub, userId, [OWNER, STAFF]);
  }

  @Patch('restaurants/:id/people/:userId')
  @HttpCode(204)
  setPersonActive(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetActiveDto,
  ) {
    return this.staff.setActive(id, user.sub, userId, dto.isActive, [OWNER, STAFF]);
  }

  @Post('restaurants/:id/access-keys')
  createAccessKey(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAccessKeyDto,
  ) {
    return this.admin.createAccessKey(user.sub, id, dto);
  }

  @Get('restaurants/:id/tables')
  tables(@Param('id', ParseUUIDPipe) id: string) {
    return this.qrCodes.listTables(id);
  }

  @Put('restaurants/:id/tables/qr-enabled')
  setQrEnabled(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QrSwitchDto,
  ) {
    return this.qrCodes.setEnabled(id, user.sub, dto.enabled, dto.tableIds);
  }

  @Delete('restaurants/:id/devices/:deviceId')
  @HttpCode(204)
  removeDevice(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.admin.removeDevice(user.sub, id, deviceId);
  }

  @Post('access-keys/:keyId/revoke')
  @HttpCode(204)
  revokeAccessKey(
    @CurrentUser() user: JwtPayload,
    @Param('keyId', ParseUUIDPipe) keyId: string,
  ) {
    return this.admin.revokeAccessKey(user.sub, keyId);
  }

  @Get('plans')
  plans() {
    return this.admin.plans();
  }

  @Post('plans')
  createPlan(@CurrentUser() user: JwtPayload, @Body() dto: SavePlanDto) {
    return this.admin.savePlan(user.sub, null, dto);
  }

  @Put('plans/:planId')
  updatePlan(
    @CurrentUser() user: JwtPayload,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: SavePlanDto,
  ) {
    return this.admin.savePlan(user.sub, planId, dto);
  }

  @Get('activity')
  activity(@Query() query: ActivityDto) {
    return this.admin.activity(query.restaurantId);
  }
}

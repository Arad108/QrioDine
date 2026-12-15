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
} from '@nestjs/common';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { OwnerOnly, RestaurantAccess } from '../../common/decorators/restaurant-access.decorator';
import {
  AvailabilityDto,
  CreateCategoryDto,
  CreateItemDto,
  ReorderDto,
  UpdateCategoryDto,
  UpdateItemDto,
} from './dto/menu.dto';
import { MenuAdminService } from './menu-admin.service';

/** Owners edit the menu; staff can read it and mark dishes sold out. */
@Controller('restaurants/me/menu')
@RestaurantAccess()
export class MenuController {
  constructor(private readonly menu: MenuAdminService) {}

  @Get()
  get(@CurrentTenant() restaurantId: string) {
    return this.menu.getMenu(restaurantId);
  }

  @Post('categories')
  @OwnerOnly()
  createCategory(@CurrentTenant() restaurantId: string, @Body() dto: CreateCategoryDto) {
    return this.menu.createCategory(restaurantId, dto);
  }

  @Put('categories/order')
  @HttpCode(204)
  @OwnerOnly()
  reorderCategories(@CurrentTenant() restaurantId: string, @Body() dto: ReorderDto) {
    return this.menu.reorderCategories(restaurantId, dto.ids);
  }

  @Patch('categories/:categoryId')
  @OwnerOnly()
  updateCategory(
    @CurrentTenant() restaurantId: string,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.menu.updateCategory(restaurantId, categoryId, dto);
  }

  @Delete('categories/:categoryId')
  @HttpCode(204)
  @OwnerOnly()
  deleteCategory(
    @CurrentTenant() restaurantId: string,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
  ) {
    return this.menu.deleteCategory(restaurantId, categoryId);
  }

  @Post('items')
  @OwnerOnly()
  createItem(@CurrentTenant() restaurantId: string, @Body() dto: CreateItemDto) {
    return this.menu.createItem(restaurantId, dto);
  }

  @Put('items/order')
  @HttpCode(204)
  @OwnerOnly()
  reorderItems(@CurrentTenant() restaurantId: string, @Body() dto: ReorderDto) {
    return this.menu.reorderItems(restaurantId, dto.ids);
  }

  @Patch('items/:itemId')
  @OwnerOnly()
  updateItem(
    @CurrentTenant() restaurantId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateItemDto,
  ) {
    return this.menu.updateItem(restaurantId, itemId, dto);
  }

  @Patch('items/:itemId/availability')
  setAvailability(
    @CurrentTenant() restaurantId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: AvailabilityDto,
  ) {
    return this.menu.setAvailability(restaurantId, itemId, dto.isAvailable);
  }

  @Delete('items/:itemId')
  @HttpCode(204)
  @OwnerOnly()
  deleteItem(
    @CurrentTenant() restaurantId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.menu.deleteItem(restaurantId, itemId);
  }
}

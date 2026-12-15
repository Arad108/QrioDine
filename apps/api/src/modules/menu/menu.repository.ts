import { Injectable } from '@nestjs/common';
import { MenuCategory, RestaurantSettings } from '@prisma/client';
import { ACTIVE_RECORD_FILTER, BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { ITEM_OPTIONS, MenuItemWithOptions } from './menu-options';

@Injectable()
export class MenuRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findActiveCategories(restaurantId: string): Promise<MenuCategory[]> {
    return (await this.scopedFindMany('menuCategory', restaurantId, {
      where: { isActive: true, ...ACTIVE_RECORD_FILTER },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    })) as MenuCategory[];
  }

  async findActiveItems(restaurantId: string): Promise<MenuItemWithOptions[]> {
    return (await this.scopedFindMany('menuItem', restaurantId, {
      where: { isActive: true, ...ACTIVE_RECORD_FILTER },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: ITEM_OPTIONS,
    })) as MenuItemWithOptions[];
  }

  async findSettings(restaurantId: string): Promise<RestaurantSettings | null> {
    return (await this.scopedFindFirst(
      'restaurantSettings',
      restaurantId,
    )) as RestaurantSettings | null;
  }
}

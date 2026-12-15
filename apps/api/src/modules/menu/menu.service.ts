import { Injectable } from '@nestjs/common';
import { toOptionGroups } from './menu-options';
import { MenuRepository } from './menu.repository';
import { PublicMenu } from './menu.types';

@Injectable()
export class MenuService {
  constructor(private readonly menuRepository: MenuRepository) {}

  /** Guest-facing menu. `restaurantId` must come from a resolved QR token, never the client. */
  async getPublicMenu(restaurantId: string, currency: string): Promise<PublicMenu> {
    const [categories, items, settings] = await Promise.all([
      this.menuRepository.findActiveCategories(restaurantId),
      this.menuRepository.findActiveItems(restaurantId),
      this.menuRepository.findSettings(restaurantId),
    ]);
    const showUnavailable = settings?.showUnavailableItems ?? true;
    const showImages = settings?.showItemImages ?? true;

    return {
      currency,
      categories: categories
        .map((category) => ({
          id: category.id,
          name: category.name,
          description: category.description,
          items: items
            .filter((item) => item.categoryId === category.id)
            .filter((item) => showUnavailable || item.isAvailable)
            .map((item) => ({
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.basePrice.toFixed(2),
              imageUrl: showImages ? item.imageUrl : null,
              dietaryType: item.dietaryType,
              isAvailable: item.isAvailable,
              isSpecial: item.isSpecial,
              featuredWeight: item.featuredWeight,
              ...toOptionGroups(item),
            })),
        }))
        .filter((category) => category.items.length > 0),
    };
  }
}

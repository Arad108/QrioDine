import { DietaryType } from '@prisma/client';
import { OptionGroup } from './menu-options';

export interface PublicMenuItem {
  id: string;
  name: string;
  description: string | null;
  /** Decimal string, e.g. "320.00" — never a float. */
  price: string;
  imageUrl: string | null;
  /** Null when the restaurant has not specified it. */
  dietaryType: DietaryType | null;
  isAvailable: boolean;
  isSpecial: boolean;
  featuredWeight: number;
  /** Choices that change the dish, e.g. Half / Full. */
  variantGroups: OptionGroup[];
  /** Extras added to the dish. */
  addonGroups: OptionGroup[];
}

export interface PublicMenuCategory {
  id: string;
  name: string;
  description: string | null;
  items: PublicMenuItem[];
}

export interface PublicMenu {
  currency: string;
  categories: PublicMenuCategory[];
}

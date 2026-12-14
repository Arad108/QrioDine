import { DietaryType } from '@prisma/client';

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

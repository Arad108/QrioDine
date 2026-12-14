import { DietaryType } from '@prisma/client';

export type ImportImage = { bytes: number; hash: string } | { error: string };

export interface ImportItem {
  category: string;
  categoryOrder: number;
  name: string;
  description: string | null;
  price: string;
  isAvailable: boolean;
  dietaryType: DietaryType | null;
  image: { file: string; hash: string } | null;
  featuredWeight: number;
  sourceRef: string;
}

export interface ImportRestaurant {
  name: string;
  slug: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  description: string | null;
  tables: string[];
}

export interface ImportResult {
  data: { restaurant: ImportRestaurant; items: ImportItem[] };
  errors: string[];
  warnings: string[];
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const FIELDS = [
  'category', 'category_order', 'name', 'description', 'price_inr', 'available',
  'dietary_type', 'image_file', 'featured_weight', 'allergens', 'source_ref',
];
const YES = ['yes', 'true', '1'];
const NO = ['no', 'false', '0'];

const text = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value).trim();
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Checks owner-supplied data. Missing optional values stay null and produce a warning;
 * nothing is ever guessed. Any error means nothing is imported.
 */
export function validateImport(
  rawRestaurant: unknown,
  rawItems: unknown,
  readImage: (file: string) => ImportImage,
): ImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const source = isRecord(rawRestaurant) ? rawRestaurant : {};
  const restaurant: ImportRestaurant = {
    name: text(source.name),
    slug: text(source.slug),
    city: text(source.city) || null,
    address: text(source.address) || null,
    phone: text(source.phone) || null,
    description: text(source.description) || null,
    tables: Array.isArray(source.tables) ? source.tables.map(text).filter(Boolean) : [],
  };
  if (!restaurant.name || restaurant.name.length > 255) errors.push('restaurant.name is required (max 255)');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(restaurant.slug) || restaurant.slug.length > 100) {
    errors.push('restaurant.slug must look like "my-restaurant"');
  }
  if (restaurant.tables.length === 0) errors.push('restaurant.tables needs at least one table name');
  if (new Set(restaurant.tables).size !== restaurant.tables.length) errors.push('restaurant.tables has duplicates');
  if (restaurant.tables.some((name) => name.length > 50)) errors.push('table names may be at most 50 characters');
  if (text(source.branch)) {
    warnings.push(`restaurant.branch "${text(source.branch)}" is not stored: the database has no branches yet`);
  }

  const rows = Array.isArray(rawItems) ? rawItems : [];
  if (rows.length === 0) errors.push('the menu has no dishes');

  const items: ImportItem[] = [];
  const seen = new Set<string>();
  const categoryOrders = new Map<string, number>();

  rows.forEach((raw: unknown, index) => {
    const row = isRecord(raw) ? raw : {};
    const name = text(row.name);
    const where = `dish ${index + 1}${name ? ` (${name})` : ''}`;
    const fail = (message: string) => errors.push(`${where}: ${message}`);
    const warn = (message: string) => warnings.push(`${where}: ${message}`);

    for (const key of Object.keys(row)) if (!FIELDS.includes(key)) fail(`unknown column "${key}"`);

    const category = text(row.category);
    if (!category || category.length > 100) fail('category is required (max 100)');
    if (!name || name.length > 255) fail('name is required (max 255)');
    const key = `${category.toLowerCase()}|${name.toLowerCase()}`;
    if (seen.has(key)) fail('duplicate dish in this category');
    seen.add(key);

    const price = text(row.price_inr);
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(price) || Number(price) <= 0) {
      fail(`price_inr "${price}" must be a positive number such as 120 or 120.50`);
    }

    const available = text(row.available).toLowerCase();
    if (![...YES, ...NO].includes(available)) fail('available must be yes or no');

    const dietary = text(row.dietary_type).toLowerCase();
    const dietaryType = Object.values(DietaryType).find((type) => type === dietary) ?? null;
    if (!dietary) warn('dietary_type not supplied; guests will see no veg/non-veg mark');
    else if (!dietaryType) fail(`dietary_type "${dietary}" must be veg, non_veg, vegan, egg or empty`);

    const order = text(row.category_order);
    if (order && !/^\d{1,4}$/.test(order)) fail('category_order must be a whole number');
    const knownOrder = categoryOrders.get(category);
    if (knownOrder === undefined) categoryOrders.set(category, order ? Number(order) : categoryOrders.size + 1);
    else if (order && Number(order) !== knownOrder) fail(`category_order differs from earlier rows of "${category}"`);

    const weight = text(row.featured_weight);
    if (weight && (!/^\d{1,3}$/.test(weight) || Number(weight) > 100)) fail('featured_weight must be 0 to 100');

    const sourceRef = text(row.source_ref);
    if (!sourceRef) fail('source_ref is required (where this dish and price came from)');
    if (text(row.allergens)) warn('allergens are not stored yet; add them to the description if guests need them');

    let image: ImportItem['image'] = null;
    const file = text(row.image_file);
    if (!file) warn('no image; it cannot appear in the QR animation');
    else if (!/\.(jpe?g|png|webp)$/i.test(file)) fail('image_file must be .jpg, .png or .webp');
    else {
      const read = readImage(file);
      if ('error' in read) fail(`image_file "${file}": ${read.error}`);
      else if (read.bytes > MAX_IMAGE_BYTES) fail(`image_file "${file}" is over 5 MB`);
      else image = { file, hash: read.hash };
    }

    items.push({
      category,
      categoryOrder: categoryOrders.get(category) ?? 0,
      name,
      description: text(row.description) || null,
      price,
      isAvailable: YES.includes(available),
      dietaryType,
      image,
      featuredWeight: weight ? Number(weight) : 1,
      sourceRef,
    });
  });

  return { data: { restaurant, items }, errors, warnings };
}

export type FoodImageId =
  | 'butter-chicken'
  | 'paneer-tikka'
  | 'dal-makhani'
  | 'lime-soda'
  | 'garlic-naan'
  | 'table-qr-scene';

export const FOOD_IMAGES: Record<
  FoodImageId,
  { src: string; alt: string; label: string }
> = {
  'butter-chicken': {
    src: '/images/food/butter-chicken.png',
    alt: 'Butter chicken curry',
    label: 'Butter Chicken',
  },
  'paneer-tikka': {
    src: '/images/food/paneer-tikka.png',
    alt: 'Paneer tikka skewers',
    label: 'Paneer Tikka',
  },
  'dal-makhani': {
    src: '/images/food/dal-makhani.png',
    alt: 'Dal makhani',
    label: 'Dal Makhani',
  },
  'lime-soda': {
    src: '/images/food/lime-soda.png',
    alt: 'Fresh lime soda',
    label: 'Fresh Lime Soda',
  },
  'garlic-naan': {
    src: '/images/food/garlic-naan.png',
    alt: 'Garlic naan',
    label: 'Garlic Naan',
  },
  'table-qr-scene': {
    src: '/images/food/table-qr-scene.png',
    alt: 'Restaurant table with QR code',
    label: 'Table QR',
  },
};

export function foodImageByLabel(label: string): FoodImageId | undefined {
  const entry = Object.entries(FOOD_IMAGES).find(
    ([, meta]) => meta.label.toLowerCase() === label.toLowerCase(),
  );
  return entry ? (entry[0] as FoodImageId) : undefined;
}

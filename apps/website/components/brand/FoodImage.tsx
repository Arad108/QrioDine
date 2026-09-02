import Image from 'next/image';
import type { FoodImageId } from '@/lib/food-assets';
import { FOOD_IMAGES } from '@/lib/food-assets';

type FoodImageProps = {
  id: FoodImageId;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'hero';
  className?: string;
  priority?: boolean;
};

const SIZE_CLASS: Record<FoodImageProps['size'] & string, string> = {
  xs: 'food-image--xs',
  sm: 'food-image--sm',
  md: 'food-image--md',
  lg: 'food-image--lg',
  hero: 'food-image--hero',
};

export function FoodImage({ id, size = 'sm', className = '', priority = false }: FoodImageProps) {
  const meta = FOOD_IMAGES[id];
  const sizeClass = SIZE_CLASS[size] ?? SIZE_CLASS.sm;

  return (
    <span
      className={`food-image ${sizeClass} shrink-0 overflow-hidden rounded-md border border-[var(--color-qrio-teal)]/20 bg-[var(--color-deep-navy)] ${className}`}
    >
      <Image
        src={meta.src}
        alt={meta.alt}
        fill
        sizes={
          size === 'hero'
            ? '(max-width: 640px) 100vw, 320px'
            : size === 'lg'
              ? '96px'
              : size === 'md'
                ? '64px'
                : '40px'
        }
        className="object-cover"
        priority={priority}
      />
    </span>
  );
}

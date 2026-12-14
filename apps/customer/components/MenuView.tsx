'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DietaryType, MenuItem, TableData } from '@/lib/api';
import type { DishAsset } from '@/lib/reveal/dish';

const DIETARY: Record<DietaryType, { label: string; colour: string }> = {
  veg: { label: 'Vegetarian', colour: '#38c98a' },
  vegan: { label: 'Vegan', colour: '#38c98a' },
  egg: { label: 'Contains egg', colour: '#f2b84b' },
  non_veg: { label: 'Non-vegetarian', colour: '#f16b6b' },
};

function formatPrice(price: string, currency: string): string {
  const amount = Number(price);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

interface MenuViewProps {
  data: TableData;
  featured: { item: MenuItem; asset: DishAsset } | null;
  /** Where the reveal left the dish, so it can glide into place. */
  dishFrom: DOMRect | null;
}

export function MenuView({ data, featured, dishFrom }: MenuViewProps) {
  const { context, menu } = data;

  return (
    <main className="mx-auto min-h-dvh max-w-xl pb-16">
      <header className="rise flex items-start justify-between gap-4 px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <h1 className="font-heading text-xl font-semibold leading-tight">{context.restaurant.name}</h1>
        <p className="shrink-0 rounded-full bg-[var(--color-deep-navy)] px-3 py-1 text-sm text-[var(--color-soft-gray)]">
          {context.table.name}
        </p>
      </header>

      {featured && <FeaturedDish {...featured} currency={menu.currency} from={dishFrom} />}

      {menu.categories.length === 0 ? (
        <p className="px-5 pt-16 text-center text-[var(--color-soft-gray)]">
          The menu is being updated. Please ask a member of staff.
        </p>
      ) : (
        <>
          {menu.categories.length > 1 && <CategoryNav categories={menu.categories} />}
          <div className="rise" style={{ animationDelay: '120ms' }}>
            {menu.categories.map((category) => (
              <section key={category.id} id={category.id} className="scroll-mt-16 px-5 pt-7">
                <h2 className="font-heading text-lg font-semibold">{category.name}</h2>
                {category.description && (
                  <p className="mt-1 text-sm text-[var(--color-medium-gray)]">{category.description}</p>
                )}
                <ul className="mt-2 divide-y divide-white/10">
                  {category.items.map((item) => (
                    <MenuRow key={item.id} item={item} currency={menu.currency} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
      <p className="px-5 pt-12 text-center text-sm text-[var(--color-medium-gray)]">
        Ready to order? Please tell a member of staff.
      </p>
    </main>
  );
}

function FeaturedDish({
  item,
  asset,
  currency,
  from,
}: {
  item: MenuItem;
  asset: DishAsset;
  currency: string;
  from: DOMRect | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = asset.cutout.width;
    canvas.height = asset.cutout.height;
    canvas.getContext('2d')?.drawImage(asset.cutout, 0, 0);
    if (!from) return;

    const to = canvas.getBoundingClientRect();
    const x = from.x + from.width / 2 - (to.x + to.width / 2);
    const y = from.y + from.height / 2 - (to.y + to.height / 2);
    const glide = canvas.animate(
      [{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: 'none' }],
      { duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
    return () => glide.cancel();
  }, [asset, from]);

  return (
    <section className="flex items-center gap-4 px-5 pt-4" aria-label="Featured dish">
      <canvas ref={canvasRef} className="relative z-10 h-40 w-40 shrink-0" aria-hidden />
      <div className="rise min-w-0">
        <p className="font-heading text-xl font-semibold leading-snug">{item.name}</p>
        {item.description && (
          <p className="mt-1 line-clamp-2 text-sm text-[var(--color-soft-gray)]">{item.description}</p>
        )}
        <p className="mt-2 font-heading font-medium text-[var(--color-champagne)]">
          {formatPrice(item.price, currency)}
        </p>
      </div>
    </section>
  );
}

function CategoryNav({ categories }: { categories: TableData['menu']['categories'] }) {
  const [active, setActive] = useState(categories[0]?.id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries.find((entry) => entry.isIntersecting);
        if (top) setActive(top.target.id);
      },
      { rootMargin: '-64px 0px -75% 0px' },
    );
    for (const { id } of categories) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [categories]);

  return (
    <nav
      aria-label="Menu categories"
      className="rise sticky top-0 z-20 mt-4 flex gap-1 overflow-x-auto bg-[var(--color-midnight-navy)] px-3 py-1 [scrollbar-width:none]"
    >
      {categories.map(({ id, name }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={active === id ? 'true' : undefined}
          className={`flex h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium ${
            active === id
              ? 'border-[var(--color-qrio-teal)] text-[var(--color-white)]'
              : 'border-transparent text-[var(--color-medium-gray)]'
          }`}
        >
          {name}
        </a>
      ))}
    </nav>
  );
}

function MenuRow({ item, currency }: { item: MenuItem; currency: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  const dietary = item.dietaryType ? DIETARY[item.dietaryType] : null;

  return (
    <li className="flex gap-4 py-4">
      <div className={`min-w-0 flex-1 ${item.isAvailable ? '' : 'opacity-55'}`}>
        <h3 className="flex items-start gap-2 font-medium">
          {dietary && (
            <span
              role="img"
              aria-label={dietary.label}
              title={dietary.label}
              className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border"
              style={{ borderColor: dietary.colour }}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: dietary.colour }} />
            </span>
          )}
          {item.name}
        </h3>
        {item.description && (
          <p className="mt-1 text-sm leading-relaxed text-[var(--color-soft-gray)]">{item.description}</p>
        )}
        <p className="mt-1.5 text-sm font-medium">{formatPrice(item.price, currency)}</p>
        {!item.isAvailable && <p className="mt-1 text-sm">Sold out</p>}
      </div>
      {item.imageUrl && !imageFailed && (
        // Restaurant photos can live on any storage host, so next/image's allowlist does not fit.
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setImageFailed(true)}
          className={`h-20 w-20 shrink-0 rounded-xl object-cover ${item.isAvailable ? '' : 'opacity-45 grayscale'}`}
        />
      )}
    </li>
  );
}

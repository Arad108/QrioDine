'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { DishAsset } from '@/lib/reveal/dish';
import { playMenuEntrance } from './menuEntrance';
import type { OpeningCart, OpeningItem, OpeningMenu, OpeningRestaurant, OpeningResult } from './types';

const DIETARY = {
  veg: { label: 'Vegetarian', colour: '#38c98a' },
  vegan: { label: 'Vegan', colour: '#38c98a' },
  egg: { label: 'Contains egg', colour: '#f2b84b' },
  non_veg: { label: 'Non-vegetarian', colour: '#f16b6b' },
} as const;

function formatPrice(price: string, currency: string): string {
  const amount = Number(price);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

export interface MenuRevealProps {
  restaurant: OpeningRestaurant;
  tableName: string | null;
  menu: OpeningMenu;
  /** The dish the opening ended on. */
  featured: { item: OpeningItem; asset: DishAsset } | null;
  /** How the opening ended. Reduced motion shows the menu at rest. */
  result: OpeningResult;
  cart?: OpeningCart | undefined;
  /** Shown after the last dish. */
  footer?: ReactNode;
}

/** Act 3: the menu itself. Usable from its first frame; the entrance only decorates it. */
export function MenuReveal({ restaurant, tableName, menu, featured, result, cart, footer }: MenuRevealProps) {
  const rootRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || result.outcome === 'reduced-motion') return;
    return playMenuEntrance(root, result);
  }, [result]);

  return (
    <main ref={rootRef} className="mx-auto min-h-dvh max-w-xl overflow-x-clip pb-16">
      <header className="flex items-center gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        {restaurant.logoUrl && <RestaurantLogo src={restaurant.logoUrl} />}
        <h1 className="min-w-0 flex-1 font-heading text-2xl font-semibold leading-tight">
          <span data-fly="name" className="relative z-[15] inline-block">
            {restaurant.name}
          </span>
        </h1>
        {tableName && (
          <p
            data-enter="table"
            className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-sm text-[var(--color-soft-gray)]"
          >
            {tableName}
          </p>
        )}
      </header>

      {featured && <Hero {...featured} currency={menu.currency} cart={cart} />}

      {menu.categories.length === 0 ? (
        <p className="px-5 pt-16 text-center text-[var(--color-soft-gray)]">
          The menu is being updated. Please ask a member of staff.
        </p>
      ) : (
        <>
          {menu.categories.length > 1 && <CategoryNav categories={menu.categories} />}
          {menu.categories.map((category) => (
            <section key={category.id} id={category.id} className="scroll-mt-16 px-4 pt-7">
              <div data-enter="heading" className="px-1">
                <h2 className="font-heading text-lg font-semibold">{category.name}</h2>
                {category.description && (
                  <p className="mt-1 text-sm text-[var(--color-medium-gray)]">{category.description}</p>
                )}
              </div>
              <ul className="mt-3 grid gap-2.5">
                {category.items.map((item) => (
                  <DishCard key={item.id} item={item} currency={menu.currency} cart={cart} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
      {footer && <div className="px-5 pt-12 text-center text-sm text-[var(--color-medium-gray)]">{footer}</div>}
    </main>
  );
}

function RestaurantLogo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      data-enter="logo"
      src={src}
      alt=""
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-xl bg-white/5 object-contain"
    />
  );
}

interface HeroProps {
  item: OpeningItem;
  asset: DishAsset;
  currency: string;
  cart: OpeningCart | undefined;
}

function Hero({ item, asset, currency, cart }: HeroProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Drawn before the first paint, so the dish never blinks at the cut.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = asset.cutout.width;
    canvas.height = asset.cutout.height;
    canvas.getContext('2d')?.drawImage(asset.cutout, 0, 0);
  }, [asset]);

  return (
    <section className="relative mx-4 mt-5 flex min-h-[13.5rem] items-center" aria-label="Featured dish">
      <div
        data-enter="panel"
        className="absolute inset-0 rounded-3xl bg-[radial-gradient(120%_130%_at_85%_45%,#143a4c_0%,#0d2533_45%,#0a1c28_100%)]"
        aria-hidden
      />
      <div className="relative w-[48%] py-5 pl-5">
        <p data-enter="hero" className="font-heading text-xl font-semibold leading-snug [text-wrap:balance]">
          {item.name}
        </p>
        {item.description && (
          <p data-enter="hero" className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--color-soft-gray)]">
            {item.description}
          </p>
        )}
        <p data-enter="hero" className="mt-2 font-heading text-lg font-medium text-[var(--color-champagne)]">
          {formatPrice(item.price, currency)}
        </p>
        {cart && item.isAvailable && (
          <div data-enter="hero" className="mt-3 w-28">
            <AddButton item={item} cart={cart} />
          </div>
        )}
      </div>
      <div data-fly="dish-x" className="pointer-events-none absolute inset-y-0 -right-9 z-20 my-auto aspect-square w-[min(14rem,52vw)] sm:right-1">
        <div data-fly="dish-y" className="h-full w-full">
          <canvas ref={canvasRef} className="h-full w-full" aria-hidden />
        </div>
      </div>
    </section>
  );
}

function CategoryNav({ categories }: { categories: OpeningMenu['categories'] }) {
  const [active, setActive] = useState(categories[0]?.id);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const current = entries.find((entry) => entry.isIntersecting);
        if (current) setActive(current.target.id);
      },
      { rootMargin: '-80px 0px -75% 0px' },
    );
    for (const { id } of categories) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [categories]);

  // Keep the current category in view. Moves only this strip, never the page.
  useEffect(() => {
    const list = listRef.current;
    const chip = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && chip) list.scrollTo({ left: chip.offsetLeft - (list.clientWidth - chip.clientWidth) / 2 });
  }, [active]);

  return (
    <nav aria-label="Menu categories" className="sticky top-0 z-10 mt-4 bg-[var(--color-midnight-navy)] py-2">
      <div
        ref={listRef}
        className="relative flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] motion-safe:scroll-smooth"
      >
        {categories.map(({ id, name }) => (
          <a
            key={id}
            data-enter="chip"
            href={`#${id}`}
            aria-current={active === id ? 'true' : undefined}
            className={`flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors duration-200 ${
              active === id
                ? 'bg-[var(--color-qrio-teal)] text-[var(--color-midnight-navy)]'
                : 'bg-[var(--color-deep-navy)] text-[var(--color-soft-gray)]'
            }`}
          >
            {name}
          </a>
        ))}
      </div>
    </nav>
  );
}

function DishCard({ item, currency, cart }: { item: OpeningItem; currency: string; cart: OpeningCart | undefined }) {
  const [imageFailed, setImageFailed] = useState(false);
  const dietary = item.dietaryType ? DIETARY[item.dietaryType] : null;
  const photo = item.imageUrl && !imageFailed ? item.imageUrl : null;
  const canAdd = cart && item.isAvailable;

  return (
    <li data-enter="card" className="flex items-center gap-3 rounded-2xl bg-[#0b1e2a] p-3 pl-4">
      <div className={`min-w-0 flex-1 ${item.isAvailable ? '' : 'opacity-60'}`}>
        <h3 className="flex items-start gap-2 font-medium leading-snug">
          {dietary && (
            <span
              role="img"
              aria-label={dietary.label}
              title={dietary.label}
              className="mt-[3px] grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border"
              style={{ borderColor: dietary.colour }}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: dietary.colour }} />
            </span>
          )}
          {item.name}
        </h3>
        {item.description && (
          <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-[var(--color-soft-gray)]">{item.description}</p>
        )}
        <p data-enter="price" className="mt-1.5 text-[0.9375rem] font-semibold">
          {formatPrice(item.price, currency)}
        </p>
        {!item.isAvailable && <p className="mt-1 text-sm">Sold out</p>}
      </div>
      {(photo || canAdd) && (
        <div className="w-28 shrink-0">
          {photo && (
            <div className="h-24 overflow-hidden rounded-xl bg-[#102a38]">
              {/* Restaurant photos can live on any storage host, so next/image's allowlist does not fit. */}
              <img
                data-enter="photo"
                src={photo}
                alt=""
                loading="lazy"
                decoding="async"
                onError={() => setImageFailed(true)}
                className={`h-full w-full object-cover ${item.isAvailable ? '' : 'opacity-45 grayscale'}`}
              />
            </div>
          )}
          {canAdd && (
            <div data-enter="add" className={photo ? 'relative mx-2 -mt-3' : ''}>
              <AddButton item={item} cart={cart} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

const CONTROL =
  'h-11 rounded-xl border border-[var(--color-qrio-teal)] bg-[var(--color-midnight-navy)] text-sm font-semibold text-[var(--color-aqua-teal)]';
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-aqua-teal)]';

function AddButton({ item, cart }: { item: OpeningItem; cart: OpeningCart }) {
  const quantity = cart.quantities[item.id] ?? 0;
  if (quantity === 0) {
    return (
      <button
        type="button"
        aria-label={`Add ${item.name}`}
        onClick={() => cart.onChange(item, 1)}
        className={`${CONTROL} ${FOCUS} w-full transition-transform duration-150 active:scale-95`}
      >
        ADD
      </button>
    );
  }
  return (
    <div className={`${CONTROL} flex w-full items-center justify-between`} role="group" aria-label={item.name}>
      <button
        type="button"
        aria-label={`Remove one ${item.name}`}
        onClick={() => cart.onChange(item, quantity - 1)}
        className={`h-full w-1/3 rounded-l-xl text-lg ${FOCUS}`}
      >
        −
      </button>
      <span aria-live="polite">{quantity}</span>
      <button
        type="button"
        aria-label={`Add one more ${item.name}`}
        onClick={() => cart.onChange(item, quantity + 1)}
        className={`h-full w-1/3 rounded-r-xl text-lg ${FOCUS}`}
      >
        +
      </button>
    </div>
  );
}

'use client';

import type { ReactNode } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { QrPattern } from '@/components/brand/QrPattern';
import { FoodImage } from '@/components/brand/FoodImage';
import type { FoodImageId } from '@/lib/food-assets';
import { FOOD_IMAGES } from '@/lib/food-assets';
import type { Screen } from './phone-demo-types';

function FoodThumb({ id, label }: { id: FoodImageId; label: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-white/5 bg-[var(--color-deep-navy)]/80 p-2">
      <FoodImage id={id} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-white">{label}</p>
        <p className="text-[10px] text-[var(--color-medium-gray)]">Available</p>
      </div>
      <span className="shrink-0 text-xs text-[var(--color-qrio-teal)]">→</span>
    </div>
  );
}

function ScreenQr() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-full overflow-hidden rounded-xl border border-[var(--color-qrio-teal)]/30 bg-[var(--color-deep-navy)]">
        <Image
          src={FOOD_IMAGES['table-qr-scene'].src}
          alt={FOOD_IMAGES['table-qr-scene'].alt}
          width={640}
          height={360}
          className="h-24 w-full object-cover sm:h-28"
          sizes="(max-width: 400px) 90vw, 320px"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--color-deep-navy)] via-transparent to-transparent" />
        <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-2">
          <p className="text-[10px] uppercase tracking-widest text-[var(--color-soft-gray)]">
            Table 12 · QrioDine
          </p>
          <motion.div
            animate={{ scale: [1, 1.03, 1] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          >
            <QrPattern className="h-16 w-16 shrink-0 sm:h-20 sm:w-20" />
          </motion.div>
        </div>
        <motion.div
          className="pointer-events-none absolute inset-2 rounded-lg border-2 border-[var(--color-qrio-teal)]/60"
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        />
      </div>
      <div className="flex w-full items-center gap-2 rounded-lg bg-white/5 px-3 py-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-qrio-teal)]/20 text-[var(--color-qrio-teal)]">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>
        <p className="text-[11px] text-[var(--color-soft-gray)]">Point camera at table QR card</p>
      </div>
    </div>
  );
}

function ScreenMenu() {
  return (
    <div className="space-y-2">
      <div className="mb-2 flex flex-wrap gap-1">
        {['All', 'Starters', 'Main'].map((tab, i) => (
          <span
            key={tab}
            className={`rounded-full px-2.5 py-1 text-[10px] ${i === 0 ? 'bg-[var(--color-qrio-teal)] text-[var(--color-midnight-navy)]' : 'bg-white/5 text-[var(--color-medium-gray)]'}`}
          >
            {tab}
          </span>
        ))}
      </div>
      <FoodThumb id="paneer-tikka" label="Paneer Tikka" />
      <FoodThumb id="butter-chicken" label="Butter Chicken" />
      <FoodThumb id="lime-soda" label="Fresh Lime Soda" />
      <div className="mt-2 rounded-lg border border-dashed border-[var(--color-qrio-teal)]/30 p-2 text-center text-[10px] text-[var(--color-medium-gray)]">
        Live availability · Updated by kitchen
      </div>
    </div>
  );
}

function ScreenItem() {
  return (
    <div className="space-y-3">
      <FoodImage id="butter-chicken" size="hero" className="w-full" />
      <div>
        <p className="font-heading text-sm font-semibold text-white">Butter Chicken</p>
        <p className="text-xs text-[var(--color-qrio-teal)]">₹320</p>
      </div>
      <div className="space-y-1.5">
        <p className="text-[10px] uppercase tracking-wider text-[var(--color-medium-gray)]">Spice level</p>
        {['Mild', 'Medium', 'Spicy'].map((opt, i) => (
          <div
            key={opt}
            className={`rounded-md px-2 py-1.5 text-xs ${i === 1 ? 'border border-[var(--color-qrio-teal)] bg-[var(--color-qrio-teal)]/10 text-[var(--color-qrio-teal)]' : 'bg-white/5 text-[var(--color-soft-gray)]'}`}
          >
            {opt}
          </div>
        ))}
      </div>
      <div className="rounded-lg bg-[var(--color-qrio-teal)] py-2 text-center text-xs font-medium text-[var(--color-midnight-navy)]">
        Add to cart
      </div>
    </div>
  );
}

function ScreenCart() {
  const rows: { id: FoodImageId; name: string; price: string; qty: number }[] = [
    { id: 'butter-chicken', name: 'Butter Chicken', price: '₹320', qty: 1 },
    { id: 'garlic-naan', name: 'Garlic Naan', price: '₹60', qty: 2 },
  ];

  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div key={row.name} className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <FoodImage id={row.id} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">{row.name}</p>
              <p className="text-[10px] text-[var(--color-medium-gray)]">Qty {row.qty}</p>
            </div>
          </div>
          <span className="shrink-0 text-xs text-[var(--color-qrio-teal)]">{row.price}</span>
        </div>
      ))}
      <div className="rounded-lg border border-[var(--color-warm-gold)]/30 bg-[var(--color-warm-gold)]/5 px-3 py-2">
        <p className="text-[10px] text-[var(--color-warm-gold)]">Coupon WELCOME10 applied · -₹38</p>
      </div>
      <div className="flex justify-between border-t border-white/10 pt-2 text-sm">
        <span className="text-[var(--color-soft-gray)]">Total</span>
        <span className="font-semibold text-white">₹382</span>
      </div>
    </div>
  );
}

function ScreenOrder() {
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center py-2">
        <motion.div
          className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-success)]/20 text-[var(--color-success)]"
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </motion.div>
        <p className="mt-2 text-sm font-semibold text-white">Order #1042 sent</p>
      </div>
      <div className="space-y-2">
        {[
          { step: 'Received', done: true },
          { step: 'Preparing', done: true, active: true },
          { step: 'Ready to serve', done: false },
        ].map((s) => (
          <div key={s.step} className="flex items-center gap-2">
            <div
              className={`h-2 w-2 rounded-full ${s.done ? 'bg-[var(--color-qrio-teal)]' : 'bg-[var(--color-medium-gray)]/40'} ${s.active ? 'ring-2 ring-[var(--color-qrio-teal)]/40' : ''}`}
            />
            <span className={`text-xs ${s.active ? 'text-[var(--color-qrio-teal)]' : 'text-[var(--color-soft-gray)]'}`}>
              {s.step}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScreenPayment() {
  return (
    <div className="space-y-3">
      <p className="text-center text-xs text-[var(--color-medium-gray)]">Choose payment method</p>
      <div className="rounded-xl border-2 border-[var(--color-qrio-teal)] bg-[var(--color-qrio-teal)]/10 p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-deep-navy)] text-xs font-bold text-[var(--color-qrio-teal)]">
            RZP
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-white">Razorpay · UPI / Card</p>
            <p className="text-[10px] text-[var(--color-medium-gray)]">Secure online checkout</p>
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-white/10 bg-white/5 p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
            <svg className="h-5 w-5 text-[var(--color-soft-gray)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-white">Pay at restaurant</p>
            <p className="text-[10px] text-[var(--color-medium-gray)]">Cash or card at counter</p>
          </div>
        </div>
      </div>
      <p className="text-center text-[9px] text-[var(--color-medium-gray)]">Simulation only — no real payment</p>
    </div>
  );
}

const VISUALS: Record<Screen, () => ReactNode> = {
  qr: ScreenQr,
  menu: ScreenMenu,
  item: ScreenItem,
  cart: ScreenCart,
  order: ScreenOrder,
  payment: ScreenPayment,
};

export function PhoneDemoVisual({ screen }: { screen: Screen }) {
  const Visual = VISUALS[screen];
  return (
    <div className="phone-demo-visual mt-3 w-full min-w-0">
      <Visual />
    </div>
  );
}

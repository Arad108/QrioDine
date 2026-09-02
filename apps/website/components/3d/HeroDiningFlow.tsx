'use client';

import { useCallback, useRef, useState } from 'react';
import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import { QrPattern } from '@/components/brand/QrPattern';
import { FoodImage } from '@/components/brand/FoodImage';
import { FOOD_IMAGES } from '@/lib/food-assets';
import { EASE_OUT_EXPO } from '@/lib/motion-presets';

const MENU_ITEMS = [
  { id: 'butter-chicken' as const, price: '₹320' },
  { id: 'paneer-tikka' as const, price: '₹240' },
  { id: 'dal-makhani' as const, price: '₹180' },
];

const FLOW_PATH =
  'M 48 200 C 90 200, 110 120, 160 100 S 220 60, 280 72 M 160 100 C 200 130, 240 170, 280 188';

export function HeroDiningFlow() {
  const reduced = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (reduced || !frameRef.current) return;
      const rect = frameRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      setTilt({ x: x * 6, y: y * -4 });
    },
    [reduced],
  );

  const onPointerLeave = useCallback(() => setTilt({ x: 0, y: 0 }), []);

  return (
    <div
      ref={frameRef}
      className="hero-visual-frame hero-dining-flow relative min-h-[320px] w-full sm:min-h-[400px]"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      aria-hidden
    >
      <div className="hero-dining-flow__glow pointer-events-none absolute inset-0" />
      <div className="hero-dining-flow__grid pointer-events-none absolute inset-0 opacity-40" />

      <div
        className="relative z-[3] flex h-full min-h-[320px] items-center justify-center p-3 sm:min-h-[400px] sm:p-6"
        style={{
          transform: reduced ? undefined : `perspective(900px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)`,
          transition: 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 360 240"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden
        >
          <defs>
            <linearGradient id="flowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--color-qrio-teal)" stopOpacity="0.2" />
              <stop offset="45%" stopColor="var(--color-aqua-teal)" stopOpacity="0.9" />
              <stop offset="100%" stopColor="var(--color-warm-gold)" stopOpacity="0.7" />
            </linearGradient>
            <filter id="flowGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path
            d={FLOW_PATH}
            fill="none"
            stroke="url(#flowGrad)"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.35"
          />
          <motion.path
            d={FLOW_PATH}
            fill="none"
            stroke="url(#flowGrad)"
            strokeWidth="2.5"
            strokeLinecap="round"
            filter="url(#flowGlow)"
            strokeDasharray="12 180"
            animate={reduced ? undefined : { strokeDashoffset: [0, -192] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'linear' }}
          />

          {!reduced &&
            [0, 1, 2].map((i) => (
              <motion.circle
                key={i}
                r="3"
                fill="var(--color-aqua-teal)"
                filter="url(#flowGlow)"
                animate={{
                  offsetDistance: ['0%', '100%'],
                  opacity: [0, 1, 1, 0],
                }}
                transition={{
                  duration: 3.5,
                  repeat: Infinity,
                  delay: i * 1.1,
                  ease: 'linear',
                }}
                style={{ offsetPath: `path('${FLOW_PATH}')` }}
              />
            ))}
        </svg>

        <div className="relative grid w-full max-w-md grid-cols-2 gap-2.5 sm:max-w-lg sm:gap-4">
          <motion.div
            className="col-span-1"
            initial={reduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
          >
            <div className="hero-dining-flow__card rounded-2xl border border-[var(--color-qrio-teal)]/25 bg-[var(--color-deep-navy)]/90 p-2.5 sm:p-3 shadow-[0_0_40px_-12px_rgba(0,208,208,0.35)] backdrop-blur-sm">
              <p className="text-[8px] font-medium uppercase tracking-[0.2em] text-[var(--color-medium-gray)] sm:text-[9px]">
                Table 12
              </p>
              <div className="relative mt-2 overflow-hidden rounded-lg">
                <Image
                  src={FOOD_IMAGES['table-qr-scene'].src}
                  alt={FOOD_IMAGES['table-qr-scene'].alt}
                  width={400}
                  height={225}
                  className="h-16 w-full object-cover sm:h-20"
                  sizes="(max-width: 640px) 40vw, 180px"
                  priority
                />
                <div className="absolute bottom-1 right-1 rounded-md border border-[var(--color-qrio-teal)]/40 bg-[var(--color-deep-navy)]/90 p-0.5">
                  <QrPattern className="h-10 w-10 sm:h-12 sm:w-12" />
                </div>
                {!reduced && (
                  <motion.div
                    className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg"
                    aria-hidden
                  >
                    <motion.div
                      className="h-1 w-full bg-gradient-to-r from-transparent via-[var(--color-qrio-teal)] to-transparent opacity-80"
                      animate={{ y: [0, 72, 0] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  </motion.div>
                )}
              </div>
              <p className="mt-2 text-center text-[9px] text-[var(--color-qrio-teal)] sm:text-[10px]">
                Scan · Open menu
              </p>
            </div>
          </motion.div>

          <motion.div
            className="col-span-1"
            initial={reduced ? false : { opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: EASE_OUT_EXPO }}
          >
            <div className="hero-dining-flow__card rounded-2xl border border-[var(--color-qrio-teal)]/20 bg-[var(--color-dark-gray)]/95 p-2.5 sm:p-3 backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <p className="text-[8px] font-medium uppercase tracking-[0.2em] text-[var(--color-medium-gray)] sm:text-[9px]">
                  Order board
                </p>
                <span className="flex h-2 w-2 rounded-full bg-[var(--color-success)] shadow-[0_0_8px_rgba(56,201,138,0.8)]" />
              </div>
              <ul className="mt-2 space-y-1.5">
                {['#1042 · Preparing', '#1041 · Ready', '#1040 · Served'].map((line, i) => (
                  <motion.li
                    key={line}
                    className="flex items-center gap-2 rounded-md border border-white/5 bg-[var(--color-deep-navy)]/60 px-2 py-1.5 text-[9px] text-[var(--color-soft-gray)] sm:text-[10px]"
                    animate={reduced ? undefined : { opacity: [0.55, 1, 0.55] }}
                    transition={{ duration: 2.5, repeat: Infinity, delay: i * 0.4 }}
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-qrio-teal)]" />
                    {line}
                  </motion.li>
                ))}
              </ul>
            </div>
          </motion.div>

          <motion.div
            className="col-span-2"
            initial={reduced ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.15, ease: EASE_OUT_EXPO }}
          >
            <div className="hero-dining-flow__card mx-auto w-full max-w-[220px] rounded-[1.25rem] border border-white/10 bg-[var(--color-midnight-navy)]/95 p-2 shadow-[0_24px_48px_-16px_rgba(0,208,208,0.25)] backdrop-blur-md sm:max-w-[260px]">
              <div className="mx-auto h-1 w-12 rounded-full bg-white/10 sm:w-16" />
              <p className="mt-2 text-center text-[8px] uppercase tracking-widest text-[var(--color-qrio-teal)] sm:text-[9px]">
                Guest menu
              </p>
              <div className="mt-2 space-y-1.5">
                {MENU_ITEMS.map((item, i) => (
                  <motion.div
                    key={item.id}
                    className="flex items-center gap-2 rounded-lg border border-white/5 bg-[var(--color-deep-navy)]/80 px-2 py-1.5"
                    animate={
                      reduced
                        ? undefined
                        : {
                            x: [0, 2, 0],
                            borderColor: [
                              'rgba(255,255,255,0.05)',
                              'rgba(0,208,208,0.35)',
                              'rgba(255,255,255,0.05)',
                            ],
                          }
                    }
                    transition={{ duration: 3, repeat: Infinity, delay: i * 0.5 }}
                  >
                    <FoodImage id={item.id} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[9px] font-medium text-white sm:text-[10px]">
                        {FOOD_IMAGES[item.id].label}
                      </p>
                      <p className="text-[8px] text-[var(--color-medium-gray)] sm:text-[9px]">Add to cart</p>
                    </div>
                    <span className="text-[9px] font-medium text-[var(--color-qrio-teal)] sm:text-[10px]">
                      {item.price}
                    </span>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>

          <motion.div
            className="col-span-2"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25, ease: EASE_OUT_EXPO }}
          >
            <div className="hero-dining-flow__card flex items-center justify-between gap-2 rounded-2xl border border-[var(--color-warm-gold)]/30 bg-gradient-to-r from-[var(--color-dark-gray)]/95 to-[var(--color-deep-navy)]/95 px-3 py-2.5 backdrop-blur-sm sm:px-4 sm:py-3">
              <div>
                <p className="text-[8px] uppercase tracking-[0.2em] text-[var(--color-medium-gray)] sm:text-[9px]">
                  Till · Paid
                </p>
                <p className="mt-1 font-heading text-base font-semibold text-shimmer-gold sm:text-lg">₹2,450</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-[var(--color-qrio-teal)]/30 bg-[var(--color-deep-navy)] px-2 py-1 text-[8px] text-[var(--color-qrio-teal)] sm:text-[9px]">
                  Razorpay
                </div>
                <motion.div
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-success)]/40 bg-[var(--color-success)]/15 sm:h-9 sm:w-9"
                  animate={reduced ? undefined : { scale: [1, 1.08, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <svg viewBox="0 0 20 20" className="h-4 w-4 text-[var(--color-success)]" fill="none">
                    <path
                      d="M5 10l3 3 7-7"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {!reduced && (
        <>
          <motion.span
            className="hero-dining-flow__chip absolute left-[6%] top-[16%] z-[4] rounded-full border border-[var(--color-qrio-teal)]/30 bg-[var(--color-deep-navy)]/90 px-2 py-0.5 text-[8px] text-[var(--color-soft-gray)] backdrop-blur-sm sm:left-[8%] sm:px-2.5 sm:py-1 sm:text-[9px]"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          >
            Live sync
          </motion.span>
          <motion.span
            className="hero-dining-flow__chip absolute right-[6%] top-[10%] z-[4] rounded-full border border-[var(--color-warm-gold)]/35 bg-[var(--color-deep-navy)]/90 px-2 py-0.5 text-[8px] text-[var(--color-champagne)] backdrop-blur-sm sm:right-[10%] sm:px-2.5 sm:py-1 sm:text-[9px]"
            animate={{ y: [0, 5, 0] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
          >
            No app download
          </motion.span>
        </>
      )}
    </div>
  );
}

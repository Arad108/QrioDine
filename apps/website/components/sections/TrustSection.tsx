'use client';

import { motion } from 'framer-motion';
import { siteConfig } from '@/lib/site-config';
import { Reveal } from '@/components/motion/Reveal';
import { EASE_OUT_EXPO } from '@/lib/motion-presets';

export function TrustSection() {
  return (
    <section id="trust" className="py-12">
      <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
        <Reveal>
          <motion.p
            className="font-heading text-lg font-semibold text-shimmer-gold"
            animate={{ scale: [1, 1.02, 1] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          >
            {siteConfig.trustLine}
          </motion.p>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-3 text-sm tracking-[0.25em] text-[var(--color-medium-gray)] uppercase">
            Scan · Order · Enjoy · Grow
          </p>
        </Reveal>
      </div>
    </section>
  );
}

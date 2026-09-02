'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@qriodine/ui';
import { HeroVisual } from '@/components/3d/HeroVisual';
import { AmbientBackground } from '@/components/motion/AmbientBackground';
import { PAGE_CTAS } from '@/lib/ctas';
import { siteConfig } from '@/lib/site-config';
import { EASE_OUT_EXPO, staggerContainer, staggerItem } from '@/lib/motion-presets';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export function HeroSection() {
  const reduced = useReducedMotion();

  const content = (
    <>
      <motion.p
        className="text-sm font-medium uppercase tracking-[0.2em] text-[var(--color-qrio-teal)]"
        variants={reduced ? undefined : staggerItem}
      >
        {siteConfig.tagline}
      </motion.p>
      <motion.h1
        className="mt-4 font-heading text-4xl font-bold tracking-tight text-[var(--color-white)] sm:text-5xl lg:text-6xl"
        variants={reduced ? undefined : staggerItem}
      >
        <span className="block">{siteConfig.headline.split('.')[0]}.</span>
        <span className="mt-1 block text-gradient-qrio">
          {siteConfig.headline.split('.').slice(1).join('.').trim() || 'STRONGER RESTAURANTS.'}
        </span>
      </motion.h1>
      <motion.p
        className="mt-4 text-lg text-[var(--color-soft-gray)]"
        variants={reduced ? undefined : staggerItem}
      >
        {siteConfig.subheadline}
      </motion.p>
      <motion.p
        className="mt-2 text-[var(--color-soft-gray)]"
        variants={reduced ? undefined : staggerItem}
      >
        {siteConfig.mission}
      </motion.p>
      <motion.div
        className="mt-8 flex flex-wrap gap-4"
        variants={reduced ? undefined : staggerItem}
      >
        <Button asChild size="lg" className="btn-magnetic">
          <Link href={PAGE_CTAS.homePrimary.href!}>{PAGE_CTAS.homePrimary.label}</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="btn-magnetic">
          <Link href={PAGE_CTAS.homeSecondary.href!}>{PAGE_CTAS.homeSecondary.label}</Link>
        </Button>
      </motion.div>
    </>
  );

  return (
    <section id="hero" className="relative overflow-hidden py-16 sm:py-24 lg:py-28">
      <div className="absolute inset-0 bg-[var(--gradient-hero-dark)]" />
      <AmbientBackground />
      <div className="relative mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8 lg:items-center">
        {reduced ? (
          <div>{content}</div>
        ) : (
          <motion.div
            initial="hidden"
            animate="visible"
            variants={staggerContainer}
          >
            {content}
          </motion.div>
        )}
        <motion.div
          initial={reduced ? false : { opacity: 0, scale: 0.94, filter: 'blur(8px)' }}
          animate={reduced ? undefined : { opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ duration: 0.9, delay: 0.2, ease: EASE_OUT_EXPO }}
        >
          <HeroVisual />
        </motion.div>
      </div>
    </section>
  );
}

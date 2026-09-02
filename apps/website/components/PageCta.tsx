'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@qriodine/ui';
import type { CTAAction } from '@qriodine/types';
import { Reveal } from '@/components/motion/Reveal';
import { AmbientBackground } from '@/components/motion/AmbientBackground';
import { EASE_OUT_EXPO } from '@/lib/motion-presets';

export function PageCta({
  title = 'Ready to transform your dining experience?',
  description = 'Book a demo and see QrioDine in action.',
  primary,
  secondary,
}: {
  title?: string;
  description?: string;
  primary: CTAAction;
  secondary?: CTAAction;
}) {
  return (
    <section className="relative overflow-hidden border-t border-[var(--color-soft-gray)]/10 py-20">
      <div className="absolute inset-0 bg-[var(--gradient-hero-dark)]" />
      <AmbientBackground className="opacity-50" />
      <div className="relative z-10 mx-auto max-w-3xl px-4 text-center sm:px-6">
        <Reveal>
          <h2 className="font-heading text-2xl font-semibold text-[var(--color-white)] sm:text-3xl">{title}</h2>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-3 text-base text-[var(--color-soft-gray)]">{description}</p>
        </Reveal>
        <motion.div
          className="mt-8 flex flex-wrap items-center justify-center gap-4"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2, duration: 0.6, ease: EASE_OUT_EXPO }}
        >
          <Button asChild size="lg" className="btn-magnetic">
            <Link href={primary.href!}>{primary.label}</Link>
          </Button>
          {secondary?.href && (
            <Button asChild variant="outline" size="lg" className="btn-magnetic">
              <Link href={secondary.href}>{secondary.label}</Link>
            </Button>
          )}
        </motion.div>
      </div>
    </section>
  );
}

export function PageHero({
  title,
  description,
  id,
}: {
  title: string;
  description: string;
  id?: string;
}) {
  return (
    <section id={id} className="relative overflow-hidden border-b border-[var(--color-soft-gray)]/10 py-16 sm:py-20">
      <AmbientBackground className="opacity-30" />
      <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-[var(--color-white)] sm:text-4xl lg:text-5xl">
            {title}
          </h1>
        </Reveal>
        <Reveal delay={0.12}>
          <p className="mt-4 text-lg text-[var(--color-soft-gray)]">{description}</p>
        </Reveal>
      </div>
    </section>
  );
}

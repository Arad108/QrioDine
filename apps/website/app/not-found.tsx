'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@qriodine/ui';
import { PAGE_CTAS } from '@/lib/ctas';
import { EASE_OUT_EXPO } from '@/lib/motion-presets';

export default function NotFound() {
  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-20 text-center">
      <motion.h1
        className="font-heading text-6xl font-bold text-gradient-qrio sm:text-8xl"
        initial={{ opacity: 0, scale: 0.8, filter: 'blur(8px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
      >
        404
      </motion.h1>
      <motion.p
        className="mt-4 text-lg text-[var(--color-soft-gray)]"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.5, ease: EASE_OUT_EXPO }}
      >
        This page doesn&apos;t exist.
      </motion.p>
      <motion.div
        className="mt-8 flex flex-wrap justify-center gap-3"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.5, ease: EASE_OUT_EXPO }}
      >
        <Button asChild className="btn-magnetic">
          <Link href={PAGE_CTAS.notFoundHome.href!}>{PAGE_CTAS.notFoundHome.label}</Link>
        </Button>
        <Button asChild variant="outline" className="btn-magnetic">
          <Link href={PAGE_CTAS.notFoundFeatures.href!}>{PAGE_CTAS.notFoundFeatures.label}</Link>
        </Button>
        <Button asChild variant="secondary" className="btn-magnetic">
          <Link href={PAGE_CTAS.notFoundDemo.href!}>{PAGE_CTAS.notFoundDemo.label}</Link>
        </Button>
      </motion.div>
    </section>
  );
}

'use client';

import { motion } from 'framer-motion';
import { pageEnter } from '@/lib/motion-presets';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export function PageTransition({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();

  if (reduced) return <>{children}</>;

  return (
    <motion.div
      initial={pageEnter.initial}
      animate={pageEnter.animate}
      transition={pageEnter.animate.transition}
    >
      {children}
    </motion.div>
  );
}

'use client';

import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export function AmbientBackground({ className = '' }: { className?: string }) {
  const reduced = useReducedMotion();

  if (reduced) return null;

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <motion.div
        className="absolute -left-[20%] top-[10%] h-[420px] w-[420px] rounded-full bg-[var(--color-qrio-teal)] opacity-[0.07] blur-[100px]"
        animate={{ x: [0, 40, 0], y: [0, -30, 0], scale: [1, 1.08, 1] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -right-[15%] top-[30%] h-[360px] w-[360px] rounded-full bg-[var(--color-aqua-teal)] opacity-[0.06] blur-[90px]"
        animate={{ x: [0, -50, 0], y: [0, 40, 0], scale: [1, 1.12, 1] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
      />
      <motion.div
        className="absolute bottom-[5%] left-[30%] h-[280px] w-[280px] rounded-full bg-[var(--color-warm-gold)] opacity-[0.04] blur-[80px]"
        animate={{ x: [0, 30, 0], y: [0, -20, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut', delay: 4 }}
      />
      <div className="absolute inset-0 bg-[url('/grid-pattern.svg')] opacity-[0.03] animate-grid-drift" />
    </div>
  );
}

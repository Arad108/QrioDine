'use client';

import { motion } from 'framer-motion';

/** Animated Q-ring matching brand hero — vertical oval with draw + glow */
export function AnimatedQRing({ className = '' }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <motion.div
        className="absolute h-[70%] w-[45%] rounded-full bg-[var(--color-qrio-teal)] opacity-20 blur-[60px]"
        animate={{ scale: [1, 1.15, 1], opacity: [0.15, 0.28, 0.15] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      />
      <svg viewBox="0 0 120 160" width="128" height="160" className="relative h-40 w-32 sm:h-48 sm:w-36" aria-hidden>
        <defs>
          <linearGradient id="qrioRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--color-deep-teal)" />
            <stop offset="45%" stopColor="var(--color-qrio-teal)" />
            <stop offset="100%" stopColor="var(--color-aqua-teal)" />
          </linearGradient>
          <filter id="qrioGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <ellipse
          cx="60"
          cy="80"
          rx="22"
          ry="58"
          fill="none"
          stroke="url(#qrioRingGrad)"
          strokeWidth="5"
          strokeLinecap="round"
          filter="url(#qrioGlow)"
          className="animate-ring-draw"
        />
        <ellipse
          cx="60"
          cy="80"
          rx="22"
          ry="58"
          fill="none"
          stroke="var(--color-aqua-teal)"
          strokeWidth="1"
          opacity="0.35"
          className="animate-spin-slow origin-center"
          style={{ transformOrigin: '60px 80px' }}
        />
      </svg>
    </div>
  );
}

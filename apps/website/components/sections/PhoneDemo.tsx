'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@qriodine/ui';
import { Reveal } from '@/components/motion/Reveal';
import { PhoneDemoVisual } from '@/components/sections/PhoneDemoVisuals';
import { FLOW, SCREENS, type Screen } from '@/components/sections/phone-demo-types';
import { EASE_OUT_EXPO } from '@/lib/motion-presets';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export function PhoneDemo() {
  const [screen, setScreen] = useState<Screen>('qr');
  const [direction, setDirection] = useState(1);
  const reduced = useReducedMotion();
  const idx = FLOW.indexOf(screen);

  const goNext = () => {
    if (idx < FLOW.length - 1) {
      setDirection(1);
      setScreen(FLOW[idx + 1]);
    }
  };
  const goBack = () => {
    if (idx > 0) {
      setDirection(-1);
      setScreen(FLOW[idx - 1]);
    }
  };
  const reset = () => {
    setDirection(-1);
    setScreen('qr');
  };

  const slideVariants = {
    enter: (d: number) => ({
      x: reduced ? 0 : d > 0 ? 40 : -40,
      opacity: 0,
      filter: reduced ? 'blur(0px)' : 'blur(6px)',
    }),
    center: { x: 0, opacity: 1, filter: 'blur(0px)' },
    exit: (d: number) => ({
      x: reduced ? 0 : d > 0 ? -40 : 40,
      opacity: 0,
      filter: reduced ? 'blur(0px)' : 'blur(6px)',
    }),
  };

  return (
    <section id="phone-demo" className="border-t border-[var(--color-soft-gray)]/10 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2 className="font-heading text-2xl font-semibold text-[var(--color-white)] sm:text-3xl">
            Guest journey simulation
          </h2>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mt-3 text-[var(--color-medium-gray)]">
            Interactive preview — no real orders or payments are created.
          </p>
        </Reveal>
        <div className="mt-10 flex flex-col items-center gap-8 lg:flex-row lg:items-start lg:justify-center lg:gap-12">
          <motion.div
            className="w-full max-w-[min(100%,300px)] shrink-0 mx-auto lg:mx-0"
            whileHover={{ scale: 1.02 }}
            transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          >
            {/* Phone chrome */}
            <div className="rounded-[2.25rem] border-[3px] border-[var(--color-dark-gray)] bg-[var(--color-midnight-navy)] p-2 shadow-[0_24px_48px_-12px_rgba(0,208,208,0.25)]">
              <div className="relative rounded-[1.75rem] bg-[var(--color-deep-navy)] overflow-hidden">
                {/* Notch */}
                <div className="flex justify-center pt-2 pb-1">
                  <div className="h-1.5 w-16 rounded-full bg-[var(--color-midnight-navy)]" />
                </div>
                <div className="min-h-[360px] px-3 pb-4 sm:px-4 sm:min-h-[400px]">
                  <AnimatePresence mode="wait" custom={direction}>
                    <motion.div
                      key={screen}
                      custom={direction}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
                    >
                      <p className="text-[10px] uppercase tracking-widest text-[var(--color-qrio-teal)]">Demo</p>
                      <h3 className="mt-1 font-heading text-base font-semibold leading-tight">
                        {SCREENS[screen].title}
                      </h3>
                      <PhoneDemoVisual screen={screen} />
                      <p className="mt-3 text-[11px] leading-relaxed text-[var(--color-medium-gray)]">
                        {SCREENS[screen].body}
                      </p>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
            <div className="mt-4 flex justify-center gap-2">
              {FLOW.map((step, i) => (
                <button
                  key={step}
                  type="button"
                  aria-label={`Step ${i + 1}: ${SCREENS[step].title}`}
                  aria-current={i === idx ? 'step' : undefined}
                  className={`progress-dot h-2.5 w-2.5 rounded-full bg-[var(--color-medium-gray)]/40 ${i === idx ? 'progress-dot-active' : ''}`}
                  onClick={() => {
                    setDirection(i > idx ? 1 : -1);
                    setScreen(step);
                  }}
                />
              ))}
            </div>
            <p className="mt-2 text-center text-[10px] text-[var(--color-medium-gray)]">
              Step {idx + 1} of {FLOW.length}
            </p>
          </motion.div>

          <div className="flex flex-col gap-4 lg:pt-16">
            <div className="hidden lg:block max-w-xs space-y-3">
              {FLOW.map((step, i) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => {
                    setDirection(i > idx ? 1 : -1);
                    setScreen(step);
                  }}
                  className={`w-full rounded-xl border px-4 py-3 text-left transition-all duration-300 ${
                    i === idx
                      ? 'border-[var(--color-qrio-teal)]/50 bg-[var(--color-qrio-teal)]/10'
                      : 'border-white/5 bg-white/[0.02] hover:border-[var(--color-qrio-teal)]/30'
                  }`}
                >
                  <p className="text-xs font-medium text-[var(--color-qrio-teal)]">Step {i + 1}</p>
                  <p className="text-sm font-semibold text-white">{SCREENS[step].title}</p>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 justify-center lg:justify-start">
              <Button variant="secondary" onClick={goBack} disabled={idx === 0} className="btn-magnetic">
                Back
              </Button>
              <Button variant="ghost" onClick={reset}>Reset</Button>
              <Button onClick={goNext} disabled={idx === FLOW.length - 1} className="btn-magnetic">
                Next
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

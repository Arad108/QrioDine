'use client';

import Link from 'next/link';
import { PRODUCT_MODULES } from '@/lib/content';
import { Reveal } from '@/components/motion/Reveal';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';

export function ModuleExplorer() {
  return (
    <section id="modules" className="border-t border-[var(--color-soft-gray)]/10 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2 className="font-heading text-2xl font-semibold text-[var(--color-white)] sm:text-3xl">
            Product modules
          </h2>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mt-3 max-w-2xl text-[var(--color-soft-gray)]">
            One connected system from QR scan to payment and analytics.
          </p>
        </Reveal>
        <Stagger className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PRODUCT_MODULES.map((module) => (
            <StaggerItem key={module.id}>
              <Link
                href={`/features#${module.id}`}
                className="group card-glow-hover block rounded-2xl border border-[var(--color-soft-gray)]/10 bg-[var(--color-deep-navy)] p-6"
              >
                <h3 className="font-heading font-semibold text-[var(--color-white)] transition-colors duration-300 group-hover:text-[var(--color-qrio-teal)]">
                  {module.title}
                </h3>
                <p className="mt-2 text-sm text-[var(--color-soft-gray)]">{module.description}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm text-[var(--color-qrio-teal)] transition-transform duration-300 group-hover:translate-x-1">
                  Explore module →
                </span>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

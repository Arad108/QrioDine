import type { Metadata } from 'next';
import Link from 'next/link';
import { PageCta, PageHero } from '@/components/PageCta';
import { PILOT_STEPS } from '@/lib/content';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS, CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/pilot')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function PilotPage() {
  return (
    <>
      <PageHero title="Pilot program" description={meta.description} id="pilot-steps" />
      <section className="py-12">
        <ol className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6">
          {PILOT_STEPS.map((step, i) => (
            <li key={step.id} className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-qrio-teal)] text-sm font-semibold text-[var(--color-midnight-navy)]">
                {i + 1}
              </span>
              <div>
                <h2 className="font-heading font-semibold">{step.title}</h2>
                <p className="mt-1 text-[var(--color-medium-gray)]">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mx-auto mt-10 max-w-3xl px-4 text-center">
          <Link href={CTAS.bookDemo.href!} className="text-[var(--color-qrio-teal)] hover:underline">
            Book a demo to start your pilot →
          </Link>
        </div>
      </section>
      <PageCta primary={PAGE_CTAS.pilotEnd} secondary={PAGE_CTAS.bookDemo} />
    </>
  );
}

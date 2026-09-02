import type { Metadata } from 'next';
import Link from 'next/link';
import { PageCta, PageHero } from '@/components/PageCta';
import { SOLUTION_TYPES } from '@/lib/content';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/solutions')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function SolutionsPage() {
  return (
    <>
      <PageHero title="Solutions by venue type" description={meta.description} id="solutions-grid" />
      <section className="py-12">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-10">
          {SOLUTION_TYPES.map((sol) => (
            <article key={sol.id} id={sol.id}>
              <h2 className="font-heading text-xl font-semibold">{sol.title}</h2>
              <p className="mt-2 text-[var(--color-soft-gray)]">{sol.description}</p>
              <ul className="mt-3 space-y-1 text-sm text-[var(--color-medium-gray)]">
                {sol.features.map((f) => <li key={f}>• {f}</li>)}
              </ul>
              <Link href="/features" className="mt-3 inline-block text-sm text-[var(--color-qrio-teal)] hover:underline">
                Learn more about features →
              </Link>
            </article>
          ))}
        </div>
      </section>
      <PageCta primary={PAGE_CTAS.solutionsEnd} secondary={PAGE_CTAS.howItWorks} />
    </>
  );
}

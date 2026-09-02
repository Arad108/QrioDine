import type { Metadata } from 'next';
import { PageCta, PageHero } from '@/components/PageCta';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/pricing')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function PricingPage() {
  return (
    <>
      <PageHero
        title="Pricing tailored to your restaurant"
        description="QrioDine uses sales-led pricing based on your format, table count, rollout scope, and support needs. We do not publish fixed public price tiers."
        id="pricing-info"
      />
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6 text-[var(--color-soft-gray)]">
          <p>
            Every restaurant operates differently. Our team works with you to understand floor layout,
            menu complexity, device requirements, and pilot timelines before proposing a plan.
          </p>
          <p>
            Contact us for a quote — no fabricated pricing or hidden checkout on this marketing site.
          </p>
        </div>
      </section>
      <PageCta
        title="Get a tailored quote"
        description="Talk to our team about pricing for your venue."
        primary={PAGE_CTAS.pricingEnd}
        secondary={PAGE_CTAS.contact}
      />
    </>
  );
}

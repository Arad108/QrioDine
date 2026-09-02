import type { Metadata } from 'next';
import { PageCta, PageHero } from '@/components/PageCta';
import { siteConfig } from '@/lib/site-config';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/about')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function AboutPage() {
  return (
    <>
      <PageHero title="About QrioDine" description={meta.description} />
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6 text-[var(--color-soft-gray)]">
          <p>{siteConfig.mission}</p>
          <p>
            QrioDine is a multi-tenant restaurant ordering and operations platform. We help venues
            deliver seamless dining from the table to the till — QR ordering, digital menus, payments,
            loyalty, analytics, and SaaS platform management.
          </p>
          <p className="font-heading text-[var(--color-warm-gold)]">{siteConfig.trustLine}</p>
        </div>
      </section>
      <PageCta primary={PAGE_CTAS.aboutEnd} secondary={PAGE_CTAS.bookDemo} />
    </>
  );
}

import type { Metadata } from 'next';
import { PageHero } from '@/components/PageCta';
import { siteConfig } from '@/lib/site-config';
import { getRouteMeta } from '@/lib/routes';

const meta = getRouteMeta('/terms')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function TermsPage() {
  return (
    <>
      <PageHero title="Terms of Service" description={meta.description} />
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-4 text-sm text-[var(--color-medium-gray)]">
          <p>
            <strong className="text-[var(--color-soft-gray)]">Structural placeholder.</strong>
            This page outlines intended terms sections. Final legally reviewed language will replace
            this content before production launch.
          </p>
          <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">Service description</h2>
          <p>QrioDine provides digital dining and restaurant operations software as a service.</p>
          <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">Acceptable use</h2>
          <p>Customers must use the platform in compliance with applicable laws and payment provider rules.</p>
          <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">Contact</h2>
          <p>
            For terms-related inquiries, email{' '}
            <a
              href={`mailto:${siteConfig.contactEmail}`}
              className="text-[var(--color-qrio-teal)] hover:underline"
            >
              {siteConfig.contactEmail}
            </a>{' '}
            or use the contact form.
          </p>
        </div>
      </section>
    </>
  );
}

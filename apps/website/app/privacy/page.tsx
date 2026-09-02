import type { Metadata } from 'next';
import { PageHero } from '@/components/PageCta';
import { siteConfig } from '@/lib/site-config';
import { getRouteMeta } from '@/lib/routes';

const meta = getRouteMeta('/privacy')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function PrivacyPage() {
  return (
    <>
      <PageHero title="Privacy Policy" description={meta.description} />
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-4 text-sm text-[var(--color-medium-gray)]">
          <p>
            <strong className="text-[var(--color-soft-gray)]">Structural placeholder.</strong>
            This page outlines the intended sections for a QrioDine privacy policy. Final legally
            reviewed language will replace this content before production launch.
          </p>
          <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">Data we process</h2>
          <p>Restaurant account data, order information, and contact details submitted through forms on this website.</p>
          <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">How we use data</h2>
          <p>To provide the platform, respond to demo and contact requests, and improve our services.</p>
          <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">Contact</h2>
          <p>
            For privacy-related inquiries, email{' '}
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

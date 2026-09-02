import type { Metadata } from 'next';
import { PageHero } from '@/components/PageCta';
import { ContactInfo } from '@/components/ContactInfo';
import { LeadForm } from '@/components/forms/LeadForm';
import { getRouteMeta } from '@/lib/routes';

const meta = getRouteMeta('/contact')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function ContactPage() {
  return (
    <>
      <PageHero title="Contact us" description={meta.description} />
      <section className="py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
            <div className="rounded-2xl border border-[var(--color-soft-gray)]/10 bg-[var(--color-deep-navy)]/50 p-6">
              <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">
                Reach us directly
              </h2>
              <p className="mt-2 text-sm text-[var(--color-medium-gray)]">
                Email or call — we typically respond within one business day.
              </p>
              <ContactInfo className="mt-6" />
            </div>
            <LeadForm type="contact" />
          </div>
        </div>
      </section>
    </>
  );
}

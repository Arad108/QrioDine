import type { Metadata } from 'next';
import { PageCta, PageHero } from '@/components/PageCta';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/licensing')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function LicensingPage() {
  return (
    <>
      <PageHero title="Licensing & devices" description={meta.description} id="licensing-info" />
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6 text-[var(--color-soft-gray)]">
          <p>
            Restaurant staff applications require a valid device license. Licenses are issued per device,
            with defined validity periods and activation rules managed by platform administrators.
          </p>
          <h2 className="font-heading text-lg font-semibold text-[var(--color-white)]">License lifecycle</h2>
          <ul className="space-y-2 list-disc pl-5">
            <li>Issued when a restaurant device is onboarded</li>
            <li>Validity period enforced server-side</li>
            <li>Expiry prevents unauthorized continued use</li>
            <li>Suspension and revocation for policy or payment issues</li>
          </ul>
          <p className="text-sm text-[var(--color-medium-gray)]">
            Development license keys are never exposed on this public website.
          </p>
        </div>
      </section>
      <PageCta primary={PAGE_CTAS.licensingEnd} secondary={PAGE_CTAS.pilot} />
    </>
  );
}

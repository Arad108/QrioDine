import type { Metadata } from 'next';
import { PageHero } from '@/components/PageCta';
import { LeadForm } from '@/components/forms/LeadForm';
import { getRouteMeta } from '@/lib/routes';

const meta = getRouteMeta('/demo')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function DemoPage() {
  return (
    <>
      <PageHero title="Book a demo" description={meta.description} />
      <section className="py-12">
        <div className="mx-auto max-w-xl px-4 sm:px-6 lg:px-8">
          <LeadForm type="demo" />
        </div>
      </section>
    </>
  );
}

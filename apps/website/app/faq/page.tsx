import type { Metadata } from 'next';
import { PageCta, PageHero } from '@/components/PageCta';
import { AnimatedFaqList } from '@/components/motion/AnimatedLists';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/faq')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function FaqPage() {
  return (
    <>
      <PageHero title="Frequently asked questions" description={meta.description} />
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <AnimatedFaqList />
        </div>
      </section>
      <PageCta primary={PAGE_CTAS.faqEnd} secondary={PAGE_CTAS.contact} />
    </>
  );
}

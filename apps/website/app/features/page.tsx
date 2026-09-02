import type { Metadata } from 'next';
import { PageCta, PageHero } from '@/components/PageCta';
import { AnimatedFeatureList } from '@/components/motion/AnimatedLists';
import { PRODUCT_MODULES } from '@/lib/content';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/features')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function FeaturesPage() {
  return (
    <>
      <PageHero title="Platform features" description={meta.description} />
      <section className="py-12">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <AnimatedFeatureList modules={PRODUCT_MODULES} />
        </div>
      </section>
      <PageCta primary={PAGE_CTAS.featuresEnd} secondary={PAGE_CTAS.howItWorks} />
    </>
  );
}

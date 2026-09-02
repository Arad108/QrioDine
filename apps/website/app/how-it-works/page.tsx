import type { Metadata } from 'next';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@qriodine/ui';
import { PageCta, PageHero } from '@/components/PageCta';
import { HOW_IT_WORKS_STEPS } from '@/lib/content';
import { getRouteMeta } from '@/lib/routes';
import { PAGE_CTAS } from '@/lib/ctas';

const meta = getRouteMeta('/how-it-works')!;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

export default function HowItWorksPage() {
  return (
    <>
      <PageHero title="How QrioDine works" description={meta.description} id="how-it-works-steps" />
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <Accordion type="single" collapsible className="w-full">
            {HOW_IT_WORKS_STEPS.map((step, i) => (
              <AccordionItem key={step.id} value={step.id}>
                <AccordionTrigger>
                  <span className="text-[var(--color-qrio-teal)] mr-2">{i + 1}.</span>
                  {step.title}
                </AccordionTrigger>
                <AccordionContent>{step.description}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>
      <PageCta primary={PAGE_CTAS.howItWorksEnd} secondary={PAGE_CTAS.bookDemo} />
    </>
  );
}

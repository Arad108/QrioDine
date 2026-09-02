'use client';

import { motion } from 'framer-motion';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@qriodine/ui';
import { FAQ_ITEMS } from '@/lib/content';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';

export function AnimatedFaqList() {
  return (
    <Stagger className="w-full">
      <Accordion type="single" collapsible className="w-full">
        {FAQ_ITEMS.map((item) => (
          <StaggerItem key={item.id}>
            <AccordionItem value={item.id}>
              <AccordionTrigger>{item.question}</AccordionTrigger>
              <AccordionContent>{item.answer}</AccordionContent>
            </AccordionItem>
          </StaggerItem>
        ))}
      </Accordion>
    </Stagger>
  );
}

export function AnimatedFeatureList({
  modules,
}: {
  modules: Array<{ id: string; title: string; description: string }>;
}) {
  return (
    <Stagger className="space-y-12">
      {modules.map((module) => (
        <StaggerItem key={module.id}>
          <motion.article
            id={module.id}
            className="scroll-mt-28 rounded-2xl border border-transparent p-6 transition-colors duration-500 hover:border-[var(--color-qrio-teal)]/20 hover:bg-[var(--color-deep-navy)]/50"
            whileHover={{ x: 4 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <h2 className="font-heading text-xl font-semibold text-[var(--color-qrio-teal)]">
              {module.title}
            </h2>
            <p className="mt-3 text-[var(--color-soft-gray)]">{module.description}</p>
          </motion.article>
        </StaggerItem>
      ))}
    </Stagger>
  );
}

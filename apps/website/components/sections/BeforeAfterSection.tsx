'use client';

import { motion } from 'framer-motion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@qriodine/ui';
import { Reveal } from '@/components/motion/Reveal';
import { staggerContainer, staggerItem } from '@/lib/motion-presets';

const OWNER_POINTS = [
  'Revenue visibility with ordering analytics',
  'Menu and pricing control without reprints',
  'Promotions, coupons, and upselling rules',
  'Multi-restaurant isolation for groups',
  'License and device governance',
];

const STAFF_POINTS = [
  'Live order board with status updates',
  'Toggle item availability in seconds',
  'Clear payment and order records',
  'Less time on routine order-taking',
  'Technology that supports hospitality',
];

function PointList({ points }: { points: string[] }) {
  return (
    <motion.ul
      className="mt-4 space-y-3"
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
    >
      {points.map((point) => (
        <motion.li
          key={point}
          className="flex gap-3 text-[var(--color-soft-gray)]"
          variants={staggerItem}
        >
          <span className="text-[var(--color-qrio-teal)]">✓</span>
          {point}
        </motion.li>
      ))}
    </motion.ul>
  );
}

export function BeforeAfterSection() {
  return (
    <section id="before-after" className="py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <h2 className="font-heading text-2xl font-semibold text-[var(--color-white)] sm:text-3xl">
            Built for owners and staff
          </h2>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mt-3 text-[var(--color-medium-gray)]">
            QrioDine connects guest ordering with operational clarity.
          </p>
        </Reveal>
        <Tabs defaultValue="owner" className="mt-8">
          <TabsList aria-label="Owner and staff perspectives">
            <TabsTrigger value="owner">Owner</TabsTrigger>
            <TabsTrigger value="staff">Staff</TabsTrigger>
          </TabsList>
          <TabsContent value="owner">
            <PointList points={OWNER_POINTS} />
          </TabsContent>
          <TabsContent value="staff">
            <PointList points={STAFF_POINTS} />
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}

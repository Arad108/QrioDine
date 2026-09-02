import type { RouteMeta, SiteRoute } from '@qriodine/types';

export const SITE_ROUTES: RouteMeta[] = [
  {
    path: '/',
    title: 'QrioDine — Digital Dining Solutions',
    description:
      'Smart ordering. Stronger restaurants. One system from the table to the till.',
    pageEndCta: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  },
  {
    path: '/features',
    title: 'Features — QrioDine',
    description: 'QR ordering, digital menus, payments, analytics, and restaurant operations.',
    pageEndCta: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  },
  {
    path: '/solutions',
    title: 'Solutions — QrioDine',
    description: 'Digital dining solutions for every restaurant format.',
    pageEndCta: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  },
  {
    path: '/how-it-works',
    title: 'How It Works — QrioDine',
    description: 'From restaurant setup to live orders, payments, and analytics.',
    pageEndCta: { type: 'navigate', href: '/pilot', label: 'Start a Pilot' },
  },
  {
    path: '/pricing',
    title: 'Pricing — QrioDine',
    description: 'Sales-led plans tailored to your restaurant operations.',
    pageEndCta: { type: 'navigate', href: '/demo', label: 'Talk to Sales' },
  },
  {
    path: '/licensing',
    title: 'Licensing & Devices — QrioDine',
    description: 'License validity, devices, and multi-restaurant isolation.',
    pageEndCta: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  },
  {
    path: '/pilot',
    title: 'Pilot Program — QrioDine',
    description: 'Structured rollout from floor plan to go-live.',
    pageEndCta: { type: 'navigate', href: '/contact', label: 'Contact' },
  },
  {
    path: '/demo',
    title: 'Book a Demo — QrioDine',
    description: 'Request a personalized QrioDine demonstration.',
    pageEndCta: { type: 'navigate', href: '/features', label: 'Explore Features' },
  },
  {
    path: '/faq',
    title: 'FAQ — QrioDine',
    description: 'Common questions about QrioDine digital dining solutions.',
    pageEndCta: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  },
  {
    path: '/about',
    title: 'About — QrioDine',
    description: 'QrioDine empowers restaurants with seamless digital dining.',
    pageEndCta: { type: 'navigate', href: '/contact', label: 'Contact' },
  },
  {
    path: '/contact',
    title: 'Contact — QrioDine',
    description: 'Get in touch with the QrioDine team.',
    pageEndCta: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  },
  {
    path: '/privacy',
    title: 'Privacy Policy — QrioDine',
    description: 'Privacy policy for QrioDine digital dining solutions.',
  },
  {
    path: '/terms',
    title: 'Terms of Service — QrioDine',
    description: 'Terms of service for QrioDine digital dining solutions.',
  },
];

export const PUBLIC_ROUTES: SiteRoute[] = SITE_ROUTES.map((r) => r.path as SiteRoute);

export function getRouteMeta(path: string): RouteMeta | undefined {
  return SITE_ROUTES.find((r) => r.path === path);
}

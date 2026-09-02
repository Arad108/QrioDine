import type { CTAAction, NavItem } from '@qriodine/types';

export const CTAS = {
  bookDemo: { type: 'navigate', href: '/demo', label: 'Book a Demo' } as CTAAction,
  startPilot: { type: 'navigate', href: '/pilot', label: 'Start a Pilot' } as CTAAction,
  howItWorks: { type: 'navigate', href: '/how-it-works', label: 'See How It Works' } as CTAAction,
  exploreFeatures: { type: 'navigate', href: '/features', label: 'Explore Features' } as CTAAction,
  talkToSales: { type: 'navigate', href: '/demo', label: 'Talk to Sales' } as CTAAction,
  contact: { type: 'navigate', href: '/contact', label: 'Contact' } as CTAAction,
  contactUs: { type: 'navigate', href: '/contact', label: 'Talk to Us' } as CTAAction,
  pricing: { type: 'navigate', href: '/pricing', label: 'Pricing' } as CTAAction,
  solutions: { type: 'navigate', href: '/solutions', label: 'Solutions' } as CTAAction,
  licensing: { type: 'navigate', href: '/licensing', label: 'Licensing' } as CTAAction,
  faq: { type: 'navigate', href: '/faq', label: 'FAQ' } as CTAAction,
  about: { type: 'navigate', href: '/about', label: 'About' } as CTAAction,
  home: { type: 'navigate', href: '/', label: 'Home' } as CTAAction,
  features: { type: 'navigate', href: '/features', label: 'Features' } as CTAAction,
  pilot: { type: 'navigate', href: '/pilot', label: 'Pilot Program' } as CTAAction,
  learnMoreFeatures: { type: 'navigate', href: '/features', label: 'Learn More' } as CTAAction,
} as const;

export const HEADER_NAV: NavItem[] = [
  { label: 'Features', href: '/features' },
  { label: 'Solutions', href: '/solutions' },
  { label: 'How It Works', href: '/how-it-works' },
  { label: 'Pricing', href: '/pricing' },
  {
    label: 'Resources',
    href: '/faq',
    children: [
      { label: 'FAQ', href: '/faq' },
      { label: 'Pilot Program', href: '/pilot' },
      { label: 'Licensing', href: '/licensing' },
      { label: 'About', href: '/about' },
      { label: 'Contact', href: '/contact' },
    ],
  },
];

export type FooterLink = { label: string; href: string; external?: boolean };

export const FOOTER_NAV = {
  product: [
    { label: 'Features', href: '/features' },
    { label: 'How It Works', href: '/how-it-works' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'Licensing', href: '/licensing' },
    { label: 'Book a Demo', href: '/demo' },
  ],
  solutions: [
    { label: 'Solutions', href: '/solutions' },
    { label: 'Pilot Program', href: '/pilot' },
  ],
  company: [
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
    { label: 'FAQ', href: '/faq' },
  ],
  legal: [
    { label: 'Privacy Policy', href: '/privacy' },
    { label: 'Terms of Service', href: '/terms' },
  ],
} as const satisfies Record<string, readonly FooterLink[]>;

/** Quick-access row — every public marketing route */
export const FOOTER_QUICK_LINKS: readonly FooterLink[] = [
  { label: 'Home', href: '/' },
  { label: 'Features', href: '/features' },
  { label: 'Demo', href: '/demo' },
  { label: 'Contact', href: '/contact' },
];

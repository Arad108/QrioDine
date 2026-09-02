import type { CTAAction } from '@qriodine/types';

/** Re-export navigation CTAs as single contract surface */
export { CTAS, HEADER_NAV, FOOTER_NAV } from './navigation';

export const PAGE_CTAS: Record<string, CTAAction> = {
  homePrimary: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  homeSecondary: { type: 'navigate', href: '/how-it-works', label: 'See How It Works' },
  featuresEnd: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  solutionsEnd: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  howItWorksEnd: { type: 'navigate', href: '/pilot', label: 'Start a Pilot' },
  pricingEnd: { type: 'navigate', href: '/demo', label: 'Talk to Sales' },
  licensingEnd: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  pilotEnd: { type: 'navigate', href: '/contact', label: 'Contact' },
  faqEnd: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  aboutEnd: { type: 'navigate', href: '/contact', label: 'Contact' },
  notFoundHome: { type: 'navigate', href: '/', label: 'Back to Home' },
  notFoundFeatures: { type: 'navigate', href: '/features', label: 'Explore Features' },
  notFoundDemo: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  successHome: { type: 'navigate', href: '/', label: 'Back to Home' },
  successFeatures: { type: 'navigate', href: '/features', label: 'Explore Features' },
  exploreFeatures: { type: 'navigate', href: '/features', label: 'Explore Features' },
  bookDemo: { type: 'navigate', href: '/demo', label: 'Book a Demo' },
  howItWorks: { type: 'navigate', href: '/how-it-works', label: 'See How It Works' },
  contact: { type: 'navigate', href: '/contact', label: 'Contact' },
  pilot: { type: 'navigate', href: '/pilot', label: 'Start a Pilot' },
};

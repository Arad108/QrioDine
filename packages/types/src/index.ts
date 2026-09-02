export type SiteRoute =
  | '/'
  | '/features'
  | '/solutions'
  | '/how-it-works'
  | '/pricing'
  | '/licensing'
  | '/demo'
  | '/pilot'
  | '/faq'
  | '/about'
  | '/contact'
  | '/privacy'
  | '/terms';

export type CTAActionType =
  | 'navigate'
  | 'scroll'
  | 'external'
  | 'modal'
  | 'submit';

export interface CTAAction {
  type: CTAActionType;
  href?: string;
  anchor?: string;
  external?: boolean;
  label: string;
}

export interface NavItem {
  label: string;
  href: SiteRoute | string;
  external?: boolean;
  children?: NavItem[];
}

export interface RouteMeta {
  path: SiteRoute | string;
  title: string;
  description: string;
  pageEndCta?: CTAAction;
}

export type ModuleId =
  | 'qr-ordering'
  | 'menu-management'
  | 'order-board'
  | 'promotions'
  | 'upselling'
  | 'payments'
  | 'analytics'
  | 'licensing-devices'
  | 'multi-restaurant';

export interface ProductModule {
  id: ModuleId;
  title: string;
  description: string;
  icon: string;
}

export type LeadFormType = 'demo' | 'contact';

export interface DemoLeadPayload {
  type: 'demo';
  name: string;
  restaurant: string;
  phone: string;
  email: string;
  city: string;
  restaurantType: string;
  tables: string;
  message?: string;
}

export interface ContactLeadPayload {
  type: 'contact';
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}

export type LeadPayload = DemoLeadPayload | ContactLeadPayload;

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface SolutionType {
  id: string;
  title: string;
  description: string;
  features: string[];
}

export interface HowItWorksStep {
  id: string;
  title: string;
  description: string;
}

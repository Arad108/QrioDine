import type { FaqItem, HowItWorksStep, ProductModule, SolutionType } from '@qriodine/types';

export const PRODUCT_MODULES: ProductModule[] = [
  {
    id: 'qr-ordering',
    title: 'QR Table Ordering',
    description:
      'Guests scan a table QR code to browse the menu, customize items, and place orders without downloading an app.',
    icon: 'qr',
  },
  {
    id: 'menu-management',
    title: 'Menu Management',
    description:
      'Update categories, items, modifiers, and availability instantly — no reprinting physical menus.',
    icon: 'menu',
  },
  {
    id: 'order-board',
    title: 'Order Board',
    description:
      'Staff see live orders with real-time status from placement through preparation and service.',
    icon: 'orders',
  },
  {
    id: 'promotions',
    title: 'Promotions',
    description: 'Configure offers and coupons that apply at checkout for guests and staff.',
    icon: 'promo',
  },
  {
    id: 'upselling',
    title: 'Upselling',
    description: 'Rule-based upsell suggestions help increase order value without manual prompting.',
    icon: 'upsell',
  },
  {
    id: 'payments',
    title: 'Payments',
    description:
      'Razorpay online checkout and pay-at-restaurant workflows with secure payment records.',
    icon: 'payment',
  },
  {
    id: 'analytics',
    title: 'Analytics',
    description: 'Operational visibility into ordering patterns, peak times, and menu performance.',
    icon: 'analytics',
  },
  {
    id: 'licensing-devices',
    title: 'Licensing & Devices',
    description: 'Device-bound licenses with validity, expiry, and suspension controls.',
    icon: 'license',
  },
  {
    id: 'multi-restaurant',
    title: 'Multi-Restaurant Isolation',
    description: 'Strict tenant isolation so each restaurant’s data, menu, and orders stay separate.',
    icon: 'isolation',
  },
];

export const SOLUTION_TYPES: SolutionType[] = [
  {
    id: 'fine-dining',
    title: 'Fine Dining',
    description: 'Premium presentation with reliable operations for high-touch service.',
    features: ['Digital menus with modifiers', 'Table-side ordering', 'Payment flexibility'],
  },
  {
    id: 'casual-dining',
    title: 'Casual Dining',
    description: 'Reduce routine order-taking while keeping staff focused on hospitality.',
    features: ['QR ordering', 'Live order board', 'Promotions and upselling'],
  },
  {
    id: 'cafe',
    title: 'Cafe',
    description: 'Fast turnover with accurate availability and simple guest flows.',
    features: ['Quick-scan menus', 'Item availability', 'Loyalty-ready foundation'],
  },
  {
    id: 'qsr',
    title: 'QSR',
    description: 'High-volume ordering with clear kitchen and counter coordination.',
    features: ['Fast menu updates', 'Order status tracking', 'Analytics'],
  },
  {
    id: 'bar-lounge',
    title: 'Bar & Lounge',
    description: 'Table and section ordering with operational clarity for staff.',
    features: ['Section-based QR', 'Modifiers and combos', 'Payments'],
  },
  {
    id: 'banquet',
    title: 'Banquet',
    description: 'Structured menus and batch service support for events.',
    features: ['Menu control', 'Order grouping', 'Staff coordination'],
  },
  {
    id: 'hotel-fb',
    title: 'Hotel F&B',
    description: 'Multi-outlet isolation with centralized platform management.',
    features: ['Tenant isolation', 'Device licensing', 'Analytics per outlet'],
  },
];

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  { id: 'setup', title: 'Restaurant setup', description: 'Onboard your venue, configure branding, and set operational preferences.' },
  { id: 'license', title: 'License & devices', description: 'Assign device licenses with validity and access controls.' },
  { id: 'menu', title: 'Menu configuration', description: 'Build categories, items, modifiers, and availability rules.' },
  { id: 'tables', title: 'Tables & floor', description: 'Map tables and sections to QR codes for guest entry points.' },
  { id: 'qr', title: 'QR deployment', description: 'Print or display table QR cards for guest scanning.' },
  { id: 'scan', title: 'Customer scan', description: 'Guests open the digital menu on their phone — no app download.' },
  { id: 'order', title: 'Order placement', description: 'Customize items, apply offers, and submit orders to the kitchen.' },
  { id: 'payment', title: 'Payment', description: 'Complete via Razorpay or pay-at-restaurant as configured.' },
  { id: 'operations', title: 'Operations', description: 'Staff manage live orders, availability, and service flow.' },
  { id: 'analytics', title: 'Analytics', description: 'Review performance and operational insights over time.' },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'What is QrioDine?',
    answer:
      'QrioDine is a digital dining platform for restaurants. Guests scan a QR code at the table to browse the menu, order, and pay. Staff and owners manage menus, orders, payments, and analytics from dedicated applications.',
  },
  {
    id: 'faq-2',
    question: 'Do guests need to download an app?',
    answer:
      'No. The customer experience runs in the mobile browser. Guests scan a QR code and order directly from their phone.',
  },
  {
    id: 'faq-3',
    question: 'How does payment work?',
    answer:
      'Restaurants can enable Razorpay online checkout or pay-at-restaurant workflows. Payment configuration is managed per restaurant with secure credential handling on the server.',
  },
  {
    id: 'faq-4',
    question: 'Can I update menus without reprinting?',
    answer:
      'Yes. Digital menus update instantly. Availability changes prevent guests from ordering out-of-stock items.',
  },
  {
    id: 'faq-5',
    question: 'Is multi-restaurant data isolated?',
    answer:
      'Yes. Each restaurant operates in a tenant-isolated environment. Menus, orders, users, and analytics do not cross between restaurants.',
  },
  {
    id: 'faq-6',
    question: 'What does licensing cover?',
    answer:
      'Licenses bind to devices used by restaurant staff applications. Licenses have validity periods and can be suspended or revoked by platform administrators.',
  },
  {
    id: 'faq-7',
    question: 'How do I get started?',
    answer:
      'Book a demo or contact our team. We walk through your floor plan, menu structure, and rollout timeline — including optional pilot programs.',
  },
  {
    id: 'faq-8',
    question: 'Is pricing published online?',
    answer:
      'Pricing is sales-led and tailored to your restaurant format, table count, and rollout scope. Talk to our team for a quote.',
  },
];

export const PILOT_STEPS = [
  { id: 'floor', title: 'Understand floor', description: 'Map tables, sections, and service flow.' },
  { id: 'configure', title: 'Configure', description: 'Set branding, roles, and operational rules.' },
  { id: 'license', title: 'License', description: 'Provision devices and license validity.' },
  { id: 'menu', title: 'Menu', description: 'Import or build your digital menu.' },
  { id: 'qr', title: 'QR', description: 'Deploy table QR entry points.' },
  { id: 'staff', title: 'Staff onboarding', description: 'Train staff on order board and availability.' },
  { id: 'pilot', title: 'Pilot', description: 'Run a controlled pilot with real service.' },
  { id: 'golive', title: 'Go live', description: 'Expand to full service with support.' },
];

export const RESTAURANT_TYPES = [
  { value: '', label: 'Select type' },
  { value: 'fine-dining', label: 'Fine Dining' },
  { value: 'casual', label: 'Casual Dining' },
  { value: 'cafe', label: 'Cafe' },
  { value: 'qsr', label: 'QSR' },
  { value: 'bar', label: 'Bar & Lounge' },
  { value: 'banquet', label: 'Banquet' },
  { value: 'hotel', label: 'Hotel F&B' },
  { value: 'other', label: 'Other' },
];

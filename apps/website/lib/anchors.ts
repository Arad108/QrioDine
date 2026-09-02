export const ANCHOR_IDS = [
  'hero',
  'modules',
  'before-after',
  'phone-demo',
  'trust',
  'qr-ordering',
  'menu-management',
  'order-board',
  'promotions',
  'upselling',
  'payments',
  'analytics',
  'licensing-devices',
  'multi-restaurant',
  'solutions-grid',
  'how-it-works-steps',
  'pricing-info',
  'pilot-steps',
  'licensing-info',
] as const;

export type AnchorId = (typeof ANCHOR_IDS)[number];

export const ANCHOR_SET = new Set<string>(ANCHOR_IDS);

export function isValidAnchor(id: string): boolean {
  return ANCHOR_SET.has(id);
}

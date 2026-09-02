const DEFAULT_CONTACT_EMAIL = 'contact@qriodine.in';
const DEFAULT_CONTACT_PHONES = ['9630508693', '8168353669'];

function parseContactPhones(raw?: string): string[] {
  if (!raw?.trim()) return DEFAULT_CONTACT_PHONES;
  return raw.split(',').map((p) => p.trim()).filter(Boolean);
}

/** Normalize Indian mobile numbers for tel: links (+91 prefix). */
export function contactPhoneHref(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) return `tel:+${digits}`;
  if (digits.length === 10) return `tel:+91${digits}`;
  return `tel:+${digits}`;
}

export const siteConfig = {
  name: 'QrioDine',
  tagline: 'Digital Dining Solutions',
  headline: 'SMART ORDERING. STRONGER RESTAURANTS.',
  subheadline: 'One system. From the table to the till.',
  mission:
    'QrioDine empowers restaurants to deliver seamless dining experiences from the table to the till.',
  trustLine: 'Trusted by 50+ restaurants',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || DEFAULT_CONTACT_EMAIL,
  contactPhones: parseContactPhones(process.env.NEXT_PUBLIC_CONTACT_PHONES),
};

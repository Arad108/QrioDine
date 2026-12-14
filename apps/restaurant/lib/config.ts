// Seeded sign-in details are for local development only. This check is resolved at build time,
// so they are left out of production bundles.
const isDevelopment = process.env.NODE_ENV === 'development';

export const portalConfig = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3103',
  websiteUrl: process.env.NEXT_PUBLIC_WEBSITE_URL ?? 'http://localhost:3104',
  defaultEmail:
    process.env.NEXT_PUBLIC_DEMO_RESTAURANT_EMAIL ?? (isDevelopment ? 'owner@spice-garden-dev.dinely.local' : ''),
  defaultPassword:
    process.env.NEXT_PUBLIC_DEMO_RESTAURANT_PASSWORD ?? (isDevelopment ? 'DevOnly_ChangeMe_2026!' : ''),
};

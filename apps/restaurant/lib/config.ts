export const portalConfig = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3103',
  websiteUrl: process.env.NEXT_PUBLIC_WEBSITE_URL ?? 'http://localhost:3104',
  defaultEmail:
    process.env.NEXT_PUBLIC_DEMO_RESTAURANT_EMAIL ?? 'owner@spice-garden-dev.dinely.local',
  defaultPassword:
    process.env.NEXT_PUBLIC_DEMO_RESTAURANT_PASSWORD ?? 'DevOnly_ChangeMe_2026!',
};

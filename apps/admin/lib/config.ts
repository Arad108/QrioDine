export const portalConfig = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3103',
  websiteUrl: process.env.NEXT_PUBLIC_WEBSITE_URL ?? 'http://localhost:3104',
  defaultEmail: process.env.NEXT_PUBLIC_DEMO_ADMIN_EMAIL ?? 'admin@qriodine.dev',
  defaultPassword: process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD ?? 'DevOnly_ChangeMe_2026!',
};

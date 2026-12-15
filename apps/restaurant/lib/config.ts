// Seeded sign-in details are for local development only. This check is resolved at build time,
// so they are left out of production bundles.
const isDevelopment = process.env.NODE_ENV === 'development';

export const demoSignIn = {
  email: isDevelopment ? 'owner@spice-garden-dev.dinely.local' : '',
  password: isDevelopment ? 'DevOnly_ChangeMe_2026!' : '',
};

const customerAppUrl = (process.env.NEXT_PUBLIC_CUSTOMER_APP_URL ?? 'http://localhost:3100').replace(
  /\/+$/,
  '',
);

/** Uploaded photos come from the API. Photos from the first import ship with the customer app. */
export const photoUrl = (url: string): string =>
  url.startsWith('/') && !url.startsWith('/api/') ? customerAppUrl + url : url;

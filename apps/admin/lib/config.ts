// Seeded sign-in details are for local development only. This check is resolved at build time,
// so they are left out of production bundles.
const isDevelopment = process.env.NODE_ENV === 'development';

export const demoSignIn = {
  email: isDevelopment ? 'admin@qriodine.dev' : '',
  password: isDevelopment ? 'DevOnly_ChangeMe_2026!' : '',
};

export const restaurantAppUrl = (
  process.env.NEXT_PUBLIC_RESTAURANT_APP_URL ?? 'http://localhost:3101'
).replace(/\/+$/, '');

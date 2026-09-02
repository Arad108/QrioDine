/**
 * Verifies DineLy seed data exists without duplicates.
 * Requires DATABASE_URL pointing to DineLy on port 5433.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = readFileSync(join(apiRoot, '.env'), 'utf8');
for (const line of envFile.split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eq = trimmed.indexOf('=');
  if (eq === -1) continue;
  const key = trimmed.slice(0, eq);
  const value = trimmed.slice(eq + 1);
  if (!process.env[key]) process.env[key] = value;
}

const databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl.includes('dinely') || !databaseUrl.includes(':5433')) {
  console.error('Refusing verify-seed: DATABASE_URL must be DineLy on port 5433');
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  await prisma.$connect();

  const [
    superAdmins,
    plans,
    restaurants,
    users,
    tables,
    menuCategories,
    menuItems,
    orders,
    staffLinks,
    settings,
    loyaltyConfigs,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'SUPER_ADMIN' } }),
    prisma.subscriptionPlan.count({ where: { slug: 'standard' } }),
    prisma.restaurant.count({
      where: { slug: { in: ['spice-garden-dev', 'coastal-cafe-dev'] } },
    }),
    prisma.user.count(),
    prisma.restaurantTable.count(),
    prisma.menuCategory.count(),
    prisma.menuItem.count(),
    prisma.order.count({ where: { orderNumber: { startsWith: 'ORD-SEED-' } } }),
    prisma.restaurantStaff.count(),
    prisma.restaurantSettings.count(),
    prisma.loyaltyConfig.count(),
  ]);

  const dupRestaurants = await prisma.$queryRaw`
    SELECT slug, COUNT(*)::int AS count
    FROM restaurants
    WHERE slug IN ('spice-garden-dev', 'coastal-cafe-dev')
    GROUP BY slug
    HAVING COUNT(*) > 1
  `;

  const dupPlans = await prisma.$queryRaw`
    SELECT slug, COUNT(*)::int AS count
    FROM subscription_plans
    WHERE slug = 'standard'
    GROUP BY slug
    HAVING COUNT(*) > 1
  `;

  console.log('Seed verification (DineLy @ port 5433):');
  console.log(`  SUPER_ADMIN users: ${superAdmins} (expected 1)`);
  console.log(`  Standard plans: ${plans} (expected 1)`);
  console.log(`  Dev restaurants: ${restaurants} (expected 2)`);
  console.log(`  Total users: ${users} (expected 5: 1 admin + 4 dev)`);
  console.log(`  Tables: ${tables} (expected 4)`);
  console.log(`  Menu categories: ${menuCategories} (expected 6)`);
  console.log(`  Menu items: ${menuItems} (expected 6)`);
  console.log(`  Seed orders: ${orders} (expected 2)`);
  console.log(`  Staff memberships: ${staffLinks} (expected 4)`);
  console.log(`  Restaurant settings: ${settings} (expected >= 2)`);
  console.log(`  Loyalty configs: ${loyaltyConfigs} (expected 2)`);

  const failures = [];
  if (superAdmins !== 1) failures.push('SUPER_ADMIN count');
  if (plans !== 1) failures.push('subscription plan count');
  if (restaurants !== 2) failures.push('dev restaurant count');
  if (orders !== 2) failures.push('seed order count');
  if (Array.isArray(dupRestaurants) && dupRestaurants.length > 0) {
    failures.push('duplicate restaurant slugs');
  }
  if (Array.isArray(dupPlans) && dupPlans.length > 0) {
    failures.push('duplicate subscription plans');
  }

  if (failures.length > 0) {
    console.error('Verification FAILED:', failures.join(', '));
    process.exit(1);
  }

  console.log('Seed verification passed — no duplicates detected.');
} finally {
  await prisma.$disconnect();
}

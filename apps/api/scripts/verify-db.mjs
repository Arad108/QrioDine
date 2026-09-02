/**
 * Verifies DineLy PostgreSQL connection and that all 33 tables exist.
 * Run only against DineLy DATABASE_URL (localhost:5433/dinely).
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

const EXPECTED_TABLES = [
  'users',
  'refresh_tokens',
  'password_reset_tokens',
  'restaurants',
  'restaurant_staff',
  'restaurant_settings',
  'subscription_plans',
  'subscriptions',
  'access_keys',
  'tables',
  'qr_codes',
  'menu_categories',
  'menu_items',
  'variant_groups',
  'variants',
  'addon_groups',
  'addons',
  'orders',
  'order_items',
  'order_item_variants',
  'order_item_addons',
  'payments',
  'customers',
  'loyalty_configs',
  'loyalty_accounts',
  'loyalty_transactions',
  'rewards',
  'offers',
  'coupons',
  'offer_usages',
  'upsell_rules',
  'feedback',
  'audit_logs',
];

async function main() {
  const databaseUrl = process.env.DATABASE_URL ?? '';
  if (!databaseUrl.includes('dinely') || !databaseUrl.includes(':5433')) {
    throw new Error(
      'Refusing to connect: DATABASE_URL must point to DineLy PostgreSQL on port 5433',
    );
  }

  const prisma = new PrismaClient();
  try {
    await prisma.$connect();
    const result = await prisma.$queryRaw`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
        AND table_name NOT LIKE '_prisma%'
      ORDER BY table_name
    `;

    const tables = result.map((row) => row.table_name).sort();
    const missing = EXPECTED_TABLES.filter((t) => !tables.includes(t));
    const extra = tables.filter((t) => !EXPECTED_TABLES.includes(t));

    if (missing.length > 0) {
      throw new Error(`Missing tables: ${missing.join(', ')}`);
    }
    if (extra.length > 0) {
      console.warn(`Extra tables (non-fatal): ${extra.join(', ')}`);
    }

    const indexes = await prisma.$queryRaw`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (
          'idx_tables_restaurant_id_name_active',
          'idx_menu_categories_restaurant_id_name_active',
          'idx_qr_codes_is_active',
          'idx_orders_status_restaurant',
          'idx_loyalty_transactions_account'
        )
    `;

    console.log(`Connected to DineLy database on port 5433`);
    console.log(`Tables verified: ${tables.length}/33`);
    console.log(`Critical indexes verified: ${indexes.length}/5`);
    console.log('DB connection verification passed');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

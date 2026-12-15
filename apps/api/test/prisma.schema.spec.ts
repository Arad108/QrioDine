import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const SCHEMA_PATH = join(__dirname, '..', 'prisma', 'schema.prisma');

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
  'licensed_devices',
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

describe('DB-001 Prisma schema', () => {
  it('passes prisma validate', () => {
    expect(() => {
      execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'validate'], {
        cwd: join(__dirname, '..'),
        stdio: 'pipe',
      });
    }).not.toThrow();
  });

  it('defines every table', () => {
    const schema = readFileSync(SCHEMA_PATH, 'utf8');
    for (const table of EXPECTED_TABLES) {
      expect(schema).toContain(`@@map("${table}")`);
    }
    expect(EXPECTED_TABLES).toHaveLength(34);
  });

  it('includes tenant scoping on core tenant-owned models', () => {
    const schema = readFileSync(SCHEMA_PATH, 'utf8');
    for (const model of [
      'MenuItem',
      'Order',
      'Customer',
      'Payment',
      'Offer',
      'LoyaltyTransaction',
    ]) {
      expect(schema).toMatch(
        new RegExp(`model ${model}[\\s\\S]*?restaurantId`),
      );
    }
  });

  it('includes order price snapshot fields', () => {
    const schema = readFileSync(SCHEMA_PATH, 'utf8');
    expect(schema).toContain('unitPriceSnapshot');
    expect(schema).toContain('variantPriceSnapshot');
    expect(schema).toContain('addonTotalSnapshot');
    expect(schema).toContain('priceDeltaSnapshot');
    expect(schema).toContain('priceSnapshot');
  });

  it('includes soft delete on required tables', () => {
    const schema = readFileSync(SCHEMA_PATH, 'utf8');
    for (const model of [
      'User',
      'Restaurant',
      'RestaurantTable',
      'MenuCategory',
      'MenuItem',
      'Offer',
    ]) {
      expect(schema).toMatch(
        new RegExp(`model ${model}[\\s\\S]*?deletedAt`),
      );
    }
  });
});

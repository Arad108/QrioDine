import { PrismaClient } from '@prisma/client';
import {
  DEV_OWNER_PASSWORD_ENV_KEY,
  DEV_PASSWORD_ENV_KEY,
} from './seed/constants';
import { seedDevelopmentRestaurants } from './seed/restaurants.seed';
import { seedPlatform, type PlatformSeedConfig } from './seed/platform.seed';
import { validateDinelyDatabaseUrl } from './seed/validate-database';

function loadSeedConfig(): PlatformSeedConfig & { devOwnerPassword: string } {
  const superAdminEmail =
    process.env.SEED_SUPER_ADMIN_EMAIL?.trim() || 'admin@qriodine.dev';

  const superAdminPassword = process.env[DEV_PASSWORD_ENV_KEY]?.trim();
  if (!superAdminPassword) {
    throw new Error(
      `${DEV_PASSWORD_ENV_KEY} is required for seeding. ` +
        'Set a development-only password in apps/api/.env — see .env.example. ' +
        'NEVER use development credentials in production.',
    );
  }

  const devOwnerPassword =
    process.env[DEV_OWNER_PASSWORD_ENV_KEY]?.trim() || superAdminPassword;

  const priceRaw = process.env.SEED_STANDARD_PLAN_MONTHLY_PRICE?.trim() || '999';
  const standardPlanMonthlyPrice = Number(priceRaw);
  if (!Number.isFinite(standardPlanMonthlyPrice) || standardPlanMonthlyPrice < 0) {
    throw new Error(
      'SEED_STANDARD_PLAN_MONTHLY_PRICE must be a non-negative number.',
    );
  }

  return {
    superAdminEmail,
    superAdminPassword,
    devOwnerPassword,
    standardPlanMonthlyPrice,
  };
}

export async function runSeed(): Promise<void> {
  validateDinelyDatabaseUrl(process.env.DATABASE_URL);

  const config = loadSeedConfig();
  const prisma = new PrismaClient();

  try {
    console.log('DineLy seed starting (development fixtures only)...');
    await seedPlatform(prisma, config);
    await seedDevelopmentRestaurants(prisma, config.devOwnerPassword);
    console.log('DineLy seed completed successfully.');
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  await runSeed();
}

main().catch((error: unknown) => {
  console.error('DineLy seed failed:', error);
  process.exit(1);
});

import bcrypt from 'bcrypt';
import {
  AnalyticsLevel,
  PrismaClient,
  SubscriptionStatus,
  UserRole,
} from '@prisma/client';
import { SEED_IDS } from './constants';

const BCRYPT_ROUNDS = 10;

export interface PlatformSeedConfig {
  superAdminEmail: string;
  superAdminPassword: string;
  standardPlanMonthlyPrice: number;
}

export async function seedPlatform(
  prisma: PrismaClient,
  config: PlatformSeedConfig,
): Promise<void> {
  const passwordHash = await bcrypt.hash(config.superAdminPassword, BCRYPT_ROUNDS);

  await prisma.user.upsert({
    // Keyed by seed id so changing SEED_SUPER_ADMIN_EMAIL renames the account.
    where: { id: SEED_IDS.superAdmin },
    create: {
      id: SEED_IDS.superAdmin,
      email: config.superAdminEmail.toLowerCase(),
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      firstName: 'DineLy',
      lastName: 'Admin',
      isActive: true,
      emailVerifiedAt: new Date(),
    },
    update: {
      email: config.superAdminEmail.toLowerCase(),
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      deletedAt: null,
    },
  });

  await prisma.subscriptionPlan.upsert({
    where: { slug: 'standard' },
    create: {
      id: SEED_IDS.standardPlan,
      name: 'DineLy Standard',
      slug: 'standard',
      description: 'Default platform plan for restaurant tenants.',
      monthlyPrice: config.standardPlanMonthlyPrice,
      trialDays: 30,
      maxTables: 50,
      maxStaffAccounts: 5,
      maxMenuItems: 200,
      loyaltyEnabled: true,
      upsellingEnabled: true,
      couponsEnabled: true,
      onlinePaymentEnabled: true,
      analyticsLevel: AnalyticsLevel.basic,
      isActive: true,
      isPublic: true,
      sortOrder: 0,
    },
    update: {
      name: 'DineLy Standard',
      monthlyPrice: config.standardPlanMonthlyPrice,
      isActive: true,
      isPublic: true,
    },
  });

  console.log('  Platform: SUPER_ADMIN + DineLy Standard plan');
}

export async function seedRestaurantSettingsTemplate(
  prisma: PrismaClient,
  restaurantId: string,
  settingsId: string,
): Promise<void> {
  await prisma.restaurantSettings.upsert({
    where: { restaurantId },
    create: {
      id: settingsId,
      restaurantId,
      allowGuestOrdering: true,
      requirePhoneForOrder: false,
      autoAcceptOrders: false,
      orderPreparationTimeMinutes: 20,
      paymentMethods: ['cash'],
      gstEnabled: false,
      gstPercentage: 0,
      cgstPercentage: 0,
      sgstPercentage: 0,
      showItemImages: true,
      showUnavailableItems: true,
      notifyNewOrderEmail: true,
    },
    update: {},
  });
}

export async function seedTrialSubscription(
  prisma: PrismaClient,
  restaurantId: string,
  subscriptionId: string,
): Promise<void> {
  const plan = await prisma.subscriptionPlan.findUniqueOrThrow({
    where: { slug: 'standard' },
  });

  const trialEndsAt = new Date();
  trialEndsAt.setDate(trialEndsAt.getDate() + plan.trialDays);

  await prisma.subscription.upsert({
    where: { id: subscriptionId },
    create: {
      id: subscriptionId,
      restaurantId,
      planId: plan.id,
      status: SubscriptionStatus.TRIAL,
      trialEndsAt,
      currentPeriodStart: new Date(),
      currentPeriodEnd: trialEndsAt,
    },
    update: {
      planId: plan.id,
      status: SubscriptionStatus.TRIAL,
    },
  });
}

export async function seedLoyaltyConfig(
  prisma: PrismaClient,
  restaurantId: string,
  loyaltyConfigId: string,
): Promise<void> {
  await prisma.loyaltyConfig.upsert({
    where: { restaurantId },
    create: {
      id: loyaltyConfigId,
      restaurantId,
      isEnabled: true,
      earnPointsPerAmount: 1,
      earnAmountDivisor: 10,
      minOrderAmountToEarn: 0,
      pointsExpiryDays: 365,
    },
    update: {
      isEnabled: true,
    },
  });
}
